// Seek's panel: what you type, what is selected, what runs, and opening and closing over the page. Rows come from
// engine.js, drawing from list.js and detail.js, actions from actions.js, keys from keys.js; overlay.js is the page.
(() => {
  const { el, glyph } = Dom;
  const $ = (s) => document.querySelector(s);
  const ui = { spot: $('#spot'), veil: $('.veil'), panel: $('.panel'), input: $('#q'), list: $('#list'), pane: $('#detail'),
    token: $('#token'), foot: $('#foot'), hints: $('#hints'), crumb: $('#crumb'), body: $('.body') };
  const S = { items: [], sections: [], sel: 0, picked: new Set(), token: null, open: false, page: {}, undo: null, recall: -1, seq: 0, ghost: null };
  const inFrame = Core.mode === 'frame';
  const FRESH_WAIT_MS = 120;   // wait this long for fresh tabs before drawing what was loaded last time
  const SETTLE_MS = 200;       // the open animation is over by then
  const INSIDE_PAUSE_MS = 220; // a pause this long searches the text of your open pages
  const REVEAL_AFTER_MS = 120; // the page gets its focus back before the match is selected
  const HISTORY_PAUSE_MS = 90; // a pause in typing this long asks the history for older pages
  const post = (msg) => window.parent.postMessage(msg, '*');
  // an empty new tab: the browser's own, or a new-tab page an extension (Seek's host, like a homepage) puts there
  const blank = (u) => !u || /^(chrome|edge):\/\/(newtab|new-tab-page)|^about:(blank|newtab)|^favorites:/.test(u)
    || (window.SeekExtra?.newTab?.(u) ?? false);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sameOriginParent = () => { try { return window.top !== window && window.top.location.origin === location.origin; } catch { return false; } };
  const fail = (e) => { console.warn('seek:', e); Hud.note(ui.foot, `Could not do that: ${e?.message || e}`); };
  const actions = (r) => Actions.forRow(r, ops, S.page);
  const primaryOf = (r) => { const a = actions(r)[0]; return a ? a.short || a.n : ''; };

  // ---------- drawing ----------
  function sections(text) {
    if (S.token?.type !== 'site') return Core.sections(text, S.token?.filter);
    const t = text.trim(), s = S.token;
    if (s.gh) return [{ id: 'scope', title: s.gh.repo || 'GitHub', items: GitHub.rows(t, Core.github(), s.gh.repo) }];
    if (s.chat) return [{ id: 'scope', title: s.label, items: Chats.rows(t, Core.chats(), s.chat.app) }];
    if (s.gw) return [{ id: 'scope', title: s.label, items: Google.rows(t, Core.google(), s.gw) }];
    const row = t ? { kind: 'go', id: 'scope:q', n: `Search ${s.label} for “${t}”`, u: s.url(t), iconUrl: s.home, raw: true, cta: 'Search' }
      : { kind: 'go', id: 'scope:home', n: `Open ${s.label}`, u: s.home, raw: true };
    return [{ id: 'scope', title: s.label, items: [row] }];
  }
  function update(keep = false) {
    // a late update keeps the selected row, unless it was the web fallback and real results have arrived above it
    const prev = keep ? S.items[S.sel] : null;
    const text = ui.input.value, my = ++S.seq, was = prev && prev.kind !== 'web' ? prev.id : null;
    S.sections = sections(text);
    S.items = List.render(ui.list, S.sections, S.token?.type === 'site' ? '' : text, primaryOf);
    if (S.items[0]?.kind === 'answer') Tour.mark('answer');
    const ids = new Set(S.items.map((r) => r.id));
    S.picked.forEach((id) => { if (!ids.has(id)) S.picked.delete(id); });
    List.mark(ui.list, S.picked);
    if (!keep) ui.list.scrollTop = 0;
    const at = was ? S.items.findIndex((r) => r.id === was) : -1;
    select(at >= 0 ? at : 0, { instant: !keep });
    ui.input.placeholder = S.token ? `Search ${S.token.label}` : 'Search tabs, history and the web';
    // older history is asked for once typing pauses, not on every keystroke
    clearTimeout(S.historyTimer);
    if (!keep && !S.token && text.trim().length >= 2) {
      S.historyTimer = setTimeout(() => Core.moreHistory(text).then((added) => { if (added && my === S.seq) update(true); }).catch(fail), HISTORY_PAUSE_MS);
    }
    clearTimeout(S.insideTimer);
    if (!keep && !S.token && text.trim().length >= 3) {
      // lines are drawn as tabs answer, and once more when all have
      const draw = () => { if (ui.input.value === text) update(true); };
      S.insideTimer = setTimeout(() => Core.inside(text, draw).then((added) => { if (added) draw(); }).catch(fail), INSIDE_PAUSE_MS);
    }
  }
  let raf = 0;
  function select(i, opts = {}) {
    S.sel = Math.max(0, Math.min(i, S.items.length - 1));
    const r = S.items[S.sel];
    List.select(ui.list, r ? S.sel : -1, opts);
    ui.input.setAttribute('aria-activedescendant', r ? `r${S.sel}` : '');
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => Detail.show(ui.pane, r, { here: Core.data.here, canPaste: S.page.canPaste }));
    footer(r);
  }
  const hint = (n, key, run) => el('button', { className: 'hint', tabIndex: -1, onclick: run }, el('span', {}, n), el('kbd', {}, key));
  function footer(r) {
    const acts = actions(r);
    let extra = acts.slice(1).filter((a) => a.key === '⌘↵' || a.key === '⇥').slice(0, 2).map((a) => hint(a.n, a.key, a.run));
    if (S.picked.size) extra = [hint(`Close ${S.picked.size} Tabs`, '⌘⌫', closePicked)];
    ui.hints.replaceChildren(...extra, ...(acts.length ? [el('span', { className: 'sep' }), hint('Actions', '⌘K', menu)] : []));
    ui.crumb.replaceChildren(glyph(S.token?.glyph || 'search', 'gl cg'), el('span', {}, S.token ? S.token.label : 'Seek'));
  }

  // ---------- what rows do ----------
  async function refresh() { await Core.load(); update(true); if (await Core.rest) update(true); }
  const ops = {
    // opening never waits on the browser: some (Orion) answer only once the new page has loaded, which left Seek up
    // for seconds. Seek closes at once and the tab is made meanwhile.
    open(r, where = 'new') {
      Core.learn(ui.input.value, r);
      const cur = Core.data.here;
      const w = where === 'new' && blank(cur?.url) ? 'here' : where;
      if (w === 'background') {
        Browser.open(r.u, w, cur).then(() => Hud.note(ui.foot, 'Opened in the background'), fail);
        return;
      }
      // over a new-tab page of this extension, the page itself navigates: no round trip through the browser at all
      if (!Browser.safe(r.u)) return fail(new Error('Seek opens only web addresses'));
      if (w === 'here' && inFrame && sameOriginParent()) {
        close({ instant: true, silent: true });
        window.top.location.href = r.u;
        return;
      }
      Browser.open(r.u, w, cur).catch(fail);
      close({ instant: true });
    },
    async switchTo(r) {
      Tour.mark('switch');
      Core.learn(ui.input.value, r);
      if (r.current) return close();
      await zoomInto(r);
      try { await Browser.go(r.tab); } catch (e) { return fail(e); }
      close({ instant: true });
    },
    // a line found inside a tab: go there, then select the words on the page
    async showIn(r) {
      Core.learn(ui.input.value, r);
      if (r.current) { close({ instant: true }); setTimeout(() => Browser.reveal(r.tab.id, r.q), REVEAL_AFTER_MS); return; }
      try { await Browser.go(r.tab); } catch (e) { return fail(e); }
      Browser.reveal(r.tab.id, r.q); // before closing: a toolbar popup stops running once it closes
      close({ instant: true });
    },
    async reopen(r) {
      Core.learn(ui.input.value, r);
      try { await Browser.reopen(r.sessionId); close(); } catch (e) { fail(e); }
    },
    async dock(r) {
      const added = await window.SeekExtra.pin({ u: r.u, n: r.n, fav: r.tab?.favIconUrl || '' });
      Hud.note(ui.foot, added ? `Added ${r.n} to the Dock` : 'Already in the Dock');
    },
    async copy(text, label = 'Copied') {
      try { await navigator.clipboard.writeText(text); } catch (e) { return fail(e); }
      close({ hud: label });
    },
    paste(text) {
      if (!inFrame) return ops.copy(text);
      post({ seek: 'paste', text });
      close({ instant: true, silent: true });
    },
    async closeTabs(tabs) {
      try { S.undo = await Browser.close(tabs); } catch (e) { return fail(e); }
      S.picked.clear();
      Hud.note(ui.foot, `Closed ${tabs.length} tab${tabs.length === 1 ? '' : 's'}`, true);
      await refresh();
    },
    async forget(r) {
      try { S.undo = await Browser.forget(r.u); } catch (e) { return fail(e); }
      Core.forget(r.u);
      Hud.note(ui.foot, 'Deleted from history', true);
      update(true);
    },
    async unmark(r) {
      try { S.undo = await Browser.unbookmark(r); } catch (e) { return fail(e); }
      Hud.note(ui.foot, 'Bookmark removed', true);
      await refresh();
    },
    async pin(t) { try { await Browser.pin(t); Hud.note(ui.foot, t.pinned ? 'Unpinned' : 'Pinned'); await refresh(); } catch (e) { fail(e); } },
    async mute(t) { try { await Browser.mute(t); Hud.note(ui.foot, t.mutedInfo?.muted ? 'Unmuted' : 'Muted'); await refresh(); } catch (e) { fail(e); } },
    async detach(tabs) { try { await Browser.detach(tabs); close({ instant: true }); } catch (e) { fail(e); } },
    // Quick Look grows the pane's picture at once, then swaps in the full-size one (kept apart so the pane decodes less)
    look() {
      Hud.look(ui.body, ui.pane.querySelector('.card:not(.leaving) .shot img'));
      const id = S.items[S.sel]?.tab?.id;
      if (id == null) return;
      Browser.full(id).then((src) => { const big = ui.body.querySelector('.look img'); if (src && big) big.src = src; }).catch(() => {});
    },
    scope(r) { const s = Sites.searchFor(r); if (s) enterScope(s); },
    filter(r) { setToken({ type: 'filter', filter: r.filter, label: r.n, glyph: r.glyph }); },
    async run(r) {
      Core.learn(ui.input.value, r);
      if (r.copy != null) return ops.copy(r.copy, r.affects ? `Copied ${r.affects.length} links` : 'Copied');
      try {
        const res = (await r.run()) || {};
        if (res.undo) S.undo = res.undo;
        if (!res.stay) return close(res.note ? { hud: res.note } : {});
        Hud.note(ui.foot, res.note || 'Done', Boolean(res.undo));
        await refresh();
      } catch (e) { fail(e); }
    },
  };
  // switching to a tab in this window: its screenshot grows to fill the page, then becomes the tab
  async function zoomInto(r) {
    const img = ui.pane.querySelector('.card:not(.leaving) .shot img');
    if (!inFrame || !img?.complete || Motion.reduced || r.tab.windowId !== Core.data.here?.windowId) return;
    const f = img.getBoundingClientRect(), from = { left: `${f.left}px`, top: `${f.top}px`, width: `${f.width}px`, height: `${f.height}px` };
    const ghost = el('img', { className: 'zoom', src: img.src, alt: '' });
    Object.assign(ghost.style, from);
    document.body.append(ghost);
    S.ghost = ghost;
    Motion.animate(ui.panel, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 150, easing: 'ease-out' });
    Motion.animate(ui.veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out' });
    const t = Motion.spring('snappy');
    Motion.animate(ghost, [{ ...from, borderRadius: '10px' }, { left: '0px', top: '0px', width: `${innerWidth}px`, height: `${innerHeight}px`, borderRadius: '0px' }], t);
    await sleep(t.duration * 0.72);
  }
  // the browser brings a restored tab to the front: come back to the page Seek is open over
  async function undo() {
    const fn = S.undo;
    if (!fn) return;
    S.undo = null;
    try {
      await fn();
      if (inFrame && Core.data.here) await Browser.go(Core.data.here);
      Hud.note(ui.foot, 'Restored');
      await refresh();
    } catch (e) { fail(e); }
  }
  function closePicked() {
    const tabs = S.items.filter((r) => S.picked.has(r.id) && r.kind === 'tab').map((r) => r.tab);
    if (tabs.length) ops.closeTabs(tabs);
  }
  function menu() {
    const r = S.items[S.sel];
    if (!r || Menu.shown) return Menu.close();
    Tour.mark('menu');
    Menu.open(ui.panel, actions(r), r.tab?.title || r.n, () => focus());
  }

  // ---------- the token before the text: a site to search inside (Tab) or a filter (/tabs) ----------
  function setToken(t) {
    S.token = t ? { ...t, saved: ui.input.value } : null;
    ui.token.hidden = !t;
    if (t) {
      ui.token.replaceChildren(t.iconUrl ? List.icon({ u: t.iconUrl }) : glyph(t.glyph || 'search', 'gl'), el('span', {}, t.label));
      Motion.animate(ui.token, [{ opacity: 0, transform: 'scale(.8) translateX(-6px)' }, { opacity: 1, transform: 'none' }], 'bouncy');
    }
    ui.input.value = '';
    update();
  }
  function enterScope(s) {
    Tour.mark('scope');
    const icon = ui.list.querySelector('.row.on .ic');
    setToken({ type: 'site', label: s.label, url: s.url, home: s.u, iconUrl: s.u, gh: s.gh, chat: s.chat, gw: s.gw });
    const to = ui.token.querySelector('.ic')?.getBoundingClientRect();
    if (icon && to && !Motion.reduced) Motion.fly(icon, to, { timing: 'snappy' }).then((g) => g?.remove());
  }
  function dropToken() {
    const saved = S.token?.saved || '';
    S.token = null;
    ui.token.hidden = true;
    ui.input.value = saved;
    update();
  }
  // Esc steps back one level: Quick Look, a multiple selection, the token, the text; then Seek closes
  function back() {
    if (Hud.looking) return Hud.unlook();
    if (S.picked.size) { S.picked.clear(); List.mark(ui.list, S.picked); return footer(S.items[S.sel]); }
    if (S.token) return dropToken();
    if (ui.input.value) { ui.input.value = ''; return update(); }
    close();
  }
  // ⇧↑ ⇧↓ over open tabs selects several; going back over a selected row lets it go
  function extend(d) {
    const cur = S.items[S.sel], next = S.items[S.sel + d];
    if (!next) return;
    if (cur?.kind === 'tab' && next.kind === 'tab') {
      if (S.picked.has(next.id) && S.picked.has(cur.id)) S.picked.delete(cur.id);
      else { S.picked.add(cur.id); S.picked.add(next.id); }
    }
    select(S.sel + d);
    List.mark(ui.list, S.picked);
    footer(S.items[S.sel]);
  }
  function recall() {
    const list = Core.queries();
    if (!list.length) return;
    S.recall = (S.recall + 1) % list.length;
    ui.input.value = list[S.recall];
    update();
    ui.input.select();
  }

  // ---------- opening and closing ----------
  function focus() { window.focus(); ui.input.focus({ preventScroll: true }); }
  // opened in the popup because the browser kept Seek out of a normal website: say how to let it in
  async function blockedHint() {
    const { blocked } = await (globalThis.browser || globalThis.chrome).storage.local.get('blocked').catch(() => ({}));
    if (!blocked || Date.now() - blocked.t > 5000 || !/^https?:/.test(blocked.url)) return;
    let site = '';
    try { site = new URL(blocked.url).hostname; } catch { /* shown without the name */ }
    Hud.note(ui.foot, `Seek can't open over ${site || 'this page'} yet: reload the page${blocked.why ? ` (${blocked.why})` : ''}`);
  }
  // the blurred page behind the panel; it can arrive a moment after the panel opens, and fades in
  // pre: already blurred by the background (a small picture, no CSS blur needed); builds that send the full screenshot
  // (Orion's Home) get the blur in CSS
  function setGlass(shot, pre = false) {
    const ok = typeof shot === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(shot);
    ui.panel.classList.toggle('glass', ok);
    ui.panel.classList.toggle('preblurred', ok && Boolean(pre));
    ui.spot.style.setProperty('--shot', ok ? `url("${shot}")` : 'none');
  }
  // how long an open took, from the shortcut (timed by overlay.js) to the rows being on screen: in the console
  function timed(t0, what) {
    if (!t0) return;
    requestAnimationFrame(() => setTimeout(() => console.debug(`seek: ${what} ${Date.now() - t0} ms after the shortcut`)));
  }
  // rows that arrive after the first draw are drawn once the open animation is over, so rebuilding can't drop its frames
  const later = (changed) => { if (changed) setTimeout(() => { if (S.open) update(true); }, SETTLE_MS); };
  async function opened({ text = '', shot = '', pre = false, canPaste = false, tabId = null, t0 = 0 } = {}) {
    S.page = { canPaste: Boolean(canPaste) };
    Core.host(tabId);
    if (!inFrame) blockedHint();
    setGlass(shot, pre);
    Tour.mark('open');
    if (!S.open) {
      S.open = true;
      Detail.reset();
      First.reveal(); // the box and its opening animation; already up when it was shown while the panel loaded
      // draw at once from what was loaded last time; only the very first open waits briefly for data
      const fresh = Core.load().catch(fail);
      if (Core.data.tabs.length || !(await Promise.race([fresh.then(() => true), sleep(FRESH_WAIT_MS)]))) {
        update();
        fresh.then(later); // fresh rows only when something changed
      } else update();
      timed(t0, 'rows drawn');
      fresh.then(() => Core.rest).then(later).catch(fail); // the history comes last
    }
    focus();
    if (text) { ui.input.value += text; update(); }
  }
  async function close({ hud = '', instant = false, silent = false } = {}) {
    if (!S.open) return;
    S.open = false;
    Menu.close(false);
    if (inFrame && !instant && !Motion.reduced) {
      Motion.animate(ui.veil, [{ opacity: 1 }, { opacity: 0 }], 'out');
      await Motion.animate(ui.panel, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.98)' }], 'out');
    }
    ui.spot.hidden = true;
    if (hud) { if (inFrame) post({ seek: 'release' }); await Hud.hud(hud); }
    reset();
    if (silent) return;
    if (inFrame) post({ seek: 'close' }); else window.close();
  }
  function reset() {
    if (Hud.looking) Hud.unlook();
    S.ghost?.remove();
    S.ghost = null;
    S.token = null;
    ui.token.hidden = true;
    S.picked.clear();
    S.recall = -1;
    S.undo = null;
    ui.input.value = '';
    ui.foot.classList.remove('noting');
  }

  window.Panel = { ui, S, ops, update, select, back, extend, recall, undo, menu, closePicked, dropToken, opened, setGlass, close, focus, actions, inFrame };
})();
