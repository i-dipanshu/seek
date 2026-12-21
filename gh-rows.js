// GitHub addresses for what you meant (gh-words.js): pull request and issue lists with GitHub's own filters, Actions runs,
// code, commit, repository, branch and release searches, repo pages and new-thing pages. Every row opens a live GitHub
// page, where you are already signed in; nothing is fetched here.
(() => {
  const enc = encodeURIComponent;
  const GH = 'https://github.com';
  const PER_REPO = 3;
  const row = (id, n, u, extra = {}) => ({ kind: 'go', id: `gh:${id}`, n, u, raw: true, iconUrl: `${GH}/`, ...extra });
  const copyRow = (id, n, text) => ({ kind: 'answer', id: `gh:${id}`, n, u: '', copy: text, glyph: 'copy', color: 'blue', raw: true, meta: 'Copy' });
  const join = (parts) => parts.filter(Boolean).join(' ');
  const quote = (v) => (/\s/.test(v) ? `"${v}"` : v);
  const short = (full) => full.split('/')[1] || full;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const R = (full) => `${GH}/${full}`;
  const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
  // the repos a repo-only page is offered for when none is named: this one, else the ones you use most
  const repos = (full, ctx) => (full ? [full] : ctx.idx.repos.slice(0, PER_REPO).map((r) => r.full));

  // a plain-words summary of what was understood: "Pull requests · open · by you · in shiba-brain"
  function said(P, what, full) {
    return [what, ...P.states.map((s) => s.say), P.run?.say, ...P.me.map((m) => GHWords.ME_SAY[m]), P.author && `by ${P.author}`,
      P.assignee && `assigned to ${P.assignee}`, ...P.labels.map((l) => `labelled ${l}`), P.lang && `in ${P.lang}`, P.ext && `.${P.ext} files`,
      P.branch && `on ${P.branch}`, P.since?.say, P.sort?.[1], full ? `in ${short(full)}` : P.owner && `in ${P.owner}`,
      P.terms.length ? `“${P.terms.join(' ')}”` : ''].filter(Boolean).join(' · ');
  }
  const facts = (P, what, full, query) => ({ said: said(P, what, full), query, meta: full ? short(full) : P.owner || 'GitHub' });

  // ---------- pull requests and issues ----------
  const PR_ONLY = /^(is:(un)?merged|draft:|review:)/;
  function issueQuery(P, kind, full) {
    const states = P.states.filter((s) => kind === 'pr' || !PR_ONLY.test(s.f)).map((s) => s.f);
    const field = states.includes('is:merged') ? 'merged' : states.includes('is:closed') ? 'closed' : 'updated';
    const open = !states.some((s) => s.startsWith('is:')) && !P.raw.some((r) => r.startsWith('is:')) && !P.terms.length;
    const checks = P.run && kind === 'pr' ? `status:${P.run.f === 'failure' ? 'failure' : P.run.f === 'success' ? 'success' : 'pending'}` : '';
    return join([kind === 'pr' ? 'is:pr' : 'is:issue', open && 'is:open', ...states, checks, ...P.me, P.author && `author:${P.author}`,
      P.assignee && `assignee:${P.assignee}`, ...P.labels.map((l) => `label:${quote(l)}`), P.lang && `language:${quote(P.lang)}`,
      P.since && `${field}:>=${P.since.date}`, kind === 'pr' && P.branch && `head:${P.branch}`, !full && P.owner && `org:${P.owner}`,
      P.sort && `sort:${P.sort[0]}`, ...P.raw, ...P.terms]);
  }
  function issues(P, kind, full) {
    const query = issueQuery(P, kind, full), path = kind === 'pr' ? 'pulls' : 'issues', what = kind === 'pr' ? 'Pull requests' : 'Issues';
    const u = full ? `${R(full)}/${path}?q=${enc(query)}`
      : P.terms.length ? `${GH}/search?q=${enc(query)}&type=${kind === 'pr' ? 'pullrequests' : 'issues'}` : `${GH}/${path}?q=${enc(query)}`;
    const f = facts(P, what, full, full ? `repo:${full} ${query}` : query);
    return row(`${kind}:${full}:${query}`, cap(f.said), u, f);
  }
  // pull requests and issues you opened before whose title has every word
  function known(P, full, ctx, kind) {
    const words = [...P.terms, ...P.labels];
    if (!P.terms.length) return [];
    return ctx.idx.items.filter((e) => (!full || same(e.full, full)) && (!kind || (kind === 'pr') === e.pr)
      && words.every((t) => `${e.title} ${e.full} ${e.author}`.toLowerCase().includes(t)))
      .slice(0, 3).map((e) => row(`i:${e.full}#${e.n}`, `#${e.n} ${e.title || short(e.full)}`, `${R(e.full)}/${e.pr ? 'pull' : 'issues'}/${e.n}`,
        { meta: `${short(e.full)} · ${e.pr ? 'Pull request' : 'Issue'}` }));
  }

  // ---------- Actions ----------
  function runs(P, full, ctx) {
    const wf = full ? P.terms.map((t) => GHIndex.workflowFor(t, full, ctx.idx)).find(Boolean) : null;
    const here = ctx.here, out = [];
    if (here?.pr && same(here.full, full) && !P.run && !wf) out.push(row(`checks:${here.pr}`, `Checks of #${here.pr}`, `${R(full)}/pull/${here.pr}/checks`, { meta: short(full) }));
    repos(full, ctx).forEach((fr) => {
      const flow = same(fr, full) ? wf : null;
      const branch = P.branch || (same(here?.full, fr) && here.branch && !/^(main|master)$/.test(here.branch) && !here.path ? here.branch : '');
      const query = join([P.run && `is:${P.run.f}`, branch && `branch:${branch}`, P.since && `created:>=${P.since.date}`,
        P.author && `actor:${P.author}`, ...P.raw]);
      const base = flow ? `${R(fr)}/actions/workflows/${enc(flow.file)}` : `${R(fr)}/actions`;
      const f = facts({ ...P, branch, terms: [] }, flow ? `Runs of ${flow.file}` : 'Workflow runs', fr, query);
      out.push(row(`run:${fr}:${flow?.file}:${query}`, cap(f.said), query ? `${base}?query=${enc(query)}` : base, f));
    });
    return out;
  }

  // ---------- code, commits, repositories ----------
  function code(P, full, ctx) {
    const words = join([...P.terms, P.lang && `language:${quote(P.lang)}`, P.ext && `path:*.${P.ext}`, ...P.raw]);
    if (!words) return full ? [row(`code:${full}`, `${short(full)} · Code`, R(full), { meta: short(full) })] : [];
    const scopes = full ? [`repo:${full}`] : P.owner ? [`org:${P.owner}`] : P.everywhere || !ctx.home ? [''] : [`org:${ctx.home}`, ''];
    return scopes.map((sc) => {
      const query = join([words, sc]), where = sc ? sc.split(':')[1] : '';
      return row(`code:${query}`, `Code “${P.terms.join(' ') || words}”${where ? ` in ${short(where)}` : ' across GitHub'}`,
        `${GH}/search?q=${enc(query)}&type=code`, { said: said(P, 'Code', full), query, meta: where ? short(where) : 'GitHub' });
    });
  }
  function commits(P, full) {
    if (full && !P.terms.length && !P.raw.length) {
      const params = new URLSearchParams();
      if (P.author) params.set('author', P.author);
      if (P.since) params.set('since', P.since.date);
      const qs = params.toString();
      return [row(`commits:${full}`, cap(said(P, 'Commits', full)), `${R(full)}/commits/${P.branch ? enc(P.branch) : ''}${qs ? `?${qs}` : ''}`, facts(P, 'Commits', full, qs))];
    }
    const query = join([...P.terms, full ? `repo:${full}` : P.owner && `org:${P.owner}`, P.author && `author:${P.author}`,
      P.since && `committer-date:>=${P.since.date}`, ...P.raw]);
    return [row(`commits:${query}`, cap(said(P, 'Commits', full)), `${GH}/search?q=${enc(query)}&type=commits`, facts(P, 'Commits', full, query))];
  }
  const repoRow = (r) => row(`r:${r.full}`, r.full, R(r.full), { meta: 'Repository', gh: r.full });
  function repositories(P, ctx) {
    const mine = ctx.idx.repos.filter((r) => P.terms.every((t) => r.full.toLowerCase().includes(t))).slice(0, 4).map(repoRow);
    if (!P.terms.length && !P.lang) {
      const owner = P.owner || ctx.home;
      return [...mine, ...(owner ? [row(`repos:${owner}`, `Repositories of ${owner}`, `${GH}/${owner}?tab=repositories`, { meta: owner })] : [])];
    }
    const base = join([...P.terms, P.lang && `language:${quote(P.lang)}`, P.since && `pushed:>=${P.since.date}`, P.sort && `sort:${P.sort[0]}`, ...P.raw]);
    const scopes = P.owner ? [P.owner] : P.everywhere || !ctx.home ? [''] : [ctx.home, ''];
    return [...mine, ...scopes.map((o) => {
      const query = join([base, o && `org:${o}`]);
      return row(`repos:${query}`, `Repositories “${P.terms.join(' ')}”${o ? ` in ${o}` : ' across GitHub'}`, `${GH}/search?q=${enc(query)}&type=repositories`,
        { said: said(P, 'Repositories', ''), query, meta: o || 'GitHub' });
    })];
  }

  // ---------- branches, releases, discussions, files ----------
  function branches(P, full, ctx) {
    return repos(full, ctx).flatMap((fr) => {
      const t = P.terms.join(' ');
      const named = ctx.idx.branches.filter((b) => same(b.full, fr) && (!t || b.name.toLowerCase().includes(t))).slice(0, 3)
        .map((b) => row(`b:${fr}@${b.name}`, `${b.name}`, `${R(fr)}/tree/${b.name.split('/').map(enc).join('/')}`, { meta: `${short(fr)} · Branch` }));
      const list = P.me.includes('author:@me') ? ['yours', 'Your branches'] : t === 'stale' ? ['stale', 'Stale branches'] : ['all', 'Branches'];
      const query = t && t !== 'stale' ? `?query=${enc(t)}` : '';
      return [...named, row(`branches:${fr}:${list[0]}:${t}`, `${list[1]}${query ? ` “${t}”` : ''} in ${short(fr)}`, `${R(fr)}/branches/${list[0]}${query}`, { meta: short(fr) })];
    });
  }
  function releases(P, full, ctx, tags) {
    return repos(full, ctx).map((fr) => {
      if (tags) return row(`tags:${fr}`, `Tags of ${short(fr)}`, `${R(fr)}/tags`, { meta: short(fr) });
      const t = P.terms.join(' '), latest = P.sort?.[0] === 'created-desc' || P.words.includes('latest');
      if (latest && !t) return row(`rel:${fr}:latest`, `Latest release of ${short(fr)}`, `${R(fr)}/releases/latest`, { meta: short(fr) });
      return row(`rel:${fr}:${t}`, t ? `Releases “${t}” in ${short(fr)}` : `Releases of ${short(fr)}`, `${R(fr)}/releases${t ? `?q=${enc(t)}` : ''}`, { meta: short(fr) });
    });
  }
  function discussions(P, full) {
    const t = join([...P.terms, ...P.raw]);
    if (full) return [row(`disc:${full}:${t}`, t ? `Discussions “${t}” in ${short(full)}` : `Discussions in ${short(full)}`, `${R(full)}/discussions${t ? `?discussions_q=${enc(t)}` : ''}`, { meta: short(full) })];
    return [row(`disc:${t}`, `Discussions “${t}”`, `${GH}/search?q=${enc(join([t, P.owner && `org:${P.owner}`]))}&type=discussions`, { meta: P.owner || 'GitHub' })];
  }
  function files(P, full, ctx) {
    const t = P.terms.join('');
    const seen = ctx.idx.files.filter((f) => (!full || same(f.full, full)) && (!t || f.path.toLowerCase().includes(t))).slice(0, 5)
      .map((f) => row(`f:${f.full}:${f.path}`, f.path, `${R(f.full)}/blob/${f.branch ? f.branch.split('/').map(enc).join('/') : 'HEAD'}/${f.path.split('/').map(enc).join('/')}`,
        { meta: short(f.full) }));
    if (!t) return seen;
    const query = join([`path:${t}`, full ? `repo:${full}` : ctx.home && `org:${ctx.home}`]);
    return [...seen, row(`fsearch:${query}`, `Files named “${t}”${full ? ` in ${short(full)}` : ''}`, `${GH}/search?q=${enc(query)}&type=code`, { meta: full ? short(full) : 'GitHub', query })];
  }

  // ---------- new things ----------
  const NEW = {
    pr: (fr, br) => [br ? `${R(fr)}/compare/${br.split('/').map(enc).join('/')}?expand=1` : `${R(fr)}/compare`, br ? `Open a pull request for ${br}` : 'New pull request'],
    issue: (fr) => [`${R(fr)}/issues/new`, 'New issue'], release: (fr) => [`${R(fr)}/releases/new`, 'New release'],
    discussion: (fr) => [`${R(fr)}/discussions/new`, 'New discussion'], run: (fr) => [`${R(fr)}/actions/new`, 'New workflow'],
    codespace: (fr) => [`https://codespaces.new/${fr}`, 'New codespace'], file: (fr, br) => [`${R(fr)}/new/${br || 'HEAD'}`, 'New file'],
  };
  const NEW_GLOBAL = { repo: [`${GH}/new`, 'New repository'], gist: ['https://gist.github.com/', 'New gist'], org: [`${GH}/organizations/plan`, 'New organization'],
    project: [`${GH}/new/project`, 'New project'], import: [`${GH}/new/import`, 'Import a repository'] };
  function creates(P, full, ctx) {
    const g = NEW_GLOBAL[P.verbOf];
    if (g) return [row(`new:${P.verbOf}`, g[1], g[0], { meta: 'GitHub' })];
    const make = NEW[P.verbOf] || NEW.issue;
    const br = P.branch || (same(ctx.here?.full, full) && ctx.here?.branch && !/^(main|master)$/.test(ctx.here.branch) ? ctx.here.branch : '');
    return repos(full, ctx).map((fr) => { const [u, n] = make(fr, same(fr, full) ? br : ''); return row(`new:${P.verbOf}:${fr}`, `${n} in ${short(fr)}`, u, { meta: short(fr) }); });
  }

  window.GHRows = { row, copyRow, issues, known, runs, code, commits, repositories, repoRow, branches, releases, discussions, files, creates,
    said, short, repos, same, R, GH };
})();
