import { button, el, report } from './dom';
import { call, field, input, row } from './pages';
import type { ReadingEntry, ReadingSummary } from '../shared/reading';

export async function readingDesk(body: HTMLElement, privateMode: boolean) {
  const library = el('section'),
    reader = el('section', '', 'reader');
  body.append(library, reader);
  if (privateMode)
    library.append(el('p', 'Articles saved here expire when this private window closes.'));
  const filter = input('Search saved articles');
  filter.placeholder = 'Search articles and notes';
  filter.maxLength = 256;
  const unread = el('input');
  unread.type = 'checkbox';
  const list = el('div', '', 'list'),
    pager = row();
  library.append(row(filter, field('Unread only', unread)), list, pager);
  let serial = 0,
    offset = 0;
  async function refresh() {
    const mine = ++serial;
    const entries = await call<ReadingSummary[]>('readingList', {
      q: filter.value,
      unread: unread.checked,
      offset,
    });
    if (mine !== serial) return;
    list.replaceChildren(
      ...entries.map((e) => {
        const info = el('div', '', 'details');
        info.append(
          button(e.title, 'Read ' + e.title, async () =>
            open(await call<ReadingEntry>('readingEntry', { id: e.id })),
          ),
          el(
            'small',
            (e.finished ? 'Read' : 'Unread') +
              ' · ' +
              new URL(e.url).host +
              ' · ' +
              new Date(e.saved).toLocaleDateString(),
          ),
        );
        return row(info);
      }),
    );
    if (!entries.length)
      list.append(
        el(
          'p',
          filter.value || unread.checked
            ? 'No matching articles.'
            : 'On a web page, use the browser menu to save an article for offline reading.',
        ),
      );
    pager.replaceChildren();
    if (offset)
      pager.append(
        button('Previous', 'Previous articles', () => {
          offset -= 50;
          return refresh();
        }),
      );
    if (entries.length === 50)
      pager.append(
        button('Next', 'Next articles', () => {
          offset += 50;
          return refresh();
        }),
      );
  }
  function open(entry: ReadingEntry | null) {
    if (!entry) return;
    library.hidden = true;
    reader.hidden = false;
    const note = el('textarea');
    note.value = entry.note;
    note.maxLength = 64000;
    note.rows = 4;
    note.setAttribute('aria-label', 'Article notes');
    const finished = el('input');
    finished.type = 'checkbox';
    finished.checked = Boolean(entry.finished);
    const status = el('span');
    status.setAttribute('role', 'status');
    const save = async () => {
      await call('readingUpdate', { id: entry.id, note: note.value, finished: finished.checked });
      status.textContent = 'Saved';
    };
    note.oninput = () => {
      status.textContent = 'Unsaved changes';
    };
    finished.onchange = () => {
      status.textContent = 'Unsaved changes';
    };
    const back = async () => {
      reader.hidden = true;
      reader.replaceChildren();
      library.hidden = false;
      await refresh();
    };
    const content = el('div', '', 'reading-text');
    content.append(...entry.body.split(/\n\s*\n/).map((x) => el('p', x)));
    const del = el('dialog');
    del.append(
      el('p', 'Delete this saved article and its notes?'),
      row(
        button('Cancel', 'Cancel deletion', () => del.close()),
        button('Delete', 'Confirm delete article', async () => {
          await call('readingDelete', { id: entry.id });
          del.close();
          await back();
        }),
      ),
    );
    const size = el('select');
    size.setAttribute('aria-label', 'Reading text size');
    for (const name of ['Standard', 'Large', 'Extra large']) size.append(el('option', name));
    size.onchange = () => {
      content.dataset.size = String(size.selectedIndex);
    };
    reader.replaceChildren(
      row(
        button('← Reading list', 'Back to reading list', async () => {
          await save();
          await back();
        }),
        size,
      ),
      el('h2', entry.title),
      button(new URL(entry.url).hostname, 'Open original article', async () => {
        await save();
        await call('navigate', entry.url);
      }),
      el('small', 'Saved ' + new Date(entry.saved).toLocaleString()),
    );
    if (entry.quote) reader.append(el('blockquote', entry.quote));
    reader.append(
      field('Notes', note),
      row(
        field('Mark as read', finished),
        button('Save notes', 'Save article notes', save),
        status,
        button('Export Markdown', 'Export article and notes', async () => {
          await save();
          await call('readingExport', { id: entry.id });
        }),
        button('Delete', 'Delete article', () => del.showModal()),
      ),
      del,
      content,
    );
    document.scrollingElement?.scrollTo(0, 0);
  }
  filter.oninput = unread.onchange = () => {
    offset = 0;
    void refresh().catch(report);
  };
  await refresh();
  open(await call<ReadingEntry | null>('readingEntry', {}));
}
