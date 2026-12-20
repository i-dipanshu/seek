// Runs before the new tab draws: with Seek's new tab turned off (settings), Chrome gets its own new tab back.
// Firefox and others keep theirs through the browser's own setting, so nothing happens there.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  if (localStorage.getItem('seek:newtab') !== 'off' || !/Chrome\//.test(navigator.userAgent)) return;
  document.documentElement.classList.add('off');
  api.tabs.update({ url: 'chrome://new-tab-page/' }).catch((e) => {
    console.warn('seek: could not show the browser\'s new tab:', e);
    document.documentElement.classList.remove('off');
  });
})();
