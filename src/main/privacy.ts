import { ElectronBlocker } from '@ghostery/adblocker-electron';
import { app, dialog, type Session, type WebContents } from 'electron';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Profile } from './database';
import type { Workspace } from './window';
import { record, string } from './validation';
import { since } from './library';
const domains = [
  'doubleclick.net',
  'googlesyndication.com',
  'google-analytics.com',
  'googletagmanager.com',
  'adnxs.com',
  'adsrvr.org',
  'scorecardresearch.com',
  'quantserve.com',
  'criteo.com',
  'criteo.net',
  'taboola.com',
  'outbrain.com',
  'hotjar.com',
  'segment.io',
  'demdex.net',
  'rubiconproject.com',
  'pubmatic.com',
  'openx.net',
  'casalemedia.com',
  'rlcdn.com',
  'moatads.com',
  'ads-twitter.com',
  'amazon-adsystem.com',
  'adform.net',
  'smartadserver.com',
];
let blocker = ElectronBlocker.parse(domains.map((d) => '||' + d + '^').join('\n'));
let extended = false;
const cache = () => path.join(app.getPath('userData'), 'network-filters.bin');
export async function readFilters() {
  try {
    if ((await stat(cache())).size < 64000000) {
      blocker = ElectronBlocker.deserialize(new Uint8Array(await readFile(cache())));
      extended = true;
    }
  } catch {
    /* A fresh profile uses bundled rules. */
  }
}
let updating: Promise<void> | undefined;
async function refresh() {
  const next = await ElectronBlocker.fromPrebuiltAdsAndTracking((url) =>
    fetch(url, { signal: AbortSignal.timeout(30000) }),
  );
  const tmp = cache() + '.' + randomUUID();
  await writeFile(tmp, next.serialize());
  await rename(tmp, cache());
  blocker = next;
  extended = true;
}
const kinds = ['camera', 'microphone', 'location', 'notifications'];
function origin(raw: string) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.origin : '';
  } catch {
    return '';
  }
}
function types(permission: string, media?: string[]) {
  if (permission === 'media')
    return (media || [])
      .map((v) => (v === 'video' ? 'camera' : v === 'audio' ? 'microphone' : ''))
      .filter(Boolean);
  if (permission === 'geolocation' || permission === 'geolocation-approximate') return ['location'];
  return permission === 'notifications' ? ['notifications'] : [];
}
export function secureSession(
  ses: Session,
  p: Profile,
  owner: (wc: WebContents) => Workspace | undefined,
) {
  const db = p.db;
  db.exec(
    'CREATE TABLE IF NOT EXISTS permissions(origin TEXT,kind TEXT,decision TEXT NOT NULL,PRIMARY KEY(origin,kind))',
  );
  const policy = db.prepare('SELECT decision FROM permissions WHERE origin=? AND kind=?');
  const decision = (site: string, k: string) =>
    (policy.get(site, k) as { decision: string } | undefined)?.decision;
  ses.webRequest.onBeforeRequest((details, done) => {
    if (p.read('httpsOnly', true) && /^(http|ws):/.test(details.url)) {
      if (details.resourceType === 'webSocket') {
        done({ cancel: true });
        return;
      }
      done({ redirectURL: details.url.replace(/^http:/, 'https:') });
      return;
    }
    if (p.read('blocker', true) && /^https?:/.test(details.url)) {
      blocker.onBeforeRequest(details, done);
      return;
    }
    done({});
  });
  ses.setPermissionCheckHandler((wc, perm, requesting, d) => {
    const site = origin(requesting),
      ks = types(perm, d.mediaType ? [d.mediaType] : []);
    return (
      !!wc &&
      !!site &&
      d.isMainFrame &&
      site === origin(wc.getURL()) &&
      ks.length > 0 &&
      ks.every((k) => decision(site, k) === 'allow')
    );
  });
  const pending = new Set<number>();
  ses.setPermissionRequestHandler((wc, perm, cb, d) => {
    const w = owner(wc),
      site = origin(d.requestingUrl),
      ks = types(perm, 'mediaTypes' in d ? d.mediaTypes : undefined);
    if (
      !w ||
      !site ||
      !d.isMainFrame ||
      site !== origin(wc.getURL()) ||
      !ks.length ||
      w.tab.view?.webContents !== wc
    ) {
      cb(false);
      return;
    }
    const known = ks.map((k) => decision(site, k));
    if (known.includes('block') || known.every((k) => k === 'allow')) {
      cb(!known.includes('block'));
      return;
    }
    if (pending.has(wc.id)) {
      cb(false);
      return;
    }
    const id = wc.id;
    pending.add(id);
    void dialog
      .showMessageBox(w.win, {
        type: 'question',
        message: site + ' requests ' + ks.join(' and '),
        buttons: ['Block', 'Allow'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(
        ({ response }) => {
          if (
            wc.isDestroyed() ||
            origin(wc.getURL()) !== site ||
            w.win.isDestroyed() ||
            w.tab.view?.webContents !== wc
          ) {
            cb(false);
            return;
          }
          const set = db.prepare('INSERT OR REPLACE INTO permissions VALUES(?,?,?)');
          ks.forEach((k) => set.run(site, k, response === 1 ? 'allow' : 'block'));
          cb(response === 1);
        },
        () => cb(false),
      )
      .finally(() => pending.delete(id));
  });
}
export type PrivacyAction =
  'permissions' | 'setPermission' | 'clearData' | 'filters' | 'refreshFilters';
export async function privacy(w: Workspace, action: PrivacyAction, value: unknown) {
  const db = w.profile.db;
  if (action === 'permissions')
    return db.prepare('SELECT * FROM permissions ORDER BY origin,kind').all();
  if (action === 'filters')
    return extended ? 'Extended ads and tracking lists' : 'Bundled offline rules';
  if (action === 'refreshFilters') {
    if (w.privateMode) throw new Error('Update filter lists from a regular window.');
    updating ??= refresh().finally(() => {
      updating = undefined;
    });
    await updating;
    return;
  }
  const r = record(value);
  if (action === 'setPermission') {
    const site = origin(string(r.origin)),
      kind = string(r.kind, 20),
      decision = string(r.decision, 8);
    if (!site || !kinds.includes(kind) || !['ask', 'allow', 'block'].includes(decision))
      throw new Error('Enter an HTTPS origin and a valid permission.');
    if (decision === 'ask')
      db.prepare('DELETE FROM permissions WHERE origin=? AND kind=?').run(site, kind);
    else db.prepare('INSERT OR REPLACE INTO permissions VALUES(?,?,?)').run(site, kind, decision);
    return;
  }
  if (action === 'clearData') {
    const from = since(r.hours);
    if (r.siteData === true) await w.network.clearStorageData();
    if (r.cache === true) await w.network.clearCache();
    if (r.history === true) w.profile.clearSince(from);
    if (r.downloads === true)
      db.prepare(
        "DELETE FROM downloads WHERE started>=? AND status NOT IN ('progressing','paused')",
      ).run(from);
    if (r.permissions === true) db.exec('DELETE FROM permissions');
    w.emit();
  }
}
