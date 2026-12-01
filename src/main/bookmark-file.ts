import { parse, type DefaultTreeAdapterMap } from 'parse5';
import { webURL } from '../shared/model';
import type { Link } from './database';
type Node = DefaultTreeAdapterMap['node'];
const children = (n: Node): Node[] => ('childNodes' in n ? n.childNodes : []);
const text = (n: Node): string => ('value' in n ? n.value : children(n).map(text).join(''));
export function importHTML(html: string) {
  const rows: Omit<Link, 'id'>[] = [];
  function walk(n: Node, folder: string, depth: number) {
    if (depth > 100) throw new Error('Bookmark nesting is too deep.');
    let current = folder;
    for (const c of children(n)) {
      const tag = 'tagName' in c ? c.tagName : '';
      if (tag === 'h3') {
        current = [folder, text(c).trim().replaceAll('/', '∕').slice(0, 128)]
          .filter(Boolean)
          .join('/');
      } else if (tag === 'a' && 'attrs' in c) {
        const url = webURL(c.attrs.find((a) => a.name === 'href')?.value || '');
        if (url) rows.push({ url, title: text(c).trim().slice(0, 512) || url, folder });
      } else walk(c, tag === 'dl' ? current : folder, depth + 1);
      if (rows.length > 100000) throw new Error('Too many bookmarks.');
    }
  }
  walk(parse(html), '', 0);
  return rows;
}
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export function exportHTML(rows: Link[], folders: string[] = []) {
  interface Folder {
    children: Map<string, Folder>;
    links: Link[];
  }
  const root: Folder = { children: new Map(), links: [] };
  function lookup(name: string) {
    let at = root;
    for (const part of name.split('/').filter(Boolean)) {
      let next = at.children.get(part);
      if (!next) {
        next = { children: new Map(), links: [] };
        at.children.set(part, next);
      }
      at = next;
    }
    return at;
  }
  folders.forEach(lookup);
  for (const r of rows) lookup(r.folder).links.push(r);
  function write(f: Folder): string {
    return (
      '<DL><p>\n' +
      f.links
        .map((l) => '<DT><A HREF="' + escape(l.url) + '">' + escape(l.title) + '</A>\n')
        .join('') +
      [...f.children]
        .map(([name, child]) => '<DT><H3>' + escape(name) + '</H3>\n' + write(child))
        .join('') +
      '</DL><p>\n'
    );
  }
  return (
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n' +
    write(root)
  );
}
