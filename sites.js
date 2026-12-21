// Sites you can search from here: select one (type "yt", "github", "mail per"…), press Tab, type, Enter.
// A Gmail or Drive row searches inside its own account. Sites not already among your links show up as rows of their own.
(() => {
  const enc = encodeURIComponent;
  // always: list it even when a link on the same site exists (org code search lives on github.com too)
  const S = (n, home, search, k = '', always = false) => ({ n, home, search, k, always, host: new URL(home).hostname.replace(/^www\./, '') });
  const SITES = [
    S('GitHub', 'https://github.com/', (q) => `https://github.com/search?q=${enc(q)}&type=repositories`, 'git gh code repos'),
    S('YouTube', 'https://www.youtube.com/', (q) => `https://www.youtube.com/results?search_query=${enc(q)}`, 'yt video'),
    S('YouTube Music', 'https://music.youtube.com/', (q) => `https://music.youtube.com/search?q=${enc(q)}`, 'ytm songs music'),
    S('Google', 'https://www.google.com/', (q) => `https://www.google.com/search?q=${enc(q)}`, 'search web'),
    S('Google Maps', 'https://www.google.com/maps', (q) => `https://www.google.com/maps/search/${enc(q)}`, 'maps directions places'),
    S('Google Translate', 'https://translate.google.com/', (q) => `https://translate.google.com/?sl=auto&tl=en&text=${enc(q)}`, 'translate'),
    S('Claude', 'https://claude.ai/new', (q) => `https://claude.ai/new?q=${enc(q)}`, 'ai ask'),
    S('ChatGPT', 'https://chatgpt.com/', (q) => `https://chatgpt.com/?q=${enc(q)}`, 'ai gpt ask'),
    S('Amazon', 'https://www.amazon.in/', (q) => `https://www.amazon.in/s?k=${enc(q)}`, 'shop buy'),
    S('Flipkart', 'https://www.flipkart.com/', (q) => `https://www.flipkart.com/search?q=${enc(q)}`, 'shop buy'),
    S('LinkedIn', 'https://www.linkedin.com/feed/', (q) => `https://www.linkedin.com/search/results/all/?keywords=${enc(q)}`, 'people jobs'),
    S('Reddit', 'https://www.reddit.com/', (q) => `https://www.reddit.com/search/?q=${enc(q)}`),
    S('Wikipedia', 'https://en.wikipedia.org/', (q) => `https://en.wikipedia.org/w/index.php?search=${enc(q)}`, 'wiki'),
    S('Netflix', 'https://www.netflix.com/browse', (q) => `https://www.netflix.com/search?q=${enc(q)}`, 'movies shows'),
    S('Stack Overflow', 'https://stackoverflow.com/', (q) => `https://stackoverflow.com/search?q=${enc(q)}`, 'so errors'),
    S('Docker Hub', 'https://hub.docker.com/', (q) => `https://hub.docker.com/search?q=${enc(q)}`, 'images containers'),
    S('npm', 'https://www.npmjs.com/', (q) => `https://www.npmjs.com/search?q=${enc(q)}`, 'packages node'),
    S('PyPI', 'https://pypi.org/', (q) => `https://pypi.org/search/?q=${enc(q)}`, 'packages python pip'),
    S('Artifact Hub', 'https://artifacthub.io/', (q) => `https://artifacthub.io/packages/search?ts_query_web=${enc(q)}`, 'helm charts'),
  ];
  // per-account Google search: Mail and Drive rows carry the account's address (acct)
  const ACCOUNT_SEARCH = {
    'mail.google.com': (q, h) => `https://mail.google.com/mail/u/?authuser=${h.acct}#search/${enc(q)}`,
    'drive.google.com': (q, h) => `https://drive.google.com/drive/search?q=${enc(q)}&authuser=${h.acct}`,
  };
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

  // what a row can search, if anything: { label, url(q) }
  function searchFor(h) {
    if (!h || !['site', 'account', 'link', 'tab', 'history', 'bookmark', 'page'].includes(h.kind)) return null;
    // any GitHub row: ⇥ searches GitHub in plain words (github.js), inside that row's repo if it has one
    if (hostOf(h.u) === 'github.com') {
      const full = h.gh || GHIndex.place(h.u, h.n)?.full || '';
      return { label: full ? full.split('/')[1] : 'GitHub', url: (q) => `https://github.com/search?q=${enc(q)}`, u: full ? `https://github.com/${full}` : 'https://github.com/', gh: { repo: full } };
    }
    const app = Chats.appOf(hostOf(h.u));
    if (app) return { label: app === 'claude' ? 'Claude' : 'ChatGPT', url: (q) => (app === 'claude' ? `https://claude.ai/new?q=${enc(q)}` : `https://chatgpt.com/?q=${enc(q)}`), u: app === 'claude' ? 'https://claude.ai/' : 'https://chatgpt.com/', chat: { app } };
    if (h.acct && ACCOUNT_SEARCH[h.host]) {
      return { label: h.n, url: (q) => ACCOUNT_SEARCH[h.host](q, h), u: h.u, gw: { app: h.host === 'mail.google.com' ? 'mail' : 'drive', acct: h.acct.toLowerCase() } };
    }
    if (hostOf(h.u) === 'docs.google.com') return { label: 'Google Drive', url: (q) => `https://drive.google.com/drive/search?q=${enc(q)}`, u: 'https://drive.google.com/', gw: { app: 'drive', acct: '' } };
    const site = h.site || SITES.find((s) => s.host === hostOf(h.u));
    return site ? { label: site.n, url: site.search, u: site.home } : null;
  }
  const rows = () => SITES;
  const forHost = (host) => SITES.find((s) => s.host === host) || null;

  window.Sites = { searchFor, rows, forHost, hostOf };
})();
