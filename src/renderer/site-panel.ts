import { button, el, report } from './dom';
import { webURL, type Snapshot } from '../shared/model';
interface Policy {
  site: string;
  mode: string;
  blocked: number;
  global: boolean;
}
export function sitePanel() {
  const panel = el('section', '', 'site-panel');
  panel.hidden = true;
  let generation = 0,
    last = '';
  const close = () => {
    generation++;
    panel.hidden = true;
  };
  const toggle = button('◇', 'Site protections', async () => {
    if (!panel.hidden) {
      close();
      return;
    }
    const ticket = ++generation;
    const rules = (await window.browserUI.run('sitePanel')) as Policy;
    if (ticket !== generation) return;
    const mode = el('select');
    mode.setAttribute('aria-label', 'Blocking for this site');
    for (const [v, label] of [
      ['default', 'Browser default (' + (rules.global ? 'on' : 'off') + ')'],
      ['on', 'Always block'],
      ['off', 'Allow on this site'],
    ]) {
      const opt = el('option', label);
      opt.value = v;
      mode.append(opt);
    }
    mode.value = rules.mode;
    mode.onchange = () =>
      void window.browserUI.run('siteRule', { origin: rules.site, mode: mode.value }).catch(report);
    panel.replaceChildren(
      el('strong', rules.site),
      el('span', rules.blocked + ' requests blocked on this page'),
      mode,
      button('Copy clean link', 'Copy clean link', () => window.browserUI.run('copyClean')),
      button('Close', 'Close site protections', close),
    );
    panel.hidden = false;
  });
  return {
    panel,
    toggle,
    update(s: Snapshot) {
      const t = s.tabs.find((tab) => tab.id === s.active);
      const key = t?.id + ' ' + t?.url;
      if (key !== last) close();
      last = key;
      toggle.disabled = !t || !webURL(t.url);
    },
  };
}
