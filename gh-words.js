// What you mean on GitHub: turns the words after "gh" into a kind of thing (pull requests, runs, code…), GitHub's own
// filters (is:open, author:@me, review-requested:@me, created:>=…), a repo, a number, a branch, a date and the words left
// to search for. Pure rules over the words and what gh-index.js learned from your history; nothing is fetched.
(() => {
  const set = (s) => new Set(s.split(' '));
  const TYPES = [['pr', 'pr prs pull pulls mr mrs'], ['issue', 'issue issues ticket tickets'],
    ['run', 'actions action run runs ci workflow workflows build builds pipeline pipelines job jobs'], ['code', 'code grep source src'],
    ['commit', 'commit commits'], ['repo', 'repo repos repository repositories'], ['branch', 'branch branches'],
    ['release', 'release releases'], ['tag', 'tag tags'], ['discussion', 'discussion discussions'], ['file', 'file files path']];
  const TYPE_OF = new Map(TYPES.flatMap(([t, w]) => w.split(' ').map((x) => [x, t])));
  // pull request and issue states, each GitHub's filter and the words for it
  const STATES = [['is:open', 'open opened active', 'open'], ['is:closed', 'closed', 'closed'], ['is:merged', 'merged landed shipped', 'merged'],
    ['is:unmerged', 'unmerged abandoned', 'not merged'], ['draft:true', 'draft drafts wip', 'draft'], ['draft:false', 'ready', 'ready for review'],
    ['review:approved', 'approved lgtm', 'approved'], ['review:changes_requested', 'changesrequested', 'changes requested'],
    ['review:none', 'unreviewed', 'not reviewed yet']];
  const STATE_OF = new Map(STATES.flatMap(([f, w, say]) => w.split(' ').map((x) => [x, { f, say }])));
  // run states (Actions' is: filter); a pull request's checks use status: instead
  const RUNS = [['failure', 'failing failed failure fail broken red errored', 'failing'], ['success', 'passing passed success green ok succeeded', 'passing'],
    ['in_progress', 'running inprogress', 'running now'], ['queued', 'queued pending waiting', 'queued'], ['cancelled', 'cancelled canceled', 'cancelled'],
    ['skipped', 'skipped', 'skipped']];
  const RUN_OF = new Map(RUNS.flatMap(([f, w, say]) => w.split(' ').map((x) => [x, { f, say }])));
  const ME = [['author:@me', 'my mine own'], ['assignee:@me', 'assigned assignee'], ['review-requested:@me', 'toreview reviews review'],
    ['reviewed-by:@me', 'reviewed'], ['mentions:@me', 'mentions mention mentioned'], ['involves:@me', 'involves involving involved'],
    ['commenter:@me', 'commented']];
  const ME_OF = new Map(ME.flatMap(([f, w]) => w.split(' ').map((x) => [x, f])));
  const ME_SAY = { 'author:@me': 'by you', 'assignee:@me': 'assigned to you', 'review-requested:@me': 'waiting for your review',
    'reviewed-by:@me': 'reviewed by you', 'mentions:@me': 'mentioning you', 'involves:@me': 'involving you', 'commenter:@me': 'you commented' };
  const SORTS = { newest: ['created-desc', 'newest first'], latest: ['created-desc', 'newest first'], recent: ['updated-desc', 'recently updated'],
    oldest: ['created-asc', 'oldest first'], sortupdated: ['updated-desc', 'recently updated'], sortcomments: ['comments-desc', 'most commented'],
    hot: ['comments-desc', 'most commented'], sortstars: ['stars', 'most stars'], popular: ['stars', 'most stars'] };
  const LANGS = { go: 'Go', golang: 'Go', python: 'Python', py: 'Python', js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript',
    typescript: 'TypeScript', rust: 'Rust', java: 'Java', kotlin: 'Kotlin', swift: 'Swift', ruby: 'Ruby', php: 'PHP', c: 'C', cpp: 'C++',
    csharp: 'C#', shell: 'Shell', bash: 'Shell', sh: 'Shell', yaml: 'YAML', yml: 'YAML', dockerfile: 'Dockerfile', hcl: 'HCL',
    terraform: 'HCL', sql: 'SQL', html: 'HTML', css: 'CSS', markdown: 'Markdown', md: 'Markdown', lua: 'Lua', scala: 'Scala', dart: 'Dart' };
  const SUBS = set('files diff changes checks commits conversation');
  const VERBS = set('new create add');
  const FILLER = set('the a an for of to with show find get all please that are is me in on at by from');
  const HERE = set('here this current');
  const EVERYWHERE = set('everywhere anywhere global globally allrepos');
  // phrases first, so the word rules see one word each
  const PHRASES = [[/\bpull requests?\b/g, 'prs'], [/\bmerge requests?\b/g, 'prs'], [/\bgithub actions\b/g, 'actions'],
    [/\bin progress\b/g, 'running'], [/\bassigned to (me|myself)\b/g, 'assigned'], [/\b(review requested|requested reviews?|to review|waiting (for|on) (my )?review|need(s|ing)? my review|my reviews?)\b/g, 'toreview'],
    [/\bchanges requested\b/g, 'changesrequested'], [/\b(needs review|not reviewed|no reviews?)\b/g, 'unreviewed'], [/\bgood first issues?\b/g, 'label:"good first issue"'],
    [/\bhelp wanted\b/g, 'label:"help wanted"'], [/\bmost commented\b/g, 'sortcomments'], [/\bmost stars\b/g, 'sortstars'], [/\brecently updated\b/g, 'sortupdated'],
    [/\bgithub\.dev\b/g, 'dev'], [/\b(last|past) week\b/g, '~7d'], [/\bthis week\b/g, '~week'], [/\b(last|past) month\b/g, '~30d'], [/\bthis month\b/g, '~month'],
    [/\b(last|past) year\b/g, '~365d'], [/\b(last|past) (\d+) days?\b/g, '~$2d'], [/\b(last|past) (\d+) weeks?\b/g, '~$2w'], [/\b(last|past) (\d+) months?\b/g, '~$2m'],
    [/\bc\+\+/g, 'cpp'], [/\bc#/g, 'csharp']];

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const SAY_DATE = { day: 'numeric', month: 'short' };
  // "~7d", "today", "yesterday", "3d", "2w", "2026-12-01" → { date, say }, or null
  function since(w, now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let m;
    if (w === 'today') return { date: iso(d), say: 'today' };
    if (w === 'yesterday') { d.setDate(d.getDate() - 1); return { date: iso(d), say: 'since yesterday' }; }
    if (w === '~week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return { date: iso(d), say: 'this week' }; }
    if (w === '~month') { d.setDate(1); return { date: iso(d), say: 'this month' }; }
    if ((m = /^~?(\d+)([dwm])$/.exec(w))) {
      const n = +m[1];
      if (m[2] === 'd') d.setDate(d.getDate() - n); else if (m[2] === 'w') d.setDate(d.getDate() - 7 * n); else d.setMonth(d.getMonth() - n);
      return { date: iso(d), say: `since ${d.toLocaleDateString(undefined, SAY_DATE)}` };
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return { date: w, say: `since ${w}` };
    return null;
  }

  function blank() {
    return { type: null, states: [], run: null, me: [], author: '', assignee: '', repo: null, here: false, everywhere: false, owner: null,
      number: null, sha: '', sub: '', branch: '', workflow: null, since: null, lang: '', ext: '', sort: null, labels: [], raw: [],
      verb: '', verbOf: '', terms: [], words: [] };
  }
  // the next word after a joining word ("by", "in", "on"…), if any
  const next = (ws, i) => (i + 1 < ws.length ? ws[i + 1] : '');

  function parse(text, idx) {
    let s = ` ${text.toLowerCase()} `;
    PHRASES.forEach(([rx, to]) => { s = s.replace(rx, to); });
    const ws = s.split(/\s+/).filter(Boolean), P = blank();
    P.words = ws;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i], n = next(ws, i);
      let d, repo;
      if (i === 0 && VERBS.has(w) && n) { P.verb = 'new'; P.verbOf = TYPE_OF.get(n) || n; i++; continue; }
      if (/^[a-z-]+:\S+$/.test(w) && !/^https?:/.test(w)) { P.raw.push(w); continue; }
      if (/^#?\d{1,7}$/.test(w)) { P.number = +w.replace('#', ''); continue; }
      if (/^[0-9a-f]{7,40}$/.test(w) && /\d/.test(w) && /[a-f]/.test(w)) { P.sha = w; continue; }
      if (P.number && SUBS.has(w)) { P.sub = w === 'diff' || w === 'changes' ? 'files' : w; continue; }
      if (TYPE_OF.has(w) && !P.type) { P.type = TYPE_OF.get(w); continue; }
      if (STATE_OF.has(w)) { P.states.push(STATE_OF.get(w)); continue; }
      if (RUN_OF.has(w)) { P.run = RUN_OF.get(w); continue; }
      if (ME_OF.has(w)) {
        if ((w === 'assigned' || w === 'assignee') && n && !FILLER.has(n) && n !== 'me') { P.assignee = n.replace(/^@/, ''); i++; continue; }
        if (w === 'review' && P.number) { P.sub = 'files'; continue; }
        if (!P.me.includes(ME_OF.get(w))) P.me.push(ME_OF.get(w));
        continue;
      }
      if (SORTS[w]) { P.sort = SORTS[w]; continue; }
      if ((d = since(w))) { P.since = d; continue; }
      if (HERE.has(w)) { P.here = true; continue; }
      if (EVERYWHERE.has(w)) { P.everywhere = true; continue; }
      if (w === 'bug' || w === 'bugs') { P.labels.push('bug'); continue; }
      if (/^(\*?\.)[a-z0-9]{1,6}$/.test(w)) { P.ext = w.replace(/^\*?\./, ''); continue; }
      if ((w === 'by' || w === 'from' || w === 'author') && n) { if (ME_OF.get(n) === 'author:@me') P.me.push('author:@me'); else P.author = n.replace(/^@/, ''); i++; continue; }
      if (/^@[\w-]+$/.test(w)) { P.author = w.slice(1); continue; }
      if ((w === 'label' || w === 'labeled' || w === 'labelled' || w === 'tagged') && n) { P.labels.push(n); i++; continue; }
      if ((w === 'on' || w === 'branch') && n && !FILLER.has(n)) { P.branch = n; i++; continue; }
      if ((w === 'lang' || w === 'language') && n && LANGS[n]) { P.lang = LANGS[n]; i++; continue; }
      if ((w === 'in' || w === 'repo') && n) {
        if ((repo = GHIndex.repoFor(n, idx))) { P.repo = repo; i++; continue; }
        if (LANGS[n]) { P.lang = LANGS[n]; i++; continue; }
        const o = GHIndex.ownerFor(n, idx);
        if (o) { P.owner = o.owner; i++; continue; }
        continue;
      }
      if (FILLER.has(w)) continue;
      if (w.includes('/') && (repo = GHIndex.repoFor(w, idx))) { P.repo = repo; continue; }
      if (!P.repo && (repo = GHIndex.repoFor(w, idx)) && repo.repo.toLowerCase() === w) { P.repo = repo; continue; }
      if (!P.owner && GHIndex.ownerFor(w, idx) && !GHIndex.repoFor(w, idx)) { P.owner = GHIndex.ownerFor(w, idx).owner; continue; }
      P.terms.push(w);
    }
    // a word that starts a repo's name names it, if no repo is named yet ("gh shiba prs"); kept as a search word otherwise
    if (!P.repo) {
      const at = P.terms.findIndex((t) => GHIndex.repoFor(t, idx));
      if (at >= 0) { P.repo = GHIndex.repoFor(P.terms[at], idx); P.guessed = P.terms[at]; P.terms.splice(at, 1); }
    }
    return P;
  }

  window.GHWords = { parse, since, ME_SAY, LANGS };
})();
