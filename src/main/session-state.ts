import { webURL, pageOf } from '../shared/model';
export interface SavedTab {
  url: string;
  title: string;
  pinned: boolean;
  muted: boolean;
}
export interface SavedWindow {
  active: number;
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
        pinned: t.pinned === true,
        muted: t.muted === true,
      }));
    return tabs.length
      ? [
          {
            tabs,
            active: Math.min(
              tabs.length - 1,
              Math.max(0, Number.isSafeInteger(w.active) ? w.active : 0),
            ),
          },
        ]
      : [];
  });
}
