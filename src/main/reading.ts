import { dialog } from 'electron';
import { writeFile } from 'node:fs/promises';
import { internal, webURL } from '../shared/model';
import type { ReadingAction, ReadingEntry } from '../shared/reading';
import type { Workspace } from './window';
import { integer, record, string } from './validation';

// Runs in an isolated Chromium world. Only bounded strings cross back into the browser.
function extractArticle() {
  const root =
    document.querySelector('article, [role=article]') ||
    document.querySelector('main, [role=main]') ||
    document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element) {
        if (
          node.matches(
            'script,style,noscript,template,nav,aside,header nav,footer,form,textarea,input,select,button,[contenteditable],[hidden],[aria-hidden=true]',
          )
        )
          return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let text = '',
    last: Element | null = null;
  for (let i = 0; i < 30000 && text.length < 240000 && walker.nextNode(); i++) {
    const n = walker.currentNode;
    const parent = n.parentElement;
    if (!parent || !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      continue;
    const part = n.textContent
      ?.slice(0, 240000 - text.length)
      .replace(/\s+/g, ' ')
      .trim();
    if (!part) continue;
    const block = parent.closest('h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,figcaption,div,section,tr');
    text += (text && last !== block ? '\n\n' : ' ') + part;
    last = block;
  }
  return {
    body: text.trim().slice(0, 240000),
    quote: String(window.getSelection() || '').slice(0, 8000),
  };
}
const captureCode = '(' + extractArticle.toString() + ')()';
export function markdown(entry: ReadingEntry) {
  const literal = (s: string) => s.replace(/([\\`*_{}\[\]()#+.!|<>~-])/g, '\\$1');
  const rows = [
    '# ' + literal(entry.title),
    'Source: ' + entry.url.replace(/[<>\r\n]/g, encodeURIComponent),
    'Saved: ' + new Date(entry.saved).toISOString(),
  ];
  if (entry.quote)
    rows.push(
      '## Selected passage',
      entry.quote
        .split('\n')
        .map((line) => '> ' + literal(line))
        .join('\n'),
    );
  if (entry.note) rows.push('## Notes', literal(entry.note));
  rows.push('## Article', literal(entry.body));
  return rows.join('\n\n') + '\n';
}
export async function reading(w: Workspace, action: ReadingAction, value: unknown) {
  const db = w.profile.db;
  if (action === 'captureArticle' || action === 'pagePDF' || action === 'pageImage') {
    const tab = w.tab,
      wc = tab.view?.webContents,
      url = tab.url;
    const title = tab.title;
    if (!wc || !webURL(url) || wc.session !== w.sessionFor(tab.container) || wc.getURL() !== url)
      throw new Error('Open a web page first.');
    const frame = wc.mainFrame;
    const current = () =>
      !w.win.isDestroyed() &&
      w.active === tab.id &&
      tab.view?.webContents === wc &&
      !wc.isDestroyed() &&
      wc.mainFrame === frame &&
      wc.getURL() === url &&
      tab.url === url;
    if (action === 'captureArticle') {
      const raw = record(await wc.executeJavaScriptInIsolatedWorld(101, [{ code: captureCode }]));
      if (!current()) throw new Error('The page changed. Save the current page again.');
      const body = string(raw.body, 240000),
        quote = string(raw.quote, 8000);
      if (!body) throw new Error('This page has no readable text.');
      const saved = db
        .prepare(
          "INSERT INTO reading(url,title,body,quote,saved) VALUES(?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title, body=excluded.body,quote=CASE WHEN excluded.quote='' THEN reading.quote ELSE excluded.quote END,saved=excluded.saved RETURNING id",
        )
        .get(url, title, body, quote, Date.now()) as { id: number };
      const desk = w.create(internal('reading'));
      desk.readingId = saved.id;
      return;
    }
    const pdf = action === 'pagePDF',
      ext = pdf ? 'pdf' : 'png';
    const dest = await dialog.showSaveDialog(w.win, {
      defaultPath: 'Page.' + ext,
      filters: [{ name: pdf ? 'PDF document' : 'PNG image', extensions: [ext] }],
    });
    if (dest.canceled || !dest.filePath) return;
    if (!current()) throw new Error('The page changed before export.');
    const data = pdf
      ? await wc.printToPDF({ printBackground: true, preferCSSPageSize: true })
      : (await wc.capturePage()).toPNG();
    if (!current()) throw new Error('The page changed during export.');
    if (!data.length) throw new Error('The page could not be captured.');
    await writeFile(dest.filePath, data);
    return;
  }
  if (action === 'readingList') {
    const r = record(value);
    return db
      .prepare(
        'SELECT id,url,title,saved,finished FROM reading WHERE instr(lower(title||url||note||body||quote),lower(?))>0 AND (?=0 OR finished=0) ORDER BY saved DESC,id DESC LIMIT 50 OFFSET ?',
      )
      .all(string(r.q, 256), r.unread === true ? 1 : 0, integer(r.offset, 0, 100000000));
  }
  const r = record(value);
  const id = integer(r.id ?? w.tab.readingId ?? 0, 0, Number.MAX_SAFE_INTEGER);
  const entry = db.prepare('SELECT * FROM reading WHERE id=?').get(id) as ReadingEntry | undefined;
  if (action === 'readingEntry') return entry || null;
  if (!entry) throw new Error('The saved article no longer exists.');
  if (action === 'readingUpdate') {
    if (typeof r.finished !== 'boolean') throw new Error('Invalid reading status.');
    db.prepare('UPDATE reading SET note=?,finished=? WHERE id=?').run(
      string(r.note, 64000),
      r.finished ? 1 : 0,
      id,
    );
  } else if (action === 'readingDelete') db.prepare('DELETE FROM reading WHERE id=?').run(id);
  else if (action === 'readingExport') {
    const dest = await dialog.showSaveDialog(w.win, {
      defaultPath: 'Reading notes.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (!dest.canceled && dest.filePath) await writeFile(dest.filePath, markdown(entry), 'utf8');
  }
}
