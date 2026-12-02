import Database from 'better-sqlite3';
import { webURL } from '../shared/model';
export interface Link {
  id: number;
  url: string;
  title: string;
  folder: string;
}
export class Profile {
  readonly db: Database.Database;
  private readonly values = new Map<string, unknown>();
  constructor(file: string) {
    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('busy_timeout = 5000');
    this.db.exec(
      [
        'CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,url TEXT NOT NULL,title TEXT NOT NULL,visited INTEGER NOT NULL)',
        'CREATE INDEX IF NOT EXISTS history_date ON history(visited DESC)',
        'CREATE INDEX IF NOT EXISTS history_url ON history(url)',
        "CREATE TABLE IF NOT EXISTS bookmarks(id INTEGER PRIMARY KEY,url TEXT NOT NULL,title TEXT NOT NULL,folder TEXT NOT NULL DEFAULT '', UNIQUE(url,folder))",
        'CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)',
        "CREATE TABLE IF NOT EXISTS reading(id INTEGER PRIMARY KEY,url TEXT NOT NULL UNIQUE,title TEXT NOT NULL,body TEXT NOT NULL,quote TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',finished INTEGER NOT NULL DEFAULT 0,saved INTEGER NOT NULL)",
        'CREATE TABLE IF NOT EXISTS workspaces(id INTEGER PRIMARY KEY,name TEXT NOT NULL,snapshot TEXT NOT NULL,saved INTEGER NOT NULL)',
        'CREATE TABLE IF NOT EXISTS folders(name TEXT PRIMARY KEY)',
      ].join(';'),
    );
  }
  read<T>(key: string, fallback: T): T {
    if (this.values.has(key)) return (this.values.get(key) as T | undefined) ?? fallback;
    const row = this.db.prepare('SELECT value FROM settings WHERE key=?').get(key) as
      { value: string } | undefined;
    try {
      if (!row) {
        this.values.set(key, undefined);
        return fallback;
      }
      const result = JSON.parse(row.value);
      this.values.set(key, result);
      return result;
    } catch {
      return fallback;
    }
  }
  write(key: string, value: unknown) {
    this.db
      .prepare(
        'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      )
      .run(key, JSON.stringify(value));
    this.values.set(key, value);
  }
  visit(url: string, title: string, at = Date.now()) {
    if (webURL(url))
      this.db.prepare('INSERT INTO history(url,title,visited) VALUES(?,?,?)').run(url, title, at);
  }
  title(url: string, title: string) {
    this.db
      .prepare('UPDATE history SET title=? WHERE id=(SELECT max(id) FROM history WHERE url=?)')
      .run(title, url);
  }
  history(q: string, offset: number) {
    return this.db
      .prepare(
        'SELECT * FROM history WHERE instr(lower(title||url),lower(?))>0 ORDER BY visited DESC,id DESC LIMIT 100 OFFSET ?',
      )
      .all(q, offset);
  }
  clearSince(since: number) {
    this.db.prepare('DELETE FROM history WHERE visited>=?').run(since);
  }
  links(q = '', offset = 0, limit = 100) {
    return this.db
      .prepare(
        'SELECT * FROM bookmarks WHERE instr(lower(title||url||folder),lower(?))>0 ORDER BY folder,id DESC LIMIT ? OFFSET ?',
      )
      .all(q, limit, offset) as Link[];
  }
  bookmark(url: string, title: string, folder = '', id?: number) {
    const safe = webURL(url);
    if (!safe) throw new Error('Enter an HTTP or HTTPS address.');
    this.db.transaction(() => {
      if (folder) this.db.prepare('INSERT OR IGNORE INTO folders VALUES(?)').run(folder);
      if (id)
        this.db
          .prepare('UPDATE bookmarks SET url=?,title=?,folder=? WHERE id=?')
          .run(safe, title || safe, folder, id);
      else
        this.db
          .prepare(
            'INSERT INTO bookmarks(url,title,folder) VALUES(?,?,?) ON CONFLICT(url,folder) DO UPDATE SET title=excluded.title',
          )
          .run(safe, title || safe, folder);
    })();
  }
  suggest(q: string) {
    return this.db
      .prepare(
        'SELECT url,MAX(title) AS title FROM (SELECT url,title,1 AS saved,0 AS at FROM bookmarks UNION ALL SELECT url,title,0,visited FROM history) WHERE instr(lower(url||title),lower(?))>0 GROUP BY url ORDER BY MAX(saved) DESC,MAX(at) DESC LIMIT 6',
      )
      .all(q) as Pick<Link, 'title' | 'url'>[];
  }
}
