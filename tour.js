// The first-run tour's progress. The panel marks each move the first time it happens (open, switch, scope, answer,
// menu); the welcome card on the new tab (welcome.js) watches the same storage key and ticks them off live.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  let done = null;
  api.storage.local.get('tour').then(({ tour }) => { done = tour || {}; })
    .catch((e) => { console.warn('seek: tour unreadable:', e); done = { all: 1 }; });
  api.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.tour) done = c.tour.newValue || {}; });
  function mark(step) {
    if (!done || done.all || done[step]) return;
    done = { ...done, [step]: Date.now() };
    api.storage.local.set({ tour: done }).catch((e) => console.warn('seek: tour not saved:', e));
  }
  window.Tour = { mark };
})();
