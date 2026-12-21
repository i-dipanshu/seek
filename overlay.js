// Runs in every page. The shortcut (bg.js) shows Seek over the page in a frame of the extension's panel.html, with a
// picture of the page for its glass. The frame stays loaded but hidden after the first open, so later opens are
// instant; keys typed while it first loads are kept and handed over. "Paste into page" types into the field that had
// focus before Seek opened.
(() => {
  if (window.top !== window) return;
  const api = globalThis.browser || globalThis.chrome;
  // an older copy left behind by an extension update no longer reaches the extension: replace it
  const prev = window.__seek;
  if (prev && typeof prev.alive === 'function' && prev.alive()) return;
  if (prev && typeof prev.dispose === 'function') prev.dispose();

  const TEXT = /^(text|search|url|email|tel|password|number)$/i;
  let frame = null, ready = false, shown = false, typed = '', before = null, shot = '', pre = false, tabId = null, lastToggle = 0;
  let unload = 0;
  const TOGGLE_GAP_MS = 400; // a shortcut seen by both the page and the background toggles once
  const UNLOAD_MS = 10 * 60 * 1000; // a closed panel is let go after this long
  // Orion (WebKit, with both the browser and chrome namespaces, and not Firefox) lets a page see ⌘T: there it opens Seek
  const SHORTCUT_T = Boolean(globalThis.browser && globalThis.chrome) && !/^moz-extension:/.test(api.runtime.getURL(''));
  // on an extension page (a new-tab page that hosts Seek) messages reach every such page: answer only for this tab
  let myTab = null;
  api.tabs?.getCurrent?.().then((t) => { myTab = t?.id ?? null; }).catch(() => {});
  const editable = (el) => Boolean(el) && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXT.test(el.type || 'text')));
  function focused() { // through shadow roots, to the field itself
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }
  // only Seek's own panel may receive: if the page navigated the frame elsewhere, the message (with the page's picture
  // and what you typed) is dropped
  const ORIGIN = new URL(api.runtime.getURL('')).origin;
  const tell = (msg) => frame?.contentWindow?.postMessage(msg, ORIGIN);
  function hand() {
    frame.focus();
    tell({ seek: 'focus', text: typed, shot, pre, tabId, canPaste: editable(before) });
    typed = '';
    shot = '';
    pre = false;
  }
  function hide() {
    if (!frame) return;
    shown = false;
    frame.style.display = 'none';
    frame.style.pointerEvents = '';
    if (before?.focus) before.focus({ preventScroll: true });
    // a panel left closed for a while is let go, so a tab you searched in once doesn't hold it forever
    clearTimeout(unload);
    unload = setTimeout(() => { if (shown || !frame) return; frame.remove(); frame = null; ready = false; }, UNLOAD_MS);
  }
  function open(picture) {
    before = focused();
    shown = true;
    clearTimeout(unload);
    shot = picture || '';
    if (frame) { frame.style.display = 'block'; if (ready) hand(); return; }
    frame = document.createElement('iframe');
    // a website could frame panel.html itself (it has to be reachable for this frame): the panel works only with a
    // one-time key that this script leaves in extension storage, out of any website's reach (keys.js checks it)
    // getRandomValues, not randomUUID: plain http pages are not secure contexts and have no randomUUID
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''), made = frame;
    api.storage.local.set({ [`frame:${key}`]: Date.now() })
      .then(() => { if (frame === made) made.src = `${api.runtime.getURL('panel.html')}#${key}`; })
      .catch((e) => { console.warn('seek: could not open the panel:', e.message); hide(); });
    frame.dataset.seek = '';
    frame.setAttribute('allow', 'clipboard-write');
    // the same color-scheme on the frame and its page keeps it see-through in Chrome; hidden until the panel is ready
    frame.style.cssText = 'all:initial;display:block;position:fixed;inset:0;width:100vw;height:100vh;border:0;z-index:2147483647;'
      + 'background:transparent;color-scheme:light dark;opacity:0;';
    document.documentElement.append(frame);
  }
  function paste(text) {
    hide();
    const el = before;
    if (!el) return;
    el.focus({ preventScroll: true });
    // insertText keeps the page's own undo and input events; plain fields get the text set directly otherwise
    if (document.execCommand('insertText', false, text) || !('value' in el)) return;
    el.setRangeText(text, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const close = () => (ready ? tell({ seek: 'close-request' }) : hide());
  function toggle(picture = '', text = '') {
    if (Date.now() - lastToggle < TOGGLE_GAP_MS) return;
    lastToggle = Date.now();
    if (shown) return close();
    typed = text; // handed over with the open, or when the frame first loads
    open(picture);
  }

  // the shortcut caught right here in the page opens Seek without a trip through the browser's background; when the
  // browser's own command fires as well, the second toggle within TOGGLE_GAP_MS is ignored
  const isShortcut = (e) => (e.code === 'Space' && e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey)
    || (e.code === 'KeyT' && e.metaKey && !e.altKey && !e.ctrlKey && !e.shiftKey && SHORTCUT_T);
  function onKey(e) {
    if (!shown && isShortcut(e)) { e.preventDefault(); e.stopPropagation(); toggle(); return; }
    // Esc closes Seek even when the page, not the panel, has the keyboard (focus can stay here after typing on a new tab)
    if (shown && ready && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (!shown || ready) return;
    // still loading: keep what is typed for the search instead of letting the page have it
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') hide();
    else if (e.key === 'Backspace') typed = typed.slice(0, -1);
    else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) typed += e.key;
  }
  function onFrame(e) {
    if (!frame || e.source !== frame.contentWindow || !e.data || typeof e.data.seek !== 'string') return;
    const { seek } = e.data;
    if (seek === 'ready') { ready = true; frame.style.opacity = '1'; if (shown) hand(); }
    else if (seek === 'close') hide();
    else if (seek === 'release') { frame.style.pointerEvents = 'none'; if (before?.focus) before.focus({ preventScroll: true }); }
    else if (seek === 'paste' && typeof e.data.text === 'string') paste(e.data.text);
  }
  function onRuntime(msg, _sender, reply) {
    if (!msg || typeof msg.seek !== 'string') return;
    if (msg.forTab != null && msg.forTab !== myTab) return;
    if (msg.seek === 'query') reply({ open: shown });
    else if (msg.seek === 'open') { tabId = msg.tabId ?? null; if (!shown) open(msg.shot); }
    else if (msg.seek === 'shot') { if (shown && ready) tell({ seek: 'shot', shot: msg.shot, pre: msg.pre }); else if (shown) { shot = msg.shot; pre = Boolean(msg.pre); } }
    else if (msg.seek === 'close') { if (shown) close(); }
    else if (msg.seek === 'find') {
      // Orion and Firefox take the answer as a returned promise; Chrome takes it through reply
      const found = findText(msg.q);
      reply(found);
      return globalThis.browser ? Promise.resolve(found) : undefined;
    }
    else if (msg.seek === 'reveal') reveal(msg.q);
    else if (msg.seek === 'toggle') { tabId = msg.forTab ?? msg.tabId ?? tabId; toggle(msg.shot || ''); }
  }
  // ---------- searching this page's text for Seek, and showing a match ----------
  const TEXT_TTL_MS = 5000, HITS = 3, SNIP = 140, LEAD = 40; // text is re-read after this long; lines kept, their length
  let pageText = '', textAt = 0;
  function snip(line, at) {
    const from = Math.max(0, at - LEAD), out = line.slice(from, from + SNIP).trim();
    return `${from ? '…' : ''}${out}${from + SNIP < line.length ? '…' : ''}`;
  }
  function findText(q) {
    const ws = String(q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (!ws.length || !document.body) return null;
    if (Date.now() - textAt > TEXT_TTL_MS) { pageText = document.body.innerText || ''; textAt = Date.now(); }
    const hits = [];
    let count = 0;
    for (const line of pageText.split(/\n+/)) {
      const l = line.toLowerCase();
      if (!ws.every((w) => l.includes(w))) continue;
      count++;
      if (hits.length < HITS) hits.push(snip(line.replace(/\s+/g, ' '), l.replace(/\s+/g, ' ').indexOf(ws[0])));
    }
    return { hits, count };
  }
  function reveal(q) {
    const ws = String(q || '').split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
    getSelection()?.removeAllRanges();
    const hit = typeof window.find === 'function' && [String(q).trim(), ws[0]].some((t) => t && window.find(t, false, false, true));
    const node = hit && getSelection().rangeCount ? getSelection().getRangeAt(0).startContainer.parentElement : null;
    node?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('message', onFrame);
  api.runtime.onMessage.addListener(onRuntime);
  window.__seek = {
    toggle, shown: () => shown,
    alive: () => { try { return Boolean(api.runtime?.id); } catch { return false; } },
    dispose: () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('message', onFrame);
      frame?.remove();
    },
  };
})();
