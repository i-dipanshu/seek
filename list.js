// The result list: section headings, rows, and the selection pill that glides between them. When results re-rank,
// rows slide to their new places and new rows rise in (Motion.flip). The selected row names what ↵ will do.
(() => {
  const { el, glyph, favicon, ago } = Dom;
  const HEAD = 28; // section heading height, as in panel.css
  const MAX_META = 32; // letters of a page title shown beside a line found in it
  const ENGINES = { Google: 'https://www.google.com/', Claude: 'https://claude.ai/', ChatGPT: 'https://chatgpt.com/' };

  function icon(r) {
    if (r.glyph) return el('span', { className: `ic tile c-${r.color || 'gray'}` }, glyph(r.glyph));
    const own = r.tab?.favIconUrl && /^(https?|data):/.test(r.tab.favIconUrl) ? r.tab.favIconUrl : ''; // the tab's own icon first
    const src = r.iconUrl ? favicon(r.iconUrl) : own || favicon(r.kind === 'web' ? ENGINES[r.engine] : r.u);
    if (!src) return el('span', { className: 'ic tile c-gray' }, glyph(r.kind === 'web' ? 'search' : 'globe'));
    const img = el('img', { src, alt: '', decoding: 'async', draggable: false });
    img.onerror = () => img.replaceWith(glyph('globe'));
    return el('span', { className: 'ic fav' }, img);
  }
  // quiet facts at the right edge; the selected row shows its action there instead
  function meta(r) {
    switch (r.kind) {
      case 'tab': return [r.tab.audible && glyph(r.tab.mutedInfo?.muted ? 'muted' : 'speaker', 'gl st'), r.tab.pinned && glyph('pin', 'gl st'),
        el('span', {}, r.meta || (r.current ? 'This tab' : ago(r.last)))];
      case 'history': return [r.starred && glyph('star', 'gl st'), el('span', {}, ago(r.last))];
      case 'closed': return el('span', {}, ago(r.last));
      case 'found': return el('span', {}, r.meta.length > MAX_META ? `${r.meta.slice(0, MAX_META)}…` : r.meta);
      case 'bookmark': return el('span', {}, (r.path || '').split(' › ').pop());
      case 'account': return el('span', {}, r.acct);
      case 'answer': return el('span', {}, r.meta);
      case 'go': case 'link': return r.meta ? el('span', {}, r.meta) : null;
      case 'command': return r.affects ? el('span', {}, `${r.affects.length} tab${r.affects.length === 1 ? '' : 's'}`) : null;
      default: return null;
    }
  }
  function title(r, text) {
    const n = r.n || r.u, m = r.raw ? new Set() : Match.marks(n, text), runs = [];
    Array.from(n).forEach((c, k) => {
      const bold = m.has(k), last = runs[runs.length - 1];
      if (last && last.bold === bold) last.text += c; else runs.push({ bold, text: c });
    });
    return el('span', { className: 'tt' }, runs.map((x) => (x.bold ? el('b', {}, x.text) : x.text)));
  }
  function rowNode(r, text, i, primary) {
    return el('div', { className: 'row', role: 'option', id: `r${i}`, 'data-key': r.id, 'data-i': i, 'aria-selected': 'false' },
      icon(r), title(r, text),
      el('span', { className: 'ac' }, el('span', { className: 'meta' }, meta(r)),
        primary ? el('span', { className: 'go' }, primary, el('kbd', {}, '↵')) : null));
  }

  // draw the sections; returns the rows in order, for keyboard selection
  function render(box, sections, text, primaryOf) {
    const items = [];
    Motion.flip(box, () => {
      box.querySelectorAll('.row, .sh').forEach((n) => n.remove());
      const frag = document.createDocumentFragment();
      sections.forEach((s) => {
        frag.append(el('div', { className: 'sh', role: 'presentation', 'data-key': `sec:${s.id}` }, el('span', {}, s.title)));
        s.items.forEach((r) => { frag.append(rowNode(r, text, items.length, primaryOf(r))); items.push(r); });
      });
      box.append(frag);
    });
    return items;
  }

  // move the pill to row i; keep it in view under the sticky heading
  function select(box, i, { instant = false, scroll = true } = {}) {
    const pill = box.querySelector('.pill');
    let row = null;
    box.querySelectorAll('.row').forEach((n) => {
      const on = +n.dataset.i === i;
      n.classList.toggle('on', on);
      n.setAttribute('aria-selected', String(on));
      if (on) row = n;
    });
    if (!row) { pill.hidden = true; return null; }
    if (instant || pill.hidden) pill.style.transition = 'none';
    pill.hidden = false;
    pill.style.transform = `translateY(${row.offsetTop}px)`;
    if (pill.style.transition) { void pill.offsetHeight; pill.style.transition = ''; }
    if (scroll) {
      const top = row.offsetTop - HEAD, bottom = row.offsetTop + row.offsetHeight + 6;
      if (top < box.scrollTop) box.scrollTop = Math.max(0, top);
      else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
    }
    return row;
  }
  const mark = (box, ids) => box.querySelectorAll('.row').forEach((n) => n.classList.toggle('picked', ids.has(n.dataset.key)));
  // index of the first row of the section after (dir 1) or before (dir -1) the one holding row i
  function sectionJump(sections, i, dir) {
    let start = 0;
    const starts = sections.map((s) => { const at = start; start += s.items.length; return at; });
    const cur = starts.findLastIndex((x) => x <= i);
    if (dir < 0 && i > starts[cur]) return starts[cur];
    const next = cur + dir;
    return next >= 0 && next < starts.length ? starts[next] : i;
  }

  window.List = { render, select, mark, sectionJump, icon };
})();
