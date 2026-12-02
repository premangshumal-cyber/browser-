import { isContainer, type Container } from '../shared/site';
import { webURL, pageOf } from '../shared/model';
export interface SavedTab {
  url: string;
  title: string;
  pinned: boolean;
  muted: boolean;
  group?: string;
  container?: Container;
}
export interface SavedWindow {
  active: number;
  split?: number[];
  ratio?: number;
  tabs: SavedTab[];
}
export function safeTabURL(s: unknown): s is string {
  return (
    typeof s === 'string' &&
    s.length <= 8192 &&
    !!(pageOf(s) || webURL(s) || (s.startsWith('view-source:') && webURL(s.slice(12))))
  );
}
export function recover(raw: unknown): SavedWindow[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 32).flatMap((w) => {
    if (!w || !Array.isArray(w.tabs)) return [];
    const tabs: SavedTab[] = w.tabs
      .slice(0, 1000)
      .filter((t: SavedTab) => t && safeTabURL(t.url))
      .map((t: SavedTab) => ({
        url: t.url,
        title: typeof t.title === 'string' ? t.title.slice(0, 512) : t.url,
        container: isContainer(t.container) ? t.container : 'Default',
        pinned: t.pinned === true,
        muted: t.muted === true,
        group: typeof t.group === 'string' ? t.group.trim().slice(0, 48) : '',
      }));
    return tabs.length
      ? [
          {
            tabs,
            ratio: Number.isSafeInteger(w.ratio) && w.ratio >= 25 && w.ratio <= 75 ? w.ratio : 50,
            split:
              Array.isArray(w.split) &&
              w.split.length === 2 &&
              w.tabs.length === tabs.length &&
              w.split[0] !== w.split[1] &&
              w.split.includes(w.active) &&
              w.split.every(
                (i: number) => Number.isSafeInteger(i) && tabs[i] && webURL(tabs[i].url),
              )
                ? w.split
                : undefined,
            active: Math.min(
              tabs.length - 1,
              Math.max(0, Number.isSafeInteger(w.active) ? w.active : 0),
            ),
          },
        ]
      : [];
  });
}
