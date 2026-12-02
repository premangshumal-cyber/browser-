import { button, el } from './dom';
import { call, row } from './pages';
export async function workspaceList(body: HTMLElement, privateMode: boolean) {
  if (privateMode) {
    body.append(el('p', 'Open a regular window to use saved workspaces.'));
    return;
  }
  const list = el('section', '', 'list');
  const refresh = async () => {
    const rows =
      await call<{ id: number; name: string; tabs: number; saved: number }[]>('deskList');
    list.replaceChildren(
      ...rows.map((w) => {
        const info = el('div', '', 'details');
        info.append(
          el('strong', w.name),
          el('small', w.tabs + ' tabs · ' + new Date(w.saved).toLocaleString()),
        );
        const confirm = el('dialog');
        confirm.append(
          el('p', 'Delete the saved workspace “' + w.name + '”?'),
          row(
            button('Cancel', 'Keep workspace', () => confirm.close()),
            button('Delete', 'Confirm delete workspace', async () => {
              await call('deskRemove', w.id);
              await refresh();
            }),
          ),
        );
        return row(
          info,
          button('Open', 'Open ' + w.name, () => call('deskOpen', w.id)),
          button('Export', 'Export ' + w.name, () => call('deskExport', w.id)),
          button('Delete', 'Delete ' + w.name, () => confirm.showModal()),
          confirm,
        );
      }),
    );
    if (!rows.length)
      list.append(
        el(
          'p',
          'Press Ctrl+Shift+A in the window you want to save, give the workspace a name, then choose Save workspace.',
        ),
      );
  };
  body.append(
    button('Import workspace…', 'Import workspace', async () => {
      await call('deskImport');
      await refresh();
    }),
    list,
  );
  await refresh();
}
