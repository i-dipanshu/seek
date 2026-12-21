// Claude and ChatGPT in Seek: type "claude", "gpt" or "ai" (or ⇥ on a Claude or ChatGPT row) and words. Seek finds your
// past chats, projects and custom GPTs by title from your open tabs and history, and starts a new chat with your words.
// "gpt temp x" asks in a temporary chat, "gpt web x" asks with web search. Nothing is fetched: every row opens the site,
// where you are already signed in.
(() => {
  const enc = encodeURIComponent;
  const MAX = 9, KNOWN = 6, LONG_ASK = 4; // a question this many words long is asked before past chats are shown
  const TRIGGER = /^(claude|cl|gpt|chatgpt|ai)(?:\s+(.*))?$/i;
  const APPS = {
    claude: { n: 'Claude', home: 'https://claude.ai/', ask: (q) => `https://claude.ai/new?q=${enc(q)}`, newChat: 'https://claude.ai/new' },
    chatgpt: { n: 'ChatGPT', home: 'https://chatgpt.com/', ask: (q) => `https://chatgpt.com/?q=${enc(q)}`, newChat: 'https://chatgpt.com/' },
  };
  const WHICH = { claude: ['claude'], cl: ['claude'], gpt: ['chatgpt'], chatgpt: ['chatgpt'], ai: ['claude', 'chatgpt'] };
  // pages worth a word: "claude projects", "gpt gpts"
  const PAGES = {
    claude: { projects: ['projects', 'Projects'], artifacts: ['artifacts', 'Artifacts'], recents: ['recents', 'All chats'], chats: ['recents', 'All chats'],
      history: ['recents', 'All chats'], settings: ['settings', 'Settings'], usage: ['settings/usage', 'Usage'] },
    chatgpt: { gpts: ['gpts', 'Explore GPTs'], explore: ['gpts', 'Explore GPTs'], library: ['library', 'Library'], images: ['library', 'Library'],
      codex: ['codex', 'Codex'], settings: ['#settings', 'Settings'] },
  };
  const appOf = (host) => (host === 'claude.ai' ? 'claude' : host === 'chatgpt.com' || host === 'chat.openai.com' ? 'chatgpt' : '');
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

  // a chat, project or GPT page and its clean title; null for anything else (the home page, login, settings)
  function place(u, title) {
    const app = appOf(hostOf(u));
    if (!app) return null;
    let path;
    try { path = new URL(u).pathname; } catch { return null; }
    const t = (title || '').replace(/\s+[-|—\\]\s+(Claude(\.ai)?|ChatGPT)$/i, '').replace(/^ChatGPT\s*[-:]\s*/i, '').trim();
    if (!t || /^(claude|chatgpt|new chat)$/i.test(t)) return null;
    let type = '';
    if (app === 'claude') type = /^\/chat\/[\w-]+$/.test(path) ? 'chat' : /^\/project\/[\w-]+$/.test(path) ? 'project' : '';
    else type = /\/c\/[\w-]+$/.test(path) ? 'chat' : /^\/g\/g-p-[\w-]+\/project$/.test(path) ? 'project' : /^\/g\/g-[\w-]+$/.test(path) ? 'gpt' : '';
    return type ? { app, type, title: t, u: u.split(/[?#]/)[0] } : null;
  }

  // every chat, project and GPT seen, newest first; an open tab wins over its history row
  function index(rows) {
    const out = new Map();
    for (const r of rows) {
      const p = place(r.u, r.n);
      if (!p || out.has(p.u)) continue;
      out.set(p.u, { ...p, last: r.last || r.tab?.lastAccessed || 0, visits: r.visits || 0, tab: r.kind === 'tab' ? r : null });
    }
    return [...out.values()].sort((a, b) => b.last - a.last);
  }

  const TYPE_SAY = { chat: 'Chat', project: 'Project', gpt: 'GPT' };
  const row = (id, n, u, app, extra = {}) => ({ kind: 'go', id: `ai:${id}`, n, u, raw: true, iconUrl: APPS[app].home, ...extra });
  const words = (s) => s.toLowerCase().split(/\s+/).filter(Boolean);
  // a title matches when every word starts one of its words ("kaf lag" finds "Kafka consumer lag")
  function hits(title, ws) {
    const tw = words(title.replace(/[^\p{L}\p{N}]+/gu, ' '));
    return ws.every((w) => tw.some((x) => x.startsWith(w)));
  }
  function known(items, apps, ws, type) {
    return items.filter((i) => apps.includes(i.app) && (!type || i.type === type) && (!ws.length || hits(i.title, ws))).slice(0, KNOWN)
      .map((i) => (i.tab ? i.tab : row(`k:${i.u}`, i.title, i.u, i.app, { meta: `${APPS[i.app].n} ${TYPE_SAY[i.type]}` })));
  }

  // what the words after the trigger ask for
  function read(rest) {
    let ws = words(rest), mode = '', type = '';
    const first = ws[0];
    if (['temp', 'temporary', 'private', 'incognito'].includes(first)) { mode = 'temp'; ws = ws.slice(1); }
    else if (['web', 'search', 'online'].includes(first)) { mode = 'web'; ws = ws.slice(1); }
    else if (['new', 'ask'].includes(first)) { mode = 'ask'; ws = ws.slice(1); }
    if (['project', 'projects'].includes(ws[0]) && ws.length > 1) { type = 'project'; ws = ws.slice(1); }
    if (['gpt', 'gpts'].includes(ws[0]) && ws.length > 1) { type = 'gpt'; ws = ws.slice(1); }
    return { ws, mode, type, page: !type && ws.length === 1 ? ws[0] : '' };
  }
  function asks(apps, q, mode) {
    return apps.flatMap((app) => {
      const A = APPS[app];
      if (!q) return [row(`new:${app}`, `New ${A.n} Chat`, A.newChat, app)];
      if (mode === 'temp' && app === 'chatgpt') return [row('temp', `Ask ChatGPT in a Temporary Chat “${q}”`, `https://chatgpt.com/?temporary-chat=true&q=${enc(q)}`, app, { cta: 'Ask' })];
      if (mode === 'web' && app === 'chatgpt') return [row('web', `Ask ChatGPT with Web Search “${q}”`, `https://chatgpt.com/?hints=search&q=${enc(q)}`, app, { cta: 'Ask' })];
      return [row(`ask:${app}`, `Ask ${A.n} “${q}”`, A.ask(q), app, { cta: 'Ask' })];
    });
  }

  function rows(text, items, scopeApp = '') {
    const m = scopeApp ? null : TRIGGER.exec(text.trim());
    const apps = scopeApp ? [scopeApp] : WHICH[m[1].toLowerCase()];
    const R = read(scopeApp ? text : m[2] || '');
    const q = R.ws.join(' ');
    const pages = R.page ? apps.map((app) => PAGES[app][R.page] && row(`p:${app}:${R.page}`, `${APPS[app].n} · ${PAGES[app][R.page][1]}`,
      APPS[app].home + PAGES[app][R.page][0], app)).filter(Boolean) : [];
    if (R.mode) return [...asks(apps, q, R.mode), ...pages].slice(0, MAX);
    const past = known(items, apps, R.ws, R.type), ask = asks(apps, q, '');
    const open = past.filter((r) => r.kind === 'tab');
    const out = !q ? [...pages, ...open, ...ask, ...past.filter((r) => r.kind !== 'tab')]
      : R.ws.length >= LONG_ASK || !past.length ? [...pages, ...ask, ...past] : [...pages, ...past, ...ask];
    return out.slice(0, MAX);
  }
  const trigger = (text) => TRIGGER.test((text || '').trim());

  window.Chats = { place, index, rows, trigger, appOf };
})();
