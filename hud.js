// Feedback in the Mac's own forms: a HUD that confirms what was done (Copied ✓) after Seek closes, a note in the footer
// with Undo, and Quick Look: the selected tab's screenshot grown to fill the panel.
(() => {
  const { el, glyph } = Dom;
  const HUD_MS = 820, NOTE_MS = 3200;

  function hud(text) {
    const h = el('div', { className: 'hud', role: 'status' }, el('div', { className: 'mat' }), glyph('check', 'gl hg'), el('div', { className: 'ht' }, text));
    document.body.append(h);
    Motion.animate(h, [{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none' }], 'bouncy');
    return new Promise((done) => setTimeout(() => {
      Motion.animate(h, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 240, easing: 'ease-in' }).then(() => { h.remove(); done(); });
    }, HUD_MS));
  }

  let noteTimer = 0;
  function note(foot, text, undo = false) {
    const n = foot.querySelector('.note');
    n.replaceChildren(...[glyph('check', 'gl nt'), el('span', {}, text), undo && el('span', { className: 'undo' }, 'Undo', el('kbd', {}, '⌘Z'))].filter(Boolean));
    foot.classList.add('noting');
    Motion.animate(n, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 'snappy');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => foot.classList.remove('noting'), NOTE_MS);
  }

  // Quick Look grows the card's screenshot over the list and pane, and shrinks back into it
  let look = null;
  const rectIn = (r, host) => ({ left: `${r.left - host.left}px`, top: `${r.top - host.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  function lookOpen(host, img) {
    if (look || !img) return;
    const h = host.getBoundingClientRect(), from = rectIn(img.getBoundingClientRect(), h);
    look = { node: el('div', { className: 'look' }, el('img', { src: img.src, alt: '', draggable: false })), img, host };
    host.append(look.node);
    Motion.animate(look.node, [{ ...from, borderRadius: '10px' }, { left: '8px', top: '8px', width: `${h.width - 16}px`, height: `${h.height - 16}px`, borderRadius: '12px' }], 'smooth');
  }
  function lookClose() {
    if (!look) return;
    const { node, img, host } = look;
    look = null;
    const to = rectIn(img.getBoundingClientRect(), host.getBoundingClientRect());
    Motion.animate(node, [{ ...to, borderRadius: '10px' }], 'snappy').then(() => node.remove()); // from where it is now
  }

  window.Hud = { hud, note, look: lookOpen, unlook: lookClose, get looking() { return Boolean(look); } };
})();
