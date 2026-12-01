import { app, BrowserWindow } from 'electron';
import path from 'node:path';
app.enableSandbox();
app.whenReady().then(() => {
  const window = new BrowserWindow({
    width: 1160,
    height: 780,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  void window.loadFile(path.join(__dirname, '../ui/index.html'));
});
app.on('window-all-closed', () => app.quit());
