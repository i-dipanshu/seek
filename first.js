// The first of the panel's scripts. It settles how the panel is shown (over a page, the toolbar popup, its own window),
// the theme, and whether Seek itself made this frame, without waiting for the other scripts to load: so the empty
// search box can show while they do. overlay.js says when (it knows the shortcut was pressed); panel.js fills it in.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const params = new URLSearchParams(location.search);
  // frame: over the page (overlay.js); popup: the toolbar popup, on pages no extension may cover; window: last resort
  const mode = params.has('popup') ? 'popup' : params.has('window') ? 'window' : 'frame';
  const root = document.documentElement;
  root.classList.add(`in-${mode}`);
  const media = matchMedia('(prefers-color-scheme: dark)');
  const theme = () => { root.dataset.theme = media.matches ? 'dark' : 'light'; };
  theme();
  media.addEventListener('change', theme);

  // in a frame, the panel answers only when overlay.js made it: the address carries a one-time key left in extension
  // storage, which a website cannot write. A page framing panel.html itself gets an inert, empty frame.
  const framed = window.top !== window;
  let trusted = !framed;
  const vetted = !framed ? Promise.resolve(true) : (async () => {
    const key = `frame:${location.hash.slice(1)}`;
    if (!/^frame:[0-9a-f]{32}$/.test(key)) return false;
    const ok = Boolean((await api.storage.local.get(key))[key]);
    await api.storage.local.remove(key);
    return ok;
  })().catch((e) => { console.warn('seek: frame check failed:', e.message); return false; });

  // Spotlight-quick: visible on the first frame, settled in about a sixth of a second. Nothing happens when the box is
  // already up (it was shown while the panel loaded).
  const VEIL_MS = 120, PANEL_MS = 160;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function reveal() {
    const spot = document.getElementById('spot');
    if (!spot.hidden) return;
    spot.hidden = false;
    if (mode !== 'frame') return;
    const ms = (t) => (reduce.matches ? 0 : t);
    spot.querySelector('.veil').animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms(VEIL_MS), easing: 'ease-out', fill: 'both' });
    spot.querySelector('.panel').animate([{ opacity: 0.4, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }],
      { duration: ms(PANEL_MS), easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
  }
  const conceal = () => { document.getElementById('spot').hidden = true; };

  vetted.then((ok) => {
    trusted = ok;
    if (!ok) { console.warn('seek: this frame was not made by Seek; staying empty'); return; }
    if (framed) window.parent.postMessage({ seek: 'painted' }, '*');
  });
  // the shortcut was pressed while the rest of the panel is still loading: show the box now, or take it back (Esc)
  window.addEventListener('message', (e) => {
    if (!trusted || !framed || e.source !== window.parent || !e.data) return;
    if (e.data.seek === 'show') reveal();
    else if (e.data.seek === 'unshow') conceal();
  });

  window.First = { mode, vetted, reveal, get trusted() { return trusted; } };
})();
