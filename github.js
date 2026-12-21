// GitHub in Seek: type "gh" (or "github", "git"), or press ⇥ on a GitHub row, and say what you want in plain words:
// "my open prs", "review", "failing runs in shiba", "482 checks", "kafka consumer in go", "new pr". Seek knows your repos,
// pull requests, workflows and branches from your history (gh-index.js), reads your words (gh-words.js) and opens GitHub's
// own live page for them (gh-rows.js). On a GitHub page it acts on that repo, pull request, branch or file.
(() => {
  const { row, copyRow, R, GH, short, same, repos } = GHRows;
  const enc = encodeURIComponent;
  const MAX = 9;
  const TRIGGER = /^(gh|github|git)(?:\s+(.*))?$/i;
  const REPO_PAGES = { settings: ['settings', 'Settings'], secrets: ['settings/secrets/actions', 'Actions secrets'], variables: ['settings/variables/actions', 'Actions variables'],
    vars: ['settings/variables/actions', 'Actions variables'], webhooks: ['settings/hooks', 'Webhooks'], hooks: ['settings/hooks', 'Webhooks'],
    environments: ['settings/environments', 'Environments'], envs: ['settings/environments', 'Environments'], deployments: ['deployments', 'Deployments'],
    deploys: ['deployments', 'Deployments'], rules: ['settings/rules', 'Rulesets'], rulesets: ['settings/rules', 'Rulesets'], protection: ['settings/branches', 'Branch protection'],
    collaborators: ['settings/access', 'Collaborators'], access: ['settings/access', 'Collaborators'], insights: ['pulse', 'Insights'], pulse: ['pulse', 'Insights'],
    contributors: ['graphs/contributors', 'Contributors'], traffic: ['graphs/traffic', 'Traffic'], network: ['network', 'Network graph'], forks: ['forks', 'Forks'],
    security: ['security', 'Security'], dependabot: ['security/dependabot', 'Dependabot alerts'], alerts: ['security', 'Security alerts'], projects: ['projects', 'Projects'],
    wiki: ['wiki', 'Wiki'], milestones: ['milestones', 'Milestones'], labels: ['labels', 'Labels'], packages: ['packages', 'Packages'],
    runners: ['settings/actions/runners', 'Runners'], stargazers: ['stargazers', 'Stargazers'], watchers: ['watchers', 'Watchers'], activity: ['activity', 'Activity'],
    readme: ['#readme', 'README'], license: ['#license-1', 'License'] };
  const GLOBAL_PAGES = { notifications: ['notifications', 'Notifications'], notifs: ['notifications', 'Notifications'], notif: ['notifications', 'Notifications'],
    inbox: ['notifications', 'Notifications'], unread: ['notifications?query=is:unread', 'Unread notifications'], stars: ['stars', 'Your stars'], starred: ['stars', 'Your stars'],
    codespaces: ['codespaces', 'Your codespaces'], gists: ['https://gist.github.com/', 'Gists'], explore: ['explore', 'Explore'], trending: ['trending', 'Trending'],
    marketplace: ['marketplace', 'Marketplace'], copilot: ['copilot', 'Copilot'], profile: ['settings/profile', 'Profile settings'], keys: ['settings/keys', 'SSH and GPG keys'],
    ssh: ['settings/keys', 'SSH and GPG keys'], billing: ['settings/billing', 'Billing'], dashboard: ['', 'Dashboard'], feed: ['', 'Dashboard'], home: ['', 'Dashboard'],
    organizations: ['settings/organizations', 'Your organizations'], orgs: ['settings/organizations', 'Your organizations'], settings: ['settings', 'Settings'],
    security: ['settings/security', 'Password and authentication'], sponsors: ['sponsors/accounts', 'Sponsors'] };
  const NOTIF_REASON = { 'review-requested:@me': 'reason:review-requested', 'mentions:@me': 'reason:mention', 'assignee:@me': 'reason:assign', 'commenter:@me': 'reason:comment' };
  const TOOLS = new Set(['clone', 'dev', 'edit', 'vscode', 'codespace', 'checkout', 'blame', 'raw', 'history', 'compare']);
  const ref = (s) => s.split('/').map(enc).join('/');
  const SUBS = new Set(['files', 'diff', 'changes', 'checks', 'commits']);

  // the repo the words act on: named, the ⇥ scope, else the GitHub page you are on; your own lists ("my prs", "review")
  // stay across GitHub unless you say "here"
  function whichRepo(P, ctx, scope) {
    if (P.repo) return P.repo.full;
    if (scope) return scope;
    if (P.everywhere || !ctx.here?.full) return '';
    if (P.here) return ctx.here.full;
    return P.me.length && !P.terms.length ? '' : ctx.here.full;
  }

  // ---------- on the page you are on, and with nothing typed ----------
  function hub(full) {
    return [GHRows.repoRow({ full }), row(`hub:${full}:pulls`, 'Pull requests', `${R(full)}/pulls`, { meta: short(full) }),
      row(`hub:${full}:actions`, 'Actions', `${R(full)}/actions`, { meta: short(full) }),
      row(`hub:${full}:failing`, 'Failing runs', `${R(full)}/actions?query=${enc('is:failure')}`, { meta: short(full) }),
      row(`hub:${full}:issues`, 'Issues', `${R(full)}/issues`, { meta: short(full) }),
      row(`hub:${full}:mine`, 'Your open pull requests here', `${R(full)}/pulls?q=${enc('is:pr is:open author:@me')}`, { meta: short(full) })];
  }
  function onPage(ctx) {
    const h = ctx.here, out = [];
    if (h.pr) {
      const base = `${R(h.full)}/pull/${h.pr}`;
      out.push(row('pg:files', `Files changed in #${h.pr}`, `${base}/files`, { meta: short(h.full) }), row('pg:checks', `Checks of #${h.pr}`, `${base}/checks`, { meta: short(h.full) }),
        row('pg:commits', `Commits of #${h.pr}`, `${base}/commits`, { meta: short(h.full) }), copyRow('pg:checkout', `Copy “gh pr checkout ${h.pr}”`, `gh pr checkout ${h.pr}`));
    } else if (h.path) {
      const b = ref(h.branch), p = ref(h.path);
      out.push(row('pg:blame', `Blame ${h.path.split('/').pop()}`, `${R(h.full)}/blame/${b}/${p}`, { meta: short(h.full) }),
        row('pg:history', `History of ${h.path.split('/').pop()}`, `${R(h.full)}/commits/${b}/${p}`, { meta: short(h.full) }),
        row('pg:raw', 'Raw file', `${R(h.full)}/raw/${b}/${p}`, { meta: short(h.full) }));
    } else if (h.branch && !/^(main|master)$/.test(h.branch)) {
      out.push(row('pg:pr', `Open a pull request for ${h.branch}`, `${R(h.full)}/compare/${ref(h.branch)}?expand=1`, { meta: short(h.full) }));
    }
    out.push(row('pg:dev', 'Open in github.dev', ctx.hereUrl.replace('://github.com/', '://github.dev/'), { meta: short(h.full) }));
    return out;
  }
  function zero(ctx, full) {
    if (full) return [...(same(ctx.here?.full, full) ? onPage(ctx) : []), ...hub(full)];
    return [row('z:prs', 'Your open pull requests', `${GH}/pulls?q=${enc('is:pr is:open author:@me')}`, { meta: 'GitHub' }),
      row('z:review', 'Waiting for your review', `${GH}/pulls?q=${enc('is:pr is:open review-requested:@me')}`, { meta: 'GitHub' }),
      row('z:assigned', 'Issues assigned to you', `${GH}/issues?q=${enc('is:issue is:open assignee:@me')}`, { meta: 'GitHub' }),
      row('z:notifs', 'Notifications', `${GH}/notifications`, { meta: 'GitHub' }), ...ctx.idx.repos.slice(0, 4).map(GHRows.repoRow)];
  }

  // ---------- typed things ----------
  function tools(P, full, ctx, tool) {
    const h = same(ctx.here?.full, full) ? ctx.here : null;
    return repos(full, ctx).slice(0, full ? 1 : 3).flatMap((fr) => {
      switch (tool) {
        case 'clone': return [copyRow(`clone:ssh:${fr}`, `Copy “git clone git@github.com:${fr}.git”`, `git clone git@github.com:${fr}.git`),
          copyRow(`clone:gh:${fr}`, `Copy “gh repo clone ${fr}”`, `gh repo clone ${fr}`), copyRow(`clone:https:${fr}`, `Copy “git clone ${R(fr)}.git”`, `git clone ${R(fr)}.git`)];
        case 'checkout': { const n = P.number || h?.pr; return n ? [copyRow(`co:${fr}:${n}`, `Copy “gh pr checkout ${n}”`, `gh pr checkout ${n}`)] : []; }
        case 'codespace': return [row(`cs:${fr}`, `Open ${short(fr)} in a codespace`, `https://codespaces.new/${fr}`, { meta: short(fr) })];
        case 'compare': return [row(`cmp:${fr}`, `Compare branches in ${short(fr)}`, `${R(fr)}/compare${h?.branch ? `/${ref(h.branch)}` : ''}`, { meta: short(fr) })];
        case 'blame': case 'raw': case 'history': return h?.path ? onPage(ctx).filter((r) => r.id === `gh:pg:${tool}`) : [];
        default: return [row(`dev:${fr}`, `Open ${short(fr)} in github.dev`, h ? ctx.hereUrl.replace('://github.com/', '://github.dev/') : `https://github.dev/${fr}`, { meta: short(fr) })];
      }
    });
  }
  function numbered(P, full, ctx) {
    const seen = ctx.idx.items.filter((e) => e.n === P.number && (!full || same(e.full, full)));
    const list = [...new Set(full ? [full] : seen.length ? seen.map((e) => e.full) : repos('', ctx))].slice(0, 4);
    return list.flatMap((fr) => {
      const e = ctx.idx.items.find((x) => same(x.full, fr) && x.n === P.number);
      const label = `${short(fr)}#${P.number}${e?.title ? ` ${e.title}` : ''}`, base = `${R(fr)}/${e?.pr || P.sub ? 'pull' : 'issues'}/${P.number}`;
      if (P.sub) return [row(`n:${fr}:${P.sub}`, `${label} · ${P.sub === 'files' ? 'Files changed' : P.sub.charAt(0).toUpperCase() + P.sub.slice(1)}`, `${base}/${P.sub}`, { meta: short(fr) })];
      const one = [row(`n:${fr}`, label, base, { meta: e ? (e.pr ? 'Pull request' : 'Issue') : short(fr) })];
      if (list.length === 1 && e?.pr !== false) {
        const pr = `${R(fr)}/pull/${P.number}`;
        one.push(row(`n:${fr}:files`, `#${P.number} · Files changed`, `${pr}/files`, { meta: short(fr) }), row(`n:${fr}:checks`, `#${P.number} · Checks`, `${pr}/checks`, { meta: short(fr) }));
      }
      return one;
    });
  }
  function commit(P, full, ctx) {
    if (full) return [row(`sha:${full}`, `Commit ${P.sha.slice(0, 7)} in ${short(full)}`, `${R(full)}/commit/${P.sha}`, { meta: short(full) })];
    const query = join([`hash:${P.sha}`, ctx.home && `org:${ctx.home}`]);
    return [row(`sha:${query}`, `Find commit ${P.sha.slice(0, 7)}${ctx.home ? ` in ${ctx.home}` : ''}`, `${GH}/search?q=${enc(query)}&type=commits`, { meta: ctx.home || 'GitHub' })];
  }
  const join = (parts) => parts.filter(Boolean).join(' ');
  function pages(P, full, ctx, word) {
    const g = GLOBAL_PAGES[word], r = REPO_PAGES[word];
    if (g && (!r || !full) && !(word === 'settings' && full)) {
      if (g[0] === 'notifications') {
        const reasons = P.me.map((m) => NOTIF_REASON[m]).filter(Boolean);
        const u = `${GH}/notifications${reasons.length ? `?query=${enc(reasons.join(' '))}` : ''}`;
        return [row(`p:notif:${reasons}`, reasons.length ? `Notifications · ${reasons.map((x) => x.split(':')[1].replace('-', ' ')).join(', ')}` : 'Notifications', u, { meta: 'GitHub' })];
      }
      if (g[0] === 'trending') {
        const range = !P.since ? '' : /today|yesterday/.test(P.since.say) ? 'daily' : /week|since/.test(P.since.say) && !/month/.test(P.since.say) ? 'weekly' : 'monthly';
        const lang = P.lang || P.terms.map((w) => GHWords.LANGS[w]).find(Boolean) || '';
        P.lang = lang;
        return [row('p:trending', `Trending${P.lang ? ` ${P.lang}` : ''} repositories`, `${GH}/trending${lang ? `/${enc(lang.toLowerCase())}` : ''}${range ? `?since=${range}` : ''}`, { meta: 'GitHub' })];
      }
      if (g[0] === 'marketplace' && P.terms.length) return [row('p:market', `Marketplace “${P.terms.join(' ')}”`, `${GH}/marketplace?query=${enc(P.terms.join(' '))}`, { meta: 'GitHub' })];
      return [row(`p:${word}`, g[1], /^https:/.test(g[0]) ? g[0] : `${GH}/${g[0]}`, { meta: 'GitHub' })];
    }
    return repos(full, ctx).map((fr) => row(`p:${word}:${fr}`, `${r[1]} · ${short(fr)}`, r[0].startsWith('#') ? `${R(fr)}${r[0]}` : `${R(fr)}/${r[0]}`, { meta: short(fr) }));
  }
  // with no kind named: words that only fit pull requests mean pull requests, run states mean runs, a repo alone means its hub
  function guessType(P, full) {
    if (P.states.length || P.me.some((m) => m !== 'assignee:@me' && m !== 'mentions:@me') || P.branch && !full) return 'pr';
    if (P.run) return full ? 'run' : 'pr';
    if (P.me.length || P.assignee || P.labels.length) return 'issue+pr';
    return '';
  }
  function byType(P, full, ctx) {
    const type = P.type || guessType(P, full);
    switch (type) {
      case 'pr': case 'issue': return [...GHRows.known(P, full, ctx, type), GHRows.issues(P, type, full)];
      case 'issue+pr': return [...GHRows.known(P, full, ctx, null), GHRows.issues(P, 'issue', full), GHRows.issues(P, 'pr', full)];
      case 'run': return GHRows.runs(P, full, ctx);
      case 'code': return GHRows.code(P, full, ctx);
      case 'commit': return GHRows.commits(P, full);
      case 'repo': return GHRows.repositories(P, ctx);
      case 'branch': return GHRows.branches(P, full, ctx);
      case 'release': return GHRows.releases(P, full, ctx, false);
      case 'tag': return GHRows.releases(P, full, ctx, true);
      case 'discussion': return GHRows.discussions(P, full);
      case 'file': return GHRows.files(P, full, ctx);
      default: break;
    }
    if (!P.terms.length && !P.raw.length) return full ? hub(full) : zero(ctx, '');
    // only words: what you opened before, then pull requests and issues, code, and repos with those words
    return [...GHRows.known(P, full, ctx, null), GHRows.issues(P, 'pr', full), GHRows.issues(P, 'issue', full), ...GHRows.code(P, full, ctx).slice(0, 1),
      ...(full ? [] : GHRows.repositories({ ...P, owner: P.owner }, ctx).filter((r) => r.meta === 'Repository').slice(0, 2))];
  }

  function rows(text, ctx, scope = '') {
    const t = (text || '').trim(), P = GHWords.parse(t, ctx.idx), full = whichRepo(P, ctx, scope);
    const page = P.terms.find((w) => GLOBAL_PAGES[w] || REPO_PAGES[w]), tool = P.terms.find((w) => TOOLS.has(w) && (w !== 'history' || ctx.here?.path));
    const drop = (w) => { P.terms = P.terms.filter((x) => x !== w); };
    // on a pull request: "checks", "files", "commits" mean its tabs
    const sub = P.terms.length === 1 && !P.number && SUBS.has(P.terms[0]) && ctx.here?.pr && same(full, ctx.here.full) ? P.terms[0] : '';
    if (sub) { P.number = ctx.here.pr; P.sub = sub === 'diff' || sub === 'changes' ? 'files' : sub; drop(sub); }
    let out;
    if (!t) out = zero(ctx, full);
    else if (P.verb) out = GHRows.creates(P, full, ctx);
    else if (tool) { drop(tool); out = tools(P, full, ctx, tool); }
    else if (P.number) out = numbered(P, full, ctx);
    else if (P.sha) out = commit(P, full, ctx);
    else if (page && !P.type) { drop(page); out = pages(P, full, ctx, page); }
    else out = byType(P, full, ctx);
    // your own list while on a repo page: this repo too
    if (t && !full && ctx.here?.full && P.me.length && ['pr', 'issue', null].includes(P.type) && !P.verb && !P.number) {
      out.push(GHRows.issues(P, P.type === 'issue' ? 'issue' : 'pr', ctx.here.full));
    }
    if (t) out.push(row(`all:${t}`, `Search GitHub for “${t}”`, `${GH}/search?q=${enc(t)}`, { meta: 'GitHub' }));
    const seen = new Set();
    return out.filter((r) => r && !seen.has(r.u || r.id) && seen.add(r.u || r.id)).slice(0, MAX);
  }

  // what Seek knows for GitHub: rows of tabs, history and links ({ u, n, last, visits }) and the tab you are on
  function context(list, here) {
    const idx = GHIndex.build(list);
    return { idx, here: here ? GHIndex.place(here.url, here.title) : null, hereUrl: here?.url || '', home: GHIndex.home(idx) };
  }
  const trigger = (text) => { const m = TRIGGER.exec((text || '').trim()); return m ? m[2] || '' : null; };
  // pasted or typed without "gh": "owner/repo#12", "repo#12", "owner/repo"
  function recognize(text, ctx) {
    const t = (text || '').trim();
    let m = /^([\w.-]+\/)?([\w.-]+)#(\d+)$/.exec(t);
    if (m) {
      const r = GHIndex.repoFor(m[1] ? `${m[1]}${m[2]}` : m[2], ctx.idx);
      const full = m[1] ? `${m[1]}${m[2]}` : r?.full;
      return full ? [row(`rec:${full}#${m[3]}`, `${short(full)}#${m[3]}`, `${R(full)}/issues/${m[3]}`, { meta: 'GitHub' }),
        row(`rec:${full}#${m[3]}:files`, `${short(full)}#${m[3]} · Files changed`, `${R(full)}/pull/${m[3]}/files`, { meta: 'GitHub' })] : [];
    }
    if ((m = /^([\w.-]+)\/([\w.-]+)$/.exec(t)) && !/\.(com|org|io|net|dev|ai|in)$/i.test(m[1]) && (GHIndex.ownerFor(m[1], ctx.idx) || GHIndex.repoFor(t, ctx.idx))) {
      return [GHRows.repoRow({ full: `${m[1]}/${m[2]}` })];
    }
    return [];
  }

  window.GitHub = { rows, context, trigger, recognize, whichRepo };
})();
