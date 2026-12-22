// Matching for Seek: how well a row fits what you typed (quality, 0 to 1.2), how much you use it (frecency, 0 to ~0.4)
// and which letters to bold. Quality decides first; frecency orders rows of similar quality.
(() => {
  const SPLIT = /[\s·:().,_/|\\–—#?&=+@"'“”[\]{}!*-]+/;
  const TLD = /^(com|org|net|io|ai|app|dev|co|in|www|uk|us|me|so|sh)$/;
  const TRACKING = /^(utm_\w+|fbclid|gclid|mc_eid|ref_src|igshid)$/i;
  const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
  const words = (s) => (s || '').toLowerCase().split(SPLIT).filter(Boolean);
  // an address is taken apart once: building the rows asks for the same few thousand again and again
  const REMEMBERED = 8000;
  function once(fn) {
    const seen = new Map();
    return (u) => {
      let v = seen.get(u);
      if (v !== undefined) return v;
      if (seen.size >= REMEMBERED) seen.clear();
      v = fn(u);
      seen.set(u, v);
      return v;
    };
  }
  const hostOf = once((u) => { try { return new URL(u).hostname.replace(/^www\d?\./, ''); } catch { return ''; } });

  // the same page twice: no hash, no tracking parameters, no www, no trailing slash
  const norm = once((u) => {
    try {
      const x = new URL(u);
      [...x.searchParams.keys()].forEach((k) => { if (TRACKING.test(k)) x.searchParams.delete(k); });
      return `${x.protocol}//${x.host.replace(/^www\./, '')}${x.pathname.replace(/\/$/, '')}${x.search}`.toLowerCase();
    } catch { return (u || '').toLowerCase(); }
  });

  // true when b is a with one letter added, dropped, changed, or two neighbours swapped
  function oneOff(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) {
      return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    }
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  // the words of a row, worked out once: title words (camelCase split too), initials, host labels, extra words, path
  function prep(r) {
    if (r._t != null) return r;
    const title = r.n || '', camel = title.replace(/([a-z])([A-Z])/g, '$1 $2');
    r._t = title.toLowerCase();
    r._tw = [...new Set([...words(title), ...words(camel)])];
    r._init = words(camel).map((w) => w[0]).join('');
    r._host = r.host || hostOf(r.u);
    r._hw = r._host.split('.').filter((x) => x && !TLD.test(x));
    r._kw = words(r.k);
    r._alias = (r.alias || []).map((a) => a.toLowerCase());
    try { const x = new URL(r.u); r._path = decodeURIComponent(x.pathname + x.search).toLowerCase(); } catch { r._path = ''; }
    return r;
  }
  // one letter off a whole word (4+ letters) or the start of a longer one (5+); the first letter must be right,
  // or "mail" would find "daily" and "gmail"
  const typo = (r, q) => q.length >= 4 && [...r._tw, ...r._hw, ...r._kw]
    .some((w) => w[0] === q[0] && (oneOff(q, w) || (q.length >= 5 && w.length > q.length && oneOff(q, w.slice(0, q.length)))));

  // letters in order, starting at the start of a word: tighter runs score higher (.4 to .65)
  function fuzzy(t, q) {
    if (q.length < 2) return { s: 0, at: [] };
    let best = null;
    for (let s = 0; s < t.length; s++) {
      if (t[s] !== q[0] || (s > 0 && /[a-z0-9]/.test(t[s - 1]))) continue;
      const at = [s];
      for (let i = s + 1; i < t.length && at.length < q.length; i++) if (t[i] === q[at.length]) at.push(i);
      if (at.length === q.length && (!best || at[at.length - 1] - s < best[best.length - 1] - best[0])) best = at;
    }
    if (!best) return { s: 0, at: [] };
    return { s: 0.4 + 0.25 * (q.length / (best[best.length - 1] - best[0] + 1)), at: best };
  }

  function whole(r, q) {
    if (r._alias.includes(q)) return 1.2;
    if (r._t.startsWith(q)) return 1;
    if (r._tw.some((w) => w.startsWith(q))) return r._tw[0].startsWith(q) ? 0.96 : 0.92;
    if (r._host.startsWith(q)) return 0.9;
    if (r._hw.some((w) => w.startsWith(q)) || r._kw.some((w) => w.startsWith(q))) return 0.88;
    if (q.length >= 2 && r._init.startsWith(q)) return 0.85;
    if (q.length >= 3 && r._t.includes(q)) return 0.72; // inside a word only from 3 letters: "ui" must not find "build"
    if (q.length >= 3 && r._path.includes(q)) return 0.6;
    if (typo(r, q)) return 0.55;
    return fuzzy(r._t, q).s;
  }
  function part(r, p) {
    if (r._alias.includes(p)) return 1;
    if (r._tw.some((w) => w.startsWith(p))) return 0.94;
    if (r._host.startsWith(p) || r._hw.some((w) => w.startsWith(p)) || r._kw.some((w) => w.startsWith(p))) return 0.9;
    if (p.length >= 2 && r._t.includes(p)) return 0.75;
    if (p.length >= 3 && r._path.includes(p)) return 0.62;
    return typo(r, p) ? 0.55 : 0;
  }
  // several words ("mail work", "gh pr"): every word must match somewhere; the whole text as one also counts
  function quality(r, text) {
    const q = text.trim().toLowerCase();
    if (!q) return 0;
    prep(r);
    if (!q.includes(' ')) return whole(r, q);
    const parts = q.split(/\s+/);
    const all = r._t.startsWith(q) ? 1 : r._t.includes(q) ? 0.8 : 0;
    let sum = 0;
    for (const p of parts) {
      const s = part(r, p);
      if (!s) return all;
      sum += s;
    }
    return Math.max(all, sum / parts.length - 0.01 * (parts.length - 1));
  }

  // which letters of a title matched, for bolding: word starts first, then anywhere, then initials or letters in order
  function wordStart(title, t, p) {
    for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) {
      if (i === 0 || !/[a-z0-9]/.test(t[i - 1]) || (/[A-Z]/.test(title[i]) && /[a-z]/.test(title[i - 1]))) return i;
    }
    return -1;
  }
  function marks(title, text) {
    const t = (title || '').toLowerCase(), q = text.trim().toLowerCase(), out = new Set();
    if (!q) return out;
    const mark = (s, n) => { for (let i = s; i < s + n; i++) out.add(i); };
    if (t.startsWith(q)) { mark(0, q.length); return out; }
    const parts = q.split(/\s+/);
    for (const p of parts) {
      const at = wordStart(title, t, p);
      if (at >= 0) { mark(at, p.length); continue; }
      const sub = t.indexOf(p);
      if (sub >= 0 && p.length >= 2) { mark(sub, p.length); continue; }
      if (parts.length === 1) fuzzy(t, p).at.forEach((i) => out.add(i));
    }
    return out;
  }

  // how much you use a row: open tabs by how recently you looked at them, history by visits, typed visits and recency
  function frecency(r, now = Date.now()) {
    const age = Math.max(0, now - (r.last || 0));
    switch (r.kind) {
      case 'tab': return 0.22 * Math.exp(-age / HOUR) + 0.1 * Math.exp(-age / DAY) + (r.tab?.audible ? 0.05 : 0);
      case 'history': return Math.min(0.3, 0.07 * Math.log2(1 + (r.visits || 0))) + (0.1 * Math.min(r.typed || 0, 5)) / 5
        + 0.12 * Math.exp(-age / (7 * DAY));
      case 'closed': return 0.12 * Math.exp(-age / (30 * MIN));
      case 'bookmark': return 0.08;
      default: return Math.min(0.3, 0.06 * Math.log2(1 + (r.uses || 0)));
    }
  }

  window.Match = { quality, marks, frecency, norm, hostOf, words, prep };
})();
