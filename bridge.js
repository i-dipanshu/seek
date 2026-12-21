// Firefox gives an extension page framed inside a website only the content-script APIs (storage, runtime): no tabs,
// history or bookmarks, so the panel came up empty there. In that case the panel's calls to those go to the background
// (bg.js answers 'rpc' for the calls it allows). Chrome and Orion give the framed panel the full API, so nothing changes.
(() => {
  const real = globalThis.browser || globalThis.chrome;
  if (!real || real.tabs) return;
  const call = (ns, fn) => (...args) => real.runtime.sendMessage({ seek: 'rpc', ns, fn, args });
  const space = (ns) => new Proxy({}, { get: (_, fn) => (typeof fn === 'string' ? call(ns, fn) : undefined) });
  const shim = Object.create(real);
  for (const ns of ['tabs', 'windows', 'history', 'bookmarks', 'sessions', 'topSites']) shim[ns] = space(ns);
  globalThis.browser = shim;
})();
