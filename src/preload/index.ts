import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge, Snapshot } from '../shared/model';
const api: Bridge = {
  run: (action, value) => ipcRenderer.invoke('browser:command', action, value),
  onUpdate(fn) {
    const listener = (_event: unknown, state: Snapshot) => fn(state);
    ipcRenderer.on('browser:state', listener);
    return () => ipcRenderer.removeListener('browser:state', listener);
  },
  onFocus(fn) {
    const listener = (_event: unknown, target: string) => fn(target);
    ipcRenderer.on('browser:focus', listener);
    return () => ipcRenderer.removeListener('browser:focus', listener);
  },
};
contextBridge.exposeInMainWorld('browserUI', Object.freeze(api));
