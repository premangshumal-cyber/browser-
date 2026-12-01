import { dialog, type Session } from 'electron';
import { realpath } from 'node:fs/promises';
import type { Profile } from './database';
import type { Workspace } from './window';
import { string } from './validation';
interface Entry {
  id: string;
  path: string;
  name: string;
  version: string;
  error?: string;
}
let queue = Promise.resolve();
export async function restoreExtensions(ses: Session, p: Profile) {
  const entries = p.read<Entry[]>('extensions', []);
  for (const entry of entries) {
    try {
      const ext = await ses.extensions.loadExtension(entry.path, { allowFileAccess: false });
      Object.assign(entry, { id: ext.id, name: ext.name, version: ext.version, error: undefined });
    } catch {
      entry.error = 'Folder missing or extension incompatible';
    }
  }
  if (entries.length) p.write('extensions', entries);
}
export function extensions(
  w: Workspace,
  op: 'extensionList' | 'extensionAdd' | 'extensionRemove',
  value: unknown,
) {
  if (w.privateMode) {
    if (op === 'extensionList') return [];
    throw new Error('Manage extensions in a regular window.');
  }
  const work = async () => {
    const list = w.profile.read<Entry[]>('extensions', []);
    if (op === 'extensionList') return list;
    if (op === 'extensionAdd') {
      const selection = await dialog.showOpenDialog(w.win, {
        title: 'Select unpacked extension folder',
        properties: ['openDirectory'],
      });
      if (selection.canceled) return;
      const dir = await realpath(selection.filePaths[0]);
      if (list.some((e) => e.path === dir)) throw new Error('This folder is already registered.');
      const { response } = await dialog.showMessageBox(w.win, {
        type: 'question',
        message: 'Load this unpacked extension?',
        detail: dir + '\nIts scripts can read or change the pages covered by its manifest.',
        buttons: ['Cancel', 'Load extension'],
        defaultId: 0,
        cancelId: 0,
      });
      if (response !== 1) return;
      const ext = await w.network.extensions.loadExtension(dir, { allowFileAccess: false });
      w.profile.write('extensions', [
        ...list.filter((e) => e.id !== ext.id),
        { id: ext.id, path: dir, name: ext.name, version: ext.version },
      ]);
      return;
    }
    const id = string(value, 128);
    if (!list.some((e) => e.id === id)) throw new Error('Unknown extension.');
    if (w.network.extensions.getExtension(id)) w.network.extensions.removeExtension(id);
    w.profile.write(
      'extensions',
      list.filter((e) => e.id !== id),
    );
  };
  const next = queue.then(work);
  queue = next.then(
    () => {},
    () => {},
  );
  return next;
}
