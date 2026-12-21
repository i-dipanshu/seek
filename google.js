// Gmail and Google Drive in Seek, per account. "mail unread from rahul last week" searches Gmail with its own filters, in
// each of your accounts (or the one you name: "mail work invoices"); emails you opened before are found by subject.
// "sheet budget", "doc onboarding", "slides q3", "drive pdf invoices" find the files you opened by title and search Drive
// for the rest; "new sheet" makes one in the account you pick. Every row opens Google's own page; nothing is fetched.
(() => {
  const enc = encodeURIComponent;
  const MAX = 9, KNOWN = 5;
  const TRIGGER = /^(mail|gmail|email|emails|inbox|sheet|sheets|spreadsheet|doc|docs|slide|slides|deck|form|forms|drive)(?:\s+(.*))?$/i;
  const NEW = /^(?:new|create)\s+(sheet|spreadsheet|doc|document|slides?|deck|presentation|form)s?(?:\s+(.*))?$/i;
  const MAIL_WORDS = new Set(['mail', 'gmail', 'email', 'emails', 'inbox']);
  const KINDS = {
    spreadsheet: { path: 'spreadsheets', n: 'Sheet', app: 'Sheets', icon: 'https://docs.google.com/spreadsheets/' },
    document: { path: 'document', n: 'Doc', app: 'Docs', icon: 'https://docs.google.com/document/' },
    presentation: { path: 'presentation', n: 'Slides', app: 'Slides', icon: 'https://docs.google.com/presentation/' },
    form: { path: 'forms', n: 'Form', app: 'Forms', icon: 'https://docs.google.com/forms/' },
  };
  const BY_PATH = { spreadsheets: 'spreadsheet', document: 'document', presentation: 'presentation', forms: 'form' };
  const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
  const MAIL_ICON = 'https://mail.google.com/', DRIVE_ICON = 'https://drive.google.com/';
  const row = (id, n, u, icon, extra = {}) => ({ kind: 'go', id: `gw:${id}`, n, u, raw: true, iconUrl: icon, ...extra });
  const words = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}@.]+/gu, ' ').split(/\s+/).filter(Boolean);
  const hits = (title, ws) => { const tw = words(title); return ws.every((w) => tw.some((x) => x.startsWith(w))); };
  const authuser = (a) => (a ? `authuser=${enc(a.email)}` : '');

  // ---------- what your history knows: Gmail's /u/N/ numbers, emails you opened, files you opened ----------
  function place(u, title, slots) {
    let x;
    try { x = new URL(u); } catch { return null; }
    const host = x.hostname, t = title || '';
    if (host === 'mail.google.com') {
      const n = /^\/mail\/u\/(\d+)/.exec(x.pathname)?.[1], email = (t.match(EMAIL) || [])[0]?.toLowerCase();
      const thread = /#[^/]+(?:\/[^/]+)*\/([A-Za-z0-9]{16,})$/.test(x.hash);
      const subject = t.split(' - ').slice(0, -2).join(' - ').trim();
      return { app: 'mail', slot: n, email, thread: thread && subject ? subject : '' };
    }
    let m;
    if (host === 'docs.google.com' && (m = /^\/(spreadsheets|document|presentation|forms)\/(?:u\/(\d+)\/)?d\/([\w-]{20,})/.exec(x.pathname))) {
      const name = t.replace(/\s+-\s+Google (Sheets|Docs|Slides|Forms)$/i, '').trim();
      const email = x.searchParams.get('authuser')?.toLowerCase() || slots.get(m[2]) || '';
      return name ? { app: 'file', type: BY_PATH[m[1]], title: name, email, u: `https://docs.google.com/${m[1]}/d/${m[3]}/edit` } : null;
    }
    if (host === 'drive.google.com' && (m = /^\/drive\/(?:u\/(\d+)\/)?folders\/([\w-]{10,})/.exec(x.pathname))) {
      const name = t.replace(/\s+-\s+Google Drive$/i, '').trim();
      return name ? { app: 'file', type: 'folder', title: name, email: slots.get(m[1]) || '', u: `https://drive.google.com/drive/folders/${m[2]}` } : null;
    }
    return null;
  }
  // accounts: Settings' list, with what Gmail tab titles taught (which /u/N/ is whose)
  function context(rows, accounts) {
    const slots = new Map();
    rows.forEach((r) => { const p = place(r.u, r.n, slots); if (p?.app === 'mail' && p.slot != null && p.email) slots.set(p.slot, p.email); });
    const mails = new Map(), files = new Map();
    for (const r of rows) {
      const p = place(r.u, r.n, slots);
      if (!p) continue;
      const item = { ...p, last: r.last || r.tab?.lastAccessed || 0, tab: r.kind === 'tab' ? r : null, u: p.u || r.u };
      if (p.app === 'mail' && p.thread && !mails.has(r.u)) mails.set(r.u, item);
      if (p.app === 'file' && !files.has(p.u)) files.set(p.u, item);
    }
    const by = (m) => [...m.values()].sort((a, b) => b.last - a.last);
    return { accounts, mails: by(mails), files: by(files) };
  }

  // ---------- rows ----------
  const label = (a) => (a ? a.label : '');
  const said = (P) => [...P.says, P.terms.length ? `“${P.terms.join(' ')}”` : ''].filter(Boolean).join(' · ');
  function pick(P, ctx, scopeAcct) {
    if (P.accounts.length) return P.accounts;
    if (scopeAcct) return ctx.accounts.filter((a) => a.email.toLowerCase() === scopeAcct);
    return ctx.accounts.length ? ctx.accounts : [null];
  }
  function mailRows(rest, ctx, scopeAcct = '') {
    const P = GWWords.mail(rest, ctx.accounts), accts = pick(P, ctx, scopeAcct);
    if (!P.ops.length && !P.terms.length && !scopeAcct) return null; // "mail" or "mail work": the account rows already answer that
    const q = [...P.ops, ...P.terms].join(' '), what = said(P);
    const emails = new Set(accts.filter(Boolean).map((a) => a.email.toLowerCase()));
    const past = P.terms.length ? ctx.mails.filter((m) => (!emails.size || emails.has(m.email)) && hits(m.thread, P.terms)).slice(0, KNOWN)
      .map((m) => m.tab || row(`m:${m.u}`, m.thread, m.u, MAIL_ICON, { meta: `Email · ${label(ctx.accounts.find((a) => a.email.toLowerCase() === m.email)) || m.email || 'Gmail'}`, acct: m.email })) : [];
    if (!q) return accts.map((a) => row(`open:${a?.email}`, `Open Mail${a ? ` · ${a.label}` : ''}`, `https://mail.google.com/mail/u/?${authuser(a)}`, MAIL_ICON, { acct: a?.email }));
    const search = accts.map((a) => row(`s:${a?.email}`, `Mail: ${what}`, `https://mail.google.com/mail/u/?${authuser(a)}#search/${enc(q)}`, MAIL_ICON,
      { meta: a ? a.label : 'Gmail', acct: a?.email, said: what, query: q, cta: 'Search' }));
    return [...search, ...past];
  }
  function fileRows(type, rest, ctx, scopeAcct = '') {
    const P = GWWords.drive(rest, type, ctx.accounts), accts = pick(P, ctx, scopeAcct), K = KINDS[P.type];
    const emails = new Set(accts.filter(Boolean).map((a) => a.email.toLowerCase()));
    if (!P.type && !P.ops.length && !P.terms.length && !P.make && !scopeAcct) return null; // "drive" alone: the account rows answer that
    const makes = K ? accts.map((a) => row(`new:${P.type}:${a?.email}`, `New ${K.n}${a && accts.length > 1 ? ` · ${a.label}` : ''}`,
      `https://docs.google.com/${K.path}/create${a ? `?${authuser(a)}` : ''}`, K.icon, { acct: a?.email, meta: a ? a.label : K.app })) : [];
    if (P.make) return makes;
    const filters = P.ops.length > (P.type ? 1 : 0); // "shared", "mine", dates: only Drive can tell, so it is asked first
    const past = filters && !P.terms.length ? [] : ctx.files.filter((f) => (!P.type || f.type === P.type) && (!f.email || !emails.size || emails.has(f.email)) && (!P.terms.length || hits(f.title, P.terms)))
      .slice(0, KNOWN).map((f) => f.tab || row(`f:${f.u}`, f.title, f.u, K?.icon || DRIVE_ICON,
        { meta: `${KINDS[f.type]?.n || 'Folder'}${f.email ? ` · ${label(ctx.accounts.find((a) => a.email.toLowerCase() === f.email)) || f.email}` : ''}` }));
    const q = [...P.ops, ...P.terms].join(' '), what = said(P);
    const search = q && (P.terms.length || filters || !past.length)
      ? accts.map((a) => row(`s:${a?.email}`, `Drive: ${what}`, `https://drive.google.com/drive/search?q=${enc(q)}${a ? `&${authuser(a)}` : ''}`, DRIVE_ICON,
        { meta: a ? a.label : 'Drive', acct: a?.email, said: what, query: q, cta: 'Search' })) : [];
    const out = [...past, ...search, ...(P.terms.length || filters ? [] : makes)];
    return out.length ? out : accts.map((a) => row(`drive:${a?.email}`, `Open Drive${a ? ` · ${a.label}` : ''}`, `https://drive.google.com/drive/my-drive${a ? `?${authuser(a)}` : ''}`, DRIVE_ICON, { acct: a?.email }));
  }

  function rows(text, ctx, scope = null) {
    if (scope) return (scope.app === 'mail' ? mailRows(text, ctx, scope.acct) : fileRows('', text, ctx, scope.acct)) || [];
    const t = text.trim();
    let m = NEW.exec(t);
    if (m) return fileRows(GWWords.DRIVE_TYPE[m[1].toLowerCase()] || 'presentation', `new ${m[2] || ''}`, ctx)?.slice(0, MAX) || null;
    m = TRIGGER.exec(t);
    if (!m) return null;
    const w = m[1].toLowerCase(), rest = m[2] || '';
    const out = MAIL_WORDS.has(w) ? mailRows(rest, ctx) : fileRows(w === 'drive' ? '' : GWWords.DRIVE_TYPE[w], rest, ctx);
    return out ? out.slice(0, MAX) : null;
  }

  window.Google = { context, rows, place };
})();
