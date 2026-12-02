import type { Input, WebContents } from 'electron';
import type { Workspace } from './window';
import { internal, type Action } from '../shared/model';
export function bindKeys(w: Workspace, wc: WebContents) {
  wc.on('before-input-event', (event, input: Input) => {
    if (input.type !== 'keyDown' || input.isComposing) return;
    const key = input.key.toLowerCase();
    const mod = process.platform === 'darwin' ? input.meta : input.control;
    const name =
      (mod ? 'Mod+' : '') + (input.alt ? 'Alt+' : '') + (input.shift ? 'Shift+' : '') + key;
    const actions: Record<string, Action> = {
      'Mod+t': 'new',
      'Mod+w': 'close',
      'Mod+Shift+t': 'restore',
      'Mod+r': 'reload',
      'Mod+Shift+r': 'hardReload',
      f5: 'reload',
      f11: 'fullscreen',
      f12: 'devtools',
      'Mod+Shift+i': 'devtools',
      'Mod+p': 'print',
      'Mod+u': 'source',
      'Mod+Alt+r': 'captureArticle',
      'Mod+d': 'star',
      'Alt+arrowleft': 'back',
      'Alt+arrowright': 'forward',
      'Alt+home': 'home',
      'Mod+Shift+n': 'private',
      'Mod+n': 'window',
    };
    const commands: Record<string, () => unknown> = {
      'Mod+Shift+a': () => w.focus('tabs'),
      'Mod+Alt+p': () => w.command('video', 0),
      'Mod+l': () => w.focus('address'),
      'Mod+f': () => w.focus('find'),
      'Mod+h': () => w.create(internal('history')),
      'Mod+j': () => w.create(internal('downloads')),
      'Mod+Shift+o': () => w.create(internal('bookmarks')),
      'Mod+Shift+b': () => {
        w.profile.write('bookmarkBar', !w.profile.read('bookmarkBar', true));
        w.emit();
      },
      'Mod+tab': () => cycle(1),
      'Mod+Shift+tab': () => cycle(-1),
      'Mod+pageup': () => cycle(-1),
      'Mod+pagedown': () => cycle(1),
      'Mod+=': () => w.command('zoom', 1),
      'Mod+Shift++': () => w.command('zoom', 1),
      'Mod++': () => w.command('zoom', 1),
      'Mod+-': () => w.command('zoom', -1),
      'Mod+0': () => w.command('zoom', 0),
    };
    function cycle(delta: number) {
      const n = w.tabs.length;
      w.select(w.tabs[(w.tabs.findIndex((t) => t.id === w.active) + delta + n) % n].id);
    }
    let fn = commands[name];
    const action = actions[name];
    if (action) fn = () => w.command(action, undefined);
    if (mod && !input.alt && !input.shift && /^[1-9]$/.test(key))
      fn = () => {
        const t = w.tabs[key === '9' ? w.tabs.length - 1 : Number(key) - 1];
        if (t) w.select(t.id);
      };
    if (fn) {
      event.preventDefault();
      try {
        Promise.resolve(fn()).catch((e) => w.message(String(e)));
      } catch (e) {
        w.message(String(e));
      }
    }
  });
}
