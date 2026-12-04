import { sites, type Shortcut } from '../shared/shortcuts';
import { app, dialog } from 'electron';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { defaults, type Preferences } from '../shared/settings';
import { engines } from '../shared/navigation';
import { internal, webURL } from '../shared/model';
import { integer, string, record } from './validation';
import { importHTML, exportHTML } from './bookmark-file';
import type { Workspace } from './window';
import type { Profile } from './database';
export type LibraryAction =
  | 'history'
  | 'removeVisit'
  | 'clearHistory'
  | 'bookmarks'
  | 'saveShortcut'
  | 'removeShortcut'
  | 'saveLink'
  | 'removeLink'
  | 'createFolder'
  | 'importLinks'
  | 'exportLinks'
  | 'preferences'
  | 'savePref'
  | 'chooseDownloads'
  | 'about';
export function prefs(p: Profile): Preferences {
  return Object.fromEntries(
    Object.entries(defaults).map(([k, v]) => [k, p.read(k, v)]),
  ) as unknown as Preferences;
}
export function savePref(p: Profile, key: unknown, v: unknown) {
  const k = string(key, 30);
  const options: Record<string, string[]> = {
    theme: ['system', 'dark', 'light'],
    startup: ['newtab', 'home', 'restore'],
    engine: Object.keys(engines),
  };
  if (Object.hasOwn(options, k) && options[k].includes(string(v, 32))) p.write(k, v);
  else if (k === 'homepage' && (v === internal('newtab') || webURL(string(v)))) p.write(k, v);
  else if (k === 'idleMinutes') p.write(k, integer(v, 0, 1440));
  else if (
    ['blocker', 'httpsOnly', 'bookmarkBar', 'gpc', 'verticalTabs'].includes(k) &&
    typeof v === 'boolean'
  )
    p.write(k, v);
  else throw new Error('Invalid preference.');
}
export const since = (hours: unknown) => {
  if (![0, 1, 24, 168, 672].includes(Number(hours))) throw new Error('Invalid time range.');
  return hours === 0 ? 0 : Date.now() - integer(hours, 1, 672) * 3600000;
};
export async function library(w: Workspace, action: LibraryAction, value: unknown) {
  const p = w.profile,
    db = p.db;
  const folders = () =>
    (db.prepare('SELECT name FROM folders ORDER BY name').all() as { name: string }[]).map(
      (x) => x.name,
    );
  switch (action) {
    case 'history':
    case 'bookmarks': {
      const r = record(value),
        q = string(r.q, 512),
        offset = integer(r.offset, 0, 1e8);
      return action === 'history'
        ? p.history(q, offset)
        : { rows: p.links(q, offset), folders: folders() };
    }
    case 'removeVisit':
    case 'removeLink':
      db.prepare(
        action === 'removeVisit'
          ? 'DELETE FROM history WHERE id=?'
          : 'DELETE FROM bookmarks WHERE id=?',
      ).run(integer(value, 1, Number.MAX_SAFE_INTEGER));
      break;
    case 'clearHistory':
      p.clearSince(since(value));
      break;
    case 'createFolder': {
      const name = string(value, 512).trim();
      if (!name) throw new Error('Enter a folder name.');
      db.prepare('INSERT OR IGNORE INTO folders VALUES(?)').run(name);
      break;
    }
    case 'saveShortcut':
    case 'removeShortcut': {
      const existing = p.read<Shortcut[]>('homeShortcuts', []);
      const data = record(value);
      const original = data.original === undefined ? undefined : string(data.original);
      const index = existing.findIndex((s) => s.url === original);
      if (original !== undefined && index < 0)
        throw new Error('This shortcut has already changed.');
      const next = [...existing];
      if (action === 'removeShortcut') {
        if (index < 0) throw new Error('Choose a saved shortcut.');
        next.splice(index, 1);
      } else {
        const title = string(data.title, 48).trim(),
          raw = string(data.url, 2048).trim();
        const url = webURL(raw);
        if (!title || !url) throw new Error('Enter a name and a valid HTTP or HTTPS address.');
        if (
          sites.some((s) => s.url === url) ||
          existing.some((s, i) => i !== index && s.url === url)
        )
          throw new Error('A shortcut for this address already exists.');
        if (index >= 0) next[index] = { title, url };
        else {
          if (existing.length >= 24)
            throw new Error('Remove a custom shortcut before adding another.');
          next.push({ title, url });
        }
      }
      p.write('homeShortcuts', next);
      break;
    }
    case 'saveLink': {
      const r = record(value);
      p.bookmark(
        string(r.url),
        string(r.title, 512),
        string(r.folder, 512),
        r.id === undefined ? undefined : integer(r.id, 1, Number.MAX_SAFE_INTEGER),
      );
      break;
    }
    case 'preferences':
      return {
        ...prefs(p),
        downloadPath: p.read('downloadPath', app.getPath('downloads')) || app.getPath('downloads'),
      };
    case 'savePref': {
      const r = record(value);
      savePref(p, r.key, r.value);
      if (r.key === 'verticalTabs') w.layout();
      break;
    }
    case 'chooseDownloads': {
      const result = await dialog.showOpenDialog(w.win, {
        properties: ['openDirectory', 'createDirectory'],
      });
      if (!result.canceled) p.write('downloadPath', result.filePaths[0]);
      break;
    }
    case 'importLinks': {
      const r = await dialog.showOpenDialog(w.win, {
        properties: ['openFile'],
        filters: [{ name: 'Bookmark HTML', extensions: ['html', 'htm'] }],
      });
      if (r.canceled) return;
      if ((await stat(r.filePaths[0])).size > 16 * 1024 * 1024)
        throw new Error('Bookmark file exceeds 16 MiB.');
      const rows = importHTML(await readFile(r.filePaths[0], 'utf8'));
      db.transaction(() => {
        for (const b of rows) p.bookmark(b.url, b.title, b.folder);
      })();
      break;
    }
    case 'exportLinks': {
      const r = await dialog.showSaveDialog(w.win, { defaultPath: 'bookmarks.html' });
      if (!r.canceled && r.filePath)
        await writeFile(r.filePath, exportHTML(p.links('', 0, -1), folders()));
      break;
    }
    case 'about':
      return {
        version: app.getVersion(),
        engine: process.versions.chrome,
        runtime: process.versions.electron,
      };
    default:
      throw new Error('Unknown library action.');
  }
  w.emit();
}
