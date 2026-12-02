import { internal, pageOf, webURL, brand } from './model';
export const engines = {
  DuckDuckGo: 'https://duckduckgo.com/?q=',
  Bing: 'https://www.bing.com/search?q=',
  Brave: 'https://search.brave.com/search?q=',
  'Search (G)': 'https://www.google.com/search?q=',
};
export type Engine = keyof typeof engines;
export function resolveAddress(input: string, engine: Engine): string {
  const raw = input.trim();
  if (!raw) return internal('newtab');
  const shortcuts: Record<string, Engine> = {
    '!d': 'DuckDuckGo',
    '!b': 'Bing',
    '!br': 'Brave',
    '!g': 'Search (G)',
  };
  const shortcut = /^(![a-z]+)\s+(.+)$/i.exec(raw);
  if (shortcut && shortcuts[shortcut[1].toLowerCase()])
    return engines[shortcuts[shortcut[1].toLowerCase()]] + encodeURIComponent(shortcut[2]);
  const direct = webURL(raw);
  if (direct) return direct;
  if (raw.startsWith(brand.scheme + '://')) {
    const u = new URL(raw);
    if (!u.pathname) u.pathname = '/';
    if (pageOf(u.href)) return u.href;
    throw new Error('Unknown internal page.');
  }
  const host = raw.split(/[/?#]/, 1)[0];
  if (
    !/\s/.test(raw) &&
    /^(?:localhost|\[[a-f0-9:]+\]|(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+)(?::\d{1,5})?$/iu.test(host)
  ) {
    const url = webURL('https://' + raw);
    if (url) return url;
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(raw)) throw new Error('This address scheme is unavailable.');
  return engines[engine] + encodeURIComponent(raw);
}
