// Plain words → Gmail and Google Drive search filters, by rules (no AI, nothing fetched). "unread from rahul with
// attachment last week" becomes is:unread from:rahul has:attachment newer_than:7d; "sheet budget mine" becomes
// type:spreadsheet owner:me budget. A word that names one of your Google accounts picks that account.
(() => {
  const PHRASES = [
    [/\b(with|has|have|having)\s+(an?\s+)?(attachments?|files?|attached)\b/g, '~att'], [/\battached\b/g, '~att'],
    [/\b(last|past|this)\s+week\b/g, '~7d'], [/\b(last|past|this)\s+month\b/g, '~1m'], [/\b(last|past|this)\s+year\b/g, '~1y'],
    [/\b(last|past)\s+(\d+)\s+(day|week|month|year)s?\b/g, (_, _a, n, u) => `~${n}${u[0]}`],
    [/\bolder\s+than\s+(an?|one|1)\s+(day|week|month|year)\b/g, (_, _a, u) => `older~1${u[0]}`],
    [/\bolder\s+than\s+(\d+)\s+(day|week|month|year)s?\b/g, (_, n, u) => `older~${n}${u[0]}`],
    [/\bshared\s+with\s+me\b/g, '~shared'], [/\b(from|by)\s+me\b/g, '~fromme'], [/\bto\s+me\b/g, '~tome'],
  ];
  const NOISE = new Set(['email', 'emails', 'mail', 'mails', 'message', 'messages', 'the', 'a', 'an', 'all', 'show', 'find', 'get', 'about',
    'regarding', 'me', 'with', 'for', 'of', 'any', 'some', 'that', 'which', 'i', 'got', 'in', 'on', 'file', 'files', 'and']);
  const MAIL_STATE = { unread: ['is:unread', 'unread'], read: ['is:read', 'read'], starred: ['is:starred', 'starred'], important: ['is:important', 'important'],
    snoozed: ['is:snoozed', 'snoozed'], muted: ['is:muted', 'muted'], sent: ['in:sent', 'sent'], drafts: ['in:drafts', 'drafts'], draft: ['in:drafts', 'drafts'],
    spam: ['in:spam', 'in spam'], trash: ['in:trash', 'in trash'], bin: ['in:trash', 'in trash'], deleted: ['in:trash', 'in trash'],
    archived: ['-in:inbox', 'archived'], inbox: ['in:inbox', 'in the inbox'], scheduled: ['in:scheduled', 'scheduled'], everywhere: ['in:anywhere', 'everywhere'],
    large: ['larger:10M', 'over 10 MB'], big: ['larger:10M', 'over 10 MB'], huge: ['larger:25M', 'over 25 MB'],
    '~att': ['has:attachment', 'with attachments'], '~fromme': ['from:me', 'from you'], '~tome': ['to:me', 'to you'] };
  const CATEGORY = new Set(['primary', 'promotions', 'social', 'updates', 'forums', 'purchases', 'reservations']);
  const MAIL_FILE = { pdf: 'pdf', pdfs: 'pdf', docx: 'docx', xlsx: 'xlsx', csv: 'csv', zip: 'zip', ppt: 'ppt', pptx: 'pptx', images: '(jpg OR jpeg OR png)',
    image: '(jpg OR jpeg OR png)', photos: '(jpg OR jpeg OR png)', photo: '(jpg OR jpeg OR png)' };
  const DRIVE_TYPE = { sheet: 'spreadsheet', sheets: 'spreadsheet', spreadsheet: 'spreadsheet', spreadsheets: 'spreadsheet', doc: 'document', docs: 'document',
    document: 'document', documents: 'document', slide: 'presentation', slides: 'presentation', deck: 'presentation', decks: 'presentation',
    presentation: 'presentation', form: 'form', forms: 'form', pdf: 'pdf', pdfs: 'pdf', folder: 'folder', folders: 'folder', image: 'image',
    images: 'image', photos: 'image', video: 'video', videos: 'video' };
  const TYPE_SAY = { spreadsheet: 'Spreadsheets', document: 'Documents', presentation: 'Presentations', form: 'Forms', pdf: 'PDFs', folder: 'Folders', image: 'Images', video: 'Videos' };
  const DRIVE_STATE = { mine: ['owner:me', 'owned by you'], my: ['owner:me', 'owned by you'], owned: ['owner:me', 'owned by you'], '~fromme': ['owner:me', 'owned by you'],
    starred: ['is:starred', 'starred'], '~shared': ['-owner:me', 'shared with you'], shared: ['-owner:me', 'shared with you'] };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const UNIT_SAY = { d: 'day', w: 'week', m: 'month', y: 'year' };

  // "~7d" → { n: 7, u: 'd' }; Gmail takes d, m, y, so weeks become days
  function span(w) {
    const m = /^(older)?~(\d+)([dwmy])$/.exec(w);
    if (!m) return null;
    const n = +m[2], u = m[3];
    const g = u === 'w' ? `${n * 7}d` : `${n}${u}`;
    const say = `${n} ${UNIT_SAY[u]}${n === 1 ? '' : 's'}`;
    return { older: Boolean(m[1]), gmail: g, say: m[1] ? `older than ${say}` : `in the last ${say}`, n, u };
  }
  function ago(s, now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (s.u === 'd') d.setDate(d.getDate() - s.n); else if (s.u === 'w') d.setDate(d.getDate() - 7 * s.n);
    else if (s.u === 'm') d.setMonth(d.getMonth() - s.n); else d.setFullYear(d.getFullYear() - s.n);
    return iso(d);
  }
  // a word that names one of your accounts: its label, or the start of its address (3+ letters)
  function accountFor(w, accounts) {
    if (w.length < 2) return null;
    return accounts.find((a) => a.label.toLowerCase() === w || a.email.toLowerCase().split('@')[0] === w)
      || (w.length >= 3 ? accounts.find((a) => a.label.toLowerCase().startsWith(w) || a.email.toLowerCase().startsWith(w)) : null) || null;
  }
  function tokens(text) {
    let s = ` ${text.toLowerCase()} `;
    PHRASES.forEach(([rx, to]) => { s = s.replace(rx, to); });
    return s.split(/\s+/).filter(Boolean);
  }

  // mail: { ops: ['is:unread', …], says: […], terms: […], accounts: [account] }
  function mail(text, accounts) {
    const T = tokens(text), P = { ops: [], says: [], terms: [], accounts: [] };
    const add = (op, say) => { if (!P.ops.includes(op)) { P.ops.push(op); P.says.push(say); } };
    for (let i = 0; i < T.length; i++) {
      const w = T[i], next = T[i + 1];
      let s;
      if (['from', 'to', 'cc', 'bcc', 'by'].includes(w) && next) { add(`${w === 'by' ? 'from' : w}:${next}`, `${w === 'by' ? 'from' : w} ${next}`); i++; }
      else if ((w === 'label' || w === 'labelled' || w === 'tagged') && next) { add(`label:${next}`, `labelled ${next}`); i++; }
      else if (w === 'subject' && next) { add(`subject:${next}`, `subject “${next}”`); i++; }
      else if (MAIL_STATE[w]) add(...MAIL_STATE[w]);
      else if (CATEGORY.has(w)) add(`category:${w}`, `in ${w}`);
      else if (MAIL_FILE[w]) add(`filename:${MAIL_FILE[w]}`, `with ${w.replace(/s$/, '')} files`);
      else if (w === 'today') add('newer_than:1d', 'today');
      else if (w === 'yesterday') add('newer_than:2d', 'since yesterday');
      else if ((s = span(w))) add(`${s.older ? 'older_than' : 'newer_than'}:${s.gmail}`, s.say);
      else if (/^(before|after)$/.test(w) && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(next || '')) { add(`${w}:${next.replace(/-/g, '/')}`, `${w} ${next}`); i++; }
      else if (/^[\w-]+:\S+$/.test(w)) add(w, w);
      else if (accountFor(w, accounts) && !P.accounts.length) P.accounts.push(accountFor(w, accounts));
      else if (!NOISE.has(w)) P.terms.push(w);
    }
    return P;
  }
  // drive: { type, ops, says, terms, accounts, make }
  function drive(text, type, accounts) {
    const T = tokens(text), P = { type, ops: [], says: [], terms: [], accounts: [], make: false };
    const add = (op, say) => { if (!P.ops.includes(op)) { P.ops.push(op); P.says.push(say); } };
    for (let i = 0; i < T.length; i++) {
      const w = T[i], next = T[i + 1];
      let s;
      if (['new', 'create', 'make', 'blank'].includes(w)) P.make = true;
      else if (DRIVE_TYPE[w] && (!P.type || P.type === DRIVE_TYPE[w])) P.type = DRIVE_TYPE[w];
      else if (DRIVE_STATE[w]) add(...DRIVE_STATE[w]);
      else if ((w === 'from' || w === 'by' || w === 'owner') && next) { add(`owner:${next}`, `owned by ${next}`); i++; }
      else if (w === 'today') add(`after:${ago({ n: 1, u: 'd' })}`, 'today');
      else if (w === 'yesterday') add(`after:${ago({ n: 2, u: 'd' })}`, 'since yesterday');
      else if ((s = span(w)) && !s.older) add(`after:${ago(s)}`, s.say);
      else if ((s = span(w))) add(`before:${ago(s)}`, s.say);
      else if (/^[\w-]+:\S+$/.test(w)) add(w, w);
      else if (accountFor(w, accounts) && !P.accounts.length) P.accounts.push(accountFor(w, accounts));
      else if (!NOISE.has(w)) P.terms.push(w);
    }
    if (P.type) { P.ops.unshift(`type:${P.type}`); P.says.unshift(TYPE_SAY[P.type]); }
    return P;
  }

  window.GWWords = { mail, drive, accountFor, TYPE_SAY, DRIVE_TYPE };
})();
