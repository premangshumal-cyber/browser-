import { type Container } from '../shared/site';
import { startUpdates } from './updates';
import { recover, type SavedWindow } from './session-state';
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
const allowed: Record<string, string[]> = {
  newtab: ['saveShortcut', 'removeShortcut'],
  performance: ['tabMetrics', 'sleepTab'],
  workspaces: ['deskList', 'deskOpen', 'deskRemove', 'deskImport', 'deskExport'],
  reading: ['readingList', 'readingEntry', 'readingUpdate', 'readingDelete', 'readingExport'],
  history: ['history', 'removeVisit', 'clearHistory'],
  bookmarks: ['bookmarks', 'saveLink', 'removeLink', 'createFolder', 'importLinks', 'exportLinks'],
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
  about: ['about', 'checkUpdates'],
  extensions: ['extensionList', 'extensionAdd', 'extensionRemove'],
};
app.setName(brand.name);
app.enableSandbox();
registerScheme();
app.on('web-contents-created', (_event, wc) => {
  wc.on('will-attach-webview', (e) => e.preventDefault());
});
app.on('certificate-error', (event, _wc, _url, _error, _cert, complete) => {
  event.preventDefault();
  complete(false);
});
const windows = new Set<Workspace>();
let profile: Profile;
let downloads: Downloads;
function owner(wc: Electron.WebContents) {
  return [...windows].find((w) => w.tabs.some((t) => t.view?.webContents === wc));
}
const extraSessions = new WeakMap<Electron.Session, Map<Container, Electron.Session>>();
let quitting = false;
let timer: NodeJS.Timeout | undefined;
function persist() {
  const saved = [...windows]
    .filter((w) => !w.privateMode && !w.win.isDestroyed())
    .map((w) => w.save());
  if (saved.length) profile.write('session', saved);
}
function changed() {
  if (quitting || timer) return;
  timer = setTimeout(() => {
    timer = undefined;
    persist();
  }, 250);
}
function openWindow(privateMode = false, previous?: SavedWindow) {
  const partition = privateMode ? 'private-' + randomUUID() : 'persist:web';
  const ses = privateMode
    ? session.fromPartition(partition, { cache: false })
    : session.fromPartition('persist:web');
  const db = privateMode ? new Profile(':memory:') : profile;
  if (privateMode) {
    for (const [k, v] of Object.entries(prefs(profile))) db.write(k, v);
    secureSession(ses, db, owner);
  }
  const transfers = privateMode ? new Downloads(db, ses) : downloads;
  let pool = extraSessions.get(ses);
  if (!pool) {
    pool = new Map();
    extraSessions.set(ses, pool);
  }
  const sessions = pool;
  const sessionFor = (name: Container) => {
    if (name === 'Default') return ses;
    let other = sessions.get(name);
    if (!other) {
      other = session.fromPartition(partition + '-' + name.toLowerCase(), { cache: !privateMode });
      secureSession(other, db, owner);
      transfers.attach(other);
      sessions.set(name, other);
    }
    return other;
  };
  const w = new Workspace(
    session.fromPartition('ui'),
    ses,
    db,
    transfers,
    openWindow,
    privateMode,
    previous,
    privateMode ? () => {} : changed,
    sessionFor,
  );
  windows.add(w);
  w.win.on('close', () => {
    if (!privateMode && !quitting) persist();
  });
  w.win.on('closed', () => {
    windows.delete(w);
    if (!quitting && !privateMode) persist();
    if (privateMode) {
      const all = [ses, ...sessions.values()];
      for (const ses of all) {
        ses.webRequest.onBeforeRequest((_d, done) => done({ cancel: true }));
        ses.setPermissionCheckHandler(() => false);
        ses.setPermissionRequestHandler((_w, _perm, cb) => cb(false));
        ses.removeAllListeners('will-download');
      }
      const finished = [...transfers.live.values()].map(
        (item) =>
          new Promise<void>((resolve) => {
            item.once('done', () => resolve());
            item.cancel();
          }),
      );
      void Promise.all(finished)
        .then(() => Promise.all(all.map((s) => s.clearData())))
        .catch(() => {})
        .finally(() => db.db.close());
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
      if (
        typeof action !== 'string' ||
        action.length > 40 ||
        !e.senderFrame ||
        e.senderFrame !== e.sender.mainFrame
      )
        throw new Error('Main frame required.');
      for (const w of windows) {
        const role = w.identify(e.sender);
        if (!role || e.senderFrame.url !== internal(role)) continue;
        if (role !== 'shell' && !['state', 'navigate', ...allowed[role]].includes(action))
          throw new Error('Unavailable on this page.');
        const result = w.command(action, value);
        if (action === 'savePref' || action === 'saveShortcut' || action === 'removeShortcut')
          return Promise.resolve(result).then((v) => {
            for (const other of windows)
              if (other !== w && other.profile === w.profile) {
                if (action === 'savePref') other.layout();
                other.emit();
              }
            return v;
          });
        return result;
      }
      throw new Error('Unknown sender.');
    });
    const saved =
      profile.read('startup', 'restore') === 'restore' ? recover(profile.read('session', [])) : [];
    if (saved.length) for (const w of saved) openWindow(false, w);
    else openWindow();
    startUpdates();
    nativeTheme.on('updated', () => {
      for (const w of windows) w.emit();
    });
  })
  .catch((e) => {
    console.error('Startup failed', e);
    app.exit(1);
  });
app.on('before-quit', () => {
  quitting = true;
  if (timer) clearTimeout(timer);
  if (profile) persist();
});
app.on('window-all-closed', () => app.quit());
