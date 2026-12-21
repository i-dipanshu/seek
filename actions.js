// What you can do with a row. The first action runs on ↵ and is named on the selected row; the rest have their own
// keys, listed by ⌘K. Keys follow the Mac: ⌘↵ in the background, ⌥↵ in this tab, ⌘C copy, ⌘⌫ delete, ⌘. pin, ⌘Y look.
(() => {
  const PAGES = ['history', 'bookmark', 'link', 'account', 'site', 'page', 'go'];
  const a = (id, n, key, glyph, run, extra) => ({ id, n, key, glyph, run, ...extra });

  function copies(r, ops) {
    return r.u ? [a('copy', 'Copy Link', '⌘C', 'link', () => ops.copy(r.u, 'Link copied')),
      a('md', 'Copy as Markdown Link', '⇧⌘C', 'md', () => ops.copy(`[${r.tab?.title || r.n}](${r.u})`, 'Markdown copied'))] : [];
  }
  function search(r, ops) {
    const s = Sites.searchFor(r);
    return s ? [a('scope', `Search ${s.label}`, '⇥', 'search', () => ops.scope(r))] : [];
  }
  // a build with a dock (window.SeekExtra.pin, like a new-tab page) can pin any page to it
  const dock = (r, ops) => (window.SeekExtra?.pin && /^https?:/.test(r.u || '') ? [a('dock', 'Add to Dock', '⌘D', 'pin', () => ops.dock(r))] : []);
  function forRow(r, ops, page) {
    if (!r) return [];
    if (r.kind === 'tab') {
      const t = r.tab;
      return [a('switch', r.current ? 'Stay on This Tab' : 'Switch to Tab', '↵', 'arrow', () => ops.switchTo(r), { short: r.current ? 'This Tab' : 'Switch to Tab' }),
        ...search(r, ops), ...copies(r, ops), ...dock(r, ops),
        a('look', 'Quick Look', '⌘Y', 'eye', () => ops.look(r)),
        a('pin', t.pinned ? 'Unpin Tab' : 'Pin Tab', '⌘.', 'pin', () => ops.pin(t)),
        t.audible || t.mutedInfo?.muted ? a('mute', t.mutedInfo?.muted ? 'Unmute Tab' : 'Mute Tab', '', 'muted', () => ops.mute(t)) : null,
        a('detach', 'Move to New Window', '', 'window', () => ops.detach([t])),
        a('close', 'Close Tab', '⌘⌫', 'close', () => ops.closeTabs([t]), { danger: true })].filter(Boolean);
    }
    if (r.kind === 'found') {
      return [a('show', 'Show in Tab', '↵', 'arrow', () => ops.showIn(r), { short: 'Show in Tab' }), ...copies(r, ops),
        a('look', 'Quick Look', '⌘Y', 'eye', () => ops.look(r))];
    }
    if (r.kind === 'closed') {
      return [a('reopen', 'Reopen Tab', '↵', 'undo', () => ops.reopen(r), { short: 'Reopen' }),
        a('bg', 'Open in Background', '⌘↵', 'arrow', () => ops.open(r, 'background')), ...copies(r, ops)];
    }
    if (r.kind === 'answer') {
      return [a('copy-answer', 'Copy Answer', '↵', 'copy', () => ops.copy(r.copy, 'Copied'), { short: 'Copy' }),
        page.canPaste ? a('paste', 'Paste into Page', '⌘↵', 'paste', () => ops.paste(r.copy)) : null].filter(Boolean);
    }
    if (r.kind === 'command') {
      const copy = r.copy != null;
      return [a('run', copy ? 'Copy' : r.n, '↵', copy ? 'copy' : r.glyph, () => ops.run(r), { short: copy ? 'Copy' : 'Run' }),
        copy && page.canPaste ? a('paste', 'Paste into Page', '⌘↵', 'paste', () => ops.paste(r.copy)) : null].filter(Boolean);
    }
    if (r.kind === 'filter') return [a('filter', `Show ${r.n}`, '↵', r.glyph, () => ops.filter(r), { short: 'Show' })];
    if (r.kind === 'web') {
      return [a('open', r.engine === 'Google' ? 'Search Google' : `Ask ${r.engine}`, '↵', 'search', () => ops.open(r), { short: r.engine === 'Google' ? 'Search' : 'Ask' }),
        a('bg', 'Open in Background', '⌘↵', 'arrow', () => ops.open(r, 'background')),
        a('here', 'Open in This Tab', '⌥↵', 'arrow', () => ops.open(r, 'here'))];
    }
    if (PAGES.includes(r.kind)) {
      const list = [a('open', r.cta ? `${r.cta} in New Tab` : 'Open in New Tab', '↵', r.cta ? 'search' : 'arrow', () => ops.open(r), { short: r.cta || 'Open' }),
        a('bg', 'Open in Background', '⌘↵', 'arrow', () => ops.open(r, 'background')),
        a('here', 'Open in This Tab', '⌥↵', 'arrow', () => ops.open(r, 'here')), ...search(r, ops), ...copies(r, ops), ...dock(r, ops)];
      if (r.kind === 'history') list.push(a('forget', 'Delete from History', '⌘⌫', 'trash', () => ops.forget(r), { danger: true }));
      if (r.kind === 'bookmark') list.push(a('unmark', 'Remove Bookmark', '⌘⌫', 'trash', () => ops.unmark(r), { danger: true }));
      return list;
    }
    return [];
  }

  // a key press in Mac notation (⌃⌥⇧⌘ then the key), to find the action it runs
  const NAMES = { Enter: '↵', Backspace: '⌫', Delete: '⌫', Tab: '⇥', Escape: 'esc', ArrowUp: '↑', ArrowDown: '↓' };
  function keyOf(e) {
    // letters by their key, not the character: ⌥C types ç on a Mac
    const k = NAMES[e.key] || (/^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : e.code === 'Period' ? '.' : e.key.length === 1 ? e.key.toUpperCase() : e.key);
    return `${e.ctrlKey ? '⌃' : ''}${e.altKey ? '⌥' : ''}${e.shiftKey ? '⇧' : ''}${e.metaKey ? '⌘' : ''}${k}`;
  }
  const byKey = (actions, e) => { const k = keyOf(e); return actions.find((x) => x.key === k) || null; };

  window.Actions = { forRow, byKey, keyOf };
})();
