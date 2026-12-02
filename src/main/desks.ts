import { dialog } from 'electron';
import { readFile, writeFile, stat } from 'node:fs/promises';
import type { Workspace } from './window';
import { recover, type SavedWindow } from './session-state';
import { integer, string } from './validation';

export type DeskAction =
  'deskSave' | 'deskList' | 'deskOpen' | 'deskRemove' | 'deskImport' | 'deskExport';
const format = 'rill-workspace';
function nameOf(value: unknown) {
  const name = string(value, 80).trim();
  if (!name) throw new Error('Enter a workspace name.');
  return name;
}
export function unpack(value: unknown): { name: string; window: SavedWindow } {
  if (
    !value ||
    typeof value !== 'object' ||
    !('format' in value) ||
    value.format !== format ||
    !('version' in value) ||
    value.version !== 1 ||
    !('name' in value) ||
    !('window' in value)
  )
    throw new Error('Choose a version 1 Rill workspace.');
  const snapshot = recover([value.window])[0];
  if (!snapshot) throw new Error('The workspace contains no supported tabs.');
  return { name: nameOf(value.name), window: snapshot };
}
export async function desks(w: Workspace, action: DeskAction, v: unknown) {
  if (w.privateMode) throw new Error('Workspaces are available in regular windows.');
  const db = w.profile.db;
  const add = (name: string, snapshot: SavedWindow) => {
    if (snapshot.tabs.length > 1000) throw new Error('A workspace can contain up to 1,000 tabs.');
    db.prepare('INSERT INTO workspaces(name,snapshot,saved) VALUES(?,?,?)').run(
      name,
      JSON.stringify(snapshot),
      Date.now(),
    );
  };
  if (action === 'deskList')
    return db
      .prepare(
        "SELECT id,name,saved,json_array_length(snapshot,'$.tabs') AS tabs FROM workspaces ORDER BY saved DESC,id DESC",
      )
      .all();
  if (action === 'deskSave') {
    add(nameOf(v), w.save());
    return;
  }
  if (action === 'deskImport') {
    const choice = await dialog.showOpenDialog(w.win, {
      properties: ['openFile'],
      filters: [{ name: 'Rill workspace', extensions: ['json'] }],
    });
    if (choice.canceled) return;
    const file = choice.filePaths[0];
    if ((await stat(file)).size > 12 * 1024 * 1024) throw new Error('Workspace exceeds 12 MiB.');
    const data = unpack(JSON.parse(await readFile(file, 'utf8')));
    add(data.name, data.window);
    return;
  }
  const id = integer(v, 1, Number.MAX_SAFE_INTEGER);
  if (action === 'deskRemove') {
    db.prepare('DELETE FROM workspaces WHERE id=?').run(id);
    return;
  }
  const row = db.prepare('SELECT name,snapshot FROM workspaces WHERE id=?').get(id) as
    { name: string; snapshot: string } | undefined;
  if (!row) throw new Error('Workspace was removed.');
  const data = { format, version: 1, name: row.name, window: JSON.parse(row.snapshot) };
  const safe = unpack(data);
  if (action === 'deskOpen') {
    w.spawn(false, safe.window);
    return;
  }
  const dest = await dialog.showSaveDialog(w.win, {
    defaultPath: 'Workspace.rill.json',
    filters: [{ name: 'Rill workspace', extensions: ['json'] }],
  });
  if (!dest.canceled && dest.filePath)
    await writeFile(dest.filePath, JSON.stringify(data, null, 2), 'utf8');
}
