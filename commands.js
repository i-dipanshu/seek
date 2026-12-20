// Commands: what Seek does to the page you are on and to your tabs, plus keywords ("g x", "yt x", "ask x") and pasted
// things (GitHub pull request links, AWS ARNs). A command lists the tabs it will touch, shown before you run it.
// run() resolves to { note, undo, stay }: a line for the footer, a way back (⌘Z), and whether Seek stays open.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const enc = encodeURIComponent;
  const STALE_DAYS = 2;
  const CHROME = /Chrome\//.test(navigator.userAgent);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // an empty new tab: the browser's own, or a new-tab page an extension (Seek's host, like a homepage) puts there
  const blank = (u) => !u || /^(chrome|edge):\/\/(newtab|new-tab-page)|^about:(blank|newtab)|^favorites:/.test(u)
    || (window.SeekExtra?.newTab?.(u) ?? false);
  const cmd = (id, n, glyph, color, extra) => ({ kind: 'command', id: `cmd:${id}`, n, glyph, color, u: '', ...extra });
  const B = () => window.Browser;
  // closing several tabs keeps Seek open, so you see them go and can undo
  const closer = (list) => () => B().close(list).then((undo) => ({ note: `Closed ${plural(list.length, 'tab')}`, undo, stay: true }));
  // the browser's own pages, which extensions may open
  const PAGES = [['downloads', 'Downloads', 'chrome://downloads', 'download', 'files'], ['history', 'Browser History', 'chrome://history', 'clock', 'visited'],
    ['bookmarks', 'Bookmark Manager', 'chrome://bookmarks', 'star', 'favourites'], ['extensions', 'Extensions', 'chrome://extensions', 'puzzle', 'addons plugins'],
    ['settings', 'Browser Settings', 'chrome://settings', 'gear', 'preferences options'],
    ['clear', 'Clear Browsing Data', 'chrome://settings/clearBrowserData', 'trash', 'cache cookies delete']];

  function duplicates(tabs, here) {
    const groups = new Map();
    tabs.forEach((t) => { const k = Match.norm(t.url); groups.set(k, [...(groups.get(k) || []), t]); });
    const out = [];
    groups.forEach((list) => {
      if (list.length < 2) return;
      const keep = list.find((t) => t.id === here?.id) || list.find((t) => t.active)
        || [...list].sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
      list.forEach((t) => { if (t !== keep && !t.pinned) out.push(t); });
    });
    return out;
  }

  function pageCommands(here, marked) {
    const muted = here.mutedInfo?.muted, starred = marked.has(Match.norm(here.url));
    const list = [
      cmd('copy-link', 'Copy Link', 'link', 'blue', { alias: ['url'], k: 'copy address url', copy: here.url, target: here }),
      cmd('copy-md', 'Copy as Markdown Link', 'md', 'blue', { alias: ['md'], k: 'copy markdown', copy: `[${here.title}](${here.url})`, target: here }),
      cmd('pin', here.pinned ? 'Unpin Tab' : 'Pin Tab', 'pin', 'orange', { alias: ['pin'], k: 'pin unpin', target: here,
        run: () => B().pin(here).then(() => ({ note: here.pinned ? 'Unpinned' : 'Pinned' })) }),
      cmd('bookmark', starred ? 'Remove Bookmark' : 'Bookmark This Page', 'star', 'orange', { k: 'bookmark star save favourite', target: here,
        run: () => B().bookmark(here).then((on) => ({ note: on ? 'Bookmarked' : 'Bookmark removed' })) }),
      cmd('reload', 'Reload Without Cache', 'reload', 'green', { alias: ['hard'], k: 'refresh hard reload cache', target: here,
        run: () => B().reload(here, true).then(() => ({})) }),
      cmd('duplicate', 'Duplicate Tab', 'copy', 'indigo', { k: 'dupe clone copy tab', target: here, run: () => B().duplicate(here).then(() => ({})) }),
      cmd('detach', 'Move Tab to New Window', 'window', 'indigo', { k: 'window move detach pop out', target: here, run: () => B().detach([here]).then(() => ({})) }),
    ];
    if (here.audible || muted) {
      list.push(cmd('mute', muted ? 'Unmute Tab' : 'Mute Tab', muted ? 'speaker' : 'muted', 'pink', { k: 'mute unmute sound audio silence', target: here,
        run: () => B().mute(here).then(() => ({ note: muted ? 'Unmuted' : 'Muted' })) }));
    }
    return list;
  }
  function tidyCommands(here, tabs, closed, windows) {
    const list = [], dupes = duplicates(tabs, here);
    if (dupes.length) list.push(cmd('dupes', `Close ${plural(dupes.length, 'Duplicate Tab')}`, 'sparkle', 'red', { alias: ['dupes'], k: 'duplicates tidy clean', affects: dupes, run: closer(dupes) }));
    const site = here && Match.hostOf(here.url);
    const same = site ? tabs.filter((t) => t.id !== here.id && Match.hostOf(t.url) === site) : [];
    if (same.length) list.push(cmd('close-site', `Close ${plural(same.length, 'Other Tab')} from ${site}`, 'close', 'red', { k: 'close site tabs domain', affects: same, run: closer(same) }));
    const cutoff = Date.now() - STALE_DAYS * 864e5;
    const stale = tabs.filter((t) => !t.pinned && !t.active && !t.audible && (t.lastAccessed || Infinity) < cutoff);
    if (stale.length) list.push(cmd('stale', `Close ${plural(stale.length, 'Tab')} Unused for ${STALE_DAYS}+ Days`, 'clock', 'red', { k: 'stale old untouched tidy clean unused', affects: stale, run: closer(stale) }));
    const others = here ? tabs.filter((t) => t.windowId === here.windowId && t.id !== here.id && !t.pinned) : [];
    if (others.length) list.push(cmd('others', `Close ${plural(others.length, 'Other Tab')} in This Window`, 'close', 'red', { k: 'close other tabs', affects: others, run: closer(others) }));
    if (closed.length) list.push(cmd('reopen', 'Reopen Closed Tab', 'undo', 'green', { alias: ['undo'], k: 'restore reopen closed last', about: closed[0].n, run: () => B().reopen().then(() => ({})) }));
    if (windows > 1 && here) list.push(cmd('merge', `Merge ${windows} Windows into This One`, 'merge', 'indigo', { k: 'merge windows combine gather', run: () => B().mergeWindows(here.windowId).then((n) => ({ note: `Moved ${plural(n, 'tab')} here` })) }));
    const win = here ? tabs.filter((t) => t.windowId === here.windowId) : [];
    if (win.length > 1) list.push(cmd('copy-all', `Copy Links of ${win.length} Tabs`, 'list', 'blue', { k: 'copy all tabs links list window', affects: win, copy: win.map((t) => `- [${t.title}](${t.url})`).join('\n') }));
    return list;
  }
  function list(ctx) {
    const { here, tabs, closed, windows, marked } = ctx;
    const out = here && !blank(here.url) ? pageCommands(here, marked) : [];
    out.push(...tidyCommands(here, tabs, closed, windows));
    if (CHROME) PAGES.forEach(([id, n, url, glyph, k]) => out.push(cmd(id, n, glyph, 'gray', { k, about: url, run: () => B().open(url).then(() => ({})) })));
    out.push(cmd('seek-settings', 'Seek Settings', 'gear', 'gray', { k: 'options accounts links preferences', run: () => api.runtime.openOptionsPage().then(() => ({})) }));
    return out;
  }

  // ---------- keywords and pasted things: rows for the top of the list ----------
  const go = (id, n, u, extra) => ({ kind: 'go', id: `kw:${id}`, n, u, raw: true, ...extra });
  const KEYWORDS = [
    [/^g\s+(.+)$/i, (q) => [go('g', `Search Google for “${q}”`, `https://www.google.com/search?q=${enc(q)}`)]],
    [/^yt\s+(.+)$/i, (q) => [go('yt', `Search YouTube for “${q}”`, `https://www.youtube.com/results?search_query=${enc(q)}`)]],
    [/^ask\s+(.+)$/i, (q) => [go('claude', `Ask Claude “${q}”`, `https://claude.ai/new?q=${enc(q)}`), go('chatgpt', `Ask ChatGPT “${q}”`, `https://chatgpt.com/?q=${enc(q)}`)]],
  ];
  // a build of Seek can add its own keywords and pasted things (window.SeekExtra); those come first
  function keyword(text) {
    const extra = window.SeekExtra?.keyword?.(text.trim()) || [];
    if (extra.length) return extra;
    const hit = KEYWORDS.find(([rx]) => rx.test(text.trim()));
    return hit ? hit[1](text.trim().match(hit[0])[1]) : [];
  }
  function recognize(text) {
    const extra = window.SeekExtra?.recognize?.(text.trim()) || [];
    if (extra.length) return extra;
    let m = /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)/.exec(text.trim());
    if (m) {
      const u = `https://github.com/${m[1]}/${m[2]}/pull/${m[3]}`, name = `${m[2]}#${m[3]}`;
      return [go('pr', `Pull Request ${name}`, u), go('pr-files', `${name} · Files Changed`, `${u}/files`), go('pr-checks', `${name} · Checks`, `${u}/checks`),
        { kind: 'answer', id: 'ans:pr-md', n: `Copy [${name}](…) as Markdown`, u: '', copy: `[${name}](${u})`, glyph: 'md', color: 'blue', raw: true }];
    }
    if ((m = /^arn:aws[\w-]*:([\w-]+):([\w-]*):/.exec(text.trim()))) {
      const region = m[2] || 'us-east-1';
      return [go('arn', 'Open This ARN in the AWS Console', `https://console.aws.amazon.com/go/view?arn=${enc(text.trim())}`),
        go('arn-service', `AWS ${m[1]} Console (${region})`, `https://${region}.console.aws.amazon.com/${m[1]}/home?region=${region}`)];
    }
    return [];
  }

  window.Commands = { list, keyword, recognize };
})();
