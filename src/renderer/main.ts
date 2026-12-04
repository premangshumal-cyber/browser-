import { sitePanel } from './site-panel';
import { tabSearch } from './tab-search';
import { management } from './pages';
import { brand, internal, type Snapshot } from '../shared/model';
import { el, run, button, state, report } from './dom';
import './style.css';
import { newTab } from './home';
import { icon, mark, type IconName } from './icons';
import './chrome.css';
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
  document.body.classList.add('browser-shell');
  const control = (glyph: IconName, label: string, click: () => unknown) => {
    const b = button('', label, click);
    b.append(icon(glyph));
    return b;
  };
  const mode = el('strong', '', 'mode');
  const switcher = tabSearch();
  const switchButton = control('workspace', 'Search and organise tabs', () =>
    switcher.panel.hidden ? switcher.open() : (switcher.panel.hidden = true),
  );
  switchButton.id = 'tab-search-button';
  strip.append(
    mode,
    tabs,
    control('plus', 'New tab', () => run('new')),
    el('span', '', 'drag'),
    control('minimise', 'Minimise', () => run('minimise')),
    control('maximise', 'Maximise or restore', () => run('maximise')),
    control('close', 'Close window', () => run('quitWindow')),
  );
  const address = el('input');
  address.id = 'address';
  address.setAttribute('aria-label', 'Address');
  address.placeholder = 'Search or enter a URL';
  address.spellcheck = false;
  address.autocomplete = 'off';
  const form = el('form', '', 'address');
  form.onsubmit = (e) => {
    e.preventDefault();
    void run('navigate', address.value);
    address.blur();
  };
  const back = control('back', 'Back', () => run('back')),
    forward = control('forward', 'Forward', () => run('forward')),
    reload = control('reload', 'Reload or stop', () => run('reload'));
  const protections = sitePanel();
  const star = control('star', 'Bookmark page', () => run('star'));
  protections.toggle.replaceChildren(icon('shield'));
  const home = control('home', 'Home', () => run('home'));
  form.append(protections.toggle, address, star);
  const bar = el('nav', '', 'bookbar');
  toolbar.append(
    back,
    forward,
    reload,
    home,
    form,
    switchButton,
    control('menu', 'Browser menu', () => run('menu')),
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
    star.setAttribute('aria-pressed', String(s.starred));
    home.hidden = current.url === internal('newtab') && s.homeIsNewTab;
    bar.replaceChildren(...s.bar.map((b) => button(b.title, b.url, () => run('navigate', b.url))));
    mode.textContent = s.private ? 'Private' : '';
    back.disabled = !s.back;
    forward.disabled = !s.forward;
    reload.replaceChildren(icon(current.loading ? 'close' : 'reload'));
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
        if (t.url === internal('newtab')) select.prepend(mark());
        else if (t.icon) {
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
if (host === 'shell') shell();
else if (host === 'newtab') newTab(root, applyTheme);
else void management(root, host).catch(report);
