import { brand, type Snapshot } from '../shared/model';
import { sites, type Shortcut } from '../shared/shortcuts';
import { button, el, report, run, state } from './dom';
import { icon, mark, type IconName } from './icons';
import './home.css';

function shortcutEditor(parent: HTMLElement) {
  const dialog = el('dialog', '', 'shortcut-editor'),
    heading = el('h2'),
    form = el('form');
  heading.id = 'shortcut-heading';
  dialog.setAttribute('aria-labelledby', heading.id);
  const title = el('input'),
    url = el('input');
  title.required = url.required = true;
  title.maxLength = 48;
  url.maxLength = 2048;
  url.inputMode = 'url';
  url.autocomplete = 'off';
  const nameLabel = el('label', 'Name'),
    urlLabel = el('label', 'Website address');
  nameLabel.append(title);
  urlLabel.append(url);
  const error = el('div', '', 'shortcut-error');
  error.setAttribute('role', 'alert');
  const actions = el('div', '', 'shortcut-actions');
  const save = el('button', 'Save');
  save.type = 'submit';
  let original: Shortcut | undefined;
  const remove = button('Remove', 'Remove shortcut', () => submit(true));
  const cancel = button('Cancel', 'Cancel', () => dialog.close());
  actions.append(remove, cancel, save);
  async function submit(deleting: boolean) {
    if (save.disabled) return;
    save.disabled = remove.disabled = true;
    try {
      const address = url.value.trim();
      const resolved = /^[a-z][\w+.-]*:/i.test(address) ? address : 'https://' + address;
      if (deleting) await window.browserUI.run('removeShortcut', { original: original?.url });
      else
        await window.browserUI.run('saveShortcut', {
          title: title.value,
          url: resolved,
          original: original?.url,
        });
      dialog.close();
    } catch (e) {
      error.textContent = String(e).replace(
        /^.*?Error invoking remote method '[^']+': (?:Error: )?/,
        '',
      );
    } finally {
      save.disabled = remove.disabled = false;
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    void submit(false);
  };
  form.append(nameLabel, urlLabel, error, actions);
  dialog.append(heading, form);
  parent.append(dialog);
  return (item?: Shortcut) => {
    original = item;
    heading.textContent = item ? 'Edit shortcut' : 'Add shortcut';
    title.value = item?.title ?? '';
    url.value = item?.url ?? '';
    error.textContent = '';
    remove.hidden = !item;
    dialog.showModal();
    title.focus();
  };
}

export function newTab(root: HTMLElement, applyTheme: (s: Snapshot) => void) {
  document.body.classList.add('home-body');
  document.title = 'New Tab';
  const scene = el('section', '', 'home-scene'),
    hero = el('div', '', 'home-hero');
  const identity = el('div', '', 'home-brand');
  identity.append(mark(), el('h1', brand.name));
  hero.append(identity, el('p', 'A faster, safer, and more private web', 'home-tagline'));
  const form = el('form', '', 'home-search'),
    input = el('input');
  form.setAttribute('role', 'search');
  input.placeholder = 'Search the web or type a URL';
  input.setAttribute('aria-label', 'Search the web');
  input.autocomplete = 'off';
  input.spellcheck = false;
  const go = el('button');
  go.type = 'submit';
  go.setAttribute('aria-label', 'Go');
  go.append(icon('search'));
  form.append(go, input);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim()) void run('navigate', input.value);
    else input.focus();
  };
  const shortcuts = el('nav', '', 'home-shortcuts');
  shortcuts.setAttribute('aria-label', 'Shortcuts');
  const edit = shortcutEditor(root);
  function tile(title: string, content: Node, click: () => unknown) {
    const b = button('', title, click, 'home-site'),
      graphic = el('span', '', 'site-art');
    graphic.append(content);
    b.append(graphic, el('span', title, 'site-name'));
    return b;
  }
  function draw(items: Shortcut[]) {
    const builtIns = sites.map((site) => {
      const art = el('span', '', 'site-icon ' + site.icon);
      return tile(site.title, art, () => run('navigate', site.url));
    });
    const custom = items.map((item) => {
      const group = el('div', '', 'custom-site');
      const editButton = button('', 'Edit ' + item.title, () => edit(item), 'edit-site');
      editButton.append(icon('edit'));
      group.append(
        tile(item.title, el('span', Array.from(item.title)[0]?.toUpperCase(), 'site-initial'), () =>
          run('navigate', item.url),
        ),
        editButton,
      );
      return group;
    });
    shortcuts.replaceChildren(
      ...builtIns,
      ...custom,
      tile('Add shortcut', icon('plus'), () => edit()),
    );
  }
  draw([]);
  hero.append(form, shortcuts);
  const footer = el('footer', '', 'home-features');
  const features: [IconName, string, string][] = [
    ['fast', 'Fast', 'Browse the web at high speed'],
    ['shield', 'Private', 'Your data, your control'],
    ['leaf', 'Lightweight', 'Powerful, yet easy on your device'],
  ];
  for (const [symbol, name, detail] of features) {
    const part = el('div'),
      head = el('h2', name);
    head.prepend(icon(symbol));
    part.append(head, el('p', detail));
    footer.append(part);
  }
  scene.append(hero, footer);
  root.append(scene);
  let key = '[]',
    updated = false;
  const render = (s: Snapshot) => {
    applyTheme(s);
    const next = JSON.stringify(s.shortcuts);
    if (next !== key) {
      key = next;
      draw(s.shortcuts);
    }
  };
  window.browserUI.onUpdate((s) => {
    updated = true;
    render(s);
  });
  void state()
    .then((s) => {
      if (!updated) render(s);
    })
    .catch(report);
}
