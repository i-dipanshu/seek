// Seek's new tab: the time, the date under it, and the dock (dock.js). Typing anywhere, Space or / opens Seek on this
// page (overlay.js), ⌘V opens it with the clipboard, and 1–9 open the first nine pins. In Chrome the address bar holds
// the keys until you click the page; ⌥Space works either way.
(() => {
  const $ = (s) => document.querySelector(s);
  const pad = (n) => String(n).padStart(2, '0');
  const dark = matchMedia('(prefers-color-scheme: dark)');

  const theme = () => { document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; };
  function minute() {
    const d = new Date();
    $('#time').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    $('#date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  }
  // redraw on the minute, and at once when the tab comes back (timers sleep in background tabs)
  function clock() {
    minute();
    setTimeout(clock, 60000 - (Date.now() % 60000) + 20);
  }

  function launch(key) {
    const app = document.querySelector(`#dock .app[data-key="${key}"]`);
    if (!app) return false;
    Fx.bounce(app);
    const href = app.getAttribute('href') || '';
    if (!/^https?:/i.test(href)) return false;
    location.href = href;
    return true;
  }
  const seek = () => window.__seek;
  const fieldFocused = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  function keys() {
    window.addEventListener('keydown', (e) => {
      if (!seek() || seek().shown() || fieldFocused() || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      if (/^[1-9]$/.test(e.key)) { if (launch(e.key)) e.preventDefault(); return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      seek().toggle('', e.key === ' ' || e.key === '/' ? '' : e.key);
    }, true);
    window.addEventListener('paste', (e) => {
      const text = e.clipboardData?.getData('text/plain').trim();
      if (!seek() || seek().shown() || fieldFocused() || !text) return;
      e.preventDefault();
      seek().toggle('', text);
    }, true);
  }

  // keep the switch home-off.js reads in step with settings changed elsewhere (another device, the settings page)
  (globalThis.browser || globalThis.chrome).storage.sync.get('newtab')
    .then(({ newtab }) => localStorage.setItem('seek:newtab', newtab === false ? 'off' : 'on'))
    .catch((e) => console.warn('seek: settings unreadable:', e));
  theme();
  dark.addEventListener('change', theme);
  clock();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) minute(); });
  keys();
  Fx.orb($('#orb'));
  Dock.render().catch((e) => console.warn('seek: dock failed:', e));
  requestAnimationFrame(() => document.documentElement.classList.add('ready'));
})();
