// Seek's background. The shortcut takes a picture of the page (for the panel's glass) and shows Seek over it; on pages
// no extension may cover it opens the toolbar popup instead. It also keeps a screenshot of each tab for the preview:
// only the visible tab can be captured, so one is taken when you switch to a tab and when it finishes loading.
const api = globalThis.chrome || globalThis.browser;
const KEEP = 40;            // tabs whose screenshots are kept
const SHOT_WIDTH = 1600;    // preview width in px: the detail pane and Quick Look stay sharp on a Retina screen
const SETTLE_MS = 450;      // let the page paint before capturing
const SHOT_GAP_MS = 520;    // Chrome allows two captures a second
const REUSE_MS = 1500;      // a preview this fresh can stand in for the glass picture
const GLASS_QUALITY = 85;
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

// a picture of the page for the glass, taken ahead of any waiting preview; if a capture was just taken (the browser's
// limit) a preview of this tab that fresh stands in, else the panel is solid this time
async function glass(tab) {
  if (Date.now() - lastCapture < SHOT_GAP_MS) {
    if (Date.now() - (shotAt.get(tab.id) || 0) > REUSE_MS) return '';
    return (await api.storage.local.get(`shot:${tab.id}`))[`shot:${tab.id}`] || '';
  }
  lastCapture = Date.now();
  try {
    const raw = await api.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: GLASS_QUALITY });
    keep(tab, raw);
    return raw;
  } catch (e) {
    console.warn('seek: no glass picture:', e.message);
    return '';
  }
}
// put overlay.js into a page opened before the extension (re)loaded; Orion may offer only the older tabs.executeScript
async function inject(tabId, file) {
  try { await api.scripting.executeScript({ target: { tabId }, files: [file] }); }
  catch (e) {
    if (!api.tabs.executeScript) throw e;
    console.warn('seek: scripting failed, trying tabs.executeScript:', e.message);
    await api.tabs.executeScript(tabId, { file: `/${file}` });
  }
}
async function toggleSearch() {
  const [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return;
  if (closedToUs(tab.url)) return openPopup(tab);
  let state = null;
  try { state = await api.tabs.sendMessage(tab.id, { seek: 'query' }); } catch { /* no overlay.js in this page yet */ }
  if (!state) {
    try { await inject(tab.id, 'overlay.js'); }
    catch (e) {
      // usually the browser has not let the extension into this site: the panel says so
      console.warn('seek: cannot show over', tab.url, e.message);
      await api.storage.local.set({ blocked: { url: tab.url, t: Date.now(), why: e.message } });
      return openPopup(tab);
    }
    state = { open: false };
  }
  if (state.open) return api.tabs.sendMessage(tab.id, { seek: 'close' }).catch(() => {});
  const shot = await glass(tab);
  return api.tabs.sendMessage(tab.id, { seek: 'open', shot, tabId: tab.id }).catch((e) => console.warn('seek: could not open over', tab.url, e.message));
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
    const raw = await capture(tab.windowId, { format: 'png' }); // lossless here, compressed once when shrunk
    if ((await api.tabs.get(tabId).catch(() => null))?.active) await keep(tab, raw);
  } catch (e) {
    console.warn('seek: no preview for tab', tabId, e.message);
  } finally {
    pending.delete(tabId);
  }
}
api.tabs.onActivated.addListener(({ tabId }) => shoot(tabId));
api.tabs.onUpdated.addListener((tabId, change, tab) => { if (change.status === 'complete' && tab.active) shoot(tabId); });
api.tabs.onRemoved.addListener(async (tabId) => {
  shotAt.delete(tabId);
  const { order = [] } = await api.storage.local.get('order');
  await api.storage.local.set({ order: order.filter((id) => id !== tabId) });
  await api.storage.local.remove(`shot:${tabId}`);
});
