// Seek's background. The shortcut takes a picture of the page (for the panel's glass) and shows Seek over it; on pages
// no extension may cover it opens the toolbar popup instead. It also keeps a screenshot of each tab for the preview:
// only the visible tab can be captured, so one is taken when you switch to a tab and when it finishes loading.
const api = globalThis.browser || globalThis.chrome;
const KEEP = 40;            // tabs whose screenshots are kept
const SETTLE_MS = 450;      // let the page paint before capturing
const SHOT_GAP_MS = 520;
const FRESH_SHOT_MS = 20000; // a page captured this recently isn't captured again    // Chrome allows two captures a second
const WINDOW = { width: 780, height: 476 }; // Seek's own window, where neither the page nor the popup can be used
let lastCapture = 0, queue = Promise.resolve();
const shotAt = new Map(), pending = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// previews take turns, at most two captures a second (Chrome's limit)
function capture(windowId, opts) {
  const run = queue.then(async () => {
    const wait = lastCapture + SHOT_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCapture = Date.now();
    return api.tabs.captureVisibleTab(windowId, opts);
  });
  queue = run.catch(() => {});
  return run;
}

// pages no extension may run in: the browser's own, its web store, extension pages
const closedToUs = (url) => !url || /^(chrome|edge|about|devtools|view-source|chrome-extension|moz-extension|chrome-search):/i.test(url)
  || /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/.test(url);

async function openWindow() {
  const win = await api.windows.getLastFocused().catch(() => null);
  const left = win ? Math.round(win.left + (win.width - WINDOW.width) / 2) : undefined;
  const top = win ? Math.round(win.top + win.height * 0.15) : undefined;
  await api.windows.create({ url: api.runtime.getURL('panel.html?window'), type: 'popup', focused: true, ...WINDOW, left, top });
}
// the toolbar popup works on every page; it is set only while opening, so a click elsewhere still shows Seek over the page
async function openPopup(tab) {
  try {
    await api.action.setPopup({ tabId: tab.id, popup: 'panel.html?popup' });
    await api.action.openPopup({ windowId: tab.windowId });
  } catch (e) {
    console.warn('seek: no popup here, opening a window:', e.message);
    await openWindow();
  } finally {
    api.action.setPopup({ tabId: tab.id, popup: '' }).catch(() => {});
  }
}

// the glass behind the panel is the tab's stored preview: taking a fresh picture first made Seek slow to appear
// (and one taken after would show the panel itself). It is sent just after the panel opens.
async function glass(tab) {
  return (await api.storage.local.get(`glass:${tab.id}`))[`glass:${tab.id}`] || '';
}
// Seek's own new tab hosts the panel itself (home.html loads overlay.js); browsers may report it as their new-tab address
const NEW_TAB = /^(chrome:\/\/newtab\/?|about:newtab|about:home)$/;
const homepage = (url) => Boolean(url) && (url.startsWith(api.runtime.getURL('home.html')) || NEW_TAB.test(url));
// deliver a message to the page's overlay.js, adding it first if the page has none (opened before Seek loaded). A page
// still loading may not take the script or answer at once, so it gets a few short retries. Returns why it failed, or ''.
// put Seek into a page that was open before the extension loaded (content scripts reach only pages loaded after)
const inject = (tabId, file) => api.scripting.executeScript({ target: { tabId }, files: [file] });
const REACH_TRIES = 4, REACH_GAP_MS = 150;
async function reach(tab, msg) {
  let why = '';
  for (let i = 0; i < REACH_TRIES; i++) {
    try { await api.tabs.sendMessage(tab.id, msg); return ''; } catch (e) { why = e.message; }
    if (i === 0) await inject(tab.id, 'overlay.js').catch((e) => { why = e.message; });
    else await sleep(REACH_GAP_MS);
  }
  return why;
}
async function toggleSearch() {
  const [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return;
  if (homepage(tab.url)) {
    try { return await api.runtime.sendMessage({ seek: 'toggle', forTab: tab.id }); }
    catch { return openPopup(tab); } // Seek's new tab is off: the browser's own is showing
  }
  if (closedToUs(tab.url)) return openPopup(tab);
  // one message: the page opens or closes Seek itself (no round trip to ask first); a page opened before the extension
  // loaded has no overlay.js yet and gets it now
  const msg = { seek: 'toggle', tabId: tab.id };
  const why = await reach(tab, msg);
  if (why) {
    // usually the browser has not let the extension into this site: the panel says so
    console.warn('seek: cannot show over', tab.url, why);
    await api.storage.local.set({ blocked: { url: tab.url, t: Date.now(), why } });
    return openPopup(tab);
  }
  const shot = await glass(tab);
  if (shot) api.tabs.sendMessage(tab.id, { seek: 'shot', shot, pre: true }).catch(() => {});
}
api.commands.onCommand.addListener((name) => { if (name === 'toggle-search') toggleSearch(); });
api.action.onClicked.addListener(() => toggleSearch());

// ---------- previews ----------
// each capture is kept at four sizes, so nothing decodes more pixels than it shows: full (Quick Look), shot (the
// detail pane), thumb (the dock), glass (a small pre-blurred picture behind the panel, shown without a CSS blur)
const SIZES = [['full', 1600, 0.9], ['shot', 960, 0.85], ['thumb', 256, 0.8]];
const GLASS = { tiny: 40, w: 160, saturate: 1.8, quality: 0.8 };
function canvasOf(src, w, h = Math.max(1, Math.round((src.height / src.width) * w))) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#fff'; // see-through pages would turn black in a JPEG
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return c;
}
async function dataUrl(canvas, quality) {
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(bin)}`;
}
// blur without a filter: shrink to a few dozen pixels, then smooth scaling spreads them back out; colour is boosted
// the way macOS glass does it, pixel by pixel (cheap at this size, and the same in every browser)
async function glassOf(bmp) {
  const c = canvasOf(canvasOf(bmp, GLASS.tiny), GLASS.w), g = c.getContext('2d');
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const grey = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, grey + (d[i + k] - grey) * GLASS.saturate));
  }
  g.putImageData(img, 0, 0);
  return dataUrl(c, GLASS.quality);
}
async function sized(raw) {
  const bmp = await createImageBitmap(await (await fetch(raw)).blob());
  const out = {};
  for (const [key, w, q] of SIZES) out[key] = await dataUrl(canvasOf(bmp, Math.min(w, bmp.width)), q);
  out.glass = await glassOf(bmp);
  return out;
}
// store a capture as the tab's preview; only the most recent KEEP tabs keep theirs
const KINDS = ['full', 'shot', 'thumb', 'glass'];
const keysOf = (id) => KINDS.map((k) => `${k}:${id}`);
async function keep(tab, raw) {
  shotAt.set(tab.id, { t: Date.now(), url: tab.url });
  const { order = [] } = await api.storage.local.get('order');
  const next = [tab.id, ...order.filter((id) => id !== tab.id)];
  let pics;
  try { pics = await sized(raw); } catch (e) { console.warn('seek: no preview, resizing failed:', e.message); return; }
  await api.storage.local.set({ ...Object.fromEntries(KINDS.map((k) => [`${k}:${tab.id}`, pics[k]])), order: next.slice(0, KEEP) });
  const dropped = next.slice(KEEP).flatMap(keysOf);
  if (dropped.length) await api.storage.local.remove(dropped);
}
// one waiting preview per tab; a capture shows whatever is in front, so the tab must still be in front after it
async function shoot(tabId) {
  if (pending.has(tabId)) return;
  pending.add(tabId);
  try {
    await sleep(SETTLE_MS);
    const tab = await api.tabs.get(tabId).catch(() => null);
    if (!tab?.active || closedToUs(tab.url)) return;
    // the same page captured moments ago: keep that picture rather than encode another
    const last = shotAt.get(tabId);
    if (last && last.url === tab.url && Date.now() - last.t < FRESH_SHOT_MS) return;
    const raw = await capture(tab.windowId, { format: 'jpeg', quality: 95 }); // a PNG of a Retina screen is slow to encode
    if ((await api.tabs.get(tabId).catch(() => null))?.active) await keep(tab, raw);
  } catch (e) {
    console.warn('seek: no preview for tab', tabId, e.message);
  } finally {
    pending.delete(tabId);
  }
}
// ---------- the new tab's recent tabs: the last pages you looked at, newest first ----------
const RECENT_KEEP = 12;
const recentList = async () => (await api.storage.local.get('recent')).recent || [];
async function remember(tabId) {
  const tab = await api.tabs.get(tabId).catch(() => null);
  if (!tab || closedToUs(tab.url) || homepage(tab.url)) return;
  const entry = { id: tab.id, windowId: tab.windowId, url: tab.url, title: tab.title || tab.url, fav: tab.favIconUrl || '', t: Date.now() };
  await api.storage.local.set({ recent: [entry, ...(await recentList()).filter((r) => r.id !== tab.id)].slice(0, RECENT_KEEP) });
}

api.tabs.onActivated.addListener(({ tabId }) => { shoot(tabId); remember(tabId); });
api.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.status === 'complete' && tab.active) { shoot(tabId); remember(tabId); }
});
api.tabs.onRemoved.addListener(async (tabId) => {
  shotAt.delete(tabId);
  await api.storage.local.set({ recent: (await recentList()).filter((r) => r.id !== tabId) });
  const { order = [] } = await api.storage.local.get('order');
  await api.storage.local.set({ order: order.filter((id) => id !== tabId) });
  await api.storage.local.remove(keysOf(tabId));
});

// ---------- calls the panel can't make itself (Firefox: a panel framed in a website has no tabs or history; bridge.js) ----------
const RPC = {
  tabs: ['query', 'get', 'update', 'create', 'remove', 'reload', 'duplicate', 'move', 'sendMessage'],
  windows: ['getLastFocused', 'update', 'create'],
  history: ['search', 'deleteUrl', 'addUrl'],
  bookmarks: ['getTree', 'get', 'remove', 'create', 'search'],
  sessions: ['getRecentlyClosed', 'restore'],
  topSites: ['get'],
};
api.runtime.onMessage.addListener((m, sender) => {
  if (m?.seek !== 'rpc') return;
  // only Seek's own pages, never a website's content script, and only these calls
  if (!sender.url?.startsWith(api.runtime.getURL('')) || !RPC[m.ns]?.includes(m.fn)) {
    console.warn('seek: refused', m.ns, m.fn, 'from', sender.url);
    return Promise.reject(new Error('not allowed'));
  }
  return api[m.ns][m.fn](...(m.args || []));
});

// ---------- first run: everything works the moment Seek is installed, with no reloads ----------
const WEB = /^https?:/;
// every open page gets Seek now, and each window's visible tab gets its preview
async function warmUp() {
  const tabs = await api.tabs.query({});
  await Promise.all(tabs.filter((t) => WEB.test(t.url || '') && !t.discarded)
    .map((t) => inject(t.id, 'overlay.js').catch((e) => console.warn('seek: not in', t.url, e.message))));
  for (const t of tabs.filter((x) => x.active)) await shoot(t.id);
}
// Gmail puts the address in its tab titles ("Inbox (3) - me@example.com - Gmail"): offer those accounts at once
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
function labelFor(email, all) {
  const [user, domain] = email.split('@');
  const org = domain.split('.')[0];
  const free = /^(gmail|googlemail)$/.test(org);
  const clash = all.filter((e) => e.split('@')[1] === domain).length > 1;
  const name = free || clash ? user : org;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
async function findAccounts() {
  const { accounts = [] } = await api.storage.sync.get('accounts');
  if (accounts.length) return accounts;
  const seen = await api.history.search({ text: 'mail.google.com', startTime: 0, maxResults: 1000 });
  const open = await api.tabs.query({ url: '*://mail.google.com/*' });
  const emails = [...new Set([...open, ...seen].map((x) => (x.title || '').match(EMAIL)?.[0]?.toLowerCase()).filter(Boolean))];
  const found = emails.map((email) => ({ label: labelFor(email, emails), email }));
  if (found.length) await api.storage.sync.set({ accounts: found, accountsFound: true });
  return found;
}
api.runtime.onInstalled.addListener(async ({ reason }) => {
  try {
    await warmUp();
    if (reason !== 'install') {
      // people updating already know Seek: no tour for them
      const { tour } = await api.storage.local.get('tour');
      if (!tour) await api.storage.local.set({ tour: { all: Date.now() } });
      return;
    }
    await findAccounts().catch((e) => console.warn('seek: accounts not found:', e));
    await api.tabs.create({ url: api.runtime.getURL('home.html?welcome') });
  } catch (e) {
    console.warn('seek: first run:', e);
  }
});
