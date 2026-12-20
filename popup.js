const defaults = { enabled: true, threshold: 0.6, haptics: true, toasts: true, debug: false, remapNonce: 0, resetNonce: 0 };
const $ = id => document.getElementById(id);
const say = t => { $('msg').textContent = t; setTimeout(() => { $('msg').textContent = ''; }, 2500); };

chrome.storage.sync.get(defaults, s => {
  for (const id of ['enabled', 'haptics', 'toasts', 'debug']) $(id).checked = s[id];
  $('threshold').value = (1.2 - s.threshold).toFixed(2);   // slider = sensitivity (right = lighter push)
});
for (const id of ['enabled', 'haptics', 'toasts', 'debug']) {
  $(id).addEventListener('change', e => chrome.storage.sync.set({ [id]: e.target.checked }));
}
$('threshold').addEventListener('input', e =>
  chrome.storage.sync.set({ threshold: +(1.2 - parseFloat(e.target.value)).toFixed(2) }));
$('remap').addEventListener('click', () => {
  chrome.storage.sync.set({ remapNonce: Date.now() });
  say('Setup started on your Instagram tab');
});
$('reset').addEventListener('click', () => {
  chrome.storage.sync.set({ resetNonce: Date.now() });
  say('Saved mapping cleared');
});
