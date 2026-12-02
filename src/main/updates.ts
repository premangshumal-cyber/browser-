import { app, BrowserWindow, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
let status = 'Updates are available in installed builds.';
let inFlight: Promise<unknown> | undefined;
export function startUpdates() {
  if (!app.isPackaged || (process.platform === 'linux' && !process.env.APPIMAGE)) return;
  status = 'Ready to check for updates.';
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => {
    status = 'Checking for updates…';
  });
  autoUpdater.on('update-available', () => {
    status = 'Downloading update…';
  });
  autoUpdater.on('update-not-available', () => {
    status = 'You have the latest version.';
  });
  autoUpdater.on('error', () => {
    status = 'The update service could not complete the check.';
  });
  autoUpdater.on('update-downloaded', async (info) => {
    status = 'Version ' + info.version + ' is ready to install.';
    const w = BrowserWindow.getFocusedWindow();
    if (!w) return;
    const r = await dialog.showMessageBox(w, {
      type: 'info',
      message: status,
      buttons: ['On next exit', 'Restart now'],
      defaultId: 0,
      cancelId: 0,
    });
    if (r.response === 1) autoUpdater.quitAndInstall();
  });
  const initial = setTimeout(() => void checkUpdates(), 15000);
  initial.unref();
  const interval = setInterval(() => void checkUpdates(), 6 * 3600000);
  interval.unref();
}
export async function checkUpdates() {
  if (app.isPackaged && (process.platform !== 'linux' || process.env.APPIMAGE)) {
    inFlight ??= autoUpdater
      .checkForUpdates()
      .catch(() => {})
      .finally(() => {
        inFlight = undefined;
      });
    await inFlight;
  }
  return status;
}
