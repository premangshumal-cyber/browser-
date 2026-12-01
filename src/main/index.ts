import { restoreExtensions } from './extensions';
import { secureSession, readFilters } from './privacy';
import { randomUUID } from 'node:crypto';
import { prefs } from './library';
import { Downloads } from './downloads';
import path from 'node:path';
import { Profile } from './database';
import { app, ipcMain, session, nativeTheme } from 'electron';
import { brand, internal, type Action } from '../shared/model';
import { installUIProtocol, registerScheme } from './protocol';
import { Workspace } from './window';
app.setName(brand.name);
app.enableSandbox();
registerScheme();
const windows = new Set<Workspace>();
let profile: Profile;
let downloads: Downloads;
function owner(wc: Electron.WebContents) {
  return [...windows].find((w) => w.tabs.some((t) => t.view?.webContents === wc));
}
function openWindow(privateMode = false) {
  const ses = privateMode
    ? session.fromPartition('private-' + randomUUID(), { cache: false })
    : session.fromPartition('persist:web');
  const db = privateMode ? new Profile(':memory:') : profile;
  if (privateMode) {
    for (const [k, v] of Object.entries(prefs(profile))) db.write(k, v);
    secureSession(ses, db, owner);
  }
  const transfers = privateMode ? new Downloads(db, ses) : downloads;
  const w = new Workspace(session.fromPartition('ui'), ses, db, transfers, openWindow, privateMode);
  windows.add(w);
  w.win.on('closed', () => {
    windows.delete(w);
    if (privateMode) {
      for (const item of transfers.live.values()) item.cancel();
      void ses.clearData().catch(() => {});
    }
  });
  return w;
}
app
  .whenReady()
  .then(async () => {
    profile = new Profile(path.join(app.getPath('userData'), 'profile.sqlite'));
    await readFilters();
    secureSession(session.fromPartition('persist:web'), profile, owner);
    session.fromPartition('ui').setPermissionCheckHandler(() => false);
    session.fromPartition('ui').setPermissionRequestHandler((_wc, _p, cb) => cb(false));
    downloads = new Downloads(profile, session.fromPartition('persist:web'));
    await restoreExtensions(session.fromPartition('persist:web'), profile);
    await installUIProtocol(session.fromPartition('ui'));
    ipcMain.handle('browser:command', (e, action: Action, value: unknown) => {
      if (!e.senderFrame || e.senderFrame !== e.sender.mainFrame)
        throw new Error('Main frame required.');
      for (const w of windows) {
        const role = w.identify(e.sender);
        if (!role || e.senderFrame.url !== internal(role)) continue;
        const allowed: Record<string, string[]> = {
          newtab: [],
          history: ['history', 'removeVisit', 'clearHistory'],
          bookmarks: [
            'bookmarks',
            'saveLink',
            'removeLink',
            'createFolder',
            'importLinks',
            'exportLinks',
          ],
          settings: [
            'preferences',
            'savePref',
            'chooseDownloads',
            'permissions',
            'setPermission',
            'clearData',
            'filters',
            'refreshFilters',
          ],
          downloads: ['downloads', 'transfer'],
          about: ['about'],
          extensions: ['extensionList', 'extensionAdd', 'extensionRemove'],
        };
        if (role !== 'shell' && !['state', 'navigate', ...allowed[role]].includes(action))
          throw new Error('Unavailable on this page.');
        return w.command(action, value);
      }
      throw new Error('Unknown sender.');
    });
    openWindow();
    nativeTheme.on('updated', () => {
      for (const w of windows) w.emit();
    });
  })
  .catch((e) => {
    console.error('Startup failed', e);
    app.exit(1);
  });
app.on('window-all-closed', () => app.quit());
