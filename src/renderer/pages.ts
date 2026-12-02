import { workspaceList } from './desks';
import { readingDesk } from './reading';
import { brand, pages, internal, type Action, type Snapshot } from '../shared/model';
import { engines } from '../shared/navigation';
import type { Preferences } from '../shared/settings';
import { button, el, report, state } from './dom';
type Link = { id: number; url: string; title: string; folder: string; visited: number };
export const call = <T>(action: Action, value?: unknown) =>
  window.browserUI.run(action, value) as Promise<T>;
export function field(label: string, input: HTMLElement) {
  const row = el('label', '', 'field');
  row.append(el('span', label), input);
  return row;
}
export function input(label: string, value = '') {
  const i = el('input');
  i.setAttribute('aria-label', label);
  i.value = value;
  return i;
}
export function options(values: string[], selected: string, labels = values) {
  const s = el('select');
  values.forEach((v, i) => {
    const o = el('option', labels[i]);
    o.value = v;
    s.append(o);
  });
  s.value = selected;
  return s;
}
export function row(...items: HTMLElement[]) {
  const r = el('div', '', 'row');
  r.append(...items);
  return r;
}
export const range = () =>
  options(['1', '24', '168', '672', '0'], '1', [
    'Last hour',
    'Last day',
    'Last week',
    'Last four weeks',
    'All time',
  ]);
function title(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}
export async function management(root: HTMLElement, host: string) {
  const wrapper = el('div', '', 'workspace'),
    sidebar = el('aside'),
    body = el('article');
  const logo = el('div', brand.name, 'wordmark');
  sidebar.append(logo);
  pages
    .filter((p) => p !== 'newtab')
    .forEach((p) => {
      const b = button(title(p), title(p), () => call('navigate', internal(p)));
      if (host === p) b.className = 'current';
      sidebar.append(b);
    });
  wrapper.append(sidebar, body);
  root.append(wrapper);
  document.title = title(host);
  body.append(el('h1', title(host)));
  const theme = (s: Snapshot) => {
    document.documentElement.dataset.theme = s.dark ? 'dark' : 'light';
    document.documentElement.style.setProperty(
      '--accent',
      s.dark ? brand.darkAccent : brand.accent,
    );
  };
  window.browserUI.onUpdate(theme);
  theme(await state());
  if (host === 'performance') {
    const list = el('section', '', 'list');
    async function refresh() {
      const metrics = await call<
        {
          id: string;
          title: string;
          url: string;
          pid: number;
          workingSet: number | null;
          retained: string;
        }[]
      >('tabMetrics');
      list.replaceChildren(
        ...metrics.map((m) => {
          const info = el('div', '', 'details');
          info.append(el('strong', m.title), el('small', m.url));
          const memory = m.workingSet === null ? '—' : Math.round(m.workingSet / 1024) + ' MiB';
          const item = row(
            info,
            el('span', m.pid ? 'PID ' + m.pid + ' · ' + memory : 'No renderer'),
          );
          if (m.retained) item.append(el('small', m.retained));
          else
            item.append(
              button('Sleep tab', 'Sleep ' + m.title, async () => {
                await call('sleepTab', m.id);
                await refresh();
              }),
            );
          return item;
        }),
      );
    }
    body.append(
      el(
        'p',
        'Memory is the working set of the renderer process. Tabs with the same process ID share that measurement. Sleeping a tab releases its live page and keeps its address.',
      ),
      button('Refresh', 'Refresh tab metrics', refresh),
      list,
    );
    await refresh();
    return;
  }
  if (host === 'workspaces') {
    await workspaceList(body, (await state()).private);
    return;
  }
  if (host === 'reading') {
    await readingDesk(body, (await state()).private);
    return;
  }
  if (host === 'history' || host === 'bookmarks') {
    await records(body, host);
    return;
  }
  if (host === 'downloads') {
    await transfers(body);
    return;
  }
  if (host === 'settings') {
    await settings(body);
    await privacySettings(body);
    return;
  }
  if (host === 'extensions') {
    const list = el('div', '', 'list');
    const refresh = async () => {
      const rows =
        await call<{ id: string; name: string; version: string; path: string; error?: string }[]>(
          'extensionList',
        );
      list.replaceChildren(
        ...rows.map((x) =>
          row(
            el('strong', x.name + ' ' + x.version),
            el('small', x.error || x.path),
            button('Remove', 'Remove extension', async () => {
              await call('extensionRemove', x.id);
              await refresh();
            }),
          ),
        ),
      );
      if (!rows.length) list.append(el('p', 'No unpacked extensions loaded.'));
    };
    if (!(await state()).private)
      body.append(
        button('Load unpacked…', 'Load unpacked extension', async () => {
          await call('extensionAdd');
          await refresh();
        }),
      );
    else body.append(el('p', 'Extensions are disabled in private windows.'));
    body.append(list);
    await refresh();
    return;
  }
  if (host === 'about') {
    const status = el('p');
    body.append(
      button('Check for updates', 'Check for updates', async () => {
        status.textContent = await call<string>('checkUpdates');
      }),
      status,
    );
    const a = await call<{ version: string; engine: string; runtime: string }>('about');
    body.append(
      el('h2', brand.name + ' ' + a.version),
      el('p', 'Chromium ' + a.engine + ' · Electron ' + a.runtime),
      el('p', 'Released under the MIT License.'),
    );
    return;
  }
}
async function records(body: HTMLElement, host: 'history' | 'bookmarks') {
  const bookmarks = host === 'bookmarks',
    q = input('Search ' + host);
  q.placeholder = 'Search ' + host;
  const tools = row(q),
    list = el('div', '', 'list'),
    pager = row(),
    editor = el('div');
  let offset = 0,
    serial = 0,
    folders: string[] = [];
  const load = async () => {
    const mine = ++serial;
    const data = await call<Link[] | { rows: Link[]; folders: string[] }>(host, {
      q: q.value,
      offset,
    });
    if (mine !== serial) return;
    const rows = Array.isArray(data) ? data : data.rows;
    if (!Array.isArray(data)) folders = data.folders;
    list.replaceChildren(
      ...rows.map((b) => {
        const details = el('div', '', 'details');
        details.append(
          button(b.title || b.url, b.url, () => call('navigate', b.url)),
          el(
            'small',
            bookmarks
              ? (b.folder ? b.folder + ' · ' : '') + b.url
              : new Date(b.visited).toLocaleString() + ' · ' + b.url,
          ),
        );
        const r = row(details);
        if (bookmarks) r.append(button('Edit', 'Edit bookmark', () => edit(b)));
        r.append(
          button('Remove', 'Remove entry', async () => {
            await call(bookmarks ? 'removeLink' : 'removeVisit', b.id);
            await load();
          }),
        );
        return r;
      }),
    );
    if (!rows.length)
      list.append(
        el(
          'p',
          q.value
            ? 'No matching entries.'
            : bookmarks
              ? 'Your saved pages appear here.'
              : 'Your browsing history appears here.',
        ),
      );
    pager.replaceChildren();
    if (offset > 0)
      pager.append(
        button('Previous', 'Previous page', () => {
          offset -= 100;
          return load();
        }),
      );
    if (rows.length === 100)
      pager.append(
        button('Next', 'Next page', () => {
          offset += 100;
          return load();
        }),
      );
  };
  function edit(b?: Link) {
    const name = input('Title', b?.title),
      url = input('URL', b?.url),
      folder = input('Folder', b?.folder);
    const choices = el('datalist');
    choices.id = 'folders';
    folders.forEach((f) => {
      const o = el('option');
      o.value = f;
      choices.append(o);
    });
    folder.setAttribute('list', choices.id);
    editor.replaceChildren(
      el('h2', b ? 'Edit bookmark' : 'Add bookmark'),
      field('Title', name),
      field('Address', url),
      field('Folder', folder),
      choices,
      row(
        button('Save', 'Save bookmark', async () => {
          await call('saveLink', {
            id: b?.id,
            title: name.value,
            url: url.value,
            folder: folder.value,
          });
          editor.replaceChildren();
          await load();
        }),
        button('Cancel', 'Cancel', () => editor.replaceChildren()),
      ),
    );
    name.focus();
  }
  q.oninput = () => {
    offset = 0;
    void load().catch(report);
  };
  if (bookmarks) {
    tools.append(
      button('Add', 'Add bookmark', () => edit()),
      button('New folder', 'New folder', () => {
        const f = input('Folder name');
        editor.replaceChildren(
          field('Folder name', f),
          button('Create', 'Create folder', async () => {
            await call('createFolder', f.value);
            editor.replaceChildren();
            await load();
          }),
        );
        f.focus();
      }),
      button('Import', 'Import HTML', async () => {
        await call('importLinks');
        await load();
      }),
      button('Export', 'Export HTML', () => call('exportLinks')),
    );
  } else {
    const hours = range();
    tools.append(
      hours,
      button('Clear history', 'Clear history', () => {
        editor.replaceChildren(
          el('p', 'Delete visits in the selected range?'),
          row(
            button('Delete visits', 'Confirm clear history', async () => {
              await call('clearHistory', Number(hours.value));
              editor.replaceChildren();
              offset = 0;
              await load();
            }),
            button('Cancel', 'Cancel', () => editor.replaceChildren()),
          ),
        );
      }),
    );
  }
  body.append(tools, editor, list, pager);
  await load();
}
async function transfers(body: HTMLElement) {
  const list = el('div', '', 'list');
  body.append(list);
  const load = async () => {
    const entries = await call<
      {
        id: string;
        name: string;
        path: string;
        received: number;
        total: number;
        status: string;
      }[]
    >('downloads');
    list.replaceChildren(
      ...entries.map((d) => {
        const info = el('div', '', 'details');
        info.append(
          el('strong', d.name),
          el(
            'small',
            d.status +
              ' · ' +
              (d.received / 1048576).toFixed(1) +
              ' MiB' +
              (d.total > 0 ? ' of ' + (d.total / 1048576).toFixed(1) + ' MiB' : ''),
          ),
        );
        const progress = el('progress');
        if (d.total > 0) {
          progress.max = d.total;
          progress.value = d.received;
        }
        info.append(progress);
        const r = row(info);
        const ctl = (op: string) =>
          button(title(op), title(op) + ' download', async () => {
            await call('transfer', { id: d.id, op });
            await load();
          });
        if (d.status === 'progressing') r.append(ctl('pause'), ctl('cancel'));
        if (d.status === 'paused') r.append(ctl('resume'), ctl('cancel'));
        if (d.path) r.append(ctl('folder'));
        return r;
      }),
    );
    if (!entries.length) list.append(el('p', 'Your downloads appear here.'));
  };
  await load();
  const timer = setInterval(() => {
    if (!document.hidden) void load().catch(() => {});
  }, 1000);
  window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
}
async function settings(body: HTMLElement) {
  const p = await call<Preferences>('preferences');
  const set = (key: keyof Preferences, value: unknown) => call('savePref', { key, value });
  function choice(label: string, key: keyof Preferences, values: string[]) {
    const s = options(values, String(p[key]));
    s.onchange = () => void set(key, s.value).catch(report);
    body.append(field(label, s));
  }
  function toggle(label: string, key: keyof Preferences) {
    const c = el('input');
    c.type = 'checkbox';
    c.checked = Boolean(p[key]);
    c.onchange = () => void set(key, c.checked).catch(report);
    body.append(field(label, c));
  }
  choice('Search engine', 'engine', Object.keys(engines));
  choice('Appearance', 'theme', ['system', 'light', 'dark']);
  choice('On startup', 'startup', ['restore', 'newtab', 'home']);
  const home = input('Homepage', p.homepage);
  body.append(
    field(
      'Homepage',
      row(
        home,
        button('Save', 'Save homepage', () => set('homepage', home.value)),
      ),
    ),
  );
  const location = el('span', p.downloadPath);
  body.append(
    field(
      'Download folder',
      row(
        location,
        button('Choose…', 'Choose download folder', async () => {
          await call('chooseDownloads');
          location.textContent = (await call<Preferences>('preferences')).downloadPath;
        }),
      ),
    ),
  );
  toggle('Vertical tabs on wide windows', 'verticalTabs');
  toggle('Show bookmarks bar', 'bookmarkBar');
  toggle('Block ads and trackers', 'blocker');
  toggle('Send Global Privacy Control header', 'gpc');
  toggle('HTTPS-only browsing', 'httpsOnly');
  const minutes = input('Idle time', String(p.idleMinutes));
  minutes.type = 'number';
  minutes.min = '0';
  minutes.max = '1440';
  body.append(
    field(
      'Discard idle tabs after minutes (0 disables)',
      row(
        minutes,
        button('Save', 'Save discard time', () => set('idleMinutes', Number(minutes.value))),
      ),
    ),
  );
}
async function privacySettings(body: HTMLElement) {
  const section = el('section'),
    status = el('span', await call<string>('filters'));
  body.append(section);
  section.append(
    field(
      'Network filters',
      row(
        status,
        button('Update lists', 'Download extended filters', async () => {
          await call('refreshFilters');
          status.textContent = await call<string>('filters');
        }),
      ),
    ),
  );
  section.append(el('h2', 'Site permissions'));
  const origin = input('Website origin');
  origin.placeholder = 'https://example.org';
  const kind = options(['camera', 'microphone', 'location', 'notifications'], 'camera'),
    decision = options(['ask', 'allow', 'block'], 'ask'),
    list = el('div');
  const refresh = async () => {
    const rows = await call<{ origin: string; kind: string; decision: string }[]>('permissions');
    list.replaceChildren(
      ...rows.map((p) =>
        row(
          el('span', p.origin + ' · ' + p.kind + ' · ' + p.decision),
          button('Reset', 'Reset permission', async () => {
            await call('setPermission', { ...p, decision: 'ask' });
            await refresh();
          }),
        ),
      ),
    );
  };
  section.append(
    row(
      origin,
      kind,
      decision,
      button('Save', 'Save permission', async () => {
        await call('setPermission', {
          origin: origin.value,
          kind: kind.value,
          decision: decision.value,
        });
        await refresh();
      }),
    ),
    list,
  );
  await refresh();
  const dlg = el('dialog'),
    hours = range(),
    checks: Record<string, HTMLInputElement> = {};
  dlg.append(el('h2', 'Clear browsing data'), field('History and download records', hours));
  for (const [key, label] of Object.entries({
    history: 'Browsing history',
    downloads: 'Finished download records',
    siteData: 'Cookies and site storage (all time)',
    cache: 'Cached files (all time)',
    permissions: 'Site permissions (all time)',
    rules: 'Site blocking exceptions (all time)',
    reading: 'Saved articles and notes (all time)',
  })) {
    const c = el('input');
    c.type = 'checkbox';
    c.checked = key === 'history';
    checks[key] = c;
    dlg.append(field(label, c));
  }
  dlg.append(
    row(
      button('Cancel', 'Cancel', () => dlg.close()),
      button('Clear selected data', 'Confirm clear data', async () => {
        await call('clearData', {
          hours: Number(hours.value),
          ...Object.fromEntries(Object.entries(checks).map(([k, c]) => [k, c.checked])),
        });
        dlg.close();
        await refresh();
      }),
    ),
  );
  body.append(
    el('h2', 'Browsing data'),
    button('Clear browsing data…', 'Clear browsing data', () => dlg.showModal()),
    dlg,
  );
}
