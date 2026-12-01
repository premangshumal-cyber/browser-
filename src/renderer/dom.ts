import type { Action, Snapshot } from '../shared/model';
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
export function report(error: unknown) {
  const old = document.querySelector('#notice');
  old?.remove();
  const notice = el(
    'div',
    String(error).replace(/^Error: Error invoking remote method '[^']+': Error: /, ''),
    'notice',
  );
  notice.id = 'notice';
  notice.setAttribute('role', 'alert');
  document.body.append(notice);
  setTimeout(() => notice.remove(), 4500);
}
export async function run(action: Action, value?: unknown) {
  try {
    return await window.browserUI.run(action, value);
  } catch (e) {
    report(e);
    return undefined;
  }
}
export function button(text: string, label: string, click: () => unknown, cls = '') {
  const b = el('button', text, cls);
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.onclick = () => {
    Promise.resolve(click()).catch(report);
  };
  return b;
}
export const state = () => window.browserUI.run('state') as Promise<Snapshot>;
