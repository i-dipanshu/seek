// The pane beside the list: a live screenshot of a tab, or what is known about a page, an answer or a command.
// Each selection cross-fades in; screenshots load from the background's store and settle into place.
(() => {
  const { el, glyph, favicon, when } = Dom;
  const AFFECTS_SHOWN = 6;
  const ENGINES = { Google: 'https://www.google.com/', Claude: 'https://claude.ai/', ChatGPT: 'https://chatgpt.com/' };
  const FILTER_ABOUT = {
    tabs: 'Every open tab, most recent first. ⇧↑ ⇧↓ select several, ⌘⌫ closes them.',
    history: 'Pages you visited in the last 90 days.', bookmarks: 'All your bookmarks, with their folders.',
    closed: 'Tabs you closed lately. ↵ reopens one with its back history.', commands: 'Everything Seek can do to this page and your tabs.',
  };
  let token = 0;
  let shots = new Map(); // tab id → screenshot, for this open

  function facts(pairs) {
    const rows = pairs.filter(([, v]) => v);
    return rows.length ? el('dl', { className: 'facts' }, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])) : null;
  }
  const safe = (t) => { try { return decodeURIComponent(t.replace(/\+/g, ' ')); } catch { return t; } };
  function address(u) {
    try { const x = new URL(u); return `${x.host.replace(/^www\./, '')}${x.pathname === '/' ? '' : decodeURI(x.pathname)}${safe(x.search)}${safe(x.hash)}`; }
    catch { return u || ''; }
  }
  const hero = (r) => el('div', { className: 'hero' }, List.icon(r));
  const name = (text, sub) => [el('div', { className: 'dn' }, text), sub ? el('div', { className: 'du' }, sub) : null];

  async function fill(box, r, my) {
    let src = shots.get(r.tab.id);
    if (src === undefined) { src = await Browser.shot(r.tab.id); shots.set(r.tab.id, src); }
    if (my !== token) return;
    box.classList.remove('loading');
    if (!src) {
      box.classList.add('none');
      box.append(List.icon(r), el('div', { className: 'hint' }, 'A preview appears after you visit this tab'));
      return;
    }
    const img = el('img', { src, alt: '', draggable: false });
    box.append(img);
    Motion.animate(img, [{ opacity: 0, transform: 'scale(1.02)' }, { opacity: 1, transform: 'none' }], 'smooth');
  }
  function tabCard(r, ctx, my) {
    const t = r.tab, shot = el('div', { className: 'shot loading' });
    fill(shot, r, my);
    const state = [t.pinned && 'Pinned', t.audible && (t.mutedInfo?.muted ? 'Muted' : 'Playing sound'), t.discarded && 'Asleep'].filter(Boolean).join(' · ');
    return el('div', { className: 'card' }, shot, ...name(t.title || r.n, address(r.u)),
      facts([['Viewed', r.current ? 'Now' : when(t.lastAccessed)], ['Window', t.windowId === ctx.here?.windowId ? 'This window' : 'Another window'],
        ['Unread', r.kind === 'tab' ? r.meta : ''], ['Matches', r.count ? `${r.count} line${r.count === 1 ? '' : 's'} hold your words` : ''], ['State', state]]));
  }
  function pageCard(r) {
    const s = Sites.searchFor(r);
    return el('div', { className: 'card centred' }, hero(r), ...name(r.n, address(r.u)), facts([
      ['Visits', r.visits ? String(r.visits) : ''], ['Last visit', r.kind === 'history' ? when(r.last) : ''],
      ['Typed', r.typed ? `${r.typed} time${r.typed === 1 ? '' : 's'}` : ''], ['Folder', r.path], ['Closed', r.kind === 'closed' ? when(r.last) : ''],
      ['Account', r.acct], ['Understood', r.said], ['Filter', r.query], ['Search', s ? `⇥ searches ${s.label}` : '']]));
  }
  function answerCard(r, ctx) {
    const d = r.detail || { big: r.n };
    const big = String(d.big || '');
    return el('div', { className: 'card answer' },
      el('div', { className: `big${big.length > 22 ? ' long' : ''}` }, big), d.sub ? el('div', { className: 'sub' }, d.sub) : null,
      facts(d.lines || []), d.pre ? el('pre', { className: 'pre' }, d.pre) : null,
      el('div', { className: 'hint' }, ctx.canPaste ? '↵ copies · ⌘↵ pastes into the page' : '↵ copies'));
  }
  function commandCard(r) {
    const tabs = r.affects || [];
    return el('div', { className: 'card centred' }, hero(r), ...name(r.n, r.about || (r.target ? r.target.title : '')),
      tabs.length ? el('div', { className: 'affects' }, tabs.slice(0, AFFECTS_SHOWN).map((t) => el('div', { className: 'af' },
        List.icon({ u: t.url }), el('span', {}, t.title || t.url))),
      tabs.length > AFFECTS_SHOWN ? el('div', { className: 'more' }, `and ${tabs.length - AFFECTS_SHOWN} more`) : null) : null);
  }
  function webCard(r) {
    const q = r.n.replace(/^[^“]*“|”$/g, '');
    return el('div', { className: 'card centred' }, el('div', { className: 'hero' }, List.icon({ u: ENGINES[r.engine] })),
      ...name(r.engine === 'Google' ? 'Search Google for' : `Ask ${r.engine}`, ''), el('div', { className: 'quote' }, q));
  }
  function build(r, ctx, my) {
    if (r.kind === 'tab' || r.kind === 'found') return tabCard(r, ctx, my);
    if (r.kind === 'answer') return answerCard(r, ctx);
    if (r.kind === 'command') return commandCard(r);
    if (r.kind === 'web') return webCard(r);
    if (r.kind === 'filter') return el('div', { className: 'card centred' }, hero(r), ...name(r.n, FILTER_ABOUT[r.filter]));
    return pageCard(r);
  }

  function show(pane, r, ctx) {
    const my = ++token;
    const node = r ? build(r, ctx, my) : el('div', { className: 'card' });
    const old = [...pane.children];
    pane.append(node);
    old.forEach((o) => { o.classList.add('leaving'); Motion.animate(o, [{ opacity: 1 }, { opacity: 0 }], { duration: 90, easing: 'linear' }).then(() => o.remove()); });
    Motion.animate(node, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 'snappy');
  }
  const reset = () => { shots = new Map(); };

  window.Detail = { show, reset, address };
})();
