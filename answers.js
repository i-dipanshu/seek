// Instant answers, shown at the top of search; Enter copies the answer. Maths, time zones, epoch times, relative dates,
// byte sizes, durations, base64, URL and JWT decoding, JSON, cron schedules, UUIDs and DNS lookups. All worked out here:
// nothing is sent anywhere, except a DNS lookup, which asks the Mac's own resolver.
(() => {
  const LOCAL = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const LOCAL_NAME = /^Asia\/(Kolkata|Calcutta)$/.test(LOCAL) ? 'IST' : LOCAL;
  const ZONES = { utc: 'UTC', gmt: 'UTC', z: 'UTC', ist: 'Asia/Kolkata', pst: 'America/Los_Angeles', pdt: 'America/Los_Angeles',
    est: 'America/New_York', edt: 'America/New_York', cet: 'Europe/Berlin', bst: 'Europe/London', sgt: 'Asia/Singapore' };
  const CRON_SEARCH_MINUTES = 366 * 24 * 60, CRON_RUNS = 3;

  // what kind of answer, and its icon; detail fills the pane beside the list: a big result, labelled lines, a block of text
  const GLYPH = { Answer: ['equal', 'orange'], Size: ['disk', 'gray'], Duration: ['timer', 'indigo'], Decoded: ['key', 'purple'],
    Base64: ['braces', 'gray'], 'URL decoded': ['braces', 'gray'], JSON: ['braces', 'green'], Cron: ['repeat', 'purple'], 'New UUID': ['key', 'teal'], DNS: ['globe', 'blue'] };
  const row = (n, copy, what = 'Answer', detail = {}) => {
    const [glyph, color] = GLYPH[what] || ['clock', 'indigo'];
    return { kind: 'answer', id: `ans:${what}`, n, u: '', copy: String(copy), meta: what, glyph, color, raw: true, detail: { big: n, ...detail } };
  };
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  function rel(d) {
    const s = (d - Date.now()) / 1000, a = Math.abs(s);
    const [v, u] = a < 60 ? [s, 'second'] : a < 3600 ? [s / 60, 'minute'] : a < 86400 ? [s / 3600, 'hour'] : a < 2592e3 ? [s / 86400, 'day'] : [s / 2592e3, 'month'];
    return rtf.format(Math.round(v), u);
  }
  const timeLines = (d) => ({ big: `${fmt(d, LOCAL)} ${LOCAL_NAME}`, lines: [['UTC', fmt(d, 'UTC')], ['ISO 8601', d.toISOString()], ['Relative', rel(d)]] });
  const fmt = (d, tz) => d.toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const twoZones = (d) => `${fmt(d, LOCAL)} ${LOCAL_NAME} · ${fmt(d, 'UTC')} UTC`;
  const num = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 6 });

  // ---------- maths: + - * / % ^ and brackets, no eval ----------
  function calc(text) {
    if (!/^[\d\s.+\-*/%^()]+$/.test(text) || !/\d\s*[+\-*/%^]\s*[\d(]/.test(text) || /^\d{4}-\d{2}-\d{2}$/.test(text.trim())) return null;
    const tokens = text.match(/\d*\.?\d+|[+\-*/%^()]/g), out = [], ops = [];
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3, '~': 4 };
    let prev = null;
    for (const t of tokens) {
      if (/\d/.test(t)) out.push(parseFloat(t));
      else if (t === '(') ops.push(t);
      else if (t === ')') { while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop()); ops.pop(); }
      else {
        const op = t === '-' && (prev === null || (prev !== ')' && !/\d/.test(prev))) ? '~' : t;
        while (ops.length && ops[ops.length - 1] !== '(' && op !== '^' && op !== '~' && prec[ops[ops.length - 1]] >= prec[op]) out.push(ops.pop());
        ops.push(op);
      }
      prev = t;
    }
    while (ops.length) out.push(ops.pop());
    const st = [];
    for (const t of out) {
      if (typeof t === 'number') { st.push(t); continue; }
      if (t === '~') { st.push(-st.pop()); continue; }
      const b = st.pop(), a = st.pop();
      st.push({ '+': a + b, '-': a - b, '*': a * b, '/': a / b, '%': a % b, '^': a ** b }[t]);
    }
    const v = st[0];
    return st.length === 1 && Number.isFinite(v) ? row(`= ${num(v)}`, +v.toPrecision(12), 'Answer', { big: num(v), sub: text.trim().replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\s+/g, ' ') }) : null;
  }

  // ---------- time: epoch, "14:30 utc", "now", "+90d", "3 weeks ago" ----------
  function epoch(text) {
    const m = /^(\d{10}|\d{13})$/.exec(text);
    if (!m) return null;
    const d = new Date(m[1].length === 10 ? +m[1] * 1000 : +m[1]);
    return row(twoZones(d), d.toISOString(), 'Epoch', timeLines(d));
  }
  const offsetMin = (tz, d) => (new Date(d.toLocaleString('en-US', { timeZone: tz })) - new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }))) / 6e4;
  function zone(text) {
    if (/^(now|time|utc)$/.test(text)) { const d = new Date(); return row(twoZones(d), d.toISOString(), 'Now', timeLines(d)); }
    const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+(?:in\s+)?([a-z]{1,3})$/.exec(text);
    const tz = m && ZONES[m[4]];
    if (!tz) return null;
    let h = +m[1] % 12 + (m[3] === 'pm' ? 12 : 0);
    if (!m[3]) h = +m[1];
    if (h > 23 || +(m[2] || 0) > 59) return null;
    const now = new Date(), day = new Date(now.toLocaleString('en-US', { timeZone: tz }));
    const t = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), h, +(m[2] || 0)) - offsetMin(tz, now) * 6e4);
    return row(twoZones(t), t.toISOString(), `${m[4].toUpperCase()} time`, timeLines(t));
  }
  const UNIT_MS = { m: 6e4, min: 6e4, h: 36e5, hour: 36e5, d: 864e5, day: 864e5, w: 6048e5, week: 6048e5 };
  function relative(text) {
    const m = /^(?:([+-])\s*(\d+)\s*(m|h|d|w|mo|y)|(\d+)\s*(min|hour|day|week|month|year)s?\s+ago|in\s+(\d+)\s*(min|hour|day|week|month|year)s?)$/.exec(text);
    if (!m) return null;
    const sign = m[1] === '-' || m[4] ? -1 : 1, n = +(m[2] || m[4] || m[6]), unit = m[3] || m[5] || m[7];
    const d = new Date();
    if (unit === 'mo' || unit === 'month') d.setMonth(d.getMonth() + sign * n);
    else if (unit === 'y' || unit === 'year') d.setFullYear(d.getFullYear() + sign * n);
    else d.setTime(d.getTime() + sign * n * UNIT_MS[unit]);
    return row(twoZones(d), d.toISOString().slice(0, 10), 'Date', timeLines(d));
  }

  // ---------- sizes and durations: "5 gib in mb", "1500000 bytes", "5400s" ----------
  const BYTES = { b: 1, byte: 1, bytes: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 2 ** 10, mib: 2 ** 20, gib: 2 ** 30, tib: 2 ** 40 };
  const human = (b, base) => { const u = base === 2 ? ['B', 'KiB', 'MiB', 'GiB', 'TiB'] : ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= (base === 2 ? 1024 : 1000) && i < 4) { b /= base === 2 ? 1024 : 1000; i++; } return `${num(+b.toFixed(2))} ${u[i]}`; };
  function bytes(text) {
    const m = /^([\d.]+)\s*(bytes?|b|kb|mb|gb|tb|kib|mib|gib|tib)(?:\s+(?:in|to)\s+(bytes?|b|kb|mb|gb|tb|kib|mib|gib|tib))?$/.exec(text);
    if (!m) return null;
    const b = parseFloat(m[1]) * BYTES[m[2]];
    const lines = [['Decimal', human(b, 10)], ['Binary', human(b, 2)], ['Bytes', num(b)]];
    if (m[3]) { const v = b / BYTES[m[3]]; return row(`= ${num(+v.toPrecision(8))} ${m[3].toUpperCase()}`, +v.toPrecision(8), 'Size', { big: `${num(+v.toPrecision(8))} ${m[3].toUpperCase()}`, lines }); }
    return row(`${human(b, 10)} · ${human(b, 2)} · ${num(b)} bytes`, b, 'Size', { big: human(b, 10), lines });
  }
  function duration(text) {
    const m = /^(\d+)\s*(ms|s|sec|secs|seconds)$/.exec(text);
    if (!m) return null;
    let s = m[2] === 'ms' ? +m[1] / 1000 : +m[1];
    const parts = [[86400, 'd'], [3600, 'h'], [60, 'm'], [1, 's']].map(([k, u]) => { const v = Math.floor(s / k); s -= v * k; return v ? `${v}${u}` : ''; }).filter(Boolean);
    return parts.length ? row(parts.join(' '), parts.join(' '), 'Duration', { sub: text }) : null;
  }

  // ---------- decoding: JWT, base64, URL encoding, JSON ----------
  const b64 = (s) => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  };
  function jwt(text) {
    if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(text)) return null;
    try {
      const p = JSON.parse(b64(text.split('.')[1]));
      const exp = p.exp ? new Date(p.exp * 1000) : null;
      const when = exp ? (exp < new Date() ? `expired ${fmt(exp, LOCAL)}` : `expires ${fmt(exp, LOCAL)}`) : 'no expiry';
      const lines = [['Subject', p.sub || p.email], ['Issuer', p.iss], ['Expires', exp ? `${fmt(exp, LOCAL)} ${LOCAL_NAME} (${rel(exp)})` : 'never']].filter(([, v]) => v);
      return row(`JWT · ${p.sub || p.email || p.iss || 'token'} · ${when}`, JSON.stringify(p, null, 2), 'Decoded', { big: 'JWT', lines, pre: JSON.stringify(p, null, 2) });
    } catch { return null; }
  }
  function base64(text) {
    if (text.length < 8 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(text) || /^[a-z]+$/i.test(text) || /^[0-9a-f]+$/i.test(text)) return null;
    try {
      const s = b64(text);
      const printable = s.length > 3 && [...s].filter((c) => c >= ' ' || c === '\n' || c === '\t').length / s.length > 0.95;
      return printable ? row(s.length > 90 ? `${s.slice(0, 88)}…` : s, s, 'Base64', { big: 'Base64', pre: s }) : null;
    } catch { return null; }
  }
  function urlDecode(text) {
    if (!/%[0-9a-f]{2}/i.test(text)) return null;
    try { const s = decodeURIComponent(text.replace(/\+/g, ' ')); return s !== text ? row(s.length > 90 ? `${s.slice(0, 88)}…` : s, s, 'URL decoded', { big: 'Decoded', pre: s }) : null; } catch { return null; }
  }
  function json(text) {
    if (!/^[[{]/.test(text)) return null;
    try {
      const v = JSON.parse(text);
      const size = Array.isArray(v) ? `${v.length} items` : `${Object.keys(v).length} keys`;
      return row(`JSON · valid · ${size} · copies tidied`, JSON.stringify(v, null, 2), 'JSON', { big: `Valid JSON · ${size}`, pre: JSON.stringify(v, null, 2) });
    } catch (e) { return text.length > 2 ? row(`JSON · invalid · ${e.message}`, e.message, 'JSON', { big: 'Invalid JSON', sub: e.message }) : null; }
  }

  // ---------- cron: plain words and the next runs (Kubernetes CronJobs run in UTC unless they set a time zone) ----------
  function field(spec, lo, hi) {
    const ok = new Set();
    for (const part of spec.split(',')) {
      const [range, step = '1'] = part.split('/');
      const [a, b] = range === '*' ? [lo, hi] : range.split('-').map(Number);
      const end = range === '*' || range.includes('-') ? b : (part.includes('/') ? hi : a);
      if ([a, end, +step].some((x) => Number.isNaN(x)) || a < lo || end > hi || +step < 1) return null;
      for (let i = a; i <= end; i += +step) ok.add(i);
    }
    return ok;
  }
  function describe(f) {
    const [mi, h, dom, mon, dow] = f;
    const rest = dom === '*' && mon === '*' ? (dow === '*' ? 'every day' : dow === '1-5' ? 'on weekdays' : `on weekdays ${dow}`) : 'on a custom calendar';
    if (f.every((x) => x === '*')) return 'every minute';
    if (/^\*\/\d+$/.test(mi) && h === '*') return `every ${mi.slice(2)} minutes${rest === 'every day' ? '' : `, ${rest}`}`;
    if (/^\d+$/.test(mi) && h === '*') return `every hour at :${mi.padStart(2, '0')}${rest === 'every day' ? '' : `, ${rest}`}`;
    if (/^\d+$/.test(mi) && /^\*\/\d+$/.test(h)) return `every ${h.slice(2)} hours at :${mi.padStart(2, '0')}, ${rest}`;
    if (/^\d+$/.test(mi) && /^\d+$/.test(h)) return `${rest} at ${h.padStart(2, '0')}:${mi.padStart(2, '0')} UTC`;
    return 'custom schedule';
  }
  function cron(text) {
    const f = text.split(/\s+/);
    if (f.length !== 5 || !f.every((x) => /^[\d*/,-]+$/.test(x)) || !f.some((x) => x.includes('*'))) return null;
    const sets = [field(f[0], 0, 59), field(f[1], 0, 23), field(f[2], 1, 31), field(f[3], 1, 12), field(f[4], 0, 7)];
    if (sets.some((s) => !s)) return null;
    if (sets[4].has(7)) sets[4].add(0);
    const runs = [], t = new Date(Math.ceil(Date.now() / 6e4) * 6e4);
    for (let i = 0; i < CRON_SEARCH_MINUTES && runs.length < CRON_RUNS; i++, t.setTime(t.getTime() + 6e4)) {
      if (sets[0].has(t.getUTCMinutes()) && sets[1].has(t.getUTCHours()) && sets[2].has(t.getUTCDate()) && sets[3].has(t.getUTCMonth() + 1) && sets[4].has(t.getUTCDay())) runs.push(new Date(t));
    }
    const next = runs.map((d) => d.toLocaleTimeString('en-GB', { timeZone: LOCAL, hour: '2-digit', minute: '2-digit', weekday: 'short' })).join(', ');
    const lines = runs.map((d, i) => [i ? '' : 'Next runs', `${fmt(d, LOCAL)} ${LOCAL_NAME}`]);
    return row(`Cron · ${describe(f)} · next ${next || 'never'} ${LOCAL_NAME}`, describe(f), 'Cron', { big: describe(f), sub: text, lines });
  }

  function uuid(text) { if (text !== 'uuid') return null; const id = crypto.randomUUID(); return row(id, id, 'New UUID', { big: id }); }

  const SOLVERS = [uuid, jwt, epoch, zone, relative, bytes, duration, cron, json, calc, urlDecode, base64];
  function instant(raw) {
    const text = raw.trim(), low = text.toLowerCase();
    for (const solve of SOLVERS) {
      const hit = solve([jwt, base64, urlDecode, json].includes(solve) ? text : low);
      if (hit) return [hit];
    }
    return [];
  }

  // DNS answers come back a moment later: "dig example.com", "dns host", "ip host"
  const api = globalThis.browser || globalThis.chrome;
  function later(raw) {
    const m = /^(?:dig|dns|ip)\s+([a-z0-9.-]+\.[a-z0-9-]+)$/i.exec(raw.trim());
    if (!m || !api?.dns?.resolve) return null;
    return api.dns.resolve(m[1]).then((r) => [row(`${m[1]} → ${r.addresses.join(', ') || 'no address'}`, r.addresses.join(', '), 'DNS', { big: m[1], lines: r.addresses.map((a, i) => [i ? '' : 'Addresses', a]) })])
      .catch((e) => [row(`${m[1]} → lookup failed: ${e.message}`, e.message, 'DNS')]);
  }

  window.Answers = { instant, later };
})();
