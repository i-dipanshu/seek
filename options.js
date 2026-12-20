// Seek settings: Google accounts and your own links, kept in the browser's synced storage.
const api = globalThis.chrome || globalThis.browser;
const $ = (s) => document.querySelector(s);

const parseAccounts = (text) => text.split('\n').map((l) => l.split('=').map((x) => x.trim()))
  .filter(([label, email]) => label && email && email.includes('@')).map(([label, email]) => ({ label, email }));
function parseLinks(text) {
  return text.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter(([n, u]) => n && u).map(([n, u, k = '']) => {
    const url = /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
    return { n, u: url, k };
  });
}
async function load() {
  const { accounts = [], links = [] } = await api.storage.sync.get(['accounts', 'links']);
  $('#accounts').value = accounts.map((a) => `${a.label} = ${a.email}`).join('\n');
  $('#links').value = links.map((l) => [l.n, l.u, l.k].filter(Boolean).join(' | ')).join('\n');
}
$('#save').addEventListener('click', async () => {
  const accounts = parseAccounts($('#accounts').value), links = parseLinks($('#links').value);
  try {
    await api.storage.sync.set({ accounts, links });
    $('#note').textContent = `Saved ${accounts.length} account${accounts.length === 1 ? '' : 's'} and ${links.length} link${links.length === 1 ? '' : 's'}.`;
    load();
  } catch (e) {
    console.warn('seek: could not save settings:', e);
    $('#note').textContent = `Could not save: ${e.message}`;
  }
});
load();
