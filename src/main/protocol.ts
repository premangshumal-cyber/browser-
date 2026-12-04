import { protocol, type Session } from 'electron';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { brand, pages } from '../shared/model';
export const csp =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export function registerScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: brand.scheme, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}
export async function installUIProtocol(ses: Session) {
  const root = path.join(__dirname, '../ui');
  const assets = new Set(
    (await readdir(path.join(root, 'assets'))).map((name) => '/assets/' + name),
  );
  ses.protocol.handle(brand.scheme, async (req) => {
    const u = new URL(req.url);
    if (
      req.method !== 'GET' ||
      ![...pages, 'shell'].includes(u.hostname) ||
      u.port ||
      u.search ||
      u.username ||
      u.password
    )
      return new Response(null, { status: 404 });
    const file =
      u.pathname === '/' ? 'index.html' : assets.has(u.pathname) ? u.pathname.slice(1) : null;
    if (!file) return new Response(null, { status: 404 });
    const mime = file.endsWith('.js')
      ? 'text/javascript'
      : file.endsWith('.css')
        ? 'text/css'
        : file.endsWith('.svg')
          ? 'image/svg+xml'
          : 'text/html';
    return new Response(new Uint8Array(await readFile(path.join(root, file))), {
      headers: {
        'content-type': mime + '; charset=utf-8',
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  });
}
