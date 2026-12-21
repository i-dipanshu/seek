// The first-run tour on the new tab: five moves that tick themselves off as you make them (the panel marks them in
// tour.js), a live keycap that presses with your keys, and fixes for the two things that can stop Seek working at
// once: a shortcut the browser gave to something else, and website access left off (Firefox lets people untick it).
// Shown on every new tab until the tour is done or skipped; bg.js opens it once on install.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const { el, glyph } = Dom;
  const $ = (s) => document.querySelector(s);
  const FIREFOX = /Firefox\//.test(navigator.userAgent);
  const CONFETTI = 28, DONE_LINGER_MS = 600;
  const STEPS = [
    { id: 'open', t: 'Open Seek', how: 'On any page, or right here.', keys: null },
    { id: 'switch', t: 'Jump to a tab', how: 'Type part of a tab’s name, then press', keys: ['↵'] },
    { id: 'scope', t: 'Search inside a site', how: 'Type yt, press ⇥, then what you want.', keys: ['⇥'] },
    { id: 'answer', t: 'Get an instant answer', how: 'Type 2^10, 9am pst or 5 gib in mb.', keys: null },
    { id: 'menu', t: 'See every action', how: 'On any result, press', keys: ['⌘', 'K'] },
  ];
  const NAMES = { Alt: '⌥', Option: '⌥', Ctrl: '⌃', MacCtrl: '⌃', Command: '⌘', Shift: '⇧' };
  let box = null, shortcut = ['⌥', 'Space'];

  // "Alt+Space" (Firefox, Chrome elsewhere) or "⌥Space" (Chrome on a Mac) → ['⌥', 'Space']
  function keysOf(s) {
    if (!s) return null;
    const parts = s.includes('+') ? s.split('+') : s.match(/[⌘⌥⇧⌃]|[^⌘⌥⇧⌃]+/g);
    return parts.map((p) => NAMES[p] || p);
  }
  const kbd = (k) => el('kbd', { 'data-k': k }, k);
  const keycaps = (ks) => el('span', { className: 'keys' }, ks.map(kbd));

  // ---------- the two fixes ----------
  async function problems() {
    const out = [];
    const all = await api.permissions.contains({ origins: ['<all_urls>'] }).catch(() => true);
    if (!all) out.push(el('div', { className: 'fix' }, glyph('key', 'gl'), el('span', {}, 'Seek needs to open on websites.'),
      el('button', { onclick: async () => { if (await api.permissions.request({ origins: ['<all_urls>'] })) draw(); } }, 'Allow')));
    const cmd = (await api.commands.getAll().catch(() => [])).find((c) => c.name === 'toggle-search');
    const keys = keysOf(cmd?.shortcut);
    if (keys) shortcut = keys;
    else out.push(el('div', { className: 'fix' }, glyph('command', 'gl'), el('span', {}, 'Your browser gave ⌥Space to something else.'),
      FIREFOX ? el('span', { className: 'muted' }, 'Add-ons → ⚙ → Manage Extension Shortcuts')
        : el('button', { onclick: () => api.tabs.create({ url: 'chrome://extensions/shortcuts' }) }, 'Pick a key')));
    return out;
  }
  async function found() {
    const { accounts = [], accountsFound } = await api.storage.sync.get(['accounts', 'accountsFound']);
    if (!accountsFound || !accounts.length) return null;
    return el('div', { className: 'found' }, glyph('mail', 'gl'),
      el('span', {}, `Found your Gmail: ${accounts.map((a) => a.label).join(', ')}. Type `, el('b', {}, 'mail'), ' to jump to one.'));
  }

  // ---------- the card ----------
  function step(s, i, done, current) {
    const keys = s.keys || (s.id === 'open' ? shortcut : null);
    return el('li', { className: `step${done ? ' done' : ''}${current ? ' now' : ''}`, 'data-step': s.id, style: { '--i': i } },
      el('span', { className: 'dot' }, glyph('check', 'gl')),
      el('span', { className: 'txt' }, el('b', {}, s.t), el('small', {}, s.how)),
      keys ? keycaps(keys) : null);
  }
  async function draw() {
    const { tour = {} } = await api.storage.local.get('tour');
    if ((tour.all && !box) || box?.classList.contains('all')) return;
    const doneCount = STEPS.filter((s) => tour[s.id]).length;
    const first = STEPS.find((s) => !tour[s.id]);
    const [fixes, accounts] = await Promise.all([problems(), found()]);
    const card = el('section', { className: 'tour', id: 'tour', role: 'dialog', 'aria-label': 'Welcome to Seek' },
      el('header', {},
        el('img', { src: 'icon-128.png', alt: '' }),
        el('div', {}, el('h1', {}, 'Welcome to Seek'), el('p', {}, 'Five moves, about a minute. Each ticks off as you do it.')),
        el('button', { className: 'skip', title: 'Skip the tour', onclick: finish }, 'Skip')),
      el('div', { className: 'track' }, el('i', { style: { width: `${(doneCount / STEPS.length) * 100}%` } })),
      fixes, accounts,
      el('ol', {}, STEPS.map((s, i) => step(s, i, Boolean(tour[s.id]), s === first))));
    if (box) { patch(box, card); return doneCount === STEPS.length && celebrate(); }
    box = card;
    $('.stage').append(box);
    document.documentElement.classList.add('touring');
  }
  // tick changed steps in place so their check can animate, rather than redrawing the card
  function patch(old, next) {
    old.querySelector('.track i').style.width = next.querySelector('.track i').style.width;
    next.querySelectorAll('.step').forEach((n) => {
      const o = old.querySelector(`.step[data-step="${n.dataset.step}"]`);
      if (n.classList.contains('done') && !o.classList.contains('done')) o.classList.add('done', 'just');
      o.classList.toggle('now', n.classList.contains('now'));
    });
    old.querySelectorAll('.fix, .found').forEach((x) => x.remove());
    old.querySelector('ol').before(...next.querySelectorAll('.fix, .found'));
  }
  function celebrate() {
    setTimeout(() => {
      box.classList.add('all');
      box.querySelector('ol').replaceWith(el('div', { className: 'set' },
        el('span', { className: 'big' }, glyph('check', 'gl')),
        el('h2', {}, 'You’re set.'),
        el('p', {}, 'Press ', keycaps(shortcut), ' on any page. Add your Google accounts and links to make it yours.'),
        el('div', { className: 'row' },
          el('button', { onclick: () => api.runtime.openOptionsPage() }, 'Open settings'),
          el('button', { className: 'plain', onclick: finish }, 'Done'))));
      const burst = el('div', { className: 'confetti', 'aria-hidden': 'true' });
      for (let i = 0; i < CONFETTI; i++) {
        burst.append(el('i', { style: { '--a': `${(360 / CONFETTI) * i + Math.random() * 10}deg`, '--d': `${90 + Math.random() * 120}px`, '--h': `${Math.round(Math.random() * 360)}` } }));
      }
      box.append(burst);
      api.storage.local.set({ tour: { all: Date.now() } }).catch((e) => console.warn('seek: tour not saved:', e));
    }, DONE_LINGER_MS);
  }
  async function finish() {
    await api.storage.local.set({ tour: { all: Date.now() } }).catch((e) => console.warn('seek: tour not saved:', e));
    if (!box) return;
    box.classList.add('leaving');
    box.addEventListener('animationend', () => { box?.remove(); box = null; document.documentElement.classList.remove('touring'); }, { once: true });
  }

  // the keycaps press as you hold the keys
  function echo(e, down) {
    if (!box) return;
    const names = { Alt: '⌥', Meta: '⌘', Shift: '⇧', Control: '⌃', ' ': 'Space', Enter: '↵', Tab: '⇥' };
    const k = names[e.key] || e.key.toUpperCase();
    box.querySelectorAll(`kbd[data-k="${CSS.escape(k)}"]`).forEach((n) => n.classList.toggle('down', down));
  }

  api.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.tour && box) draw(); });
  window.addEventListener('keydown', (e) => echo(e, true), true);
  window.addEventListener('keyup', (e) => echo(e, false), true);
  window.addEventListener('blur', () => box?.querySelectorAll('kbd.down').forEach((n) => n.classList.remove('down')));
  draw().catch((e) => console.warn('seek: tour failed:', e));
  window.Welcome = { draw };
})();
