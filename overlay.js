// Runs in every page. The shortcut (bg.js) shows Seek over the page in a frame of the extension's panel.html, with a
// picture of the page for its glass. The frame is loaded, hidden, once you have looked at a tab for a moment, and stays
// loaded after an open, so opens are instant; keys typed while it loads are kept and handed over. "Paste into page"
// types into the field that had focus before Seek opened.
(() => {
  if (window.top !== window) return;
  const api = globalThis.browser || globalThis.chrome;
  // an older copy left behind by an extension update no longer reaches the extension: replace it
  const prev = window.__seek;
  if (prev && typeof prev.alive === 'function' && prev.alive()) return;
  if (prev && typeof prev.dispose === 'function') prev.dispose();

  const TEXT = /^(text|search|url|email|tel|password|number)$/i;
  let frame = null, ready = false, shown = false, typed = '', before = null, shot = '', pre = false, tabId = null, lastToggle = 0;
  let unload = 0, ahead = 0, painted = false, pressed = 0, holder = null, inner = null, pass = '';
  const TOGGLE_GAP_MS = 400; // a shortcut seen by both the page and the background toggles once
  const UNLOAD_MS = 10 * 60 * 1000; // a closed panel is let go this long after you leave its tab
  const AHEAD_MS = 1000; // a tab looked at this long has its panel loaded, so the first open is as quick as the rest
  const visible = () => document.visibilityState === 'visible';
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
    tell({ seek: 'focus', text: typed, shot, pre, tabId, canPaste: editable(before), t0: pressed });
    typed = '';
    shot = '';
    pre = false;
  }
  // the panel's page is in and Seek made it, but its scripts are still loading: the empty search box shows meanwhile
  function showBox() {
    frame.style.opacity = '1';
    tell({ seek: 'show' });
  }
  function drop() {
    // a frame that never came up leaves its one-time key behind: take it back
    if (frame && !painted && pass) api.storage.local.remove(pass).catch(() => {});
    frame?.remove();
    frame = null;
    ready = false;
    painted = false;
  }
  // a panel is let go once its tab has been out of sight for a while, so tabs you left don't hold one forever
  function letGoLater() {
    clearTimeout(unload);
    unload = setTimeout(() => { if (!shown && !visible()) drop(); }, UNLOAD_MS);
  }
  function hide() {
    if (!frame) return;
    shown = false;
    frame.style.display = 'none';
    frame.style.pointerEvents = '';
    if (!ready) tell({ seek: 'unshow' });
    if (before?.focus) before.focus({ preventScroll: true });
    letGoLater();
  }
  function open(picture) {
    before = focused();
    shown = true;
    pressed = Date.now();
    clearTimeout(unload);
    shot = picture || '';
    if (!frame) make();
    frame.style.display = 'block';
    frame.style.pointerEvents = '';
    if (ready) hand();
    else if (painted) showBox();
  }
  // loaded ahead of the shortcut, in the tab you are looking at: clicks pass through it until it is in, then it is
  // hidden exactly as a closed panel is
  function loadAhead() {
    if (frame || shown || !visible()) return;
    make();
    frame.style.pointerEvents = 'none';
  }
  function onSight() {
    clearTimeout(ahead);
    if (!visible()) { if (!shown) letGoLater(); return; }
    clearTimeout(unload);
    ahead = setTimeout(loadAhead, AHEAD_MS);
  }
  // the frame lives in a closed shadow root: a website cannot reach it there to read its address (which, in Firefox,
  // holds an id unique to this copy of Seek) now that pages get one without Seek being opened
  function mount(node) {
    if (!holder) {
      holder = document.createElement('div');
      holder.dataset.seek = '';
      holder.style.cssText = 'all:initial;';
      inner = holder.attachShadow({ mode: 'closed' });
    }
    if (!holder.isConnected) document.documentElement.append(holder);
    inner.append(node);
  }
  function make() {
    frame = document.createElement('iframe');
    // a website could frame panel.html itself (it has to be reachable for this frame): the panel works only with a
    // one-time key that this script leaves in extension storage, out of any website's reach (first.js checks it)
    // getRandomValues, not randomUUID: plain http pages are not secure contexts and have no randomUUID
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''), made = frame;
    pass = `frame:${key}`;
    api.storage.local.set({ [pass]: Date.now() })
      .then(() => { if (frame === made) made.src = `${api.runtime.getURL('panel.html')}#${key}`; })
      .catch((e) => { console.warn('seek: could not open the panel:', e.message); if (shown) hide(); if (frame === made) drop(); });
    frame.setAttribute('allow', 'clipboard-write');
    // the same color-scheme on the frame and its page keeps it see-through in Chrome; hidden until the panel is ready
    frame.style.cssText = 'all:initial;display:block;position:fixed;inset:0;width:100vw;height:100vh;border:0;z-index:2147483647;'
      + 'background:transparent;color-scheme:light dark;opacity:0;';
    mount(frame);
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
  // ⌥Space in every browser; ⌘T is left to the browser (in Orion a page can see it, and Seek used to take it there)
  const isShortcut = (e) => e.code === 'Space' && e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
  function onKey(e) {
    if (isShortcut(e)) { e.preventDefault(); e.stopPropagation(); toggle(); return; } // opens, and closes when open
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
    if (seek === 'painted') { painted = true; if (shown && !ready) showBox(); }
    else if (seek === 'ready') {
      ready = true;
      frame.style.opacity = '1';
      if (shown) hand();
      else { frame.style.display = 'none'; frame.style.pointerEvents = ''; } // loaded ahead: wait, hidden, for the shortcut
    }
    else if (seek === 'close') hide();
    else if (seek === 'shortcut') toggle(); // pressed with the keyboard inside the panel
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
  // the page's text is kept until the page changes (and for TEXT_TTL_MS whatever happens, for pages that never sit
  // still); lines kept, their length
  const TEXT_TTL_MS = 5000, HITS = 3, SNIP = 140, LEAD = 40;
  let pageText = '', textAt = 0, changed = true;
  // told once of the first change after a read, then it stops watching: a busy page costs nothing between searches
  const watcher = new MutationObserver(() => { changed = true; watcher.disconnect(); });
  function text() {
    if (changed && Date.now() - textAt > TEXT_TTL_MS) {
      pageText = document.body.innerText || '';
      textAt = Date.now();
      changed = false;
      watcher.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    }
    return pageText;
  }
  function snip(line, at) {
    const from = Math.max(0, at - LEAD), out = line.slice(from, from + SNIP).trim();
    return `${from ? '…' : ''}${out}${from + SNIP < line.length ? '…' : ''}`;
  }
  function findText(q) {
    const ws = String(q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (!ws.length || !document.body) return null;
    const hits = [];
    let count = 0;
    for (const line of text().split(/\n+/)) {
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
  document.addEventListener('visibilitychange', onSight);
  api.runtime.onMessage.addListener(onRuntime);
  onSight();
  window.__seek = {
    toggle, shown: () => shown, find: findText,
    alive: () => { try { return Boolean(api.runtime?.id); } catch { return false; } },
    dispose: () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('message', onFrame);
      document.removeEventListener('visibilitychange', onSight);
      clearTimeout(ahead);
      clearTimeout(unload);
      watcher.disconnect();
      holder?.remove();
    },
  };
})();
