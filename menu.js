// ⌘K: every action for the selected row with its keys, in a popover that grows from the bottom-right corner.
// Type to filter, ↵ runs, Esc (or ⌘K again) goes back to the list.
(() => {
  const { el, glyph } = Dom;
  let box = null, all = [], shown = [], cur = 0, after = null;

  function draw() {
    const list = box.querySelector('.ml');
    list.replaceChildren(...shown.map((x, i) => el('div', {
      className: `mi${i === cur ? ' on' : ''}${x.danger ? ' danger' : ''}`, role: 'menuitem',
      onpointermove: (e) => { if ((e.movementX || e.movementY) && cur !== i) { cur = i; draw(); } },
      onclick: () => run(x),
    }, glyph(x.glyph || 'arrow', 'gl mg'), el('span', { className: 'mn' }, x.n), x.key ? el('kbd', {}, x.key) : null)));
    if (!shown.length) list.append(el('div', { className: 'mempty' }, 'No matching actions'));
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  function key(e) {
    e.stopPropagation();
    if (e.key === 'ArrowDown') cur = Math.min(cur + 1, shown.length - 1);
    else if (e.key === 'ArrowUp') cur = Math.max(cur - 1, 0);
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[cur]) run(shown[cur]); return; }
    else if (e.key === 'Escape' || (e.metaKey && e.code === 'KeyK')) { e.preventDefault(); close(); return; }
    else {
      const hit = (e.metaKey || e.ctrlKey) && Actions.byKey(all, e);
      if (hit) { e.preventDefault(); run(hit); }
      return;
    }
    e.preventDefault();
    draw();
  }
  function open(host, actions, title, onClose) {
    close(false);
    all = actions; shown = actions; cur = 0; after = onClose;
    const q = el('input', { className: 'mq', placeholder: 'Search actions…', spellcheck: false, autocomplete: 'off', 'aria-label': 'Search actions' });
    box = el('div', { className: 'menu', role: 'menu' }, el('div', { className: 'mt' }, title), el('div', { className: 'ml' }), el('div', { className: 'mf' }, q));
    host.append(box);
    q.addEventListener('input', () => {
      const t = q.value.trim().toLowerCase();
      shown = all.filter((x) => x.n.toLowerCase().includes(t));
      cur = 0;
      draw();
    });
    q.addEventListener('keydown', key);
    draw();
    q.focus({ preventScroll: true });
    Motion.animate(box, [{ opacity: 0, transform: 'translateY(8px) scale(.94)' }, { opacity: 1, transform: 'none' }], 'bouncy');
  }
  function run(x) { close(false); x.run(); }
  function close(animate = true) {
    if (!box) return;
    const b = box, done = after;
    box = null; after = null;
    if (animate) Motion.animate(b, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px) scale(.97)' }], 'out').then(() => b.remove());
    else b.remove();
    done?.();
  }

  window.Menu = { open, close, get shown() { return Boolean(box); } };
})();
