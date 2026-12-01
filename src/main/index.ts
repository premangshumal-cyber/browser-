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
function openWindow(privateMode = false) {
  if (privateMode) throw new Error('Private sessions are unavailable.');
  const w = new Workspace(
    session.fromPartition('ui'),
    session.fromPartition('persist:web'),
    profile,
    downloads,
    openWindow,
  );
  windows.add(w);
  w.win.on('closed', () => windows.delete(w));
  return w;
}
app
  .whenReady()
  .then(async () => {
    profile = new Profile(path.join(app.getPath('userData'), 'profile.sqlite'));
    downloads = new Downloads(profile, session.fromPartition('persist:web'));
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
          settings: ['preferences', 'savePref', 'chooseDownloads'],
          downloads: ['downloads', 'transfer'],
          about: ['about'],
          extensions: [],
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
