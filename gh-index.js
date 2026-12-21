// GitHub as your browser already knows it: the repos, pull requests, issues, workflows, branches, files and people of the
// GitHub pages in your history, open tabs and links, and where you are now. Nothing is fetched: it reads addresses and
// titles only. gh-words.js reads what you type; gh-rows.js turns both into GitHub addresses.
(() => {
  // first path segments that are GitHub's own pages, not an owner
  const RESERVED = new Set(('settings notifications pulls issues search orgs marketplace explore topics trending sponsors login logout '
    + 'signup join new codespaces features about pricing enterprise apps stars dashboard account collections events organizations '
    + 'copilot readme security site team contact solutions resources home watching mobile customer-stories sessions password_reset '
    + 'users github-copilot discussions').split(' '));
  const DAY = 864e5, FRESH_DAYS = 30;

  function segments(u) {
    try {
      const x = new URL(u);
      return x.hostname === 'github.com' ? x.pathname.split('/').filter(Boolean).map(decodeURIComponent) : null;
    } catch { return null; }
  }
  // a branch or ref named in the title: "owner/repo at feat/x · GitHub", "src/app.ts at main · owner/repo"
  const refIn = (title) => / at (\S+) · /.exec(title || '')?.[1] || '';

  // where a GitHub address points: { owner, repo, full, area, pr, tab, issue, run, workflow, sha, branch, path }
  function place(u, title = '') {
    const p = segments(u);
    if (!p?.length) return null;
    if (p[0] === 'orgs' && p[1]) return { owner: p[1] };
    if (RESERVED.has(p[0].toLowerCase())) return null;
    const out = { owner: p[0] };
    if (!p[1]) return out;
    Object.assign(out, { repo: p[1], full: `${p[0]}/${p[1]}`, area: p[2] || '' });
    const [, , area, a, ...rest] = p;
    if (area === 'pull' && /^\d+$/.test(a)) Object.assign(out, { pr: +a, tab: rest[0] || '' });
    else if (area === 'issues' && /^\d+$/.test(a)) out.issue = +a;
    else if (area === 'actions' && a === 'runs' && /^\d+$/.test(rest[0])) out.run = +rest[0];
    else if (area === 'actions' && a === 'workflows' && rest[0]) out.workflow = rest[0];
    else if (area === 'commit' && /^[0-9a-f]{7,40}$/i.test(a)) out.sha = a;
    else if (['tree', 'blob', 'blame', 'commits'].includes(area) && a) {
      const ref = refIn(title) || a, depth = ref.split('/').length;
      out.branch = ref;
      if (area !== 'commits') out.path = [a, ...rest].slice(depth).join('/');
    } else if (area === 'compare' && a) out.branch = [a, ...rest].join('/').split('...').pop();
    return out;
  }
  // "Fix login by octocat · Pull Request #482 · owner/repo" → { title: 'Fix login', author: 'octocat' }
  function itemTitle(t) {
    const m = /^(.*?)(?: by ([\w-]+))? · (?:Pull Request|Issue) #\d+/.exec(t || '');
    return m ? { title: m[1], author: m[2] || '' } : { title: '', author: '' };
  }
  const weight = (e) => Math.log2(1 + e.visits) + (e.last ? Math.max(0, 1 - (Date.now() - e.last) / (FRESH_DAYS * DAY)) : 0);

  // rows: { u, n, last, visits } from tabs, history and links
  function build(rows) {
    const maps = { repos: new Map(), items: new Map(), owners: new Map(), workflows: new Map(), branches: new Map(), files: new Map() };
    const bump = (map, key, base, r) => {
      const e = map.get(key) || { ...base, visits: 0, last: 0 };
      e.visits += Math.max(1, r.visits || 0);
      e.last = Math.max(e.last, r.last || 0);
      map.set(key, e);
      return e;
    };
    for (const r of rows) {
      if (!r.u || !r.u.includes('github.com/')) continue;
      const at = place(r.u, r.n);
      if (!at) continue;
      bump(maps.owners, at.owner.toLowerCase(), { owner: at.owner }, r);
      if (!at.full) continue;
      const key = at.full.toLowerCase();
      bump(maps.repos, key, { full: at.full, owner: at.owner, repo: at.repo }, r);
      const n = at.pr || at.issue;
      if (n) {
        const e = bump(maps.items, `${key}#${n}`, { full: at.full, n, pr: !!at.pr, title: '', author: '' }, r);
        const t = itemTitle(r.n);
        if (t.title && !e.title) Object.assign(e, t);
        if (at.pr) e.pr = true;
      }
      if (at.workflow) bump(maps.workflows, `${key}/${at.workflow}`, { full: at.full, file: at.workflow }, r);
      if (at.branch && !/^[0-9a-f]{40}$/i.test(at.branch)) bump(maps.branches, `${key}@${at.branch}`, { full: at.full, name: at.branch }, r);
      if (at.path) bump(maps.files, `${key}:${at.path}`, { full: at.full, path: at.path, branch: at.branch }, r);
    }
    const ranked = (m) => [...m.values()].sort((a, b) => weight(b) - weight(a));
    return Object.fromEntries(Object.entries(maps).map(([k, m]) => [k, ranked(m)]));
  }
  const EMPTY = build([]);

  // the repo a word names: owner/repo, a repo's name, then the start of one (3+ letters), then a dash-part of one
  function repoFor(word, idx) {
    const w = word.toLowerCase().replace(/^@/, '');
    if (w.length < 2) return null;
    const list = idx.repos;
    return list.find((r) => r.full.toLowerCase() === w) || list.find((r) => r.repo.toLowerCase() === w)
      || (w.length >= 3 && list.find((r) => r.repo.toLowerCase().startsWith(w)))
      || list.find((r) => r.repo.toLowerCase().split(/[-_.]/).includes(w)) || null;
  }
  const ownerFor = (word, idx) => idx.owners.find((o) => o.owner.toLowerCase() === word.toLowerCase().replace(/^@/, '')) || null;
  // your most-used owner (usually your organisation): code and repo searches look there first
  const home = (idx) => {
    const counts = new Map();
    idx.repos.forEach((r) => counts.set(r.owner, (counts.get(r.owner) || 0) + weight(r)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  };
  // a workflow of this repo a word names: "deploy" finds deploy.yml
  function workflowFor(word, full, idx) {
    const w = word.toLowerCase();
    if (w.length < 3) return null;
    const own = idx.workflows.filter((f) => !full || f.full.toLowerCase() === full.toLowerCase());
    const base = (f) => f.file.toLowerCase().replace(/\.ya?ml$/, '');
    return own.find((f) => base(f) === w || f.file.toLowerCase() === w) || own.find((f) => base(f).startsWith(w)) || null;
  }

  window.GHIndex = { place, build, EMPTY, repoFor, ownerFor, home, workflowFor, itemTitle };
})();
