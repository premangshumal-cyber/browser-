import { internal } from './model';
import type { Engine } from './navigation';
export interface Preferences {
  engine: Engine;
  theme: 'system' | 'light' | 'dark';
  homepage: string;
  startup: 'newtab' | 'home' | 'restore';
  downloadPath: string;
  blocker: boolean;
  gpc: boolean;
  verticalTabs: boolean;
  httpsOnly: boolean;
  idleMinutes: number;
  bookmarkBar: boolean;
}
export const defaults: Preferences = {
  engine: 'DuckDuckGo',
  theme: 'system',
  homepage: internal('newtab'),
  startup: 'restore',
  downloadPath: '',
  blocker: true,
  gpc: true,
  verticalTabs: false,
  httpsOnly: true,
  idleMinutes: 20,
  bookmarkBar: true,
};
