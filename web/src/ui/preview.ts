// Live PDF preview of the stickers with download and print links, and the
// options affecting the printout.

import { t } from '../i18n.ts';
import { DEFAULT_LAYOUT, generatePdf, isSheetLayout, SHEETS } from '../labels.ts';
import { labelsToPrint, type State, type Store } from '../store.ts';
import { byId, debounce, h, icon } from './dom.ts';
import { icons } from './icons.ts';

function timestamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function setupPreview(store: Store): void {
  const iframe = byId<HTMLIFrameElement>('preview');
  const empty = byId('preview-empty');
  const openLink = byId<HTMLAnchorElement>('open-pdf');
  const downloadLink = byId<HTMLAnchorElement>('download-pdf');
  const showBorder = byId<HTMLInputElement>('show-border');
  let url: string | null = null;

  openLink.replaceChildren(icon(icons.printer), t.openToPrint);
  downloadLink.replaceChildren(icon(icons.download), t.downloadPdf);

  function setEnabled(enabled: boolean): void {
    for (const link of [openLink, downloadLink]) {
      link.setAttribute('aria-disabled', String(!enabled));
      if (enabled && url) link.href = url;
      else link.removeAttribute('href');
    }
  }

  function showEmpty(content?: HTMLElement[]): void {
    iframe.hidden = true;
    empty.hidden = false;
    if (content) empty.replaceChildren(...content);
    setEnabled(false);
  }

  const defaultEmpty = [...empty.children] as HTMLElement[];

  function update(state: State): void {
    const labels = labelsToPrint(state);
    if (!labels.length) {
      showEmpty(defaultEmpty);
      return;
    }
    let blob: Blob;
    try {
      const doc = generatePdf(labels, {
        layout: state.settings.layout,
        logo: state.settings.logo ? { data: state.settings.logo } : null,
        showBorder: state.settings.showBorder,
      });
      blob = doc.output('blob');
    } catch (e) {
      showEmpty([
        h('p', { class: 'error' }, h('strong', {}, t.pdfFailed)),
        h('p', { class: 'muted' }, e instanceof Error ? e.message : String(e)),
      ]);
      return;
    }
    const previous = url;
    url = URL.createObjectURL(blob);
    // fit the page width in Chrome's viewer; ignored elsewhere
    iframe.src = `${url}#view=FitH`;
    iframe.hidden = false;
    empty.hidden = true;
    setEnabled(true);
    if (previous) setTimeout(() => URL.revokeObjectURL(previous), 10_000);
  }

  const scheduleUpdate = debounce(() => update(store.state), 250);

  for (const link of [openLink, downloadLink]) {
    link.addEventListener('click', (e) => {
      if (link.getAttribute('aria-disabled') === 'true') e.preventDefault();
    });
  }
  downloadLink.addEventListener('click', () => {
    downloadLink.download = `barcodes_${timestamp()}.pdf`;
  });

  showBorder.checked = store.state.settings.showBorder;
  showBorder.addEventListener('change', () => {
    store.update((s) => ({ ...s, settings: { ...s.settings, showBorder: showBorder.checked } }));
  });

  store.subscribe((state, previous) => {
    if (state.products !== previous.products || state.counts !== previous.counts
      || state.settings !== previous.settings) {
      // Don't offer the previous sheet while the new PDF is being built.
      setEnabled(false);
      scheduleUpdate();
    }
  });
  update(store.state);
}

/** Choose the sheet layout and the first free sticker. */
export function setupStartPicker(store: Store): void {
  const container = byId('start-picker');
  const summaryText = h('span', {});
  const select = h('select', { id: 'sheet-layout', class: 'select' },
    ...Object.entries(SHEETS).map(([value, sheet]) =>
      h('option', { value }, `${sheet.columns} × ${sheet.rows} (${sheet.size})`)));
  select.addEventListener('change', () => {
    const layout = select.value;
    if (!isSheetLayout(layout) || layout === store.state.settings.layout) return;
    store.update((s) => ({ ...s, settings: { ...s.settings, layout, startPosition: 1 } }));
  });
  const grid = h('div', { class: 'sheet-map', attrs: { role: 'group', 'aria-label': t.firstFreeSticker } });
  const popover = h('div', { class: 'popover' },
    h('label', {}, h('strong', {}, t.sheetLayout), select),
    h('p', {}, h('strong', {}, t.partiallyUsedSheet)),
    h('p', { class: 'muted' }, t.partiallyUsedHint),
    grid);
  const details = h('details', { class: 'start-picker' },
    h('summary', { class: 'btn' }, icon(icons.grid), summaryText),
    popover);
  container.replaceChildren(details);

  function render({ layout, startPosition: start }: State['settings']): void {
    const { columns, rows, capacity, width, height } = SHEETS[layout];
    select.value = layout;
    const positionText = start === 1 ? t.newSheet : t.startAt(start);
    summaryText.textContent = layout === DEFAULT_LAYOUT ? positionText : `${columns}×${rows} · ${positionText}`;
    details.classList.toggle('active', start !== 1);
    grid.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
    grid.style.setProperty('--cell-ratio', String(width / height));
    grid.replaceChildren(...Array.from({ length: capacity }, (_, i) => {
      const position = i + 1;
      const cell = h('button', {
        type: 'button',
        class: 'sheet-cell',
        title: t.startAtSticker(position, Math.floor(i / columns) + 1, (i % columns) + 1),
        attrs: { 'aria-pressed': String(position === start) },
        on: {
          click: () => {
            // Reopen at the layout selector even after scrolling to the last row.
            popover.scrollTop = 0;
            store.update((s) => ({ ...s, settings: { ...s.settings, startPosition: position } }));
            details.open = false;
          },
        },
      }, String(position));
      cell.classList.toggle('used', position < start);
      cell.classList.toggle('start', position === start);
      return cell;
    }));
  }

  // close when clicking outside
  document.addEventListener('click', (e) => {
    if (details.open && !details.contains(e.target as Node)) details.open = false;
  });

  store.subscribe((state, previous) => {
    if (state.settings.layout !== previous.settings.layout ||
      state.settings.startPosition !== previous.settings.startPosition) {
      render(state.settings);
    }
  });
  render(store.state.settings);
}
