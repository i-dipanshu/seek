// The new tab's dock: your pinned sites (as many as you like; past the screen's width they scroll), then your last 7
// tabs as previews. Drag a pin to move it or off the dock to remove it; right-click for Remove / Move; drag a recent tab
// onto the pins to keep it, or off the dock to close it; Seek's "Add to Dock" (⌘D) pins anything.
// Pins are kept by pins.js. The first time, they start as your most visited sites.
// Taken from the author's homepage (dock.js there); keep the two alike.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const FIRST_PINS = 8, RECENT = 7, TITLE_MAX = 60;
  const $ = (s) => document.querySelector(s);
  const { el } = Dom;
  let list = [], pinsBox = null;

  // ---------- the list ----------
  const load = () => list;
  function save(next) {
    list = next;
    renderPins();
    Pins.save(next);
  }
  async function start() {
    const saved = await Pins.load();
    if (saved) return saved;
    // most visited first; a new browser has none yet, so the sites open right now fill the rest
    const top = await api.topSites?.get().catch(() => []) || [];
    const open = await api.tabs.query({}).catch(() => []);
    const seen = new Set(), first = [];
    const add = (u, n) => {
      if (!/^https?:/.test(u || '') || first.length >= FIRST_PINS) return;
      const origin = new URL(u).origin;
      if (seen.has(origin)) return;
      seen.add(origin);
      first.push({ n: n || Pins.site(u), u, fav: '' });
    };
    top.forEach((t) => add(t.url, Pins.short(t.title)));
    open.forEach((t) => /^https?:/.test(t.url || '') && add(new URL(t.url).origin + '/'));
    await Pins.save(first);
    return first;
  }
  // pin a page, at the end or before pin number `at`
  function pin(item, at = null) {
    if (!item?.u || !/^https?:/.test(item.u) || list.some((p) => Pins.norm(p.u) === Pins.norm(item.u))) return false;
    const next = [...list];
    next.splice(at ?? next.length, 0, { n: Pins.short(item.n) || Pins.site(item.u), u: item.u, fav: item.fav || '' });
    slide(() => save(next));
    return true;
  }
  // the recent tab being dragged, kept here: WebKit (Orion) hides custom drag data until the drop, so dragover can't read it
  let draggedTab = null;
  const tabIn = () => draggedTab != null;
  function dropTab(_e, at) {
    const t = draggedTab;
    draggedTab = null;
    if (t) pin({ u: t.url, n: t.title, fav: t.fav }, at);
  }
  // a drop must be allowed on the way over: mark it, and show where it would go
  function over(e, a) {
    if (dragging == null && !tabIn()) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragging != null ? 'move' : 'copy';
    document.querySelectorAll('#dock .app.target').forEach((x) => x !== a && x.classList.remove('target'));
    a?.classList.add('target');
  }
  const clearTargets = () => document.querySelectorAll('#dock .app.target').forEach((x) => x.classList.remove('target'));
  // removing: the icon goes up in a puff of smoke, like the Mac's dock, and its neighbours close the gap
  function unpin(i, node) {
    const l = load();
    l.splice(i, 1);
    if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) { save(l); return; }
    poof(node.getBoundingClientRect());
    node.classList.add('gone');
    setTimeout(() => slide(() => save(l)), POOF_HIDE_MS);
  }
  const POOF_HIDE_MS = 160, POOF_MS = 620, PUFFS = 7;
  function poof(r) {
    const cloud = el('span', { className: 'poof', style: { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px` } });
    for (let k = 0; k < PUFFS; k++) {
      const a = (k / PUFFS) * Math.PI * 2 + Math.random() * 0.5, d = 22 + Math.random() * 16;
      cloud.append(el('i', { style: { '--x': `${Math.cos(a) * d}px`, '--y': `${Math.sin(a) * d - 10}px`, '--d': `${k * 18}ms`, '--z': (0.7 + Math.random() * 0.6).toFixed(2) } }));
    }
    document.body.append(cloud);
    setTimeout(() => cloud.remove(), POOF_MS + PUFFS * 18);
  }
  // redraw, then let every icon that moved glide from where it was (FLIP)
  function slide(redraw) {
    const before = new Map([...document.querySelectorAll('#dock .app')].map((a) => [a.getAttribute('href') || a.className, a.getBoundingClientRect().left]));
    redraw();
    document.querySelectorAll('#dock .app').forEach((a) => {
      const was = before.get(a.getAttribute('href') || a.className);
      const dx = was == null ? 0 : was - a.getBoundingClientRect().left;
      if (dx) a.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1.15)' });
    });
  }
  function move(from, to) {
    const l = load();
    if (to < 0 || to >= l.length) return;
    const [p] = l.splice(from, 1);
    l.splice(to, 0, p);
    slide(() => save(l));
  }

  // ---------- drawing ----------
  // a pin's picture: the sharpest icon the site offers, filling the tile (its home page's apple-touch-icon or sized icon
  // links, else /apple-touch-icon.png); else the browser's favicon, often only 16 or 32 px, small on a white tile; else
  // the name's first letter. The icon found is kept on the pin, so a site is looked up once.
  const SHARP_PX = 96, FETCH_MS = 4000;
  async function bestIcon(origin) {
    try {
      const html = await (await fetch(origin + '/', { signal: AbortSignal.timeout(FETCH_MS), credentials: 'omit' })).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const size = (l) => Math.max(0, ...(l.getAttribute('sizes') || '').split(/\s+/).map((x) => parseInt(x, 10) || 0));
      const links = [...doc.querySelectorAll('link[rel~="apple-touch-icon"], link[rel~="icon"][sizes]')]
        .map((l) => ({ href: new URL(l.getAttribute('href'), origin + '/').href, px: size(l) || (/apple/.test(l.rel) ? 180 : 0) }))
        .filter((l) => l.px >= SHARP_PX && /^https?:/.test(l.href)).sort((x, y) => x.px - y.px);
      return links[0]?.href || origin + '/apple-touch-icon.png';
    } catch { return origin + '/apple-touch-icon.png'; }
  }
  function remember(p, src) {
    const i = list.findIndex((x) => x.u === p.u);
    if (i < 0 || list[i].fav === src) return;
    list[i] = { ...list[i], fav: src };
    Pins.save(list);
  }
  function face(p) {
    const box = el('span', { className: 'icon pinned' });
    const letter = () => box.replaceChildren(el('b', {}, (p.n || '?').trim().charAt(0).toUpperCase()));
    const small = () => {
      let src = '';
      try { src = Dom.favicon(p.u, 64); } catch { /* letter only */ }
      box.classList.remove('full');
      if (!src) return letter();
      box.replaceChildren(el('img', { src, alt: '', draggable: false, onerror: letter }));
    };
    let origin = '';
    try { origin = new URL(p.u).origin; } catch { letter(); return box; }
    // a saved icon may be a tab's small favicon: when it isn't sharp, look a better one up once
    const show = (src, then = small) => {
      const big = el('img', { src, alt: '', draggable: false, onerror: () => then(),
        onload: () => { if (big.naturalWidth < SHARP_PX) then(); else { box.classList.add('full'); remember(p, src); } } });
      box.replaceChildren(big);
    };
    const lookUp = () => { small(); bestIcon(origin).then((src) => show(src)); };
    if (p.fav && p.fav.startsWith(origin)) show(p.fav, lookUp);
    else lookUp();
    return box;
  }
  function renderPins() {
    if (!pinsBox) return;
    requestAnimationFrame(() => fit(document.getElementById('dock')));
    const list = load();
    pinsBox.replaceChildren(...list.map((p, i) => {
      const key = i < 9 ? String(i + 1) : '';
      const a = el('a', { className: 'app', href: p.u, draggable: true, 'aria-label': p.n, dataset: { key, i: String(i) },
        onclick: (e) => Fx.bounce(e.currentTarget),
        oncontextmenu: (e) => { e.preventDefault(); menu(e, [
          ['Move Left', () => move(i, i - 1), i > 0], ['Move Right', () => move(i, i + 1), i < list.length - 1],
          ['Remove from Dock', () => unpin(i, a), true]]); } },
      face(p), el('span', { className: 'tip' }, p.n, key && el('kbd', {}, key)));
      drag(a);
      return a;
    }));
  }

  // drag a pin onto another to put it there
  let dragging = null;
  const DRAG_OUT_PX = 60;
  // where the pointer was during a drag: WebKit reports dragend at 0,0, so the last dragover position is used
  let dragY = -1;
  document.addEventListener('dragover', (e) => { dragY = e.clientY; });
  document.addEventListener('dragstart', () => { dragY = -1; });
  const offDock = () => dragY > 0 && dragY < document.getElementById('dock').getBoundingClientRect().top - DRAG_OUT_PX;
  function drag(a) {
    a.addEventListener('dragstart', (e) => { dragging = Number(a.dataset.i); a.classList.add('lifted'); e.dataTransfer.effectAllowed = 'move'; });
    a.addEventListener('dragend', (e) => {
      const i = dragging;
      dragging = null;
      a.classList.remove('lifted');
      // dropped well above the dock, nowhere that takes it: remove it, like dragging off a Mac's dock
      if (e.dataTransfer.dropEffect === 'none' && offDock()) unpin(i, a);
    });
    a.addEventListener('dragenter', (e) => over(e, a));
    a.addEventListener('dragover', (e) => over(e, a));
    a.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      clearTargets();
      if (dragging != null) move(dragging, Number(a.dataset.i));
      else if (tabIn()) dropTab(e, Number(a.dataset.i));
    });
  }

  // ---------- the right-click menu ----------
  function closePop() { document.querySelector('.dockpop')?.remove(); }
  function place(pop, x) {
    document.body.append(pop);
    const w = pop.offsetWidth;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px`;
    setTimeout(() => document.addEventListener('pointerdown', (e) => { if (!pop.contains(e.target)) closePop(); }, { once: true }));
  }
  function menu(e, items) {
    closePop();
    const pop = el('div', { className: 'dockpop', role: 'menu' }, ...items.filter(([, , on]) => on).map(([n, fn]) =>
      el('button', { type: 'button', role: 'menuitem', onclick: () => { closePop(); fn(); } }, n)));
    place(pop, e.clientX);
  }

  // ---------- recent tabs: the last ones you visited, at the right end ----------
  // the last tabs you visited that are still open (bg.js keeps the list), newest first, with their previews
  const me = api.tabs.getCurrent().catch(() => null);
  async function recent() {
    const [{ recent: seen = [] }, open, self] = await Promise.all([api.storage.local.get('recent'), api.tabs.query({}), me]);
    const live = new Map(open.map((t) => [t.id, t]));
    const keep = seen.filter((r) => live.has(r.id) && r.id !== self?.id).slice(0, RECENT);
    // the dock's small copy; a preview from before the small copies existed is used until the tab is captured again
    const shots = await api.storage.local.get(keep.flatMap((r) => [`thumb:${r.id}`, `shot:${r.id}`]));
    return keep.map((r) => { const t = live.get(r.id); return { ...r, url: t.url, title: t.title || t.url, fav: t.favIconUrl || '', shot: shots[`thumb:${r.id}`] || shots[`shot:${r.id}`] || '' }; });
  }
  // bring a tab forward and close this new tab, the way the address bar's "switch to tab" does
  async function go(t) {
    await api.tabs.update(t.id, { active: true });
    await api.windows?.update(t.windowId, { focused: true }).catch(() => {});
    const self = await me;
    if (self) api.tabs.remove(self.id);
  }
  async function closeTab(t, node) {
    if (node) { poof(node.getBoundingClientRect()); node.classList.add('gone'); }
    try { await api.tabs.remove(t.id); } catch (e) { console.warn('dock: could not close the tab:', e); node?.classList.remove('gone'); }
  }
  function renderRecent(shelf, tabs) {
    shelf.replaceChildren(...(tabs.length ? [el('span', { className: 'sep', 'aria-hidden': 'true' })] : []),
      ...tabs.map((t) => el('a', { className: 'app win', href: t.url, 'aria-label': t.title, draggable: true,
        ondragstart: (e) => { draggedTab = t; e.dataTransfer.setData('text/uri-list', t.url); e.dataTransfer.effectAllowed = 'copyMove'; },
        // let go well above the dock, on nothing: the tab closes in a puff, as a dragged-off pin is removed
        ondragend: (e) => {
          const was = draggedTab;
          draggedTab = null;
          clearTargets();
          if (was && e.dataTransfer.dropEffect === 'none' && offDock()) closeTab(was, e.currentTarget);
        },
        onclick: (e) => { e.preventDefault(); go(t); },
        oncontextmenu: (e) => { e.preventDefault(); const node = e.currentTarget; menu(e, [['Keep in Dock', () => pin({ u: t.url, n: t.title, fav: t.fav }), true], ['Close Tab', () => closeTab(t, node), true]]); } },
      el('span', { className: t.shot ? 'shot' : 'shot none' }, t.shot ? el('img', { src: t.shot, alt: '', draggable: false })
        : t.fav ? el('img', { className: 'big', src: t.fav, alt: '', draggable: false, onerror: (e) => e.target.replaceWith(el('i', {}, Pins.site(t.url))) }) : el('i', {}, Pins.site(t.url))),
      t.shot && t.fav ? el('img', { className: 'badge', src: t.fav, alt: '', draggable: false, onerror: (e) => e.target.remove() }) : '',
      el('span', { className: 'tip' }, t.title.length > TITLE_MAX ? `${t.title.slice(0, TITLE_MAX - 1)}…` : t.title))));
  }

  const WHEEL_GAIN = 1.2;
  // "long": the pins don't fit at rest size, so the dock scrolls and stops magnifying
  function fit(dock) {
    if (!pinsBox) return;
    const rest = [...pinsBox.children].reduce((w, a) => w + 50 + 8, 0);
    dock.classList.toggle('long', rest > pinsBox.clientWidth + 8);
  }
  async function render() {
    const dock = $('#dock');
    pinsBox = el('span', { className: 'pins' });
    // a mouse wheel scrolls a long dock sideways (a trackpad's sideways swipe already does)
    pinsBox.addEventListener('wheel', (e) => {
      if (!dock.classList.contains('long') || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      pinsBox.scrollBy({ left: e.deltaY * WHEEL_GAIN, behavior: e.deltaMode ? 'smooth' : 'instant' });
    }, { passive: false });
    new ResizeObserver(() => fit(dock)).observe(dock);
    // a recent tab dropped anywhere else on the dock goes at the end of the pins
    dock.addEventListener('dragover', (e) => { if (tabIn()) over(e, null); });
    dock.addEventListener('drop', (e) => { if (tabIn()) { e.preventDefault(); clearTargets(); dropTab(e, null); } });
    const tip = el('span', { className: 'docktip', 'aria-hidden': 'true' });
    document.body.append(tip);
    pinsBox.addEventListener('pointerover', (e) => {
      const a = e.target.closest('.app');
      if (!a) return;
      const src = a.querySelector('.tip');
      tip.replaceChildren(...[...src.childNodes].map((n) => n.cloneNode(true)));
      const r = a.getBoundingClientRect();
      tip.style.left = `${Math.max(8, Math.min(innerWidth - 8, r.left + r.width / 2))}px`;
      tip.style.top = `${r.top - 10}px`;
      tip.classList.add('on');
    });
    pinsBox.addEventListener('pointerleave', () => tip.classList.remove('on'));
    pinsBox.addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
    // pointing at an app warms up its site (DNS, TLS) so the click opens it sooner
    const warmed = new Set();
    dock.addEventListener('pointerover', (e) => {
      const href = e.target.closest('a.app')?.href;
      if (!href || !/^https?:/.test(href)) return;
      const origin = new URL(href).origin;
      if (warmed.has(origin)) return;
      warmed.add(origin);
      document.head.append(el('link', { rel: 'preconnect', href: origin }));
    });
    dock.append(pinsBox);
    list = await start().catch((e) => { console.warn('seek: pins unreadable:', e); return []; });
    renderPins();
    Pins.onChange((next) => { if (JSON.stringify(next) !== JSON.stringify(list)) { list = next; renderPins(); } }); // pinned from Seek or another tab
    Fx.magnify(dock);
    const shelf = el('span', { className: 'recent', 'aria-label': 'Recent tabs' });
    dock.append(shelf);
    const paint = () => recent().then((tabs) => renderRecent(shelf, tabs)).catch((e) => console.warn('seek: recent tabs failed:', e));
    paint();
    api.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.recent) paint(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
  }

  window.Dock = { render, pin, load };
})();
