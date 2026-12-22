// Every key in Seek, the Mac way: ↑↓ (or ⌃N ⌃P) move, ⌘↑ ⌘↓ jump sections, ⌥↑ ⌥↓ page, ↵ runs, ⌘K lists actions,
// ⇥ searches inside the selected site, ⌘Z undoes, Esc steps back one level at a time. Mouse: hover selects, click runs,
// right-click lists actions, a click outside closes. Then the plumbing that keeps typing in the box and wires the page.
(() => {
  const P = Panel, { ui, S } = P;
  const PAGE = 8;

  function move(e, d) {
    e.preventDefault();
    if (e.metaKey) return P.select(List.sectionJump(S.sections, S.sel, d));
    if (e.altKey) return P.select(S.sel + d * PAGE);
    if (d < 0 && S.sel === 0 && !ui.input.value && !S.token) return P.recall(); // ↑ at the top brings back your last search
    if (e.shiftKey) return P.extend(d);
    return P.select(S.sel + d);
  }
  function onKey(e) {
    if (Menu.shown || e.isComposing) return;
    if (Hud.looking) {
      if (e.key === 'Escape' || (e.metaKey && e.code === 'KeyY')) { e.preventDefault(); Hud.unlook(); }
      return;
    }
    const r = S.items[S.sel], acts = P.actions(r);
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.code === 'KeyN')) return move(e, 1);
    if (e.key === 'ArrowUp' || (e.ctrlKey && e.code === 'KeyP')) return move(e, -1);
    if (e.key === 'Escape') { e.preventDefault(); return P.back(); }
    if (e.key === 'Backspace' && !e.metaKey && S.token && !ui.input.value) { e.preventDefault(); return P.dropToken(); }
    if (e.metaKey && e.code === 'KeyK') { e.preventDefault(); return P.menu(); }
    if (e.metaKey && e.code === 'KeyZ' && !e.shiftKey && S.undo) { e.preventDefault(); return P.undo(); }
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      if (r?.kind === 'filter') return P.ops.filter(r);
      return acts.find((a) => a.key === '⇥')?.run();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const mod = e.metaKey || e.altKey;
      return ((mod && Actions.byKey(acts, e)) || acts[0])?.run();
    }
    if (e.metaKey && e.key === 'Backspace') {
      if (S.picked.size) { e.preventDefault(); return P.closePicked(); }
      if (ui.input.value) return; // with text in the box, ⌘⌫ edits the text as anywhere on the Mac
    }
    if (e.metaKey && e.code === 'KeyC' && !e.shiftKey && ui.input.selectionStart !== ui.input.selectionEnd) return; // copy the text
    const hit = (e.metaKey || e.ctrlKey) && Actions.byKey(acts, e);
    if (hit) { e.preventDefault(); hit.run(); }
  }
  ui.input.addEventListener('keydown', onKey);
  ui.input.addEventListener('input', () => { S.recall = -1; P.update(); });

  // a key that lands anywhere in the panel still goes to the box (after a click on a row, say)
  document.addEventListener('keydown', (e) => {
    if (document.activeElement === ui.input || Menu.shown || !S.open) return;
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { P.focus(); return; } // the character follows the focus into the box
    onKey(e);
  }, true);

  // the shortcut that opened Seek closes it. The keyboard is in here, so the page (overlay.js) never sees the key: it is
  // told, and toggles as for any press (where the browser's own command reports the same press, it counts once)
  document.addEventListener('keydown', (e) => {
    if (!P.inFrame || !S.open || e.code !== 'Space' || !e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    window.parent.postMessage({ seek: 'shortcut' }, '*');
  }, true);

  ui.list.addEventListener('pointermove', (e) => {
    if (!e.movementX && !e.movementY) return; // the list scrolled under a still pointer
    const row = e.target.closest('.row');
    if (row && +row.dataset.i !== S.sel) P.select(+row.dataset.i, { scroll: false });
  });
  ui.list.addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    P.select(+row.dataset.i, { scroll: false });
    P.actions(S.items[S.sel])[0]?.run();
  });
  ui.list.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault();
    P.select(+row.dataset.i, { scroll: false });
    P.menu();
  });
  ui.veil.addEventListener('pointerdown', () => P.close());
  ui.spot.addEventListener('pointerdown', (e) => { if (e.target === ui.spot) P.close(); });

  // the page (overlay.js) shows the frame and hands over focus, with anything typed while it loaded and a picture of
  // the page for the glass; a second press of the shortcut asks to close
  // in a frame, the panel answers only when overlay.js made it (first.js checks that, ahead of the other scripts)
  const { vetted } = First;
  window.addEventListener('message', (e) => {
    if (!First.trusted || e.source !== window.parent || !e.data || typeof e.data.seek !== 'string') return;
    if (e.data.seek === 'focus') P.opened(e.data);
    else if (e.data.seek === 'close-request') P.close();
    else if (e.data.seek === 'shot' && S.open) P.setGlass(e.data.shot, e.data.pre);
  });
  window.addEventListener('focus', () => { if (S.open && !Menu.shown) ui.input.focus({ preventScroll: true }); });

  Promise.all([Core.ready, vetted]).then(([, ok]) => {
    if (!ok) return;
    if (!P.inFrame) return P.opened(); // the toolbar popup or Seek's own window: open at once
    window.parent.postMessage({ seek: 'ready' }, '*');
    // loaded ahead of the shortcut: have the rows ready too. An open in the meantime reads the browser itself.
    if (!S.open) Core.preload().catch((e) => console.warn('seek: nothing loaded ahead:', e));
  });
})();
