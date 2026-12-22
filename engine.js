// Seek's engine: settings (Google logins, your links), what you picked before, the browser data loaded at each open,
// and the sections shown for what you typed. Matching is in match.js, browser calls in tabs.js.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const { quality, frecency, norm, hostOf, prep } = Match;
  const { mode } = First; // how the panel is shown, and the theme, are settled in first.js

  const GOOGLE_APPS = [
    { n: 'Mail', u: 'https://mail.google.com/mail/u/?authuser=', host: 'mail.google.com', k: 'gmail email inbox' },
    { n: 'Calendar', u: 'https://calendar.google.com/calendar/u/?authuser=', host: 'calendar.google.com', k: 'cal meetings events' },
    { n: 'Drive', u: 'https://drive.google.com/drive/u/?authuser=', host: 'drive.google.com', k: 'docs files' },
    { n: 'Meet', u: 'https://meet.google.com/?authuser=', host: 'meet.google.com', k: 'call video' },
  ];
  const LIMIT = { top: 3, tabs: 5, history: 5, inside: 4, suggest: 5, bookmarks: 3, closed: 3, commands: 4, recent: 6, zeroSuggest: 4, filter: 60 };
  const ORDER = [['tabs', 'Open Tabs'], ['suggest', 'Suggestions'], ['history', 'History'], ['inside', 'Inside Your Tabs'], ['bookmarks', 'Bookmarks'],
    ['closed', 'Recently Closed'], ['commands', 'Commands']];
  const FLOOR = { tab: 0.4, command: 0.85 }; // weakest match still shown; others need .55
  const FILTERS = [['tabs', 'Open Tabs', 'tabs', 'blue'], ['history', 'History', 'clock', 'indigo'], ['bookmarks', 'Bookmarks', 'star', 'orange'],
    ['closed', 'Recently Closed', 'undo', 'green'], ['commands', 'Commands', 'command', 'gray']]
    .map(([filter, n, glyph, color]) => ({ kind: 'filter', id: `f:${filter}`, n, filter, glyph, color, alias: [filter[0]] }));
  const GH_REPOS = 40; // repos you visited, offered as rows you can ⇥ into
  const INSIDE_MIN = 3; // letters typed before the text of your open pages is searched
  const PICK_PREFIX = 24, PICK_KEEP = 6, QUERIES_KEEP = 20, TOP_PICKS = 2, HISTORY_PRELOAD = 1500;
  const INSIDE_BATCH_MS = 60; // lines found inside tabs are drawn as tabs answer, at most this often
  const IDLE_WAIT_MS = 500, IDLE_SLICE_MS = 8, IDLE_SPARE_MS = 1; // idle work: start by, and how long one turn may run

  // ---------- settings, and what you picked: per typed prefix, plus the searches you ran (↑ brings them back) ----------
  let settings = { accounts: [], links: [] };
  let mem = { picks: {}, usage: {}, queries: [] };
  let src = null;
  const save = (k) => api.storage.local.set({ [k]: mem[k] }).catch((e) => console.warn('seek: could not save', k, e.message));
  const ready = Promise.all([
    api.storage.sync.get(['accounts', 'links']).then((s) => { settings = { accounts: s.accounts || [], links: s.links || [] }; }),
    api.storage.local.get(['picks', 'usage', 'queries']).then((s) => { mem = { picks: s.picks || {}, usage: s.usage || {}, queries: s.queries || [] }; }),
  ]).catch((e) => console.warn('seek: settings unavailable:', e));
  api.storage.onChanged.addListener((c, area) => {
    if (area !== 'sync' || !(c.accounts || c.links)) return;
    if (c.accounts) settings.accounts = c.accounts.newValue || [];
    if (c.links) settings.links = c.links.newValue || [];
    src = null;
  });
  const keyOf = (r) => (r.u ? norm(r.u) : r.id);
  const learned = (q, key) => (mem.picks[q] || {})[key] || 0;
  function learn(text, r) {
    const q = text.trim().toLowerCase(), key = keyOf(r);
    if (q && !r.raw) {
      for (let i = 1; i <= Math.min(q.length, PICK_PREFIX); i++) {
        const m = { ...mem.picks[q.slice(0, i)] };
        m[key] = (m[key] || 0) + 1;
        mem.picks[q.slice(0, i)] = Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, PICK_KEEP));
      }
      save('picks');
    }
    if (q) { mem.queries = [text.trim(), ...mem.queries.filter((x) => x !== text.trim())].slice(0, QUERIES_KEEP); save('queries'); }
    mem.usage[key] = (mem.usage[key] || 0) + 1;
    save('usage');
  }

  // ---------- browser data, read at each open; history older than the preload is asked per search ----------
  let data = { here: null, tabs: [], closed: [], bookmarks: [], top: [], recent: [], extra: new Map(), windows: 1 };
  // the tab Seek is open over, as the background named it; the toolbar popup and Seek's window use the active tab
  let hostId = null;
  const host = (id) => { hostId = Number.isInteger(id) ? id : null; };
  // a cheap fingerprint of what was read: when nothing changed since the last open, the rows built then are kept (rebuilding
  // them is the costliest step, tens of ms with a long history)
  const sig = (d) => [d.here?.id, d.tabs.map((r) => `${r.tab.id}${r.u}${r.n}${r.tab.pinned ? 1 : 0}${r.tab.audible ? 1 : 0}`).join('|'),
    d.closed.length, d.closed[0]?.u, d.bookmarks.length, d.top.length, d.recent.length, d.recent[0]?.u].join('#');
  let lastSig = '';
  function mark() {
    const now = sig(data), changed = now !== lastSig;
    lastSig = now;
    if (changed) src = null;
    return changed;
  }
  // Returns whether anything changed. The history is the slow answer (up to HISTORY_PRELOAD pages): load() doesn't wait
  // for it, so tabs draw first; `rest` resolves once it is in, again with whether anything changed.
  let rest = Promise.resolve(false), loads = 0;
  async function load() {
    const my = ++loads;
    const recent = Browser.history('', HISTORY_PRELOAD);
    const [here, tabs, closed, bookmarks, top] = await Promise.all([Browser.here(hostId), Browser.tabs(), Browser.closed(),
      Browser.bookmarks(), Browser.topSites()]);
    data = { ...data, here, tabs, closed, bookmarks, top, windows: new Set(tabs.map((r) => r.tab.windowId)).size };
    rest = recent.then((list) => {
      if (my !== loads) return false; // a later load's history is on its way
      data = { ...data, recent: list };
      return mark();
    });
    return mark();
  }
  // the text of your open pages: each page's Seek finds the lines with every word (overlay.js); nothing leaves the browser
  // onPart: called as tabs answer, so the first lines show without waiting for the slowest page
  let found = { q: '', rows: [] }, finds = 0;
  async function inside(text, onPart = null) {
    const q = text.trim().toLowerCase();
    if (q.length < INSIDE_MIN || q.startsWith('/')) return false;
    const my = ++finds, hits = [];
    const byId = new Map(data.tabs.map((r) => [r.tab.id, r]));
    const rowsOf = (list) => [...list].sort((a, b) => b.count - a.count).flatMap((f) => {
      const t = byId.get(f.tabId);
      return t ? f.hits.slice(0, 2).map((line, i) => ({ kind: 'found', id: `in:${f.tabId}:${i}`, n: line, u: t.u, tab: t.tab, q, meta: t.n,
        count: f.count, current: t.tab.id === data.here?.id })) : [];
    });
    let timer = 0;
    const part = (hit) => {
      hits.push(hit);
      if (!onPart || timer) return;
      timer = setTimeout(() => { timer = 0; if (my !== finds) return; found = { q, rows: rowsOf(hits) }; onPart(); }, INSIDE_BATCH_MS);
    };
    const all = await Browser.find(q, part);
    clearTimeout(timer);
    if (my !== finds) return false; // a later search has taken over
    found = { q, rows: rowsOf(all) };
    return found.rows.length > 0;
  }
  async function moreHistory(text) {
    const q = text.trim();
    if (q.length < 2 || q.startsWith('/')) return false;
    const known = new Set(data.recent.map((h) => norm(h.u)));
    let added = false;
    for (const h of await Browser.history(q)) {
      const k = norm(h.u);
      if (!known.has(k) && !data.extra.has(k)) { data.extra.set(k, h); added = true; }
    }
    if (added) src = null;
    return added;
  }

  // a page deleted from history leaves the rows at once, not at the next open
  function forget(u) {
    const k = norm(u);
    data.recent = data.recent.filter((h) => norm(h.u) !== k);
    data.extra.delete(k);
    src = null;
  }

  // every row, once per change of data: tabs carry the names of your links and logins, so either finds them
  function sources() {
    if (src) return src;
    const hereId = data.here?.id;
    const tabs = data.tabs.map((r) => ({ ...r, host: hostOf(r.u), current: r.tab.id === hereId, site: Sites.forHost(hostOf(r.u)) }));
    const open = new Map(tabs.map((r) => [norm(r.u), r]));
    // a build of Seek can bring its own logins and links (window.SeekExtra), ahead of the ones set in Settings
    const extra = window.SeekExtra?.settings?.() || {};
    const allAccounts = [...(extra.accounts || []), ...settings.accounts], allLinks = [...(extra.links || []), ...settings.links];
    const accounts = [], used = new Set();
    GOOGLE_APPS.forEach((a) => allAccounts.forEach((g) => {
      const email = g.email.toLowerCase(), base = { n: `${a.n} · ${g.label}`, k: `${a.k} ${email} google`, host: a.host, acct: email };
      const t = tabs.find((r) => !used.has(r.id) && r.host === a.host && (r.tab.title || '').toLowerCase().includes(email));
      if (!t) {
        const u = a.u + encodeURIComponent(g.email);
        accounts.push({ ...base, kind: 'account', id: `a:${a.n}:${email}`, u, uses: mem.usage[norm(u)] || 0 });
        return;
      }
      used.add(t.id);
      const unread = /\((\d+)\)/.exec(t.tab.title || '');
      Object.assign(t, base, { meta: unread ? `${unread[1]} unread` : '' });
    }));
    const links = [];
    allLinks.forEach((l) => {
      const k = norm(l.u), lh = hostOf(l.u);
      // a tab takes a link's words when it is that page or under it, or the link is the site's home: on github.com,
      // a repo link must not make every GitHub tab match its name
      const root = /^[^/]+\/\/[^/]+$/.test(k);
      tabs.filter((r) => r.host === lh && (root || norm(r.u).startsWith(k))).forEach((r) => { r.k = `${r.k || ''} ${l.n} ${l.k || ''}`; });
      if (!open.has(k)) links.push({ kind: 'link', id: `l:${k}`, n: l.n, u: l.u, k: l.k, uses: mem.usage[k] || 0 });
    });
    const openHosts = new Set(tabs.map((r) => r.host)), linkHosts = new Set(links.map((l) => hostOf(l.u)));
    const sites = Sites.rows().filter((s) => !openHosts.has(s.host) && (s.always || !linkHosts.has(s.host)))
      .map((s) => ({ kind: 'site', id: `s:${s.host}`, n: s.n, u: s.home, k: s.k, host: s.host, site: s, uses: mem.usage[norm(s.home)] || 0 }));
    const marked = new Map(data.bookmarks.map((b) => [norm(b.u), b]));
    const seen = new Set(open.keys()), hist = [];
    for (const h of [...data.recent, ...data.extra.values()]) {
      const k = norm(h.u), b = marked.get(k);
      if (seen.has(k)) continue;
      seen.add(k);
      hist.push(b ? { ...h, starred: true, path: b.path, k: b.n } : h);
    }
    const marks = data.bookmarks.filter((b) => !seen.has(norm(b.u)));
    const closed = data.closed.filter((c) => !open.has(norm(c.u)));
    const gh = GitHub.context([...tabs, ...hist, ...allLinks], data.here);
    const repos = gh.idx.repos.slice(0, GH_REPOS).map((r) => ({ u: `https://github.com/${r.full}`, r }))
      .filter(({ u }) => !open.has(norm(u)) && !links.some((l) => norm(l.u) === norm(u)))
      .map(({ u, r }) => ({ kind: 'link', id: `gh:r:${r.full}`, n: r.full, u, k: 'github repo', gh: r.full, meta: 'Repository', uses: mem.usage[norm(u)] || 0 }));
    const chats = Chats.index([...tabs, ...hist]), gw = Google.context([...tabs, ...hist], allAccounts);
    src = { tabs, accounts, links, sites, hist, marks, closed, commands: Commands.list(context()), open, gh, repos, chats, gw };
    warm(src);
    return src;
  }
  // the words of every row are worked out while nothing else is going on, a few at a time, so the first letter typed
  // doesn't wait for them (match.js would otherwise do it for all rows on that keystroke)
  const idle = globalThis.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: IDLE_WAIT_MS })
    : (fn) => setTimeout(() => { const t = performance.now(); fn({ timeRemaining: () => IDLE_SLICE_MS - (performance.now() - t) }); }, IDLE_SLICE_MS);
  function warm(s) {
    const rows = [s.tabs, s.hist, s.accounts, s.links, s.repos, s.sites, s.marks, s.closed, s.commands].flat();
    let i = 0;
    const step = (deadline) => {
      if (s !== src) return; // the rows were rebuilt: that build warms its own
      do prep(rows[i++]); while (i < rows.length && deadline.timeRemaining() > IDLE_SPARE_MS);
      if (i < rows.length) idle(step);
    };
    if (rows.length) idle(step);
  }
  // ahead of the first open (the panel is loaded early in the tab you are looking at): read the browser and build the rows
  const preload = () => load().then(() => rest).then(() => idle(() => { sources(); }));
  const context = () => ({ here: data.here, tabs: data.tabs.map((r) => r.tab), closed: data.closed, windows: data.windows, mode,
    marked: new Set(data.bookmarks.map((b) => norm(b.u))) });

  function scored(list, q) {
    const out = [];
    for (const r of list) {
      const s = quality(r, q);
      if (s < (FLOOR[r.kind] ?? 0.55)) continue;
      r._q = s;
      r._s = s + frecency(r) + Math.min(learned(q, keyOf(r)), 3) * 0.3 - (r.current ? 0.3 : 0);
      out.push(r);
    }
    return out.sort((a, b) => b._s - a._s);
  }

  // ---------- sections ----------
  const HOSTLIKE = /^(localhost|\d{1,3}(\.\d{1,3}){3}|([a-z0-9-]+\.)+[a-z]{2,})(:\d+)?([/?#]\S*)?$/i;
  function asUrl(text) {
    if (/\s/.test(text)) return null;
    if (/^(https?|file):\/\/\S+$/i.test(text)) return text;
    if (!HOSTLIKE.test(text)) return null;
    return `${/^(localhost|\d)/i.test(text) ? 'http' : 'https'}://${text}`;
  }
  // first: a keyword ("g x"), something pasted, an instant answer, an address (or its open tab)
  function lead(text, s) {
    const gh = GitHub.trigger(text);
    if (gh != null) return { rows: GitHub.rows(gh, s.gh), only: true, title: 'GitHub' };
    // with words after it ("claude kafka", "mail from rahul") a pack answers alone; the bare word ("claude", "sheet")
    // puts its rows on top and keeps the usual results, so an open tab or link of that name still shows
    const words = /\s/.test(text.trim());
    if (Chats.trigger(text)) { const rows = Chats.rows(text, s.chats); return words ? { rows, only: true, title: 'Chats' } : { rows }; }
    const g = Google.rows(text, s.gw);
    if (g?.length) return words ? { rows: g, only: true, title: /^(mail|gmail|email|inbox)/i.test(text.trim()) ? 'Gmail' : 'Google Drive' } : { rows: g };
    const keyed = Commands.keyword(text);
    if (keyed.length) return { rows: keyed, only: true };
    const rows = [...GitHub.recognize(text, s.gh), ...Commands.recognize(text), ...Answers.instant(text)];
    const url = asUrl(text.trim());
    if (url) {
      const t = s.open.get(norm(url));
      if (t) rows.unshift(t);
      if (!rows.some((r) => r.kind === 'go')) rows.push({ kind: 'go', id: `go:${url}`, n: url.replace(/^https?:\/\/(www\.)?/, ''), u: url, raw: true });
    }
    return { rows };
  }
  const enc = encodeURIComponent;
  const web = (t) => ({ id: 'web', title: 'Ask or Search', items: [
    { kind: 'web', id: 'web:google', n: `Search Google for “${t}”`, u: `https://www.google.com/search?q=${enc(t)}`, engine: 'Google', raw: true },
    { kind: 'web', id: 'web:claude', n: `Ask Claude “${t}”`, u: `https://claude.ai/new?q=${enc(t)}`, engine: 'Claude', raw: true },
    { kind: 'web', id: 'web:chatgpt', n: `Ask ChatGPT “${t}”`, u: `https://chatgpt.com/?q=${enc(t)}`, engine: 'ChatGPT', raw: true },
  ] });
  // before typing: the tabs you were just on (↵ goes back to the last one), places you use, and this page
  function zero(s) {
    const recent = s.tabs.filter((r) => !r.current).sort((a, b) => b.last - a.last).slice(0, LIMIT.recent);
    const taken = new Set(s.open.keys());
    const suggest = [...[...s.links].sort((a, b) => b.uses - a.uses), ...data.top.map((t) => ({ ...t, kind: 'page' }))]
      .filter((r) => !taken.has(norm(r.u)) && (taken.add(norm(r.u)), true)).slice(0, LIMIT.zeroSuggest);
    const page = ['cmd:copy-link', 'cmd:copy-md', 'cmd:pin'].map((id) => s.commands.find((c) => c.id === id)).filter(Boolean);
    return [{ id: 'recent', title: 'Recent Tabs', items: recent }, { id: 'suggest', title: 'Suggestions', items: suggest },
      { id: 'page', title: 'This Page', items: page }].filter((x) => x.items.length);
  }
  function filtered(s, filter, q) {
    const pool = { tabs: s.tabs, history: s.hist, bookmarks: s.marks, closed: s.closed, commands: s.commands }[filter] || [];
    const items = q ? scored(pool, q) : [...pool].sort((a, b) => (b.last || 0) - (a.last || 0));
    return [{ id: filter, title: FILTERS.find((f) => f.filter === filter).n, items: items.slice(0, LIMIT.filter) }];
  }
  function sections(text, filter) {
    const q = text.trim().toLowerCase(), s = sources();
    if (filter) return filtered(s, filter, q);
    if (!q) return zero(s);
    if (q.startsWith('/')) return [{ id: 'filters', title: 'Filters', items: FILTERS.filter((f) => q.length < 2 || quality(f, q.slice(1)) >= 0.85) }];
    const head = lead(text, s);
    if (head.only) return [{ id: 'top', title: head.title || 'Top Hit', items: head.rows }, web(text.trim())];
    const groups = { tabs: scored(s.tabs, q), history: scored(s.hist, q), suggest: scored([...s.accounts, ...s.links, ...s.repos, ...s.sites], q),
      bookmarks: scored(s.marks, q), closed: scored(s.closed, q), commands: scored(s.commands, q), inside: found.q === q ? found.rows : [] };
    let top = head.rows;
    if (!top.length) { // a habit (picked twice for this) or an exact alias becomes the top hit
      const best = Object.values(groups).flat().filter((r) => learned(q, keyOf(r)) >= TOP_PICKS || r._q >= 1.2).sort((a, b) => b._s - a._s)[0];
      if (best) top = [best];
    }
    // a page shows once: by row and by address (a repo row and its history row)
    const used = new Set(top.flatMap((r) => [r.id, keyOf(r)])), out = [];
    if (top.length) out.push({ id: 'top', title: 'Top Hit', items: top.slice(0, LIMIT.top) });
    ORDER.forEach(([id, title]) => {
      const items = groups[id].filter((r) => !used.has(r.id) && (id === 'inside' || !used.has(keyOf(r)))).slice(0, LIMIT[id]);
      items.forEach((r) => { used.add(r.id); used.add(keyOf(r)); });
      if (items.length) out.push({ id, title, items });
    });
    out.push(web(text.trim()));
    return out;
  }

  window.Core = { mode, ready, host, load, preload, moreHistory, inside, forget, sections, learn, keyOf, context, filters: FILTERS, github: () => sources().gh,
    chats: () => sources().chats, google: () => sources().gw,
    get data() { return data; }, get rest() { return rest; }, queries: () => mem.queries };
})();
