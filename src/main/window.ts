import { pageMenu, video } from './page-tools';
import { desks } from './desks';
import { containers, isContainer, cleanLink, type Container } from '../shared/site';
import { reading } from './reading';
import { checkUpdates } from './updates';
import type { SavedTab, SavedWindow } from './session-state';
import { extensions } from './extensions';
import { privacy } from './privacy';
import { library, prefs } from './library';
import { Downloads } from './downloads';
import { bindKeys } from './keys';
import { Profile } from './database';
import { resolveAddress } from '../shared/navigation';
import {
  BrowserWindow,
  app,
  clipboard,
  WebContentsView,
  Menu,
  nativeTheme,
  type Session,
  type WebContents,
  type MenuItemConstructorOptions,
} from 'electron';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import {
  internal,
  pageOf,
  webURL,
  brand,
  type TabInfo,
  type Snapshot,
  type Action,
} from '../shared/model';
import { favicon } from './favicon';
import { string, integer, record } from './validation';

interface Tab extends TabInfo {
  view?: WebContentsView;
  readingId?: number;
  trail: string[];
  cursor: number;
  edited: boolean;
  mediaPlaying: boolean;
  lastUsed: number;
  error: string;
}
export class Workspace {
  readonly win: BrowserWindow;
  tabs: Tab[] = [];
  active = '';
  top = 98;
  closed: TabInfo[] = [];
  split: string[] = [];
  ratio = 50;
  visible = new Set<WebContentsView>();
  readonly preload = path.join(__dirname, '../preload/index.js');
  constructor(
    readonly ui: Session,
    readonly network: Session,
    readonly profile: Profile,
    readonly downloads: Downloads,
    readonly spawn: (privateMode: boolean, previous?: SavedWindow) => unknown,
    readonly privateMode = false,
    previous?: SavedWindow,
    readonly onChange: () => void = () => {},
    readonly sessionFor: (name: Container) => Session = () => network,
  ) {
    this.win = new BrowserWindow({
      title: brand.name,
      icon: path.join(__dirname, '../branding/icon.png'),
      width: 1220,
      height: 820,
      minWidth: 650,
      minHeight: 420,
      frame: false,
      backgroundColor: '#f6f8f6',
      webPreferences: {
        session: ui,
        preload: this.preload,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webviewTag: false,
      },
    });
    bindKeys(this, this.win.webContents);
    this.win.removeMenu();
    this.win.webContents.on('will-frame-navigate', (e) => e.preventDefault());
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.on('resize', () => this.layout());
    this.win.on('closed', () => {
      for (const tab of this.tabs) this.dispose(tab);
    });
    void this.win.loadURL(internal('shell'));
    if (previous?.tabs.length) {
      const created = previous.tabs.map((t) => this.create(t.url, t, false));
      this.ratio = previous.ratio ?? 50;
      this.split = (previous.split || []).map((i) => created[i].id);
      this.select(created[previous.active].id);
    } else
      this.create(
        !privateMode && profile.read<string>('startup', 'restore') === 'home'
          ? prefs(profile).homepage
          : internal('newtab'),
      );
    const timer = setInterval(() => this.discardIdle(), 30000);
    timer.unref();
    this.win.once('closed', () => clearInterval(timer));
  }
  save(): SavedWindow {
    return {
      active: this.tabs.findIndex((t) => t.id === this.active),
      ratio: this.ratio,
      split: this.split.map((id) => this.tabs.findIndex((t) => t.id === id)),
      tabs: this.tabs.map(({ url, title, pinned, muted, group, container }) => ({
        url,
        title,
        pinned,
        muted,
        group,
        container,
      })),
    };
  }
  retention(t: Tab) {
    const wc = t.view?.webContents;
    if (!wc) return 'Sleeping';
    if (t.id === this.active || this.split?.includes(t.id)) return 'Visible';
    if (t.pinned) return 'Pinned';
    if (t.edited) return 'Typed input';
    if (this.downloads.live.size) return 'Download in progress';
    if (wc.isLoading()) return 'Loading';
    if (wc.isBeingCaptured()) return 'Capture in progress';
    if (t.mediaPlaying || wc.isCurrentlyAudible()) return 'Playing media';
    if (wc.isDevToolsOpened()) return 'Developer tools open';
    return '';
  }
  sleep(t: Tab) {
    this.dispose(t);
    t.discarded = true;
    t.loading = false;
  }
  discardIdle(now = Date.now()) {
    const minutes = this.profile.read('idleMinutes', 20);
    if (!minutes || this.downloads.live.size) return;
    let changed = false;
    for (const t of this.tabs) {
      if (now - t.lastUsed >= minutes * 60000 && !this.retention(t)) {
        this.sleep(t);
        changed = true;
      }
    }
    if (changed) this.emit();
  }
  get tab() {
    const tab = this.tabs.find((t) => t.id === this.active);
    if (!tab) throw new Error('No active tab.');
    return tab;
  }
  info(t: Tab): TabInfo {
    const { id, url, title, icon, loading, pinned, muted, discarded, group, container } = t;
    return { id, url, title, icon, loading, pinned, muted, discarded, group, container };
  }
  state(): Snapshot {
    const t = this.tab;
    return {
      tabs: this.tabs.map((x) => this.info(x)),
      active: t.id,
      split: [...this.split],
      verticalTabs: this.profile.read('verticalTabs', false),
      back: t.cursor > 0,
      forward: t.cursor + 1 < t.trail.length,
      private: this.privateMode,
      dark:
        this.profile.read('theme', 'system') === 'system'
          ? nativeTheme.shouldUseDarkColors
          : this.profile.read<string>('theme', 'system') === 'dark',
      bar: this.profile.read('bookmarkBar', true) ? this.profile.links('', 0, 12) : [],
      homeIsNewTab: this.profile.read('homepage', internal('newtab')) === internal('newtab'),
      shortcuts: this.profile.read('homeShortcuts', []),
      starred: !!this.profile.db.prepare('SELECT 1 FROM bookmarks WHERE url=? LIMIT 1').get(t.url),
    };
  }
  emit() {
    if (!this.win.isDestroyed() && this.tabs.length) {
      this.onChange();
      const s = this.state();
      this.win.webContents.send('browser:state', s);
      const t = this.tab;
      if (t.view && pageOf(t.url)) t.view.webContents.send('browser:state', s);
    }
  }
  layout() {
    if (this.win.isDestroyed()) return;
    const ids = this.split.length ? this.split : [this.active];
    const [width, height] = this.win.getContentSize();
    const side = width >= 900 && this.profile.read('verticalTabs', false) ? 200 : 0;
    const available = width - side;
    const middle = Math.floor((available * this.ratio) / 100);
    for (const [i, id] of ids.entries()) {
      const view = this.tabs.find((t) => t.id === id)?.view;
      if (!view) continue;
      const x = side + (i ? middle + 1 : 0);
      view.setBounds({
        x,
        y: this.top,
        width: ids.length === 1 ? available : i ? width - x : middle - 1,
        height: Math.max(0, height - this.top),
      });
    }
  }
  syncViews() {
    const ids = this.split.length ? this.split : [this.active];
    const wanted = new Set<WebContentsView>();
    for (const id of ids) {
      const t = this.tabs.find((tab) => tab.id === id);
      if (!t) continue;
      if (!t.view) this.load(t, t.url);
      if (t.view) wanted.add(t.view);
    }
    for (const v of this.visible) {
      if (!wanted.has(v)) this.win.contentView.removeChildView(v);
    }
    for (const v of wanted) {
      if (!this.visible.has(v)) this.win.contentView.addChildView(v);
    }
    this.visible = wanted;
    this.layout();
  }
  dispose(t: Tab) {
    const v = t.view;
    if (!v) return;
    t.view = undefined;
    if (this.visible.delete(v) && !this.win.isDestroyed()) this.win.contentView.removeChildView(v);
    if (!v.webContents.isDestroyed()) v.webContents.close({ waitForBeforeUnload: false });
  }
  create(url = internal('newtab'), seed?: SavedTab, activate = true) {
    const t: Tab = {
      id: randomUUID(),
      url,
      title: seed?.title || 'New tab',
      icon: '',
      group: seed?.group || '',
      container: seed?.container || (!seed && this.active ? this.tab.container : 'Default'),
      pinned: seed?.pinned || false,
      muted: seed?.muted || false,
      loading: false,
      discarded: !activate,
      trail: [url],
      cursor: 0,
      edited: false,
      mediaPlaying: false,
      lastUsed: Date.now(),
      error: '',
    };
    this.tabs.push(t);
    this.sort();
    if (activate) this.select(t.id);
    return t;
  }
  sort() {
    this.tabs.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }
  select(id: string) {
    const next = this.tabs.find((t) => t.id === id);
    if (!next) return;
    if (this.active) this.tab.lastUsed = Date.now();
    if (!this.split.includes(id)) this.split = [];
    this.active = id;
    next.lastUsed = Date.now();
    this.syncViews();
    next.view?.webContents.focus();
    this.emit();
  }
  close(id: string) {
    const index = this.tabs.findIndex((t) => t.id === id);
    if (index < 0) return;
    const t = this.tabs[index];
    this.closed.unshift(this.info(t));
    this.closed.length = Math.min(30, this.closed.length);
    if (this.tabs.length === 1) {
      this.win.close();
      return;
    }
    const partner = this.split?.includes(id) ? this.split.find((x) => x !== id) : undefined;
    if (partner) this.split = [];
    if (this.active === id) this.select(partner || this.tabs[index === 0 ? 1 : index - 1].id);
    this.dispose(t);
    this.tabs.splice(index, 1);
    this.emit();
  }
  track(t: Tab, url: string) {
    if (t.trail[t.cursor] !== url) {
      t.trail.splice(++t.cursor, Infinity, url);
    }
    t.url = url;
  }
  navigate(url: string, t = this.tab) {
    if (!pageOf(url) && !webURL(url)) throw new Error('Unsupported address.');
    this.track(t, url);
    this.load(t, url);
    this.syncViews();
    this.emit();
  }
  step(delta: number) {
    const t = this.tab;
    const index = t.cursor + delta;
    if (index < 0 || index >= t.trail.length) return;
    t.cursor = index;
    t.url = t.trail[index];
    const history = t.view?.webContents.navigationHistory;
    if (
      history?.canGoToOffset(delta) &&
      history.getEntryAtIndex(history.getActiveIndex() + delta)?.url === t.url
    )
      history.goToOffset(delta);
    else {
      this.load(t, t.url);
      this.syncViews();
    }
    this.emit();
  }
  load(t: Tab, url: string) {
    const trusted = !!pageOf(url);
    if (!webURL(url) && this.split.includes(t.id)) this.split = [];
    if (t.view && (t.view.webContents.session === this.ui) !== trusted) this.dispose(t);
    if (!t.view) {
      const v = new WebContentsView({
        webPreferences: {
          session: trusted ? this.ui : this.sessionFor(t.container),
          ...(trusted ? { preload: this.preload } : {}),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          webSecurity: true,
          webviewTag: false,
        },
      });
      t.view = v;
      const wc = v.webContents;
      wc.on('media-started-playing', () => {
        if (t.view === v) t.mediaPlaying = true;
      });
      wc.on('media-paused', () => {
        if (t.view === v) t.mediaPlaying = false;
      });
      if (!trusted) wc.on('context-menu', (_event, params) => pageMenu(this, wc, params));
      // Native focus may move between views as they attach or tear down. Only user input
      // and explicit tab selection should change the pane saved in the session.
      const activatePane = () => {
        if (this.split.includes(t.id) && this.active !== t.id && t.view === v) {
          this.active = t.id;
          t.lastUsed = Date.now();
          this.emit();
        }
      };
      wc.on('before-mouse-event', (_event, input) => {
        if (input.type === 'mouseDown' || input.type === 'contextMenu') activatePane();
      });
      wc.on('input-event', (_event, input) => {
        if (
          input.type === 'gestureTapDown' ||
          input.type === 'touchStart' ||
          input.type === 'pointerDown'
        )
          activatePane();
      });
      wc.on('before-input-event', (_event, input) => {
        if (input.type !== 'keyDown') return;
        activatePane();
        if (!input.control && !input.meta && !input.alt && input.key.length === 1) t.edited = true;
      });
      bindKeys(this, wc);
      wc.on('found-in-page', (_e, result) => {
        if (t.id === this.active)
          this.win.webContents.send(
            'browser:focus',
            'matches ' + result.activeMatchOrdinal + ' / ' + result.matches,
          );
      });
      wc.setAudioMuted(t.muted);
      wc.setWindowOpenHandler(({ url }) => {
        const safe = webURL(url);
        if (!trusted && safe) this.create(safe, { ...t, url: safe, title: safe, pinned: false });
        return { action: 'deny' };
      });
      wc.on('will-frame-navigate', (e) => {
        if (
          trusted ||
          (!e.isMainFrame &&
            ['file:', 'devtools:', 'chrome:', brand.scheme + ':'].includes(new URL(e.url).protocol))
        )
          e.preventDefault();
      });
      wc.on('will-navigate', (event) => {
        if (trusted || !webURL(event.url)) event.preventDefault();
      });
      wc.on('will-redirect', (event) => {
        if (trusted || !webURL(event.url)) event.preventDefault();
      });
      const commit = (next: string) => {
        if (t.view !== v || (!pageOf(next) && !webURL(next))) return;
        this.track(t, next);
        this.profile.visit(next, wc.getTitle() || next);
        t.error = '';
        this.emit();
      };
      wc.on('did-navigate', (_e, next) => {
        t.edited = false;
        t.mediaPlaying = false;
        commit(next);
      });
      wc.on('did-navigate-in-page', (_e, next, main) => {
        if (main) commit(next);
      });
      wc.on('page-title-updated', (_e, title) => {
        if (t.view === v) {
          t.title = title.slice(0, 512);
          if (webURL(t.url)) this.profile.title(t.url, t.title);
          this.emit();
        }
      });
      wc.on('page-favicon-updated', async (_e, urls) => {
        const site = wc.getURL();
        const icon = await favicon(wc, urls);
        if (t.view === v && wc.getURL() === site) {
          t.icon = icon;
          this.emit();
        }
      });
      wc.on('did-start-loading', () => {
        if (t.view === v) {
          t.loading = true;
          this.emit();
        }
      });
      wc.on('did-stop-loading', () => {
        if (t.view === v) {
          t.loading = false;
          this.emit();
        }
      });
      wc.on('did-fail-load', (_e, code, description, failed, main) => {
        if (main && code !== -3 && t.view === v) this.failure(t, failed, description);
      });
      wc.on('render-process-gone', (_e, d) => {
        if (t.view === v) this.failure(t, t.url, 'Renderer stopped: ' + d.reason);
      });
    }
    t.discarded = false;
    t.error = '';
    void t.view.webContents.loadURL(url).catch(() => {
      /* did-fail-load renders the error. */
    });
  }
  failure(t: Tab, url: string, reason: string) {
    if (t.error) return;
    t.error = reason;
    t.loading = false;
    t.title = 'Page unavailable';
    this.emit();
    const offline = /INTERNET_DISCONNECTED|NAME_NOT_RESOLVED/.test(reason);
    const title = reason.includes('CERT')
      ? 'Certificate error'
      : offline
        ? 'You may be offline'
        : reason.startsWith('Renderer stopped:')
          ? 'This tab crashed'
          : 'Page unavailable';
    const detail = (url + ' — ' + reason).replace(
      /[<>&"]/g,
      (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!,
    );
    const html =
      '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;"><title>' +
      title +
      '</title><h1>' +
      title +
      '</h1><p>' +
      detail +
      '</p><p>Use Reload to try this address again.</p>';
    void t.view?.webContents
      .loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      .catch(() => {});
  }
  identify(wc: WebContents) {
    if (this.win.webContents === wc) return 'shell';
    const t = this.tabs.find((t) => t.view?.webContents === wc);
    return t && t.id === this.active && wc.session === this.ui ? pageOf(wc.getURL()) : undefined;
  }
  message(text: string) {
    this.win.webContents.send('browser:focus', 'message ' + text);
  }
  focus(target: string) {
    this.win.webContents.focus();
    this.win.webContents.send('browser:focus', target);
  }
  menu(items: MenuItemConstructorOptions[]) {
    Menu.buildFromTemplate(items).popup({ window: this.win });
  }
  command(action: Action, value: unknown): unknown {
    switch (action) {
      case 'video':
        return video(this, value);
      case 'tabMetrics': {
        const metrics = new Map(app.getAppMetrics().map((m) => [m.pid, m]));
        return this.tabs.map((t) => {
          const pid = t.view?.webContents.getOSProcessId() || 0;
          const m = metrics.get(pid);
          return {
            id: t.id,
            title: t.title,
            url: t.url,
            pid,
            workingSet: m?.memory.workingSetSize ?? null,
            retained: this.retention(t),
          };
        });
      }
      case 'sleepTab': {
        const t = this.tabs.find((t) => t.id === string(value, 64));
        if (!t) throw new Error('Tab was closed.');
        const reason = this.retention(t);
        if (reason) throw new Error('Tab kept in memory: ' + reason);
        this.sleep(t);
        this.emit();
        break;
      }
      case 'deskSave':
      case 'deskOpen':
      case 'deskList':
      case 'deskRemove':
      case 'deskImport':
      case 'deskExport':
        return desks(this, action, value);
      case 'splitRatio':
        this.ratio = integer(value, 25, 75);
        this.layout();
        this.emit();
        break;
      case 'copyClean':
        clipboard.writeText(cleanLink(this.tab.url));
        this.message('Copied link to clipboard.');
        return;
      case 'container': {
        const r = record(value);
        if (!isContainer(r.name)) throw new Error('Unknown container.');
        const url = r.reopen === true && webURL(this.tab.url) ? this.tab.url : internal('newtab');
        this.create(url, { url, title: url, pinned: false, muted: false, container: r.name });
        break;
      }
      case 'sitePanel':
      case 'siteRule':
        return privacy(this, action, value);
      case 'captureArticle':
      case 'readingEntry':
      case 'readingList':
      case 'readingDelete':
      case 'readingExport':
      case 'readingUpdate':
      case 'pageImage':
      case 'pagePDF':
        return reading(this, action, value);
      case 'checkUpdates':
        return checkUpdates();
      case 'state':
        return this.state();
      case 'split': {
        if (value === null) this.split = [];
        else {
          const other = this.tabs.find((t) => t.id === string(value, 64));
          if (!other || other.id === this.active || !webURL(other.url) || !webURL(this.tab.url))
            throw new Error('Select two web pages to compare.');
          this.split = [this.active, other.id];
        }
        this.syncViews();
        this.tab.view?.webContents.focus();
        this.emit();
        break;
      }
      case 'group': {
        const data = record(value);
        const t = this.tabs.find((tab) => tab.id === string(data.id, 64));
        if (t) t.group = string(data.name, 48).trim();
        this.emit();
        break;
      }
      case 'new':
        this.create();
        this.focus('address');
        break;
      case 'find': {
        const r = record(value),
          q = string(r.q, 500);
        if (q)
          this.tab.view?.webContents.findInPage(q, {
            forward: r.forward !== false,
            findNext: r.next !== true,
          });
        break;
      }
      case 'stopFind':
        this.tab.view?.webContents.stopFindInPage('clearSelection');
        break;
      case 'print':
        this.tab.view?.webContents.print({}, (ok, reason) => {
          if (!ok && reason !== 'cancelled') this.message(reason);
        });
        break;
      case 'source':
        if (webURL(this.tab.url)) this.create('view-source:' + this.tab.url);
        break;
      case 'devtools':
        this.tab.view?.webContents.toggleDevTools();
        break;
      case 'fullscreen':
        this.win.setFullScreen(!this.win.isFullScreen());
        break;
      case 'hardReload':
        this.tab.view?.webContents.reloadIgnoringCache();
        break;
      case 'zoom': {
        const wc = this.tab.view?.webContents,
          delta = integer(value, -1, 1);
        if (wc)
          wc.setZoomLevel(
            delta === 0 ? 0 : Math.max(-5, Math.min(5, wc.getZoomLevel() + delta * 0.5)),
          );
        break;
      }
      case 'downloads':
        return this.downloads.list();
      case 'transfer':
        return this.downloads.control(value);
      case 'private':
        return void this.spawn(true);
      case 'window':
        return void this.spawn(false);
      case 'extensionList':
      case 'extensionAdd':
      case 'extensionRemove':
        return extensions(this, action, value);
      case 'filters':
      case 'refreshFilters':
      case 'setPermission':
      case 'permissions':
      case 'clearData':
        return privacy(this, action, value);
      case 'suggest':
        return this.profile.suggest(string(value, 8192));
      case 'star':
        this.profile.bookmark(this.tab.url, this.tab.title);
        this.emit();
        return;
      case 'navigate':
        this.navigate(resolveAddress(string(value), this.profile.read('engine', 'DuckDuckGo')));
        break;
      case 'home':
        this.navigate(prefs(this.profile).homepage);
        break;
      case 'switch':
        this.select(string(value, 64));
        break;
      case 'close':
        this.close(string(value ?? this.active, 64));
        break;
      case 'back':
        this.step(-1);
        break;
      case 'forward':
        this.step(1);
        break;
      case 'reload':
        if (this.tab.loading) this.tab.view?.webContents.stop();
        else this.load(this.tab, this.tab.url);
        break;
      case 'restore': {
        const old = this.closed.shift();
        if (old) this.create(old.url, old);
        break;
      }
      case 'pin':
      case 'mute':
      case 'duplicate':
      case 'tabMenu': {
        const t = this.tabs.find((t) => t.id === string(value ?? this.active, 64));
        if (!t) break;
        if (action === 'pin') {
          t.pinned = !t.pinned;
          this.sort();
        }
        if (action === 'mute') {
          t.muted = !t.muted;
          t.view?.webContents.setAudioMuted(t.muted);
        }
        if (action === 'duplicate') this.create(t.url, { ...t, pinned: false });
        if (action === 'tabMenu')
          this.menu(
            (['pin', 'mute', 'duplicate', 'close'] as const).map((a) => ({
              label:
                a === 'pin'
                  ? t.pinned
                    ? 'Unpin tab'
                    : 'Pin tab'
                  : a === 'mute'
                    ? t.muted
                      ? 'Unmute tab'
                      : 'Mute tab'
                    : a === 'close'
                      ? 'Close tab'
                      : 'Duplicate tab',
              click: () => this.command(a, t.id),
            })),
          );
        this.emit();
        break;
      }
      case 'move': {
        const data = record(value),
          from = this.tabs.findIndex((t) => t.id === string(data.from, 64)),
          to = this.tabs.findIndex((t) => t.id === string(data.to, 64));
        if (from >= 0 && to >= 0 && this.tabs[from].pinned === this.tabs[to].pinned) {
          this.tabs.splice(to, 0, this.tabs.splice(from, 1)[0]);
          this.emit();
        }
        break;
      }
      case 'layout':
        this.top = integer(value, 40, 650);
        this.layout();
        break;
      case 'minimise':
        this.win.minimize();
        break;
      case 'maximise':
        if (this.win.isMaximized()) this.win.unmaximize();
        else this.win.maximize();
        break;
      case 'quitWindow':
        this.win.close();
        break;
      case 'menu':
        this.menu([
          ...(
            [
              'reading',
              'workspaces',
              'performance',
              'history',
              'bookmarks',
              'downloads',
              'settings',
              'extensions',
              'about',
            ] as const
          ).map((page) => ({
            label: page[0].toUpperCase() + page.slice(1),
            click: () => this.create(internal(page)),
          })),
          { type: 'separator' },
          { label: 'Search and organise tabs', click: () => this.focus('tabs') },
          { label: 'Find on page', click: () => this.focus('find') },
          ...(
            [
              ['Save article for offline reading', 'captureArticle'],
              ['Export page as PDF…', 'pagePDF'],
              ['Save visible page as PNG…', 'pageImage'],
            ] as const
          ).map(([label, action]) => ({
            label,
            enabled: !!webURL(this.tab.url),
            click: () => {
              void reading(this, action, undefined).catch((e) => this.message(String(e)));
            },
          })),
          {
            label: 'Video',
            enabled: !!webURL(this.tab.url),
            submenu: [
              {
                label: 'Picture-in-picture',
                click: () => {
                  void video(this, 0).catch((e) => this.message(String(e)));
                },
              },
              ...[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => ({
                label: rate + '× playback',
                click: () => {
                  void video(this, rate).catch((e) => this.message(String(e)));
                },
              })),
            ],
          },
          { label: 'Print', click: () => this.command('print', undefined) },
          { label: 'View source', click: () => this.command('source', undefined) },
          {
            label: 'Open in container',
            submenu: containers.map((name) => ({
              label: name,
              click: () => this.command('container', { name, reopen: true }),
            })),
          },
          {
            label: 'Copy clean link',
            enabled: !!webURL(this.tab.url),
            click: () => this.command('copyClean', undefined),
          },
          { label: 'New private window', click: () => this.spawn(true) },
          { label: 'New tab', click: () => this.command('new', null) },
          { label: 'Restore closed tab', click: () => this.command('restore', null) },
        ]);
        break;
      default:
        return library(this, action, value);
    }
  }
}
