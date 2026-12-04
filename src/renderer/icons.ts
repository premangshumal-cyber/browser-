import { brand } from '../shared/model';
import { el } from './dom';
const paths = {
  back: 'M20 12H4m8-8-8 8 8 8',
  forward: 'M4 12h16m-8-8 8 8-8 8',
  reload: 'M20.4 9A8.5 8.5 0 1 0 21 14m-.4-11v6h-6',
  home: 'm3 11 9-8 9 8M6 9v12h4v-7h4v7h4V9',
  shield: 'm12 2 8.5 3.5v6c0 4.8-3.8 8.7-8.5 10.5-4.7-1.8-8.5-5.7-8.5-10.5v-6Zm-3 10 2 2 4-5',
  star: 'm12 2 3.1 6.6 7.2 1-5.2 5.2 1.2 7.2-6.3-3.5L5.7 22l1.2-7.2L1.7 9.6l7.2-1Z',
  plus: 'M12 3v18M3 12h18',
  close: 'm5 5 14 14M19 5 5 19',
  minimise: 'M4 12h16',
  maximise: 'M5 5h14v14H5z',
  menu: 'M12 4h.01M12 12h.01M12 20h.01',
  workspace:
    'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3.8 20c0-4.1 3.5-6.9 8.2-6.9s8.2 2.8 8.2 6.9c-2.5 1.7-13.9 1.7-16.4 0Z',
  search: 'M17 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 6.5 6.5',
  fast: 'm14 1-11 13h7l-2 9 13-14h-8z',
  leaf: 'M21 2c-4.8 3.5-10.8.9-15 6.2-4.6 6 0 14.4 7.6 11.2C20.8 16.2 21 7.5 21 2ZM2 22l13-13m-7 7 5 .1',
  edit: 'm4 16 12-12 4 4L8 20l-5 1Z',
};
export type IconName = keyof typeof paths;
export function icon(name: IconName) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    path = document.createElementNS(ns, 'path');
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24',
    fill: name === 'workspace' ? 'currentColor' : 'none',
    stroke: 'currentColor',
    'stroke-width': name === 'menu' ? '4' : '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  }))
    svg.setAttribute(key, value);
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
export function mark() {
  const img = el('img', '', 'rill-mark');
  const stops = brand.homeMarkColors
    .map((color, i) => '<stop offset="' + [0, 0.32, 0.63, 1][i] + '" stop-color="' + color + '"/>')
    .join('');
  const data =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 126 110"><defs><linearGradient id="r" x1=".23" x2=".49" y2="1">' +
    stops +
    '</linearGradient></defs><path fill="url(#r)" d="' +
    brand.homeMarkPath +
    '"/><clipPath id="cut"><path d="' +
    brand.homeMarkPath +
    '"/></clipPath><path d="m20 28 48-28H22zm17 22 17 29 68-25-4-7z" fill="#6935f2" opacity=".23" clip-path="url(#cut)"/></svg>';
  img.src = 'data:image/svg+xml,' + encodeURIComponent(data);
  img.alt = '';
  return img;
}
