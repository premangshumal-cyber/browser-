import { app, shell, type Session, type DownloadItem } from 'electron';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Profile } from './database';
import { string, record } from './validation';
export class Downloads {
  live = new Map<string, DownloadItem>();
  constructor(
    readonly profile: Profile,
    readonly session: Session,
  ) {
    const db = profile.db;
    db.exec(
      'CREATE TABLE IF NOT EXISTS downloads(id TEXT PRIMARY KEY,name TEXT,path TEXT,received INTEGER,total INTEGER,status TEXT,started INTEGER)',
    );
    db.prepare(
      "UPDATE downloads SET status='interrupted' WHERE status IN ('progressing','paused')",
    ).run();
    this.attach(session);
  }
  attach(session: Session) {
    const profile = this.profile,
      db = profile.db;
    session.on('will-download', (_event, item) => {
      const id = randomUUID(),
        name = path.basename(item.getFilename()).replace(/[/\\:*?"<>|\x00-\x1f]/g, '_');
      item.setSaveDialogOptions({
        defaultPath: path.join(
          profile.read('downloadPath', app.getPath('downloads')) || app.getPath('downloads'),
          name || 'download',
        ),
      });
      this.live.set(id, item);
      db.prepare('INSERT INTO downloads VALUES(?,?,?,?,?,?,?)').run(
        id,
        name,
        '',
        0,
        item.getTotalBytes(),
        'progressing',
        Date.now(),
      );
      const sync = (status: string) =>
        db
          .prepare('UPDATE downloads SET path=?,received=?,total=?,status=? WHERE id=?')
          .run(item.getSavePath(), item.getReceivedBytes(), item.getTotalBytes(), status, id);
      item.on('updated', (_e, status) => sync(item.isPaused() ? 'paused' : status));
      item.once('done', (_e, status) => {
        sync(status);
        this.live.delete(id);
      });
    });
  }
  list() {
    return this.profile.db.prepare('SELECT * FROM downloads ORDER BY started DESC LIMIT 500').all();
  }
  control(value: unknown) {
    const d = record(value),
      id = string(d.id, 64),
      op = string(d.op, 12);
    const item = this.live.get(id);
    if (op === 'folder') {
      const row = this.profile.db.prepare('SELECT path FROM downloads WHERE id=?').get(id) as
        { path: string } | undefined;
      if (row?.path) shell.showItemInFolder(row.path);
      return;
    }
    if (!item) throw new Error('This transfer has finished.');
    if (op === 'pause' || op === 'resume') {
      if (op === 'pause') item.pause();
      else if (item.isPaused() || item.canResume()) item.resume();
      else throw new Error('This transfer cannot resume.');
      this.profile.db
        .prepare('UPDATE downloads SET status=? WHERE id=?')
        .run(item.isPaused() ? 'paused' : item.getState(), id);
    } else if (op === 'cancel') item.cancel();
    else throw new Error('The transfer cannot perform this action.');
  }
}
