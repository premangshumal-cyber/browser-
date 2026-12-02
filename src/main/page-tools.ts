import {
  clipboard,
  type MenuItemConstructorOptions,
  type ContextMenuParams,
  type WebContents,
} from 'electron';
import { cleanLink, containers } from '../shared/site';
import { engines, type Engine } from '../shared/navigation';
import { webURL } from '../shared/model';
import type { Workspace } from './window';

export function pageMenu(w: Workspace, wc: WebContents, params: ContextMenuParams) {
  const tab = w.tabs.find((t) => t.view?.webContents === wc);
  if (!tab || tab.id !== w.active) return;
  const items: MenuItemConstructorOptions[] = [];
  const open = (url: string, container = tab.container) =>
    w.create(url, { url, title: url, container, group: tab.group, pinned: false, muted: false });
  const link = webURL(params.linkURL);
  if (link)
    items.push(
      { label: 'Open link in new tab', click: () => open(link) },
      {
        label: 'Open link in container',
        submenu: containers.map((name) => ({ label: name, click: () => open(link, name) })),
      },
      { label: 'Copy link address', click: () => clipboard.writeText(link) },
      { label: 'Copy clean link', click: () => clipboard.writeText(cleanLink(link)) },
    );
  const src = webURL(params.srcURL);
  if (params.mediaType === 'image' && src)
    items.push({ label: 'Open image in new tab', click: () => open(src) });
  const selection = params.selectionText.trim().slice(0, 2048);
  if (selection && params.formControlType !== 'input-password') {
    items.push({ label: 'Copy selection', click: () => wc.copy() });
    if (!params.isEditable)
      items.push({
        label: 'Search for selection',
        click: () =>
          open(
            engines[w.profile.read<Engine>('engine', 'DuckDuckGo')] + encodeURIComponent(selection),
          ),
      });
  }
  if (params.isEditable) {
    if (params.misspelledWord)
      for (const suggestion of params.dictionarySuggestions.slice(0, 5))
        items.push({ label: suggestion, click: () => wc.replaceMisspelling(suggestion) });
    items.push(
      { label: 'Undo', enabled: params.editFlags.canUndo, click: () => wc.undo() },
      { label: 'Cut', enabled: params.editFlags.canCut, click: () => wc.cut() },
      { label: 'Paste', enabled: params.editFlags.canPaste, click: () => wc.paste() },
      { label: 'Select all', click: () => wc.selectAll() },
    );
  }
  if (items.length) items.push({ type: 'separator' });
  items.push(
    { label: 'Back', enabled: tab.cursor > 0, click: () => w.step(-1) },
    { label: 'Reload', click: () => w.command('reload', undefined) },
  );
  w.menu(items);
}

// Fixed code and an enumerated numeric rate are the only inputs to this isolated world.
async function controlVideo(rate: number) {
  const doc = document;
  if (rate === 0 && doc.pictureInPictureElement) {
    await doc.exitPictureInPicture();
    return;
  }
  const videos = Array.from(doc.querySelectorAll('video')).filter(
    (v) => v.readyState >= 1 && v.videoWidth > 0,
  );
  const selected =
    videos.find((v) => !v.paused && v.checkVisibility()) || videos.find((v) => v.checkVisibility());
  if (!selected) throw new Error('No playable video in the main page.');
  if (rate) {
    selected.playbackRate = rate;
    if (selected.playbackRate !== rate) throw new Error('This video fixes its playback speed.');
    return;
  }
  if (!doc.pictureInPictureEnabled || selected.disablePictureInPicture)
    throw new Error('This video does not allow picture-in-picture.');
  await selected.requestPictureInPicture();
}
export async function video(w: Workspace, rate: unknown) {
  if (typeof rate !== 'number' || ![0, 0.5, 0.75, 1, 1.25, 1.5, 2].includes(rate))
    throw new Error('Unknown video speed.');
  const tab = w.tab,
    wc = tab.view?.webContents;
  if (
    !wc ||
    !webURL(tab.url) ||
    wc.getURL() !== tab.url ||
    wc.session !== w.sessionFor(tab.container)
  )
    throw new Error('Select a web page with a video.');
  await wc.executeJavaScriptInIsolatedWorld(
    109,
    [{ code: '(' + controlVideo.toString() + ')(' + rate + ')' }],
    true,
  );
}
