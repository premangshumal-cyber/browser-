import type { Shortcut } from './shortcuts';
import type { DeskAction } from '../main/desks';
import type { Container } from './site';
import type { ReadingAction } from './reading';
import type { PrivacyAction } from '../main/privacy';
import type { LibraryAction } from '../main/library';
import brand from './brand.json';
export { brand };
export const pages = [
  'newtab',
  'history',
  'reading',
  'workspaces',
  'performance',
  'bookmarks',
  'downloads',
  'settings',
  'extensions',
  'about',
] as const;
export type Page = (typeof pages)[number];
export const internal = (page: Page | 'shell') => brand.scheme + '://' + page + '/';
export function pageOf(url: string) {
  return pages.find((page) => internal(page) === url);
}
export function webURL(raw: string) {
  try {
    const u = new URL(raw);
    if (['http:', 'https:'].includes(u.protocol) && !u.username && !u.password) return u.href;
  } catch {
    /* Invalid input is handled by the caller. */
  }
  return undefined;
}
export interface TabInfo {
  id: string;
  url: string;
  title: string;
  pinned: boolean;
  muted: boolean;
  loading: boolean;
  icon: string;
  discarded: boolean;
  group: string;
  container: Container;
}
export interface Snapshot {
  tabs: TabInfo[];
  active: string;
  split: string[];
  verticalTabs: boolean;
  back: boolean;
  forward: boolean;
  private: boolean;
  dark: boolean;
  bar: { title: string; url: string }[];
  starred: boolean;
  homeIsNewTab: boolean;
  shortcuts: Shortcut[];
}
export type Action =
  | 'extensionList'
  | 'extensionAdd'
  | 'extensionRemove'
  | DeskAction
  | ReadingAction
  | PrivacyAction
  | 'checkUpdates'
  | LibraryAction
  | 'container'
  | 'copyClean'
  | 'sitePanel'
  | 'siteRule'
  | 'group'
  | 'video'
  | 'tabMetrics'
  | 'sleepTab'
  | 'splitRatio'
  | 'split'
  | 'find'
  | 'stopFind'
  | 'print'
  | 'source'
  | 'zoom'
  | 'fullscreen'
  | 'devtools'
  | 'hardReload'
  | 'downloads'
  | 'transfer'
  | 'private'
  | 'window'
  | 'suggest'
  | 'star'
  | 'state'
  | 'new'
  | 'switch'
  | 'close'
  | 'navigate'
  | 'back'
  | 'forward'
  | 'reload'
  | 'home'
  | 'pin'
  | 'mute'
  | 'duplicate'
  | 'restore'
  | 'move'
  | 'layout'
  | 'minimise'
  | 'maximise'
  | 'quitWindow'
  | 'menu'
  | 'tabMenu';
export interface Bridge {
  run(action: Action, value?: unknown): Promise<unknown>;
  onUpdate(fn: (state: Snapshot) => void): () => void;
  onFocus(fn: (target: string) => void): () => void;
}
declare global {
  interface Window {
    browserUI: Bridge;
  }
}
