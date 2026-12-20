// Seek's background. The shortcut takes a picture of the page (for the panel's glass) and shows Seek over it; on pages
// no extension may cover it opens the toolbar popup instead. It also keeps a screenshot of each tab for the preview:
// only the visible tab can be captured, so one is taken when you switch to a tab and when it finishes loading.
const api = globalThis.browser || globalThis.chrome;
const KEEP = 40;            // tabs whose screenshots are kept
const SHOT_WIDTH = 1600;    // preview width in px: the detail pane and Quick Look stay sharp on a Retina screen
const SETTLE_MS = 450;      // let the page paint before capturing
const SHOT_GAP_MS = 520;    // Chrome allows two captures a second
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
  return (await api.storage.local.get(`shot:${tab.id}`))[`shot:${tab.id}`] || '';
}
// Seek's own new tab hosts the panel itself (home.html loads overlay.js); browsers may report it as their new-tab address
const NEW_TAB = /^(chrome:\/\/newtab\/?|about:newtab|about:home)$/;
const homepage = (url) => Boolean(url) && (url.startsWith(api.runtime.getURL('home.html')) || NEW_TAB.test(url));
// deliver a message to the page's overlay.js, adding it first if the page has none (opened before Seek loaded). A page
// still loading may not take the script or answer at once, so it gets a few short retries. Returns why it failed, or ''.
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
  if (shot) api.tabs.sendMessage(tab.id, { seek: 'shot', shot }).catch(() => {});
}
api.commands.onCommand.addListener((name) => { if (name === 'toggle-search') toggleSearch(); });
api.action.onClicked.addListener(() => toggleSearch());

// ---------- previews ----------
async function shrink(dataUrl) {
  try {
    const bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const w = Math.min(SHOT_WIDTH, bmp.width), h = Math.round((bmp.height / bmp.width) * w);
    const canvas = new OffscreenCanvas(w, h), g = canvas.getContext('2d');
    g.fillStyle = '#fff'; // see-through pages would turn black in a JPEG
    g.fillRect(0, 0, w, h);
    g.drawImage(bmp, 0, 0, w, h);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:image/jpeg;base64,${btoa(bin)}`;
  } catch (e) {
    console.warn('seek: kept the full-size preview, shrinking failed:', e.message);
    return dataUrl;
  }
}
// store a capture as the tab's preview; only the most recent KEEP tabs keep theirs
async function keep(tab, raw) {
  shotAt.set(tab.id, Date.now());
  const { order = [] } = await api.storage.local.get('order');
  const next = [tab.id, ...order.filter((id) => id !== tab.id)];
  await api.storage.local.set({ [`shot:${tab.id}`]: await shrink(raw), order: next.slice(0, KEEP) });
  const dropped = next.slice(KEEP).map((id) => `shot:${id}`);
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
  await api.storage.local.remove(`shot:${tabId}`);
});
