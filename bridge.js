/* Runs in the extension's isolated world. The main script (content.js) runs in the
 * page's own world so the Gamepad API behaves exactly like it does for any website,
 * but it can't touch chrome.storage — so this file ferries settings back and forth. */
(() => {
  const DEFAULTS = {
    enabled: true, threshold: 0.6, haptics: true, toasts: true,
    debug: false, remapNonce: 0, resetNonce: 0
  };
  let settings = DEFAULTS, maps = {}, ready = false;

  const send = () => window.postMessage(
    { __reelsPad: 'state', settings, maps }, window.location.origin);

  function load() {
    try {
      chrome.storage.sync.get(DEFAULTS, s => {
        settings = { ...DEFAULTS, ...s };
        chrome.storage.local.get({ maps: {} }, l => {
          maps = l.maps || {};
          ready = true;
          send();
        });
      });
    } catch (_) { /* extension was reloaded; this old script is stale */ }
  }

  load();
  try { chrome.storage.onChanged.addListener(load); } catch (_) {}

  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !e.data.__reelsPad) return;
    if (e.data.__reelsPad === 'hello' && ready) send();
    if (e.data.__reelsPad === 'saveMaps') {
      try { chrome.storage.local.set({ maps: e.data.maps || {} }); } catch (_) {}
    }
  });
})();
