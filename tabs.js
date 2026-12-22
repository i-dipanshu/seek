// What the browser knows, for Seek: open tabs (with when each was last used), history (with visit counts),
// bookmarks (with their folder), recently closed tabs and top sites; and the tab operations Seek runs, with undo.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const HISTORY_DAYS = 90, HISTORY_MAX = 120, CLOSED_MAX = 25;
  const has = (k) => Boolean(api && api[k]);

  // the page Seek was opened over: the tab named by the background, else the active tab of the last focused normal
  // window (not Seek's own little window)
  async function here(id = null) {
    try {
      if (id != null) return await api.tabs.get(id);
      const win = await api.windows.getLastFocused({ windowTypes: ['normal'] });
      const [tab] = await api.tabs.query({ active: true, windowId: win.id });
      return tab || null;
    } catch (e) { console.warn('seek: no current tab:', e.message); return null; }
  }
  // times in milliseconds: Orion gives some in seconds, and Chrome gives closed tabs' in seconds
  const ms = (t) => (!t ? 0 : t < 1e11 ? t * 1000 : t);
  const tabRow = (t) => { t.lastAccessed = ms(t.lastAccessed); return { n: t.title || t.url, u: t.url, id: `t${t.id}`, kind: 'tab', tab: t, last: t.lastAccessed }; };
  async function tabs() { return has('tabs') ? (await api.tabs.query({})).filter((t) => t.url).map(tabRow) : []; }

  // q '' lists the most recent pages
  async function history(q, max = HISTORY_MAX) {
    if (!has('history')) return [];
    try {
      const items = await api.history.search({ text: q, startTime: Date.now() - HISTORY_DAYS * 864e5, maxResults: max });
      return items.filter((i) => i.url).map((i) => ({ n: i.title || i.url, u: i.url, id: `h${i.id}`, kind: 'history',
        visits: i.visitCount || 0, typed: i.typedCount || 0, last: ms(i.lastVisitTime) }));
    } catch (e) { console.warn('seek: history search failed:', e.message); return []; }
  }

  let marks = null; // bookmarks change rarely: read the tree once per panel
  async function bookmarks() {
    if (marks || !has('bookmarks')) return marks || [];
    const out = [];
    const walk = (nodes, path) => nodes.forEach((n) => {
      if (n.url) out.push({ n: n.title || n.url, u: n.url, id: `b${n.id}`, kind: 'bookmark', markId: n.id, path: path.join(' › ') });
      if (n.children) walk(n.children, n.title ? [...path, n.title] : path);
    });
    try { walk(await api.bookmarks.getTree(), []); } catch (e) { console.warn('seek: bookmarks unavailable:', e.message); }
    marks = out;
    return out;
  }
  async function closed() {
    if (!has('sessions')) return [];
    try {
      const list = await api.sessions.getRecentlyClosed({ maxResults: CLOSED_MAX });
      return list.filter((s) => s.tab && s.tab.url).map((s) => ({ n: s.tab.title || s.tab.url, u: s.tab.url, id: `c${s.tab.sessionId}`,
        kind: 'closed', sessionId: s.tab.sessionId, last: ms(s.lastModified) }));
    } catch (e) { console.warn('seek: recently closed unavailable:', e.message); return []; }
  }
  async function topSites() {
    if (!has('topSites')) return [];
    try { return (await api.topSites.get()).map((s, i) => ({ n: s.title || s.url, u: s.url, id: `s${i}`, kind: 'site', rank: i })); }
    catch (e) { console.warn('seek: top sites unavailable:', e.message); return []; }
  }
  const shot = async (tabId) => (await api.storage.local.get(`shot:${tabId}`))[`shot:${tabId}`] || '';
  const full = async (tabId) => (await api.storage.local.get(`full:${tabId}`))[`full:${tabId}`] || '';

  // ---------- operations ----------
  async function go(tab) {
    await api.tabs.update(tab.id, { active: true });
    await api.windows.update(tab.windowId, { focused: true }).catch(() => {});
  }
  // where: 'new' (focused new tab), 'background' (new tab, stay here), 'here' (replace the page Seek is over)
  // cur: the tab Seek is over, when the caller already knows it (asking the browser again costs time)
  // a bookmarklet or a pasted javascript:/data: address would run code: Seek never opens those
  const safe = (u) => typeof u === 'string' && !/^\s*(javascript|data|vbscript|blob):/i.test(u);
  async function open(url, where = 'new', cur = null) {
    if (!safe(url)) throw new Error('Seek opens only web addresses');
    cur ||= await here();
    if (where === 'here' && cur) return api.tabs.update(cur.id, { url });
    return api.tabs.create({ url, active: where !== 'background', ...(cur ? { windowId: cur.windowId, index: cur.index + 1 } : {}) });
  }
  // closing returns an undo: the browser restores the most recently closed tabs one by one
  async function close(list) {
    await api.tabs.remove(list.map((t) => t.id));
    return async () => { for (let i = 0; i < list.length; i++) await api.sessions.restore(); };
  }
  const reopen = (sessionId) => api.sessions.restore(sessionId);
  const pin = (t) => api.tabs.update(t.id, { pinned: !t.pinned });
  const mute = (t) => api.tabs.update(t.id, { muted: !t.mutedInfo?.muted });
  const reload = (t, hard = false) => api.tabs.reload(t.id, { bypassCache: hard });
  const duplicate = (t) => api.tabs.duplicate(t.id);
  async function detach(list) {
    const win = await api.windows.create({ tabId: list[0].id, focused: true });
    if (list.length > 1) await api.tabs.move(list.slice(1).map((t) => t.id), { windowId: win.id, index: -1 });
  }
  async function mergeWindows(into) {
    const all = await api.tabs.query({});
    const others = all.filter((t) => t.windowId !== into && !t.pinned).map((t) => t.id);
    if (others.length) await api.tabs.move(others, { windowId: into, index: -1 });
    return others.length;
  }
  async function forget(url) { // delete from history; undo puts the address back (its visit count is lost)
    await api.history.deleteUrl({ url });
    return () => api.history.addUrl({ url });
  }
  async function unbookmark(row) {
    const [node] = await api.bookmarks.get(row.markId);
    await api.bookmarks.remove(row.markId);
    marks = null;
    return () => api.bookmarks.create({ parentId: node.parentId, index: node.index, title: node.title, url: node.url }).then(() => { marks = null; });
  }
  async function bookmark(tab) {
    const found = await api.bookmarks.search({ url: tab.url });
    marks = null;
    if (found.length) { await api.bookmarks.remove(found[0].id); return false; }
    await api.bookmarks.create({ title: tab.title, url: tab.url });
    return true;
  }

  // ---------- the text of open pages: each page's Seek (overlay.js) answers with the lines that hold every word ----------
  const FIND_WAIT_MS = 800, FIND_TABS = 80; // a page slower than this is left out; at most this many pages are asked
  const sleep = (t) => new Promise((r) => setTimeout(r, t, null));
  // onHit: called with each page's answer as it arrives
  async function find(q, onHit = null) {
    if (!has('tabs')) return [];
    const list = (await api.tabs.query({})).filter((t) => /^https?:/.test(t.url || '') && !t.discarded).slice(0, FIND_TABS);
    const viaPage = (t) => api.tabs.sendMessage(t.id, { seek: 'find', q }).catch(() => null);
    // Orion drops the page's reply to a message, so there Seek reads the page with a one-off script instead
    const viaScript = (t) => api.scripting.executeScript({ target: { tabId: t.id }, func: findInPage, args: [q] })
      .then((r) => r?.[0]?.result ?? null).catch((e) => { console.warn('seek: no page text from', t.url, e.message); return null; });
    const ask = async (t) => {
      let r = await Promise.race([viaPage(t), sleep(FIND_WAIT_MS)]);
      if (r == null && has('scripting')) r = await Promise.race([viaScript(t), sleep(FIND_WAIT_MS)]);
      return r;
    };
    const res = await Promise.all(list.map(async (t) => {
      const r = await ask(t), hit = r?.count ? { tabId: t.id, ...r } : null;
      if (hit && onHit) onHit(hit);
      return hit;
    }));
    return res.filter(Boolean);
  }
  // runs inside the page, on its own: the same search as overlay.js's findText, and through it when the page has one
  // (it keeps the page's text between searches)
  function findInPage(q) {
    if (typeof window.__seek?.find === 'function') return window.__seek.find(q);
    const ws = String(q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (!ws.length || !document.body) return null;
    const hits = [];
    let count = 0;
    for (const line of (document.body.innerText || '').split(/\n+/)) {
      const flat = line.replace(/\s+/g, ' '), l = flat.toLowerCase();
      if (!ws.every((w) => l.includes(w))) continue;
      count++;
      if (hits.length < 3) { const at = l.indexOf(ws[0]), from = Math.max(0, at - 40), out = flat.slice(from, from + 140).trim();
        hits.push((from ? '\u2026' : '') + out + (from + 140 < flat.length ? '\u2026' : '')); }
    }
    return { hits, count };
  }
  const reveal = (tabId, q) => api.tabs.sendMessage(tabId, { seek: 'reveal', q }).catch((e) => console.warn('seek: could not show the match:', e.message));

  window.Browser = { here, tabs, history, bookmarks, closed, topSites, shot, full, go, open, close, reopen, pin, mute, reload, duplicate,
    detach, mergeWindows, forget, unbookmark, bookmark, find, reveal, safe };
})();
