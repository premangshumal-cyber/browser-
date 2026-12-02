import { containers } from '../shared/site';
import { button, el, run } from './dom';
import { internal, pages, webURL, type Snapshot } from '../shared/model';

export function tabSearch() {
  const panel = el('section', '', 'tab-search');
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Tab search');
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Find a tab, group or browser page';
  search.setAttribute('aria-label', 'Find tabs');
  const group = el('input');
  group.maxLength = 48;
  group.placeholder = 'Group name';
  group.setAttribute('aria-label', 'Group for active tab');
  const groups = el('datalist');
  groups.id = 'tab-groups';
  group.setAttribute('list', groups.id);
  const list = el('div', '', 'tab-results');
  const tools = el('div', '', 'row');
  let snapshot: Snapshot | undefined;
  const close = () => {
    panel.hidden = true;
  };
  const submitGroup = () => snapshot && run('group', { id: snapshot.active, name: group.value });
  group.onkeydown = (e) => {
    if (e.key === 'Enter') void submitGroup();
  };
  const jar = el('select');
  jar.setAttribute('aria-label', 'New tab container');
  for (const name of containers) jar.append(el('option', name));
  tools.append(
    search,
    group,
    groups,
    button('Set group', 'Set group', submitGroup),
    jar,
    button('Open container', 'Open new container tab', () => {
      close();
      return run('container', { name: jar.value });
    }),
    button('Close', 'Close tab search', close),
  );
  const saveRow = el('div', '', 'row desk-save'),
    name = el('input'),
    status = el('small');
  name.maxLength = 80;
  name.placeholder = 'Workspace name';
  name.setAttribute('aria-label', 'Workspace name');
  status.setAttribute('role', 'status');
  const save = async () => {
    await window.browserUI.run('deskSave', name.value);
    status.textContent = 'Workspace saved';
    name.value = '';
  };
  saveRow.append(name, button('Save workspace', 'Save workspace', save), status);
  const sizes = el('div', '', 'row');
  for (const [ratio, label] of [
    [33, 'Narrow left'],
    [50, 'Equal panes'],
    [67, 'Wide left'],
  ] as const)
    sizes.append(button(label, label, () => run('splitRatio', ratio)));
  panel.append(tools, saveRow, sizes, list);
  function render() {
    if (panel.hidden || !snapshot) return;
    const s = snapshot;
    saveRow.hidden = s.private;
    sizes.hidden = !s.split.length;
    const current = s.tabs.find((t) => t.id === s.active);
    if (document.activeElement !== group) group.value = current?.group || '';
    groups.replaceChildren(
      ...Array.from(new Set(s.tabs.map((t) => t.group).filter(Boolean)))
        .sort()
        .map((name) => {
          const option = el('option');
          option.value = name;
          return option;
        }),
    );
    const query = search.value.trim().toLowerCase();
    const items: HTMLElement[] = s.tabs
      .filter((t) =>
        [t.title, t.url, t.group, t.container].some((v) => v.toLowerCase().includes(query)),
      )
      .map((t) => {
        const item = el('div', '', 'row');
        item.append(
          button((t.group ? t.group + ' · ' : '') + t.title, 'Switch to ' + t.title, () => {
            close();
            return run('switch', t.id);
          }),
          el('small', t.url),
        );
        if (current && webURL(current.url) && t.id !== s.active && webURL(t.url))
          item.append(
            button('Compare', 'Compare with ' + t.title, () => {
              close();
              return run('split', t.id);
            }),
          );
        return item;
      });
    if (s.split.length)
      items.unshift(
        button('End split view', 'End split view', () => {
          close();
          return run('split', null);
        }),
      );
    for (const p of pages.filter((p) => p.includes(query)))
      items.push(
        button('Open ' + p, 'Open ' + p, () => {
          close();
          return run('navigate', internal(p));
        }),
      );
    list.replaceChildren(...items);
    if (!items.length) list.append(el('p', 'No matches.'));
  }
  search.oninput = render;
  panel.onkeydown = (e) => {
    if (e.key === 'Escape') {
      close();
      document.getElementById('tab-search-button')?.focus();
    }
    if (e.key === 'Enter' && e.target === search) list.querySelector('button')?.click();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const buttons = Array.from(list.querySelectorAll('button'));
      if (buttons.length) {
        e.preventDefault();
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[
          (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
        ].focus();
      }
    }
  };
  return {
    panel,
    update(s: Snapshot) {
      snapshot = s;
      render();
    },
    open() {
      panel.hidden = false;
      search.value = '';
      status.textContent = '';
      render();
      search.focus();
    },
  };
}
