import { sitePanel } from './site-panel';
import { tabSearch } from './tab-search';
import { management } from './pages';
import { brand, internal, type Snapshot } from '../shared/model';
import { el, run, button, state, report } from './dom';
import './style.css';
const root = document.querySelector('main')!;
const host = location.hostname;
const applyTheme = (s: Snapshot) => {
  document.documentElement.dataset.theme = s.dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--accent', s.dark ? brand.darkAccent : brand.accent);
};
function shell() {
  const header = el('header'),
    strip = el('div', '', 'strip'),
    tabs = el('div', '', 'tabs'),
    toolbar = el('div', '', 'toolbar');
  const mark = el('span', brand.mark, 'mark');
  mark.title = brand.name;
  const mode = el('strong', '', 'mode');
  const switcher = tabSearch();
  const switchButton = button('⌄', 'Search and organise tabs', () =>
    switcher.panel.hidden ? switcher.open() : (switcher.panel.hidden = true),
  );
  switchButton.id = 'tab-search-button';
  strip.append(
    mark,
    mode,
    tabs,
    button('+', 'New tab', () => run('new')),
    switchButton,
    el('span', '', 'drag'),
    button('−', 'Minimise', () => run('minimise')),
    button('□', 'Maximise or restore', () => run('maximise')),
    button('×', 'Close window', () => run('quitWindow')),
  );
  const address = el('input');
  address.id = 'address';
  address.setAttribute('aria-label', 'Address');
  address.placeholder = 'Search or enter address';
  address.spellcheck = false;
  address.autocomplete = 'off';
  const form = el('form', '', 'address');
  form.append(el('span', '⌕'), address);
  form.onsubmit = (e) => {
    e.preventDefault();
    void run('navigate', address.value);
    address.blur();
  };
  const back = button('←', 'Back', () => run('back')),
    forward = button('→', 'Forward', () => run('forward')),
    reload = button('↻', 'Reload or stop', () => run('reload'));
  const protections = sitePanel();
  const star = button('☆', 'Bookmark page', () => run('star'));
  const bar = el('nav', '', 'bookbar');
  toolbar.append(
    back,
    forward,
    reload,
    button('⌂', 'Home', () => run('home')),
    form,
    protections.toggle,
    star,
    button('☰', 'Browser menu', () => run('menu')),
  );
  const find = el('div', '', 'findbox'),
    query = el('input'),
    matches = el('span');
  query.placeholder = 'Find on page';
  query.setAttribute('aria-label', 'Find on page');
  find.hidden = true;
  const search = (next = false, forward = true) => run('find', { q: query.value, next, forward });
  const dismiss = () => {
    find.hidden = true;
    void run('stopFind');
  };
  query.oninput = () => {
    if (query.value) void search();
    else {
      matches.textContent = '';
      void run('stopFind');
    }
  };
  query.onkeydown = (e) => {
    if (e.key === 'Escape') dismiss();
    if (e.key === 'Enter') void search(true, !e.shiftKey);
  };
  find.append(
    query,
    matches,
    button('↑', 'Previous match', () => search(true, false)),
    button('↓', 'Next match', () => search(true)),
    button('×', 'Close find', dismiss),
  );
  const suggestions = el('div', '', 'suggestions');
  let serial = 0;
  const hide = () => {
    serial++;
    suggestions.replaceChildren();
  };
  address.oninput = async () => {
    const mine = ++serial;
    const q = address.value.trim();
    if (!q) {
      hide();
      return;
    }
    const rows = (await run('suggest', q)) as { title: string; url: string }[] | undefined;
    if (mine !== serial || !rows) return;
    suggestions.replaceChildren(
      ...rows.map((row) =>
        button(row.title + ' · ' + row.url, row.url, () => {
          hide();
          void run('navigate', row.url);
        }),
      ),
    );
  };
  form.addEventListener('submit', hide);
  address.onkeydown = (e) => {
    if (e.key === 'Escape') hide();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      suggestions.querySelector('button')?.focus();
    }
  };
  header.addEventListener('focusout', () =>
    setTimeout(() => {
      if (!form.contains(document.activeElement) && !suggestions.contains(document.activeElement))
        hide();
    }, 0),
  );
  header.append(strip, toolbar, bar, suggestions, find, switcher.panel, protections.panel);
  root.append(header);
  new ResizeObserver(
    () => void run('layout', Math.ceil(header.getBoundingClientRect().height)),
  ).observe(header);
  let last = '',
    lastUrl = '';
  let dragId = '';
  function render(s: Snapshot) {
    switcher.update(s);
    protections.update(s);
    document.documentElement.dataset.vertical = String(s.verticalTabs);
    applyTheme(s);
    const current = s.tabs.find((t) => t.id === s.active)!;
    if (last !== s.active || lastUrl !== current.url) {
      address.value = current.url === internal('newtab') ? '' : current.url;
      last = s.active;
      lastUrl = current.url;
    }
    star.textContent = s.starred ? '★' : '☆';
    bar.replaceChildren(...s.bar.map((b) => button(b.title, b.url, () => run('navigate', b.url))));
    mark.title = s.private ? 'Private window' : brand.name;
    mark.textContent = brand.mark;
    mode.textContent = s.private ? 'Private' : '';
    back.disabled = !s.back;
    forward.disabled = !s.forward;
    reload.textContent = current.loading ? '×' : '↻';
    tabs.replaceChildren(
      ...s.tabs.map((t) => {
        const tab = el('div', '', 'tab' + (t.id === s.active ? ' selected' : ''));
        tab.draggable = true;
        tab.dataset.id = t.id;
        const select = button(
          (t.container === 'Default' ? '' : t.container + ' · ') +
            (t.group ? t.group + ' · ' : '') +
            (s.split.includes(t.id) ? '◧ ' : '') +
            (t.pinned ? '◆ ' : '') +
            (t.loading ? '◌ ' : '') +
            (t.muted ? '♩ ' : '') +
            (t.title || 'New tab'),
          t.title || 'New tab',
          () => run('switch', t.id),
          'tab-title',
        );
        if (t.icon) {
          const img = el('img');
          img.src = t.icon;
          img.width = img.height = 16;
          img.alt = '';
          select.prepend(img);
        }
        tab.append(
          select,
          button('×', 'Close tab', () => run('close', t.id), 'tab-close'),
        );
        tab.oncontextmenu = (e) => {
          e.preventDefault();
          void run('tabMenu', t.id);
        };
        tab.ondragstart = (e) => {
          dragId = t.id;
          e.dataTransfer?.setData('text/plain', t.id);
        };
        tab.ondragover = (e) => e.preventDefault();
        tab.ondrop = (e) => {
          e.preventDefault();
          void run('move', { from: dragId, to: t.id });
        };
        return tab;
      }),
    );
  }
  window.browserUI.onUpdate(render);
  void state().then(render).catch(report);
  window.browserUI.onFocus((target) => {
    if (target === 'tabs') switcher.open();
    if (target === 'find') {
      find.hidden = false;
      query.focus();
      query.select();
    }
    if (target.startsWith('matches ')) matches.textContent = target.slice(8);
    if (target.startsWith('message ')) report(target.slice(8));
    if (target === 'address') {
      address.focus();
      address.select();
    }
  });
}
function page() {
  const wrap = el('section', '', 'landing');
  wrap.append(el('div', brand.mark, 'logo'), el('h1', brand.name));
  const form = el('form', '', 'searchbox'),
    input = el('input');
  input.placeholder = 'Search or enter address';
  input.setAttribute('aria-label', 'Search the web');
  form.append(
    input,
    button('→', 'Go', () => run('navigate', input.value)),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    void run('navigate', input.value);
  };
  const nav = el('nav', '', 'newtab-links');
  nav.setAttribute('aria-label', 'Browser pages');
  for (const p of ['reading', 'workspaces', 'bookmarks', 'history', 'downloads'] as const) {
    const label = p[0].toUpperCase() + p.slice(1);
    nav.append(button(label, label, () => run('navigate', internal(p))));
  }
  wrap.append(form, nav);
  root.append(wrap);
  document.title = 'New tab';
  const theme = applyTheme;
  window.browserUI.onUpdate(theme);
  void state().then(theme).catch(report);
}
if (host === 'shell') shell();
else if (host === 'newtab') page();
else void management(root, host).catch(report);
