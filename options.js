// Seek settings: Google accounts and your own links, kept in the browser's synced storage.
const api = globalThis.browser || globalThis.chrome;
const $ = (s) => document.querySelector(s);

const parseAccounts = (text) => text.split('\n').map((l) => l.split('=').map((x) => x.trim()))
  .filter(([label, email]) => label && email && email.includes('@')).map(([label, email]) => ({ label, email }));
function parseLinks(text) {
  return text.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter(([n, u]) => n && u).map(([n, u, k = '']) => {
    const url = /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
    return { n, u: url, k };
  }).filter((l) => /^https?:\/\//i.test(l.u)); // a javascript: link would run code when opened
}
// the new tab switch: kept in synced storage, and mirrored in localStorage so the new tab can check it before drawing
const FIREFOX = /Firefox\//.test(navigator.userAgent);
async function newTab() {
  $('#newtab-row').hidden = FIREFOX; // Firefox picks the new tab in its own settings
  $('#newtab-firefox').hidden = !FIREFOX;
  const { newtab = true } = await api.storage.sync.get('newtab');
  $('#newtab').checked = newtab;
  localStorage.setItem('seek:newtab', newtab ? 'on' : 'off');
}
$('#newtab').addEventListener('change', async (e) => {
  const on = e.target.checked;
  localStorage.setItem('seek:newtab', on ? 'on' : 'off');
  try { await api.storage.sync.set({ newtab: on }); $('#note').textContent = on ? 'New tab on.' : 'New tab off: Chrome shows its own.'; }
  catch (err) { console.warn('seek: could not save the new tab setting:', err); $('#note').textContent = `Could not save: ${err.message}`; }
});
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
$('#tour').addEventListener('click', async () => {
  await api.storage.local.remove('tour');
  api.tabs.create({ url: api.runtime.getURL('home.html?welcome') });
});
load();
newTab();
