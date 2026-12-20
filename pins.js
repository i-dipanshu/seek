// The dock's pins: one list in the extension's storage, shared by the new tab (dock.js) and Seek's panel, whose
// "Add to Dock" (⌘D) pins the selected page. storage.local, not localStorage: the panel runs in a frame inside web
// pages, where browsers may give it separate localStorage.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const KEY = 'pins', NAME_MAX = 40;
  const norm = (u) => u.replace(/\/+$/, '');
  // a tab's title is often "Page · Section · Site": a pin keeps the first part
  const short = (t) => { const s = (t || '').split(/\s+[·|–—-]\s+/)[0].trim(); return s.length > NAME_MAX ? `${s.slice(0, NAME_MAX - 1)}…` : s; };
  const site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

  // null until the list was first saved, so the new tab can start it from the most visited sites
  async function load() { return (await api.storage.local.get(KEY))[KEY] ?? null; }
  async function save(list) {
    try { await api.storage.local.set({ [KEY]: list }); return true; }
    catch (e) { console.warn('seek: pins not saved:', e); return false; }
  }
  // pin a page at the end, or before pin number `at`; false when it can't be pinned or already is
  async function add(item, at = null) {
    if (!item?.u || !/^https?:/.test(item.u)) return false;
    const list = (await load()) || [];
    if (list.some((p) => norm(p.u) === norm(item.u))) return false;
    list.splice(at ?? list.length, 0, { n: short(item.n) || site(item.u), u: item.u, fav: item.fav || '' });
    return save(list);
  }
  const onChange = (fn) => api.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[KEY]) fn(c[KEY].newValue || []); });

  window.Pins = { load, save, add, onChange, short, site, norm };
  // Seek's panel offers "Add to Dock" only while the new tab (which shows the dock) is on
  api.storage.sync.get('newtab').then(({ newtab }) => {
    if (newtab === false) return;
    const x = (window.SeekExtra ||= {});
    x.pin ||= add;
  }).catch((e) => console.warn('seek: settings unreadable:', e));
})();
