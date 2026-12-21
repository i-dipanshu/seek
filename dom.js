// Small DOM helpers, time words, favicons and Seek's glyphs: SF Symbols-style strokes on a 24-point grid.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'style') Object.entries(v).forEach(([p, x]) => node.style.setProperty(p, x));
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k in node && k !== 'list') node[k] = v;
      else node.setAttribute(k, v);
    }
    node.append(...kids.flat().filter((x) => x != null && x !== false));
    return node;
  }
  function svg(tag, attrs = {}, ...kids) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids.flat().filter(Boolean));
    return node;
  }
  const GLYPHS = {
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3 20 20',
    arrow: 'M7 17 17 7M9 7h8v8',
    globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
    link: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1',
    md: 'M3.5 6.5h17v11h-17ZM6.5 14.5v-5l2.5 3 2.5-3v5M16.5 9.5v5M14.5 12.5l2 2 2-2',
    text: 'M5 6h14M12 6v13M9 19h6',
    pin: 'M9 4h6l-1 6 3 3H7l3-3-1-6ZM12 13v7',
    speaker: 'M4 10v4h3l5 4V6L7 10H4ZM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
    muted: 'M4 10v4h3l5 4V6L7 10H4ZM16 10l4 4M20 10l-4 4',
    star: 'M12 4l2.5 5.2 5.5.7-4 3.9 1 5.6-5-2.6-5 2.6 1-5.6-4-3.9 5.5-.7L12 4Z',
    reload: 'M19 12a7 7 0 1 1-2.1-5M19 4v4h-4',
    copy: 'M9 9h10v10H9ZM5 15V5h10',
    window: 'M4 5.5h16v13H4ZM4 9h16',
    close: 'M7 7l10 10M17 7 7 17',
    sparkle: 'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3ZM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z',
    undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    merge: 'M8 4v5a3 3 0 0 0 3 3h2a3 3 0 0 1 3 3v5M16 4v5a3 3 0 0 1-3 3',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
    puzzle: 'M10 4a2 2 0 0 1 4 0v2h4v4h-2a2 2 0 0 0 0 4h2v4h-4v-2a2 2 0 0 0-4 0v2H6v-4h2a2 2 0 0 0 0-4H6V6h4V4Z',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2.1 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.6a7 7 0 0 0 2.1-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13',
    equal: 'M6 9.5h12M6 14.5h12',
    braces: 'M9 4H8a2 2 0 0 0-2 2v3a2 2 0 0 1-2 2 2 2 0 0 1 2 2v3a2 2 0 0 0 2 2h1M15 4h1a2 2 0 0 1 2 2v3a2 2 0 0 0 2 2 2 2 0 0 0-2 2v3a2 2 0 0 1-2 2h-1',
    key: 'M14.5 13a4.5 4.5 0 1 0-4.2-2.9L4 16.4V20h3.6v-2h2v-2h2l1.5-1.5A4.5 4.5 0 0 0 14.5 13Z',
    repeat: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
    disk: 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4M10 2h4',
    tabs: 'M3 8.5h18V20H3ZM3 8.5 5 4.5h5l2 4',
    command: 'M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    mail: 'M4 6.5h16v11H4z M4.5 7l7.5 6 7.5-6',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    paste: 'M9 4.5h6v3H9ZM8 6H6v14h12V6h-2M9 13h6M9 16.5h4',
  };
  const glyph = (name, cls = 'gl') => svg('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    svg('path', { d: GLYPHS[name] || GLYPHS.arrow }));
  // Chrome serves the icon of any page it has seen, from its own cache. Other browsers have no such cache: there a row
  // shows a glyph rather than asking every site in the results for its icon (no requests as you type). Builds for a
  // single person may set SITE_ICONS to ask the sites instead (Orion's Home does).
  const CHROME = /Chrome\//.test(navigator.userAgent);
  const SITE_ICONS = false;
  function favicon(u, size = 32) {
    try {
      if (!/^https?:/.test(u)) return '';
      if (!CHROME) return SITE_ICONS ? `${new URL(u).origin}/favicon.ico` : '';
      if (!api?.runtime?.getURL) return '';
      const x = new URL(api.runtime.getURL('/_favicon/'));
      x.searchParams.set('pageUrl', u);
      x.searchParams.set('size', String(size));
      return x.href;
    } catch { return ''; }
  }
  // "now", "5m", "2h", "3d", "4 Mar": short enough for the right edge of a row
  function ago(t, now = Date.now()) {
    const s = Math.max(0, (now - t) / 1000);
    if (s < 60) return 'now';
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    if (s < 86400) return `${Math.floor(s / 3600)}h`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  // "Today 14:02", "Yesterday 09:10", "Mon 4 Mar 2025": for the detail pane
  function when(t) {
    if (!t) return '';
    const d = new Date(t), today = new Date(), y = new Date(today - 864e5);
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === today.toDateString()) return `Today ${time}`;
    if (d.toDateString() === y.toDateString()) return `Yesterday ${time}`;
    const year = d.getFullYear() === today.getFullYear() ? undefined : 'numeric';
    return `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year })} ${time}`;
  }

  window.Dom = { el, svg, glyph, favicon, ago, when };
})();
