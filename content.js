/* IAC — Instagram I am cold (v0.0.1) — runs in the page's own JS world.
 *
 * Full Instagram gamepad control (Xbox, PlayStation & DirectInput controllers)
 * across Reels, Home feed, Explore, Profile, Post modals, Comments, Share, and Direct Messages.
 */
(() => {
  'use strict';
  if (window.__reelsPadMain) return;
  window.__reelsPadMain = true;
  const TAG = '[IAC]';
  console.info(TAG, 'running. If you see this in the console, the extension is injected.');

  /* ═════════════ CONFIG ═════════════ */
  // aria-labels Instagram puts on its icons (English UI)
  const LABELS = {
    like:    ['Like', 'Unlike'],
    comment: ['Comment', 'Comments'],
    save:    ['Save', 'Remove'],
    share:   ['Share', 'Share post', 'Send post'],
    audio:   ['Audio is muted', 'Audio is playing', 'Toggle audio', 'Mute', 'Unmute'],
    close:   ['Close']
  };
  const SEEK_SECONDS = 5;

  /* ═════════════ SETTINGS (from bridge.js) ═════════════ */
  let settings = { enabled: true, threshold: 0.6, haptics: true, toasts: true, debug: false, remapNonce: 0, resetNonce: 0 };
  let maps = {};                       // saved per-controller bindings
  let gotState = false, seenRemap = 0, seenReset = 0;
  let bindingCache = {};

  const saveMaps = () => window.postMessage({ __reelsPad: 'saveMaps', maps }, window.location.origin);

  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.__reelsPad !== 'state') return;
    const s = e.data.settings || {};
    maps = e.data.maps || {};
    bindingCache = {};
    if (!gotState) {
      gotState = true; seenRemap = s.remapNonce; seenReset = s.resetNonce;
    } else {
      if (s.remapNonce !== seenRemap) { seenRemap = s.remapNonce; startWizard(); }
      if (s.resetNonce !== seenReset) { seenReset = s.resetNonce; maps = {}; saveMaps(); toast('Controller mapping reset', true); }
    }
    settings = { ...settings, ...s };
  });
  window.postMessage({ __reelsPad: 'hello' }, window.location.origin);

  /* ═════════════ UI ═════════════ */
  const css = (el, s) => Object.assign(el.style, s);
  const mount = el => {
    const host = document.documentElement;
    if (host) host.appendChild(el);
  };
  const UI_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", sans-serif';
  const MONO_FONT = '"SF Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const GLASS_BLUR = 'blur(20px) saturate(150%)';
  const GLASS_MODAL_BLUR = 'blur(24px) saturate(155%)';
  const GLASS_BG = 'rgba(20,20,24,.28)';
  const GLASS_SHADOW = '0 10px 30px rgba(0,0,0,.18)';
  const GLASS_MODAL_BG = GLASS_BG;
  const PAD_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:0 0 auto"><rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.2" cy="11.2" r=".9" fill="currentColor" stroke="none"/><circle cx="17.8" cy="13.5" r=".9" fill="currentColor" stroke="none"/></svg>';
  const KBD = txt => `<kbd style="display:inline-block;padding:2px 7px;margin:0 1px;border-radius:6px;background:rgba(255,255,255,.10);border:none;font:600 11px/1.35 ${UI_FONT};color:rgba(255,255,255,.94);letter-spacing:.01em">${txt}</kbd>`;
  const HELP_ROW = (keys, desc) =>
    `<div style="display:flex;align-items:center;justify-content:space-between;gap:18px;padding:6px 0">` +
    `<span style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;white-space:nowrap">${keys}</span>` +
    `<span style="color:rgba(240,240,248,.90);font-size:13px;text-align:right">${desc}</span></div>`;
  let lastInfo = '-', lastErr = null, loggedErr = '';

  let toastEl, toastTimer;
  function toast(msg, force) {
    if (!settings.toasts && !force) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement('div');
      css(toastEl, {
        position: 'fixed', left: '50%', bottom: '42px',
        transform: 'translate(-50%, 8px) scale(0.96)',
        background: 'rgba(20,20,24,.26)',
        backdropFilter: GLASS_BLUR, webkitBackdropFilter: GLASS_BLUR,
        border: 'none',
        boxShadow: '0 8px 24px rgba(0,0,0,.18)',
        color: 'rgba(255,255,255,.96)', padding: '10px 18px', borderRadius: '999px',
        font: `500 14px/1.25 ${UI_FONT}`, letterSpacing: '0',
        textShadow: '0 1px 4px rgba(0,0,0,.38)',
        zIndex: '2147483647', pointerEvents: 'none', whiteSpace: 'nowrap',
        transition: 'opacity .22s cubic-bezier(.22,1,.36,1), transform .26s cubic-bezier(.22,1,.36,1)',
        opacity: '0', webkitFontSmoothing: 'antialiased'
      });
      mount(toastEl);
    }
    toastEl.textContent = '';
    const m = /^([^\w\s/\\(]+)\s+(.+)$/u.exec(String(msg));
    if (m) {
      const sym = document.createElement('span');
      sym.textContent = m[1];
      sym.style.marginRight = '0.42em';
      toastEl.append(sym, m[2]);
    } else {
      toastEl.textContent = msg;
    }
    toastEl.style.opacity = '1';
    toastEl.style.transform = 'translate(-50%, 0) scale(1)';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translate(-50%, 8px) scale(0.96)';
    }, 1300);
  }

  let statusBar, badge, badgeDot, badgeLabel, autoBadge, autoDot, autoText;
  function ensureStatusBar() {
    if (!statusBar || !statusBar.isConnected) {
      statusBar = document.createElement('div');
      css(statusBar, {
        position: 'fixed', top: '14px', right: '14px', zIndex: '2147483647',
        display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px',
        maxWidth: 'calc(100vw - 28px)', pointerEvents: 'none',
        fontFamily: UI_FONT, webkitFontSmoothing: 'antialiased'
      });
      mount(statusBar);
    }
    return statusBar;
  }

  function updateAutoBadge(show) {
    const bar = ensureStatusBar();
    if (!autoBadge || !autoBadge.isConnected) {
      autoBadge = document.createElement('div');
      css(autoBadge, {
        display: 'none', alignItems: 'center', gap: '7px', boxSizing: 'border-box',
        font: `500 12.5px/1.25 ${UI_FONT}`, letterSpacing: '0',
        padding: '7px 13px', borderRadius: '999px', color: 'rgba(255,255,255,.94)',
        backdropFilter: GLASS_BLUR, webkitBackdropFilter: GLASS_BLUR,
        border: 'none', boxShadow: '0 6px 20px rgba(0,0,0,.18)',
        textShadow: '0 1px 3px rgba(0,0,0,.36)', whiteSpace: 'nowrap',
        userSelect: 'none', pointerEvents: 'none',
        transition: 'background .25s ease'
      });
      autoDot = document.createElement('span');
      css(autoDot, {
        width: '7px', height: '7px', borderRadius: '999px', flex: '0 0 auto',
        transition: 'background .25s ease, box-shadow .25s ease'
      });
      const sym = document.createElement('span');
      sym.textContent = '↻\uFE0E';
      sym.style.marginRight = '0.35em';
      autoText = document.createElement('span');
      const wrap = document.createElement('span');
      wrap.append(sym, autoText);
      autoBadge.append(autoDot, wrap);
      bar.appendChild(autoBadge);
    }
    autoBadge.style.display = show ? 'flex' : 'none';
    if (!show) return;
    if (autoScrollEnabled) {
      autoBadge.style.background = 'rgba(20,34,24,.28)';
      autoDot.style.background = '#30d158';
      autoDot.style.boxShadow = '0 0 8px rgba(48,209,88,.65)';
      autoText.textContent = 'Auto-scroll on';
    } else {
      autoBadge.style.background = 'rgba(22,22,26,.28)';
      autoDot.style.background = 'rgba(235,235,245,.45)';
      autoDot.style.boxShadow = 'none';
      autoText.textContent = 'Auto-scroll off';
    }
  }

  function setBadge(text, tone) {
    const bar = ensureStatusBar();
    if (!badge || !badge.isConnected) {
      badge = document.createElement('div');
      badge.title = 'Click to set up / remap your controller';
      css(badge, {
        cursor: 'pointer', pointerEvents: 'auto',
        display: 'flex', alignItems: 'center', gap: '8px', boxSizing: 'border-box',
        font: `500 12.5px/1.25 ${UI_FONT}`, letterSpacing: '-0.01em',
        padding: '7px 13px', borderRadius: '999px', color: 'rgba(255,255,255,.94)',
        backdropFilter: GLASS_BLUR, webkitBackdropFilter: GLASS_BLUR,
        border: 'none', boxShadow: '0 6px 20px rgba(0,0,0,.18)',
        textShadow: '0 1px 3px rgba(0,0,0,.36)',
        transition: 'background .25s ease, transform .2s ease',
        whiteSpace: 'nowrap', userSelect: 'none', webkitFontSmoothing: 'antialiased'
      });
      badgeDot = document.createElement('span');
      css(badgeDot, {
        width: '7px', height: '7px', borderRadius: '999px', flex: '0 0 auto',
        transition: 'background .25s ease, box-shadow .25s ease'
      });
      const iconWrap = document.createElement('span');
      css(iconWrap, { display: 'inline-flex', alignItems: 'center', color: 'rgba(255,255,255,.88)', flex: '0 0 auto' });
      iconWrap.innerHTML = PAD_ICON;
      badgeLabel = document.createElement('span');
      css(badgeLabel, { whiteSpace: 'nowrap' });
      badge.append(badgeDot, iconWrap, badgeLabel);
      badge.addEventListener('mouseenter', () => { badge.style.transform = 'scale(1.02)'; });
      badge.addEventListener('mouseleave', () => { badge.style.transform = 'scale(1)'; });
      badge.addEventListener('click', () => {
        if (lastErr) {
          toast('Reload this Instagram tab (if still blocked, check Shields / extensions)', true);
          return;
        }
        startWizard();
      });
      bar.appendChild(badge);
    }
    const tones = {
      wait: { dot: 'rgba(235,235,245,.66)', glow: 'rgba(235,235,245,.25)', tint: 'rgba(22,22,26,.28)' },
      ok:   { dot: '#30d158', glow: 'rgba(48,209,88,.65)', tint: 'rgba(20,34,24,.28)' },
      warn: { dot: '#ffd60a', glow: 'rgba(255,214,10,.6)', tint: 'rgba(36,30,16,.30)' },
      bad:  { dot: '#ff453a', glow: 'rgba(255,69,58,.65)', tint: 'rgba(40,18,18,.32)' }
    };
    const t = tones[tone] || tones.wait;
    badge.style.background = t.tint;
    badgeDot.style.background = t.dot;
    badgeDot.style.boxShadow = `0 0 8px ${t.glow}`;
    const cleanText = String(text || '').replace(/^🎮\s*/, '');
    if (badgeLabel.textContent !== cleanText) badgeLabel.textContent = cleanText;
  }

  let dbg;
  function updateDebug(pad, st) {
    if (!settings.debug) { if (dbg) { dbg.remove(); dbg = null; } return; }
    if (!dbg || !dbg.isConnected) {
      dbg = document.createElement('pre');
      css(dbg, {
        position: 'fixed', top: '56px', right: '14px', zIndex: '2147483647', margin: '0',
        padding: '12px 14px',
        background: GLASS_MODAL_BG,
        backdropFilter: GLASS_BLUR, webkitBackdropFilter: GLASS_BLUR,
        border: 'none', boxShadow: GLASS_SHADOW,
        color: 'rgba(224,245,255,.95)', borderRadius: '16px',
        textShadow: '0 1px 3px rgba(0,0,0,.4)',
        font: `11.5px/1.5 ${MONO_FONT}`, pointerEvents: 'none',
        maxWidth: '380px', whiteSpace: 'pre-wrap', webkitFontSmoothing: 'antialiased'
      });
      mount(dbg);
    }
    if (!pad || !st || !st.lastSnap) { dbg.textContent = 'No controller reported yet.\nClick this page, then press a button.'; return; }
    const s = st.lastSnap;
    const pressed = s.btn.map((p, i) => (p ? i : null)).filter(i => i !== null).join(', ') || '-';
    const axes = s.axis.map((v, i) => `${i}:${v.toFixed(2)}`).join('  ');
    const hats = Object.keys(s.hat).filter(k => s.hat[k]).join(',') || '-';
    dbg.textContent =
      `${pad.id}\nmapping: ${pad.mapping || '(non-standard)'}\nbuttons pressed: ${pressed}\n` +
      `axes: ${axes}\nd-pad(hat): ${hats}\nlast action: ${lastInfo}`;
  }

  let activePadFamily = 'xbox';
  const PS_LABELS = {
    A: '✕', B: '○', X: '□', Y: '△',
    LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2',
    Back: 'Share', 'Back / View': 'Share / Create', Start: 'Options',
    L3: 'L3', R3: 'R3'
  };
  const btnLabel = k => (activePadFamily === 'ps' && PS_LABELS[k]) ? PS_LABELS[k] : k;

  let helpEl;
  function toggleHelp() {
    if (helpEl) { helpEl.remove(); helpEl = null; return; }
    const section = (title, first) =>
      `<div style="margin:${first ? '0' : '12px'} 0 5px;font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:rgba(235,235,245,.56)">${title}</div>`;
    const row = (keys, desc) =>
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:3.5px 0">` +
      `<span style="display:flex;align-items:center;gap:4px;flex:0 0 auto;white-space:nowrap">${keys}</span>` +
      `<span style="color:rgba(240,240,248,.90);font-size:12px;line-height:1.3;text-align:right">${desc}</span></div>`;
    helpEl = document.createElement('div');
    css(helpEl, {
      position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
      background: GLASS_MODAL_BG,
      backdropFilter: GLASS_MODAL_BLUR, webkitBackdropFilter: GLASS_MODAL_BLUR,
      border: 'none', boxShadow: '0 18px 50px rgba(0,0,0,.22)',
      color: 'rgba(255,255,255,.96)', padding: '20px 26px 16px', borderRadius: '24px',
      textShadow: '0 1px 4px rgba(0,0,0,.34)',
      width: '800px', maxWidth: 'calc(100vw - 28px)', boxSizing: 'border-box',
      font: `400 12.5px/1.38 ${UI_FONT}`, letterSpacing: '-0.01em',
      zIndex: '2147483647', pointerEvents: 'none', webkitFontSmoothing: 'antialiased'
    });
    const colLeft =
      section('Switch Tabs  —  anywhere on Instagram', true) +
      row(`${KBD(btnLabel('LB'))} ${KBD(btnLabel('RB'))}`, 'Home, Reels, Messages, Explore & Profile') +
      row(`${KBD(btnLabel('Back'))} ${KBD(btnLabel('B'))}`, 'Open or close this guide') +
      section('Reels') +
      row(`${KBD('Sticks ↕\uFE0E')} ${KBD('D-pad ↕\uFE0E')}`, 'Next / previous reel') +
      row(`${KBD('L3')}`, 'Toggle auto-scroll (press left stick)') +
      row(`${KBD(btnLabel('A'))} ${KBD(btnLabel('X'))} ${KBD(btnLabel('Y'))}`, 'Like · Mute · Save') +
      section('Home Feed  —  post by post') +
      row(`${KBD('Sticks ↕\uFE0E')} ${KBD('D-pad ↕\uFE0E')}`, 'Select next / previous post') +
      row(`${KBD(btnLabel('A'))} ${KBD(btnLabel('B'))}`, 'Like post · Open post & comments') +
      row(`${KBD('D-pad ◀\uFE0E ▶\uFE0E')}`, 'Carousel slide or seek 5s') +
      row(`${KBD(btnLabel('X'))} ${KBD(btnLabel('Y'))} ${KBD('R3')}`, 'Mute · Save · Share') +
      section('Explore & Profile Grids') +
      row(`${KBD('D-pad')} ${KBD('Sticks ↕\uFE0E')}`, 'Move highlight across the grid') +
      row(`${KBD(btnLabel('A'))} ${KBD(btnLabel('B'))}`, 'Open highlighted post or reel');
    const colRight =
      section(`Comments & Post Popup  —  ${btnLabel('B')} open / close`, true) +
      row(`${KBD('D-pad ↕\uFE0E')}`, 'Highlight each comment') +
      row(`${KBD(btnLabel('A'))}`, 'Like comment (or post if none picked)') +
      row(`${KBD('Sticks ↕\uFE0E')}`, 'Smoothly scroll comments') +
      section('Share  —  R3 (press right stick)') +
      row(`${KBD('D-pad ↕\uFE0E ◀\uFE0E ▶\uFE0E')}`, 'Highlight a person in grid') +
      row(`${KBD(btnLabel('B'))} ${KBD(btnLabel('A'))}`, 'Select person · Send to all selected') +
      section('Direct Messages') +
      row(`${KBD('D-pad ↕\uFE0E')} ${KBD(btnLabel('A'))}`, 'Pick & open DM · In chat: pick msg / reel') +
      row(`${KBD(btnLabel('A'))}`, 'In chat: like msg or open shared reel') +
      row(`${KBD(btnLabel('B'))} ${KBD('Sticks ↕\uFE0E')}`, 'Back to inbox · Scroll chat or inbox') +
      section('Playback & Audio') +
      row(`${KBD(btnLabel('Start'))}`, 'Play or pause video') +
      row(`${KBD(btnLabel('LT'))} ${KBD(btnLabel('RT'))}`, 'Volume down / up (hold to repeat)') +
      row(`${KBD('D-pad ◀\uFE0E ▶\uFE0E')}`, `Seek video ±${SEEK_SECONDS}s`);
    helpEl.innerHTML =
      `<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">` +
      `<div style="width:32px;height:32px;border-radius:10px;background:rgba(255,255,255,.10);border:none;display:flex;align-items:center;justify-content:center;color:#fff">${PAD_ICON}</div>` +
      `<div><div style="font-weight:600;font-size:16px;letter-spacing:-0.02em;line-height:1.15">IAC — Instagram I am cold</div>` +
      `<div style="font-size:11.5px;color:rgba(235,235,245,.66)">All other buttons pause while this guide is open</div></div></div>` +
      `<div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:start">` +
      `<div>${colLeft}</div><div>${colRight}</div></div>` +
      `<div style="margin-top:14px;font-size:11.5px;color:rgba(235,235,245,.68);text-align:center">` +
      `Click the top-right pill to remap buttons · Press ${KBD(btnLabel('B'))} or ${KBD(btnLabel('Back / View'))} to close</div>`;
    mount(helpEl);
  }

  function rumble(pad, strong = 0.35, weak = 0.6, ms = 90) {
    if (!settings.haptics) return;
    try {
      const a = pad.vibrationActuator;
      if (a && a.playEffect) {
        const p = a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak });
        if (p && p.catch) p.catch(() => {});
      }
    } catch (_) {}
  }

  /* ═════════════ DOM HELPERS ═════════════ */
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  function getActiveVideo(scope) {
    if (!scope) {
      const pm = getPostModal(performance.now());
      if (pm) scope = pm;
      else if (selectedPost && selectedPost.isConnected && getPageMode() === 'home') scope = selectedPost;
    }
    const list = (scope || document).querySelectorAll('video');
    let best = null, bestVis = 0;
    for (const v of list) {
      const r = v.getBoundingClientRect();
      const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      if (h * w > bestVis) { bestVis = h * w; best = v; }
    }
    return best;
  }

  function isVisible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  }

  const svgSelFor = labels => labels.map(l => `svg[aria-label="${l}"]`).join(',');
  const anySelFor = labels => labels.map(l =>
    `svg[aria-label="${l}"], button[aria-label="${l}"], [role="button"][aria-label="${l}"]`
  ).join(',');
  const selFor = svgSelFor;
  const ANCHOR_SELECTOR = anySelFor([...LABELS.like, ...LABELS.comment]);
  const CLOSE_SELECTOR = anySelFor(LABELS.close);
  const COMMENT_INPUT_SELECTOR =
    'textarea[placeholder*="comment" i], textarea[aria-label*="comment" i], input[placeholder*="comment" i], ' +
    '[contenteditable="true"][aria-label*="comment" i], [aria-label*="Add a comment" i]';

  function getReelRoot(video) {
    let el = video;
    while (el && el !== document.body) {
      if (el.querySelector(ANCHOR_SELECTOR)) return el;
      el = el.parentElement;
    }
    return document.body;
  }

  function getActionRoot() {
    const pm = getPostModal(performance.now());
    if (pm) return pm;
    if (getPageMode() === 'home' && selectedPost && selectedPost.isConnected) return selectedPost;
    const video = getActiveVideo();
    return video ? getReelRoot(video) : document.body;
  }

  function findAction(labels, opts = {}) {
    const root = opts.root || getActionRoot();
    const video = getActiveVideo(root);
    const excludePanel = opts.includeComments ? null : getCommentsPanel(performance.now());
    const rRect = video ? video.getBoundingClientRect() : root.getBoundingClientRect();
    const vMid = (rRect.top + rRect.bottom) / 2;
    const pick = (sel, skipPanel) => [...root.querySelectorAll(sel)]
      .filter(el => !(skipPanel && excludePanel && excludePanel.contains(el)))
      .map(el => ({ el, r: el.getBoundingClientRect() }))
      .filter(c => c.r.width > 0 && c.r.height > 0 && c.r.bottom > 0 && c.r.top < innerHeight && c.r.right > 0 && c.r.left < innerWidth);
    let cands = pick(svgSelFor(labels), true);
    if (!cands.length) cands = pick(anySelFor(labels), true);
    if (!cands.length && excludePanel) {
      // Single-reel pages place the main action bar inside the comments column; >=20px sort still avoids tiny comment hearts
      cands = pick(svgSelFor(labels), false);
      if (!cands.length) cands = pick(anySelFor(labels), false);
    }
    cands.sort((a, b) => {
      const sa = a.r.width >= 20 ? 0 : 1, sb = b.r.width >= 20 ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return Math.abs((a.r.top + a.r.bottom) / 2 - vMid) - Math.abs((b.r.top + b.r.bottom) / 2 - vMid);
    });
    return cands.length ? cands[0].el : null;
  }

  function clickIcon(el) {
    const target = el.closest('[role="button"], button, a') || el.parentElement || el;
    if (typeof target.click === 'function') target.click();
    else target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }

  function isScrollable(el) {
    if (!(el instanceof HTMLElement)) return false;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return false;
    const oy = getComputedStyle(el).overflowY;
    return (oy === 'auto' || oy === 'scroll' || oy === 'overlay') && el.scrollHeight > el.clientHeight + 10;
  }
  function getScrollParent(el) {
    for (let p = el && el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (isScrollable(p) && p.clientHeight >= innerHeight * 0.4) return p;
    }
    return null;
  }

  /* ═════════════ ALL-TAB NAVIGATION (IAC) ═════════════ */
  let lastPath = location.pathname;
  let selectedPost = null, selectedGridTile = null, selectedThread = null, focusRing = null;
  let dmFocus = 'inbox', selectedDmItem = null, selectedDmKind = null, openedReelFromDm = false;
  let postModalCache = null, postModalCachedAt = -Infinity;

  function ensureFocusRing() {
    if (!focusRing || !focusRing.isConnected) {
      focusRing = document.createElement('div');
      css(focusRing, {
        position: 'fixed', pointerEvents: 'none', zIndex: '2147483645',
        borderRadius: '16px', background: 'rgba(255,255,255,.035)',
        boxShadow: '0 0 0 1.5px rgba(255,255,255,.42), 0 0 18px rgba(255,255,255,.06)',
        opacity: '0', transition: 'opacity .16s ease', boxSizing: 'border-box'
      });
      mount(focusRing);
    }
    return focusRing;
  }

  function hideFocusRing() {
    if (focusRing) focusRing.style.opacity = '0';
  }

  function drawFocusRing(el, clipEl, pad = 2, radius = 16) {
    if (!el || !el.isConnected) { hideFocusRing(); return; }
    const ring = ensureFocusRing();
    const r = el.getBoundingClientRect();
    const clip = clipEl ? clipEl.getBoundingClientRect() : { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
    const clipRight = clipEl && isScrollable(clipEl) ? clip.left + clipEl.clientWidth : clip.right;
    const top = Math.max(r.top - pad, clip.top, 0);
    const bottom = Math.min(r.bottom + pad, clip.bottom, innerHeight);
    const left = Math.max(r.left - pad, clip.left, 0);
    const right = Math.min(r.right + pad, clipRight, innerWidth);
    if (bottom - top < 20 || right - left < 24) { ring.style.opacity = '0'; return; }
    ring.style.borderRadius = `${radius}px`;
    ring.style.top = `${top}px`;
    ring.style.left = `${left}px`;
    ring.style.width = `${right - left}px`;
    ring.style.height = `${bottom - top}px`;
    ring.style.opacity = '1';
  }

  function getPostVisualBounds(post) {
    const pr = post.getBoundingClientRect();
    let minL = Infinity, maxR = -Infinity, minT = Infinity, maxB = -Infinity;
    const include = el => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      let left = r.left, right = r.right, top = r.top, bottom = r.bottom;
      // Clip against overflow-hidden ancestors inside the post (e.g. offscreen carousel slides)
      for (let p = el.parentElement; p && p !== post; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (st.overflowX === 'hidden' || st.overflowX === 'clip' || st.overflowX === 'auto' || st.overflowX === 'scroll') {
          const cr = p.getBoundingClientRect();
          left = Math.max(left, cr.left);
          right = Math.min(right, cr.right);
        }
        if (st.overflowY === 'hidden' || st.overflowY === 'clip' || st.overflowY === 'auto' || st.overflowY === 'scroll') {
          const cr = p.getBoundingClientRect();
          top = Math.max(top, cr.top);
          bottom = Math.min(bottom, cr.bottom);
        }
      }
      if (right - left <= 2 || bottom - top <= 2) return;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return;
      if (left < minL) minL = left;
      if (right > maxR) maxR = right;
      if (top < minT) minT = top;
      if (bottom > maxB) maxB = bottom;
    };
    for (const el of post.querySelectorAll('img, video, canvas, svg, textarea, input')) {
      const r = el.getBoundingClientRect();
      if (r.width >= 12 && r.height >= 12) include(el);
    }
    for (const el of post.querySelectorAll('span, p, a, h1, h2, h3, time, button, [role="button"]')) {
      if (el.childElementCount > 0) continue;
      if (!(el.textContent || '').trim()) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= 4 && r.height >= 8) include(el);
    }
    if (!isFinite(minL)) return { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom };
    return { left: minL, right: maxR, top: minT, bottom: maxB };
  }

  function drawHomePostRing(post) {
    if (!post || !post.isConnected) { hideFocusRing(); return; }
    const posts = getHomePosts();
    const idx = posts.indexOf(post);
    const b = getPostVisualBounds(post);
    const padX = 12, padTop = 10, padBot = 12;
    let top = b.top - padTop;
    let bottom = b.bottom + padBot;
    // Clamp strictly away from adjacent posts' actual visual bounds
    if (idx > 0) {
      const prev = getPostVisualBounds(posts[idx - 1]);
      const midTop = (prev.bottom + b.top) / 2;
      top = Math.max(top, Math.min(midTop + 3, b.top - 2));
    }
    if (idx >= 0 && idx < posts.length - 1) {
      const next = getPostVisualBounds(posts[idx + 1]);
      const midBot = (b.bottom + next.top) / 2;
      bottom = Math.min(bottom, Math.max(midBot - 3, b.bottom + 2));
    }
    const left = Math.max(b.left - padX, 2);
    const right = Math.min(b.right + padX, innerWidth - 2);
    const visTop = Math.max(top, 2);
    const visBot = Math.min(bottom, innerHeight - 2);
    if (visBot - visTop < 20 || right - left < 24) { hideFocusRing(); return; }
    const ring = ensureFocusRing();
    ring.style.borderRadius = '16px';
    ring.style.top = `${visTop}px`;
    ring.style.left = `${left}px`;
    ring.style.width = `${right - left}px`;
    ring.style.height = `${visBot - visTop}px`;
    ring.style.opacity = '1';
  }

  function clearPageSelections() {
    selectedPost = null;
    selectedGridTile = null;
    selectedThread = null;
    selectedDmItem = null;
    selectedDmKind = null;
    dmFocus = 'inbox';
    hideFocusRing();
  }

  function getHomePosts() {
    const articles = [...document.querySelectorAll('article')].filter(a => {
      if (a.closest('div[role="dialog"]')) return false;
      const r = a.getBoundingClientRect();
      return r.width >= 240 && r.height >= 120;
    });
    const posts = [...articles];
    const seen = new Set(articles);
    const main = document.querySelector('main') || document.body;
    // Also capture non-<article> sponsored/ad post units on the Home feed
    for (const el of main.querySelectorAll('span, div')) {
      if (el.childElementCount !== 0) continue;
      if ((el.textContent || '').trim() !== 'Sponsored') continue;
      if (el.closest('article, nav, div[role="dialog"]')) continue;
      let p = el.parentElement;
      while (p && p !== main && p !== document.body && p !== document.documentElement) {
        if (articles.some(a => p.contains(a))) break;
        const pr = p.getBoundingClientRect();
        if (pr.height > innerHeight * 2.2) break;
        const hasAction = !!p.querySelector(ANCHOR_SELECTOR);
        const hasMedia = !!p.querySelector('video') || [...p.querySelectorAll('img')].some(im => {
          const ir = im.getBoundingClientRect();
          return ir.width >= 180 && ir.height >= 140;
        });
        if (hasAction && hasMedia && pr.width >= 240 && pr.height >= 180) {
          if (!seen.has(p) && !posts.some(x => x.contains(p) || p.contains(x))) {
            seen.add(p);
            posts.push(p);
          }
          break;
        }
        p = p.parentElement;
      }
    }
    posts.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return posts;
  }

  function getGridTiles() {
    const tiles = [...document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')].filter(a => {
      if (a.closest('article') || a.closest('nav') || a.closest('div[role="dialog"]')) return false;
      const r = a.getBoundingClientRect();
      return r.width >= 80 && r.height >= 80;
    });
    const out = tiles.map(tile => {
      const r = tile.getBoundingClientRect();
      return { tile, r, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    });
    out.sort((a, b) => (Math.round(a.cy / 48) - Math.round(b.cy / 48)) || (a.cx - b.cx));
    return out;
  }

  function getPageMode() {
    const p = location.pathname;
    if (/^\/reels(\/|$)/.test(p)) return 'reels';
    if (/^\/(reel|p)\//.test(p)) return 'post';
    if (/^\/direct(\/|$)/.test(p)) return 'messages';
    if (p === '/' || p === '') return 'home';
    if (getHomePosts().length) return 'home';
    if (getGridTiles().length >= 2) return 'grid';
    return 'generic';
  }

  function normPath(pathname) {
    if (!pathname || pathname === '/') return '/';
    return pathname.endsWith('/') ? pathname : pathname + '/';
  }

  function labelForTab(a, path) {
    if (path === '/') return 'Home';
    if (path === '/reels/') return 'Reels';
    if (path.startsWith('/direct/')) return 'Messages';
    if (path === '/explore/') return 'Explore';
    const svg = a.querySelector('svg[aria-label]');
    const raw = (a.getAttribute('aria-label') || (svg && svg.getAttribute('aria-label')) || (a.innerText || '').split('\n')[0] || '').trim();
    if (raw) return raw.slice(0, 22);
    if (/^\/[^/]+\/$/.test(path)) return 'Profile';
    return path.replace(/\//g, '') || 'Tab';
  }

  function getNavTabs() {
    const scope = document.querySelector('nav') || document;
    let links = [...scope.querySelectorAll('a[href]')].filter(isVisible);
    if (links.length < 2 && scope !== document) {
      links = [...document.querySelectorAll('a[href]')].filter(a => isVisible(a) && a.getBoundingClientRect().left < 280);
    }
    const skip = /^\/(accounts|legal|about|developer|privacy|terms|p|reel|stories|directory|api|emails|session|direct\/t)(\/|$)/;
    const byPath = new Map();
    for (const a of links) {
      let u;
      try { u = new URL(a.getAttribute('href'), location.origin); } catch (_) { continue; }
      if (u.origin !== location.origin) continue;
      const np = normPath(u.pathname);
      if (skip.test(np)) continue;
      if (np === '/' && a.querySelector('svg[aria-label="Instagram"]') && byPath.has('/')) continue;
      const isLogo = np === '/' && !!a.querySelector('svg[aria-label="Instagram"]');
      const r = a.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.top < 0) continue;
      if (byPath.has(np)) {
        const prev = byPath.get(np);
        // Prefer the Home icon link over the brand wordmark
        if (prev.isLogo && !isLogo) byPath.set(np, { a, path: np, top: r.top, left: r.left, isLogo });
        continue;
      }
      const isKnown = np === '/' || np === '/reels/' || np === '/explore/' || np.startsWith('/direct/') || /^\/[^/]+\/$/.test(np);
      if (!isKnown) continue;
      if (np !== '/' && np !== '/reels/' && np !== '/explore/' && !np.startsWith('/direct/')) {
        const hasProfileHint = !!a.querySelector('img') || /profile/i.test(a.textContent || '') || /profile/i.test(a.getAttribute('aria-label') || '');
        if (!hasProfileHint) continue;
      }
      byPath.set(np, { a, path: np, top: r.top, left: r.left, isLogo });
    }
    const finalTabs = [...byPath.values()];
    finalTabs.sort((a, b) => a.top - b.top || a.left - b.left);
    return finalTabs.map(t => ({ el: t.a, path: t.path, label: labelForTab(t.a, t.path) }));
  }

  function closeOpenOverlays() {
    const sd = getShareDialog(performance.now(), true);
    if (sd) {
      const c = findVisibleClose(sd);
      if (c) clickIcon(c);
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      shareOpen = false; shareDialogCache = null; shareCachedAt = -Infinity; clearShareSelection();
    }
    const pm = getPostModal(performance.now(), true);
    if (pm) closePostModal(pm, true);
    clearCommentSelection();
    commentsOpen = false; panelCache = null; panelCachedAt = -Infinity;
    clearPageSelections();
  }

  function switchTab(dir) {
    const tabs = getNavTabs();
    if (!tabs.length) { toast('No navigation tabs found'); return; }
    const curPath = normPath(location.pathname);
    let idx = tabs.findIndex(t => {
      if (t.path === '/') return curPath === '/';
      if (t.path.startsWith('/direct/')) return curPath.startsWith('/direct/');
      if (t.path === '/reels/') return curPath.startsWith('/reels/') || curPath.startsWith('/reel/');
      if (t.path === '/explore/') return curPath.startsWith('/explore/');
      return curPath === t.path;
    });
    const nextIdx = idx < 0 ? (dir > 0 ? 0 : tabs.length - 1) : (idx + dir + tabs.length) % tabs.length;
    const target = tabs[nextIdx];
    closeOpenOverlays();
    clearPortraitReelsLayout();
    openedReelFromDm = false;
    if (typeof target.el.click === 'function') target.el.click();
    else target.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    lastInfo = `tab ${target.label}`;
    toast(`▸\uFE0E ${target.label}`);
  }

  function getPostModal(now = performance.now(), force = false) {
    if (!force && now - postModalCachedAt < 180 &&
        (!postModalCache || (postModalCache.isConnected && isVisible(postModalCache)))) {
      return postModalCache;
    }
    postModalCachedAt = now;
    const share = getShareDialog(now);
    let found = null;
    const dialogs = [...document.querySelectorAll('div[role="dialog"]')].filter(isVisible);
    for (let i = dialogs.length - 1; i >= 0; i--) {
      const d = dialogs[i];
      if (d === share) continue;
      const hasInput = !![...d.querySelectorAll(COMMENT_INPUT_SELECTOR)].find(isVisible);
      const hasMedia = !!d.querySelector('video') || [...d.querySelectorAll('img')].some(im => {
        const r = im.getBoundingClientRect();
        return r.width >= 180 && r.height >= 180;
      });
      const hasLargeLike = [...d.querySelectorAll(svgSelFor(LABELS.like))].some(s => s.getBoundingClientRect().width >= 20);
      if (hasInput || (hasMedia && hasLargeLike)) { found = d; break; }
    }
    if (found !== postModalCache) { clearCommentSelection(); cachedScroller = null; cachedScrollerPanel = null; panelCache = null; panelCachedAt = -Infinity; }
    postModalCache = found;
    return found;
  }

  function closePostModal(modal, silent = false) {
    let closeBtn = modal && findVisibleClose(modal);
    if (!closeBtn && modal) {
      // Instagram often puts the post modal's Close X on the outer backdrop portal wrapper
      let p = modal.parentElement;
      for (let i = 0; i < 3 && p && p !== document.body && p !== document.documentElement; i++, p = p.parentElement) {
        if (p.matches && p.matches('main, [role="main"]')) break;
        const c = findVisibleClose(p);
        if (c) { closeBtn = c; break; }
      }
    }
    if (closeBtn) {
      clickIcon(closeBtn);
      lastInfo = 'post closed (X)';
    } else {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      lastInfo = 'post closed (Esc)';
    }
    commentsOpen = false;
    panelCache = null;
    panelCachedAt = -Infinity;
    postModalCache = null;
    postModalCachedAt = -Infinity;
    clearCommentSelection();
    if (!silent) toast('Post closed');
  }

  function ensureHomePostSelected() {
    const posts = getHomePosts();
    if (!posts.length) { selectedPost = null; hideFocusRing(); return null; }
    if (selectedPost && selectedPost.isConnected && posts.includes(selectedPost)) return selectedPost;
    const mid = innerHeight / 2;
    let best = posts[0], bestDist = Infinity;
    for (const p of posts) {
      const r = p.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - mid);
      if (d < bestDist) { bestDist = d; best = p; }
    }
    selectedPost = best;
    return selectedPost;
  }

  function moveHomePost(dir) {
    const posts = getHomePosts();
    if (!posts.length) {
      window.scrollBy({ top: dir * Math.round(innerHeight * 0.78), behavior: 'smooth' });
      return;
    }
    let idx = posts.indexOf(selectedPost);
    if (idx < 0) {
      ensureHomePostSelected();
      idx = posts.indexOf(selectedPost);
    } else if ((dir > 0 && idx >= posts.length - 1) || (dir < 0 && idx <= 0 && window.scrollY > 40)) {
      // Past the last/first mounted post (e.g. an ad unit at the edge): scroll so Instagram loads the next post
      window.scrollBy({ top: dir * Math.round(innerHeight * 0.78), behavior: 'smooth' });
      lastInfo = dir > 0 ? 'home scroll load +' : 'home scroll load -';
      return;
    } else {
      idx = clamp(idx + dir, 0, posts.length - 1);
    }
    selectedPost = posts[idx];
    const pRect = selectedPost.getBoundingClientRect();
    const align = pRect.height > innerHeight * 0.85 ? 'start' : 'center';
    try { selectedPost.scrollIntoView({ block: align, behavior: 'smooth' }); } catch (_) {}
    drawHomePostRing(selectedPost);
    lastInfo = `post ${idx + 1}/${posts.length}`;
  }

  function openSelectedPostComments() {
    const post = ensureHomePostSelected();
    if (!post) { toast('No post selected'); return; }
    const btn = findAction(LABELS.comment, { root: post });
    if (btn) {
      clickIcon(btn);
      commentsOpen = true;
      commentsOpenedAt = performance.now();
      postModalCache = null;
      postModalCachedAt = -Infinity;
      panelCache = null;
      panelCachedAt = -Infinity;
      hideFocusRing();
      clearCommentSelection();
      lastInfo = 'post modal opened';
      toast(`≡ Post open (D-pad comments · ${btnLabel('B')} back)`);
    } else toast('Comments button not found');
  }

  function moveGridSelection(dirX, dirY) {
    const items = getGridTiles();
    if (!items.length) return;
    const idx = items.findIndex(it => it.tile === selectedGridTile);
    let chosen;
    if (idx < 0) {
      chosen = items[0];
    } else if (dirX !== 0) {
      chosen = items[clamp(idx + dirX, 0, items.length - 1)];
    } else {
      const cur = items[idx];
      const candidates = items.filter(it => dirY > 0 ? it.cy > cur.cy + 24 : it.cy < cur.cy - 24);
      if (!candidates.length) chosen = cur;
      else {
        const minDy = Math.min(...candidates.map(it => Math.abs(it.cy - cur.cy)));
        const row = candidates.filter(it => Math.abs(Math.abs(it.cy - cur.cy) - minDy) <= 36);
        row.sort((a, b) => Math.abs(a.cx - cur.cx) - Math.abs(b.cx - cur.cx));
        chosen = row[0];
      }
    }
    selectedGridTile = chosen.tile;
    try { selectedGridTile.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    drawFocusRing(selectedGridTile, null, 2, 10);
    lastInfo = `grid ${items.indexOf(chosen) + 1}/${items.length}`;
  }

  function openSelectedGridTile() {
    if (!selectedGridTile || !selectedGridTile.isConnected) {
      const items = getGridTiles();
      if (!items.length) return;
      selectedGridTile = items[0].tile;
    }
    hideFocusRing();
    selectedGridTile.click();
    commentsOpen = false;
    postModalCache = null;
    postModalCachedAt = -Infinity;
    lastInfo = 'grid item opened';
  }

  function getMessageThreads() {
    const nav = document.querySelector('nav');
    const maxRight = Math.min(500, innerWidth * 0.5);
    const links = [...document.querySelectorAll('a[href*="/direct/t/"]')].filter(a => {
      if (nav && nav.contains(a)) return false;
      const r = a.getBoundingClientRect();
      return r.width >= 120 && r.height >= 44 && r.height <= 140 && r.left < maxRight;
    });
    if (links.length) {
      links.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      return links;
    }
    // Fallback: avatar rows in the left inbox pane
    const imgs = [...document.querySelectorAll('img')].filter(img => {
      if (nav && nav.contains(img)) return false;
      const r = img.getBoundingClientRect();
      return r.width >= 32 && r.width <= 76 && r.height >= 32 && r.height <= 76 && r.left < maxRight;
    });
    const countImgs = node => {
      let c = 0;
      for (const im of imgs) { if (node.contains(im)) { c++; if (c > 1) return c; } }
      return c;
    };
    const seen = new Set();
    const rows = [];
    for (const img of imgs) {
      let row = img.closest('[role="button"], button, a, [role="listitem"]');
      if (!row || countImgs(row) > 1 || row.getBoundingClientRect().height > 140 || row.getBoundingClientRect().width < 120) continue;
      if (nav && nav.contains(row)) continue;
      if (seen.has(row)) continue;
      if (!(row.innerText || '').trim()) continue;
      seen.add(row);
      rows.push(row);
    }
    rows.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return rows;
  }

  function findMessagesScroller(threads, pane = 'chat') {
    const sampleLeft = threads.length ? threads[0].getBoundingClientRect().right - 20 : Math.min(360, innerWidth * 0.4);
    const cands = [...document.querySelectorAll('div, ul, section')].filter(el => {
      if (!isScrollable(el) || !isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.height < 120) return false;
      return pane === 'chat' ? r.left >= sampleLeft : r.left < sampleLeft;
    });
    cands.sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    });
    return cands.length ? cands[0] : null;
  }

  function moveThreadSelection(dir) {
    const threads = getMessageThreads();
    if (!threads.length) return;
    let idx = threads.indexOf(selectedThread);
    if (idx < 0) idx = dir > 0 ? 0 : threads.length - 1;
    else idx = clamp(idx + dir, 0, threads.length - 1);
    selectedThread = threads[idx];
    try { selectedThread.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    const listSc = findMessagesScroller(threads, 'list');
    drawFocusRing(selectedThread, listSc, 2, 12);
    lastInfo = `chat ${idx + 1}/${threads.length}`;
  }

  function openSelectedThread(pad) {
    const threads = getMessageThreads();
    if (!threads.length) { toast('No conversations found'); return; }
    if (!selectedThread || !selectedThread.isConnected || !threads.includes(selectedThread)) selectedThread = threads[0];
    if (typeof selectedThread.click === 'function') selectedThread.click();
    else selectedThread.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    dmFocus = 'chat';
    selectedDmItem = null;
    selectedDmKind = null;
    hideFocusRing();
    rumble(pad, 0.15, 0.35, 50);
    const name = ((selectedThread.innerText || '').split('\n').map(s => s.trim()).find(Boolean) || '').slice(0, 22);
    lastInfo = name ? `opened ${name}` : 'opened chat';
    toast(name ? `≡ ${name} (D-pad msgs · ${btnLabel('B')} inbox)` : `≡ Chat open (D-pad msgs · ${btnLabel('B')} inbox)`);
  }

  function backToDmInbox() {
    dmFocus = 'inbox';
    selectedDmItem = null;
    selectedDmKind = null;
    const threads = getMessageThreads();
    if (threads.length) {
      if (!selectedThread || !selectedThread.isConnected || !threads.includes(selectedThread)) {
        selectedThread = threads[0];
      }
      try { selectedThread.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
      drawFocusRing(selectedThread, findMessagesScroller(threads, 'list'), 2, 12);
    } else {
      hideFocusRing();
    }
    lastInfo = 'dm inbox';
    toast('≡ Inbox');
  }

  function getChatItems(chatSc) {
    if (!chatSc) return [];
    const nav = document.querySelector('nav');
    const items = [];
    const reels = [];
    const addItem = (el, kind) => {
      if (!el || (nav && nav.contains(el))) return;
      if (el.closest('textarea, input, [contenteditable="true"]')) return;
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 20) return;
      if (items.some(x => x.el === el || x.el.contains(el))) return;
      // Drop any child previously added that sits inside this larger card
      for (let i = items.length - 1; i >= 0; i--) {
        if (el.contains(items[i].el)) items.splice(i, 1);
      }
      items.push({ el, kind, top: r.top, left: r.left });
      if (kind === 'reel') reels.push(el);
    };

    // 1) Shared Reels / Posts inside the chat pane
    for (const a of chatSc.querySelectorAll('a[href*="/reel/"], a[href*="/p/"]')) {
      const r = a.getBoundingClientRect();
      if (r.width >= 60 && r.height >= 36) addItem(a, 'reel');
    }
    for (const btn of chatSc.querySelectorAll('[role="button"]')) {
      if (reels.some(rl => rl.contains(btn) || btn.contains(rl))) continue;
      if (btn.querySelector('video')) {
        const r = btn.getBoundingClientRect();
        if (r.width >= 80 && r.height >= 80) addItem(btn, 'reel');
        continue;
      }
      const bigImg = [...btn.querySelectorAll('img')].find(im => {
        const ir = im.getBoundingClientRect();
        return ir.width >= 100 && ir.height >= 100;
      });
      if (bigImg) addItem(btn, 'reel');
    }

    // 2) Message bubbles (sent by them OR sent by you)
    const dirNodes = [...chatSc.querySelectorAll('div[dir="auto"]')].filter(el => {
      if (reels.some(rl => rl.contains(el))) return false;
      if (el.closest('textarea, input, [contenteditable="true"], [role="heading"], h1, h2, h3')) return false;
      const txt = (el.innerText || el.textContent || '').trim();
      if (!txt) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 16 && r.height >= 16 && r.height <= 420;
    });
    const allMsgAnchors = [...reels, ...dirNodes];
    for (const d of dirNodes) {
      let target = d;
      let p = d.parentElement;
      for (let i = 0; i < 3 && p && p !== chatSc && p !== document.body; i++, p = p.parentElement) {
        if (p.matches && p.matches('[role="row"], [role="gridcell"]')) break;
        const pr = p.getBoundingClientRect();
        if (pr.width > chatSc.clientWidth * 0.85 || pr.height > d.getBoundingClientRect().height + 80) break;
        let count = 0;
        for (const a of allMsgAnchors) { if (p.contains(a)) { count++; if (count > 1) break; } }
        if (count > 1) break;
        target = p;
      }
      addItem(target, 'message');
    }
    // Fallback for photo/sticker/row-only messages
    if (!items.length) {
      for (const row of chatSc.querySelectorAll('[role="row"]')) {
        const r = row.getBoundingClientRect();
        if (r.width >= 40 && r.height >= 24 && r.height <= 420 && (row.innerText || '').trim()) {
          addItem(row, 'message');
        }
      }
    }

    items.sort((a, b) => a.top - b.top || a.left - b.left);
    return items;
  }

  function moveDmItemSelection(dir) {
    const threads = getMessageThreads();
    const chatSc = findMessagesScroller(threads, 'chat');
    if (!chatSc) return;
    const items = getChatItems(chatSc);
    if (!items.length) {
      chatSc.scrollBy({ top: dir * 200, behavior: 'smooth' });
      return;
    }
    let idx = items.findIndex(it => it.el === selectedDmItem || (selectedDmItem && (it.el.contains(selectedDmItem) || selectedDmItem.contains(it.el))));
    if (idx < 0) {
      const clip = chatSc.getBoundingClientRect();
      if (dir < 0) {
        let lastVis = -1;
        for (let i = items.length - 1; i >= 0; i--) {
          const r = items[i].el.getBoundingClientRect();
          if (r.bottom > clip.top + 8 && r.top < clip.bottom - 8) { lastVis = i; break; }
        }
        idx = lastVis >= 0 ? lastVis : items.length - 1;
      } else {
        let firstVis = items.findIndex(it => {
          const r = it.el.getBoundingClientRect();
          return r.bottom > clip.top + 8 && r.top < clip.bottom - 8;
        });
        idx = firstVis >= 0 ? firstVis : items.length - 1;
      }
    } else {
      idx = clamp(idx + dir, 0, items.length - 1);
    }
    const chosen = items[idx];
    selectedDmItem = chosen.el;
    selectedDmKind = chosen.kind;
    try { chosen.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    drawFocusRing(chosen.el, chatSc, 4, chosen.kind === 'reel' ? 14 : 16);
    lastInfo = `${chosen.kind} ${idx + 1}/${items.length}`;
  }

  function activateDmItem(pad) {
    const threads = getMessageThreads();
    const chatSc = findMessagesScroller(threads, 'chat');
    if (!selectedDmItem || !selectedDmItem.isConnected) {
      moveDmItemSelection(-1);
      if (!selectedDmItem) return;
    }
    const el = selectedDmItem;
    if (selectedDmKind === 'reel') {
      openedReelFromDm = true;
      hideFocusRing();
      if (typeof el.click === 'function') el.click();
      else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      postModalCache = null;
      postModalCachedAt = -Infinity;
      commentsOpen = false;
      rumble(pad, 0.2, 0.35, 60);
      lastInfo = 'dm reel opened';
      return;
    }
    // Message bubble: hover first, click any visible heart button, otherwise double-click to toggle like reaction
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy) || el;
    const evBase = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, view: window };
    hit.dispatchEvent(new MouseEvent('mouseover', evBase));
    hit.dispatchEvent(new MouseEvent('mouseenter', { ...evBase, bubbles: false }));
    const beforeHeart = (el.parentElement || el).textContent || '';
    const hadLike = /❤|♥/.test(beforeHeart);
    hit.dispatchEvent(new MouseEvent('dblclick', { ...evBase, detail: 2 }));
    rumble(pad, 0.2, 0.4, 65);
    lastInfo = 'dm message liked';
    setTimeout(() => {
      if (!el.isConnected) return;
      const afterHeart = (el.parentElement || el).textContent || '';
      const hasLike = /❤|♥/.test(afterHeart);
      if (hasLike && !hadLike) toast('♥\uFE0E Message liked');
      else if (!hasLike && hadLike) toast('♡ Message unliked');
      else toast('♥\uFE0E Reaction toggled');
    }, 150);
    if (chatSc) drawFocusRing(el, chatSc, 4, 16);
  }

  function clickCarouselArrow(dir) {
    const root = getActionRoot();
    const labels = dir > 0 ? ['Next'] : ['Go back', 'Previous'];
    const btn = findAction(labels, { root, includeComments: false });
    if (!btn) return false;
    clickIcon(btn);
    lastInfo = dir > 0 ? 'carousel next' : 'carousel prev';
    return true;
  }

  /* ═════════════ NAVIGATION (the important bit) ═════════════ */
  let lastFeedScroller = null;

  function findLargeScrollers() {
    const nav = document.querySelector('nav');
    const cands = [...document.querySelectorAll('div, main, section')].filter(el => {
      if (!isScrollable(el) || !isVisible(el)) return false;
      if (nav && nav.contains(el)) return false;
      if (el.closest('div[role="dialog"]')) return false;
      const r = el.getBoundingClientRect();
      return r.height >= innerHeight * 0.45 && r.width >= innerWidth * 0.25;
    });
    cands.sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    });
    return cands;
  }

  function findReelsScroller() {
    const v = getActiveVideo();
    if (v) {
      const r = v.getBoundingClientRect();
      const visH = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      const visW = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      if (visH * visW >= 15000) {
        const sc = getScrollParent(v);
        if (sc) { lastFeedScroller = sc; return sc; }
      }
    }
    if (lastFeedScroller && lastFeedScroller.isConnected && isScrollable(lastFeedScroller)) {
      return lastFeedScroller;
    }
    const large = findLargeScrollers();
    if (large.length) { lastFeedScroller = large[0]; return large[0]; }
    return null;
  }

  function findReelSlots(sc) {
    if (!sc) return [];
    let cur = sc;
    for (let depth = 0; depth < 4 && cur; depth++) {
      const kids = [...cur.children].filter(el => {
        if (!(el instanceof HTMLElement)) return false;
        const r = el.getBoundingClientRect();
        return r.height >= innerHeight * 0.45 && r.width >= 180;
      });
      if (kids.length >= 2) {
        kids.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        return kids;
      }
      if (cur.children.length === 1) cur = cur.children[0];
      else break;
    }
    return [];
  }

  function pressArrow(dir, extraTarget) {
    const key = dir > 0 ? 'ArrowDown' : 'ArrowUp';
    const kc = dir > 0 ? 40 : 38;
    const init = { key, code: key, keyCode: kc, which: kc, bubbles: true, cancelable: true, composed: true, view: window };
    const target = document.body || document.documentElement;
    target.dispatchEvent(new KeyboardEvent('keydown', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
    if (extraTarget && extraTarget !== target) {
      extraTarget.dispatchEvent(new KeyboardEvent('keydown', init));
      extraTarget.dispatchEvent(new KeyboardEvent('keyup', init));
    }
  }

  function scrollSnapshot() {
    const v = getActiveVideo();
    const sc = findReelsScroller();
    return { v, sc, top: sc ? sc.scrollTop : window.scrollY, src: v ? (v.currentSrc || v.src || '') : '' };
  }
  function didMove(b) {
    const sc = b.sc && b.sc.isConnected ? b.sc : null;
    const top = sc ? sc.scrollTop : window.scrollY;
    // Require meaningful movement so CSS scroll-snap bounce-backs on ads don't fool us
    if (Math.abs(top - b.top) > Math.max(40, innerHeight * 0.15)) return true;
    const v = getActiveVideo();
    if (v && b.v && v !== b.v) return true;
    if (v && b.v && (v.currentSrc || v.src || '') !== b.src) return true;
    if (!b.v && v) {
      const r = v.getBoundingClientRect();
      const visH = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (visH >= innerHeight * 0.35) return true;
    }
    return false;
  }

  let navTimer = null;

  // Tries each strategy in order; moves on only if the page genuinely moved past the current reel/ad.
  function navigateReel(dir) {
    clearTimeout(navTimer);
    navTimer = null;
    const before = scrollSnapshot();
    const tag = dir > 0 ? 'next' : 'prev';
    const step = before.sc
      ? Math.max(before.sc.clientHeight, Math.round(innerHeight * 0.85))
      : Math.round(innerHeight * 0.9);
    const strategies = [];

    if (before.sc) {
      strategies.push(['reel slot', () => {
        const slots = findReelSlots(before.sc);
        if (!slots.length) {
          before.sc.scrollBy({ top: dir * step, behavior: 'smooth' });
          return;
        }
        const scRect = before.sc.getBoundingClientRect();
        const mid = (scRect.top + scRect.bottom) / 2;
        let idx = 0, bestDist = Infinity;
        for (let i = 0; i < slots.length; i++) {
          const r = slots[i].getBoundingClientRect();
          const d = Math.abs((r.top + r.bottom) / 2 - mid);
          if (d < bestDist) { bestDist = d; idx = i; }
        }
        const nxt = slots[idx + dir];
        if (nxt) nxt.scrollIntoView({ behavior: 'smooth', block: 'center' });
        else before.sc.scrollBy({ top: dir * step, behavior: 'smooth' });
      }]);
      strategies.push(['scroll container', () =>
        before.sc.scrollBy({ top: dir * (step + 24), behavior: 'smooth' })]);
    }
    strategies.push(['arrow + wheel', () => {
      pressArrow(dir, before.sc);
      const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2) || before.sc || document.body;
      if (hit) hit.dispatchEvent(new WheelEvent('wheel', { deltaY: dir * step, deltaMode: 0, bubbles: true, cancelable: true, view: window }));
    }]);
    strategies.push(['force jump', () => {
      const target = before.sc && before.sc.isConnected ? before.sc : null;
      if (target) {
        target.scrollTop = before.top + dir * (step + 80);
      } else {
        window.scrollBy({ top: dir * (step + 80), behavior: 'auto' });
      }
      if (!didMove(before)) {
        for (const alt of findLargeScrollers()) {
          if (alt === target) continue;
          alt.scrollTop += dir * Math.max(alt.clientHeight + 60, innerHeight);
          break;
        }
      }
    }]);

    let n = 0;
    const attempt = () => {
      const [name, run] = strategies[n];
      lastInfo = `${tag} via ${name}`;
      try { run(); } catch (e) { console.warn(TAG, name, e); }
      n++;
      if (n < strategies.length) {
        navTimer = setTimeout(() => { if (!didMove(before)) attempt(); }, 400);
      }
    };
    attempt();
  }

  /* ═════════════ PORTRAIT REELS LAYOUT ═════════════ */
  const PORTRAIT_STYLE_ID = 'iac-portrait-reels-style';
  let lastPortraitSync = -Infinity;
  let lastPortraitPath = location.pathname;
  let portraitActive = false;

  function isReelsFeedPath(pathname = location.pathname) {
    return /^\/reels(\/|$)/.test(pathname);
  }

  function hasVisibleHomeArticle() {
    for (const a of document.querySelectorAll('article')) {
      if (a.closest('div[role="dialog"], nav, [aria-hidden="true"]')) continue;
      const st = getComputedStyle(a);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const r = a.getBoundingClientRect();
      if (r.width >= 240 && r.height >= 120) return true;
    }
    return false;
  }

  function ensurePortraitReelsStyle() {
    let style = document.getElementById(PORTRAIT_STYLE_ID);
    if (style) return style;
    style = document.createElement('style');
    style.id = PORTRAIT_STYLE_ID;
    style.textContent = `
      [data-iac-portrait-reels="1"] {
        scroll-snap-type: y mandatory !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        overflow-x: hidden !important;
      }
      html[data-iac-portrait-reels-root="1"] {
        scroll-snap-type: y mandatory !important;
        overflow-x: hidden !important;
      }
      [data-iac-portrait-list="1"] {
        gap: 0 !important;
        row-gap: 0 !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
      }
      [data-iac-portrait-slot="col"] {
        box-sizing: border-box !important;
        position: relative !important;
        left: var(--iac-slot-shift-x, 0px) !important;
        min-height: var(--iac-portrait-reel-h, 100dvh) !important;
        height: auto !important;
        margin-top: 0 !important;
        margin-bottom: 0 !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        flex-shrink: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: center !important;
        scroll-snap-align: start !important;
        scroll-snap-stop: always !important;
      }
      [data-iac-portrait-slot="row"] {
        box-sizing: border-box !important;
        position: relative !important;
        left: var(--iac-slot-shift-x, 0px) !important;
        min-height: var(--iac-portrait-reel-h, 100dvh) !important;
        height: auto !important;
        margin-top: 0 !important;
        margin-bottom: 0 !important;
        padding-top: var(--iac-slot-pad, 0px) !important;
        padding-bottom: var(--iac-slot-pad, 0px) !important;
        flex-shrink: 0 !important;
        scroll-snap-align: start !important;
        scroll-snap-stop: always !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
    return style;
  }

  function clearPortraitReelsLayout() {
    const styleEl = document.getElementById(PORTRAIT_STYLE_ID);
    if (!portraitActive && !styleEl && !document.documentElement.hasAttribute('data-iac-portrait-reels-root')) return;
    portraitActive = false;
    if (styleEl) styleEl.remove();
    document.documentElement.removeAttribute('data-iac-portrait-reels-root');
    document.documentElement.style.removeProperty('--iac-portrait-reel-h');
    for (const el of document.querySelectorAll('[data-iac-portrait-reels], [data-iac-portrait-list], [data-iac-portrait-slot]')) {
      el.removeAttribute('data-iac-portrait-reels');
      el.removeAttribute('data-iac-portrait-list');
      el.removeAttribute('data-iac-portrait-slot');
      el.style.removeProperty('--iac-portrait-reel-h');
      el.style.removeProperty('--iac-slot-pad');
      el.style.removeProperty('--iac-slot-shift-x');
    }
  }

  function getLeftNavRight(slots) {
    const inSlot = el => slots.some(s => s.contains(el));
    const maxRailW = Math.min(280, innerWidth * 0.35);
    let rail = null;
    for (const n of document.querySelectorAll('nav, [role="navigation"]')) {
      if (!isVisible(n) || n.closest('div[role="dialog"]') || inSlot(n)) continue;
      const r = n.getBoundingClientRect();
      if (r.left <= 24 && r.width >= 32 && r.width <= maxRailW && r.height >= innerHeight * 0.35) {
        rail = n;
        break;
      }
    }
    if (!rail) {
      const seedLinks = [...document.querySelectorAll('a[href="/"], a[href^="/reels"], a[href^="/explore"], a[href^="/direct/"]')].filter(a => {
        if (!isVisible(a) || a.closest('div[role="dialog"]') || inSlot(a)) return false;
        const r = a.getBoundingClientRect();
        return r.left >= -4 && r.left <= 96 && r.right <= maxRailW;
      });
      for (const a of seedLinks) {
        for (let p = a.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
          if (inSlot(p)) break;
          const pos = getComputedStyle(p).position;
          const r = p.getBoundingClientRect();
          if ((pos === 'fixed' || pos === 'sticky') && r.left <= 24 && r.width >= 32 && r.width <= maxRailW && r.height >= innerHeight * 0.35) {
            rail = p;
            break;
          }
        }
        if (rail) break;
      }
      if (!rail && seedLinks.length >= 2) {
        let minTop = Infinity, maxBot = -Infinity, maxRight = 0;
        for (const a of seedLinks) {
          const r = a.getBoundingClientRect();
          if (r.top < minTop) minTop = r.top;
          if (r.bottom > maxBot) maxBot = r.bottom;
          if (r.right > maxRight) maxRight = r.right;
        }
        if (maxBot - minTop >= 120) return Math.min(maxRailW, Math.round(maxRight + 10));
      }
    }
    if (!rail) return 0;
    const railRect = rail.getBoundingClientRect();
    let edge = railRect.right;
    for (const ch of rail.querySelectorAll('a, button, [role="button"], svg, img')) {
      if (!isVisible(ch)) continue;
      const r = ch.getBoundingClientRect();
      if (r.left < -4 || r.right > railRect.right + 28) continue;
      if (r.right + 8 > edge) edge = r.right + 8;
    }
    return Math.min(maxRailW, Math.round(Math.max(0, edge)));
  }

  function getReelContentSpanX(slot) {
    let minL = Infinity, maxR = -Infinity;
    const add = r => {
      if (r.width <= 0 || r.height <= 0) return;
      if (r.left < minL) minL = r.left;
      if (r.right > maxR) maxR = r.right;
    };
    let hasMedia = false;
    for (const v of slot.querySelectorAll('video')) {
      const r = v.getBoundingClientRect();
      if (r.width >= 100 && r.height >= 100) { add(r); hasMedia = true; }
    }
    if (!hasMedia) {
      for (const im of slot.querySelectorAll('img')) {
        const r = im.getBoundingClientRect();
        if (r.width >= 150 && r.height >= 120) { add(r); hasMedia = true; }
      }
    }
    const actionSel = anySelFor([...LABELS.like, ...LABELS.comment, ...LABELS.share, ...LABELS.save]);
    for (const el of slot.querySelectorAll(actionSel)) {
      if (el.closest('div[role="dialog"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= 16 && r.width <= 64 && r.height >= 16 && r.height <= 64) add(r);
    }
    if (!isFinite(minL) || maxR <= minL) return null;
    return { left: minL, right: maxR, width: maxR - minL };
  }

  function isPortraitSlotCandidate(el) {
    if (!(el instanceof HTMLElement)) return false;
    if (el.matches('script, style, template, nav, header, footer, main, article, [role="dialog"]')) return false;
    if (el.closest('article, [aria-hidden="true"]') || el.querySelector('article')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const pos = cs.position;
    if (pos === 'absolute' || pos === 'fixed') return false;
    const r = el.getBoundingClientRect();
    if (r.width < 180) return false;
    if (el.querySelector('video') || el.querySelector(ANCHOR_SELECTOR)) return r.height >= 160;
    return r.height >= Math.min(260, innerHeight * 0.28);
  }

  function findPortraitReelsLayout() {
    if (!isReelsFeedPath() || hasVisibleHomeArticle()) return null;
    const nav = document.querySelector('nav');
    const videos = [...document.querySelectorAll('video')].filter(v => {
      if (nav && nav.contains(v)) return false;
      if (v.closest('div[role="dialog"], article, [aria-hidden="true"]')) return false;
      const st = getComputedStyle(v);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      const r = v.getBoundingClientRect();
      return r.width >= 120 && r.height >= 160;
    });
    videos.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

    const directChildContaining = (anc, node) => {
      let cur = node;
      while (cur && cur.parentElement && cur.parentElement !== anc) cur = cur.parentElement;
      return cur && cur.parentElement === anc ? cur : null;
    };

    let list = null;
    let slots = [];

    // Primary: find the shared vertical list holding multiple distinct Reel videos
    if (videos.length >= 2) {
      const v0 = videos[0];
      const r0 = v0.getBoundingClientRect();
      const v1 = videos.find(v => v !== v0 && Math.abs(v.getBoundingClientRect().top - r0.top) >= 80);
      if (v1) {
        let p = v0.parentElement;
        while (p && p !== document.documentElement) {
          if (p.contains(v1)) {
            if (p.closest('div[role="dialog"]') || (nav && nav.contains(p))) break;
            const c0 = directChildContaining(p, v0);
            const c1 = directChildContaining(p, v1);
            if (c0 && c1 && c0 !== c1) {
              const rc0 = c0.getBoundingClientRect(), rc1 = c1.getBoundingClientRect();
              const vertical = Math.abs(rc1.top - rc0.top) >= 120;
              const cx0 = rc0.left + rc0.width / 2, cx1 = rc1.left + rc1.width / 2;
              const aligned = Math.abs(cx1 - cx0) <= Math.max(rc0.width, rc1.width) * 0.6;
              if (vertical && aligned) {
                const cands = [...p.children].filter(isPortraitSlotCandidate);
                if (cands.length >= 2) {
                  list = p;
                  slots = cands;
                }
              }
            }
            break;
          }
          p = p.parentElement;
        }
      }
    }

    let sc = null;
    if (list) {
      sc = isScrollable(list) ? list : getScrollParent(list);
      if (!sc) {
        const candSc = findReelsScroller();
        if (candSc && candSc.contains(list)) sc = candSc;
      }
    } else {
      // Fallback: image/ad reel feed or single mounted reel
      sc = findReelsScroller();
      if (sc) {
        let cur = sc;
        let lastSingleList = null, lastSingleSlot = null;
        for (let depth = 0; depth < 4 && cur; depth++) {
          const kids = [...cur.children].filter(isPortraitSlotCandidate);
          if (kids.length >= 2) {
            kids.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
            const r0 = kids[0].getBoundingClientRect(), r1 = kids[1].getBoundingClientRect();
            if (Math.abs(r1.top - r0.top) >= 120) { list = cur; slots = kids; break; }
          } else if (kids.length === 1 && kids[0].querySelector('video') && kids[0].querySelector(ANCHOR_SELECTOR)) {
            if (cur.children.length === 1) {
              lastSingleList = cur;
              lastSingleSlot = kids[0];
              cur = kids[0];
              continue;
            }
            list = cur;
            slots = kids;
            break;
          }
          if (cur.children.length === 1) cur = cur.children[0];
          else break;
        }
        if (!list && lastSingleList && lastSingleSlot) {
          list = lastSingleList;
          slots = [lastSingleSlot];
        }
      } else if (videos.length === 1) {
        const root = getReelRoot(videos[0]);
        if (root && root !== document.body && root.parentElement && isPortraitSlotCandidate(root)) {
          list = root.parentElement;
          slots = [root];
        }
      }
    }

    if (!list || !slots.length) return null;
    return { sc, list, slots };
  }

  function syncPortraitReelsLayout(now = performance.now(), force = false) {
    if (location.pathname !== lastPortraitPath) {
      lastPortraitPath = location.pathname;
      force = true;
      if (!isReelsFeedPath(lastPortraitPath)) {
        lastFeedScroller = null;
        clearPortraitReelsLayout();
        return;
      }
    }
    if (!force && now - lastPortraitSync < 250) return;
    lastPortraitSync = now;
    if (!settings.enabled || !isReelsFeedPath() || getPageMode() !== 'reels' || innerHeight <= innerWidth || hasVisibleHomeArticle()) {
      clearPortraitReelsLayout();
      return;
    }
    const found = findPortraitReelsLayout();
    if (!found) {
      clearPortraitReelsLayout();
      return;
    }
    ensurePortraitReelsStyle();
    const { sc, list, slots } = found;
    const rawH = sc ? sc.clientHeight : innerHeight;
    const viewH = Math.round(Math.min(rawH || innerHeight, innerHeight));
    if (viewH < 300) {
      clearPortraitReelsLayout();
      return;
    }

    const hVal = `${viewH}px`;
    const activeSc = sc || null;
    const slotSet = new Set(slots);

    for (const el of document.querySelectorAll('[data-iac-portrait-reels]')) {
      if (el !== activeSc) {
        el.removeAttribute('data-iac-portrait-reels');
        el.style.removeProperty('--iac-portrait-reel-h');
      }
    }
    for (const el of document.querySelectorAll('[data-iac-portrait-list]')) {
      if (el !== list) el.removeAttribute('data-iac-portrait-list');
    }
    for (const el of document.querySelectorAll('[data-iac-portrait-slot]')) {
      if (!slotSet.has(el)) {
        el.removeAttribute('data-iac-portrait-slot');
        el.style.removeProperty('--iac-portrait-reel-h');
        el.style.removeProperty('--iac-slot-pad');
        el.style.removeProperty('--iac-slot-shift-x');
      }
    }

    if (activeSc) {
      document.documentElement.removeAttribute('data-iac-portrait-reels-root');
      document.documentElement.style.removeProperty('--iac-portrait-reel-h');
      if (activeSc.getAttribute('data-iac-portrait-reels') !== '1') activeSc.setAttribute('data-iac-portrait-reels', '1');
      if (activeSc.style.getPropertyValue('--iac-portrait-reel-h') !== hVal) {
        activeSc.style.setProperty('--iac-portrait-reel-h', hVal);
      }
    } else {
      if (document.documentElement.getAttribute('data-iac-portrait-reels-root') !== '1') {
        document.documentElement.setAttribute('data-iac-portrait-reels-root', '1');
      }
      if (document.documentElement.style.getPropertyValue('--iac-portrait-reel-h') !== hVal) {
        document.documentElement.style.setProperty('--iac-portrait-reel-h', hVal);
      }
    }

    if (list.getAttribute('data-iac-portrait-list') !== '1') list.setAttribute('data-iac-portrait-list', '1');

    const navRight = getLeftNavRight(slots);
    const scLeft = activeSc ? activeSc.getBoundingClientRect().left : 0;
    const scRight = activeSc ? scLeft + activeSc.clientWidth : document.documentElement.clientWidth;
    const availLeft = Math.max(scLeft, navRight);
    const availRight = scRight;
    const availW = availRight - availLeft;

    for (const slot of slots) {
      const cs = getComputedStyle(slot);
      const isMultiRow = (cs.display === 'flex' || cs.display === 'inline-flex') &&
        cs.flexDirection.startsWith('row') && slot.children.length >= 2;
      if (isMultiRow) {
        let maxChildH = 0;
        for (const ch of slot.children) {
          if (!(ch instanceof HTMLElement)) continue;
          const cps = getComputedStyle(ch).position;
          if (cps === 'absolute' || cps === 'fixed') continue;
          const chH = ch.getBoundingClientRect().height;
          if (chH > maxChildH) maxChildH = chH;
        }
        const pad = Math.max(0, Math.floor((viewH - maxChildH) / 2));
        const padVal = `${pad}px`;
        if (slot.getAttribute('data-iac-portrait-slot') !== 'row') slot.setAttribute('data-iac-portrait-slot', 'row');
        const prevPad = parseFloat(slot.style.getPropertyValue('--iac-slot-pad'));
        if (!isFinite(prevPad) || Math.abs(prevPad - pad) > 1) slot.style.setProperty('--iac-slot-pad', padVal);
      } else {
        if (slot.getAttribute('data-iac-portrait-slot') !== 'col') slot.setAttribute('data-iac-portrait-slot', 'col');
        slot.style.removeProperty('--iac-slot-pad');
      }
      if (slot.style.getPropertyValue('--iac-portrait-reel-h') !== hVal) {
        slot.style.setProperty('--iac-portrait-reel-h', hVal);
      }

      if (navRight > 0 && availW > 120) {
        const span = getReelContentSpanX(slot);
        if (span) {
          const prevShift = parseFloat(slot.style.getPropertyValue('--iac-slot-shift-x')) || 0;
          const natLeft = span.left - prevShift;
          const targetLeft = span.width <= availW ? availLeft + (availW - span.width) / 2 : availLeft;
          const shift = Math.round(targetLeft - natLeft);
          if (Math.abs(shift) <= 1) {
            if (prevShift !== 0) slot.style.removeProperty('--iac-slot-shift-x');
          } else if (Math.abs(shift - prevShift) > 1) {
            slot.style.setProperty('--iac-slot-shift-x', `${shift}px`);
          }
        }
      } else {
        slot.style.removeProperty('--iac-slot-shift-x');
      }
    }
    portraitActive = true;
  }

  /* ═════════════ ACTIONS ═════════════ */
  function doubleClickVideo() {
    const v = getActiveVideo();
    if (!v) return false;
    const r = v.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const target = document.elementFromPoint(x, y) || v;
    target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 2, view: window }));
    return true;
  }

  function getCommentLikeLabel(btn) {
    if (!btn || !btn.isConnected) return null;
    const svg = btn.matches && btn.matches('svg[aria-label]') ? btn : btn.querySelector('svg[aria-label="Like"], svg[aria-label="Unlike"]');
    if (svg) return svg.getAttribute('aria-label');
    return btn.getAttribute && btn.getAttribute('aria-label');
  }

  function likeReel(pad) {
    if (selectedCommentBtn && selectedCommentBtn.isConnected && getCommentsPanel(performance.now())) {
      clickIcon(selectedCommentBtn);
      lastInfo = 'like comment';
      rumble(pad);
      const target = selectedCommentBtn;
      setTimeout(() => {
        const label = getCommentLikeLabel(target);
        toast(label === 'Unlike' ? '♥\uFE0E Comment liked' : label === 'Like' ? '♡ Comment unliked' : 'Comment like toggled');
      }, 200);
      return;
    }
    const icon = findAction(LABELS.like);
    if (icon) {
      clickIcon(icon);
      lastInfo = 'like via button';
    } else if (doubleClickVideo()) {
      lastInfo = 'like via double-click';
      toast('♥\uFE0E Liked (double-tap)');
      rumble(pad);
      return;
    } else return toast('Like button not found');
    rumble(pad);
    setTimeout(() => {
      const now = findAction(LABELS.like);
      const label = now && now.getAttribute('aria-label');
      toast(label === 'Unlike' ? '♥\uFE0E Liked' : label === 'Like' ? '♡ Unliked' : 'Like toggled');
    }, 200);
  }

  let commentsOpen = false, commentsOpenedAt = 0;
  let panelCache = null, panelCachedAt = -Infinity, panelCacheVideo = null;
  let cachedScroller = null, cachedScrollerAt = -Infinity, cachedScrollerPanel = null;
  let selectedCommentBtn = null, selectedCommentRow = null, commentRing = null;

  function clearCommentSelection() {
    selectedCommentBtn = null;
    selectedCommentRow = null;
    if (commentRing) commentRing.style.opacity = '0';
  }

  function ensureCommentRing() {
    if (!commentRing || !commentRing.isConnected) {
      commentRing = document.createElement('div');
      css(commentRing, {
        position: 'fixed', pointerEvents: 'none', zIndex: '2147483646',
        borderRadius: '14px', background: 'rgba(255,255,255,.075)',
        boxShadow: '0 0 0 1px rgba(255,255,255,.22), 0 4px 18px rgba(0,0,0,.16)',
        opacity: '0', transition: 'opacity .16s ease', boxSizing: 'border-box',
        overflow: 'hidden'
      });
      mount(commentRing);
    }
    return commentRing;
  }

  function updateCommentRing(panel, scroller) {
    if (!selectedCommentRow || !selectedCommentRow.isConnected || !panel) {
      if (commentRing) commentRing.style.opacity = '0';
      return;
    }
    const ring = ensureCommentRing();
    const r = selectedCommentRow.getBoundingClientRect();
    const clip = (scroller || panel).getBoundingClientRect();
    const clipRight = scroller ? clip.left + scroller.clientWidth : clip.right;
    const top = Math.max(r.top, clip.top, 0);
    const bottom = Math.min(r.bottom, clip.bottom, innerHeight);
    const left = Math.max(r.left, clip.left, 0);
    const right = Math.min(r.right, clipRight, innerWidth);
    if (bottom - top < 8 || right - left < 24) {
      ring.style.opacity = '0';
      return;
    }
    const padX = Math.min(4, Math.max(0, left - clip.left));
    const padR = Math.min(4, Math.max(0, clipRight - right));
    ring.style.top = `${top}px`;
    ring.style.left = `${left - padX}px`;
    ring.style.width = `${right - left + padX + padR}px`;
    ring.style.height = `${bottom - top}px`;
    ring.style.opacity = '1';
  }

  function getCommentItems(panel, scroller) {
    const container = scroller || panel;
    if (!container) return [];
    const video = getActiveVideo();
    const seenBtns = new Set();
    const collect = (sel, maxW) => {
      const out = [];
      for (const el of container.querySelectorAll(sel)) {
        if (video && el.contains(video)) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || r.width >= maxW) continue;
        const btn = el.closest('[role="button"], button, a') || el;
        if (seenBtns.has(btn)) continue;
        seenBtns.add(btn);
        out.push({ btn, r });
      }
      return out;
    };
    let hearts = collect(svgSelFor(LABELS.like), 20);
    if (!hearts.length) hearts = collect(anySelFor(LABELS.like), 36);
    if (!hearts.length) return [];
    hearts.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
    const minRowW = Math.min(180, container.getBoundingClientRect().width * 0.55);
    const allBtns = hearts.map(h => h.btn);
    const seenRows = new Set();
    const items = [];
    for (const h of hearts) {
      const countHearts = node => {
        let c = 0;
        for (const b of allBtns) { if (node.contains(b)) { c++; if (c > 1) return c; } }
        return c;
      };
      let row = h.btn, fallback = h.btn;
      let p = h.btn.parentElement;
      let picked = false;
      while (p && p !== container && p !== document.body && p !== document.documentElement) {
        if (video && p.contains(video)) break;
        if (countHearts(p) > 1) break;
        fallback = p;
        const pr = p.getBoundingClientRect();
        if (pr.width >= minRowW && (p.textContent || '').trim().length > 0) {
          row = p;
          picked = true;
          break;
        }
        p = p.parentElement;
      }
      if (!picked) row = fallback;
      if (seenRows.has(row)) continue;
      seenRows.add(row);
      items.push({ btn: h.btn, row });
    }
    return items;
  }

  function moveCommentSelection(panel, scroller, dir) {
    const items = getCommentItems(panel, scroller);
    if (!items.length) {
      scrollCommentsStep(panel, dir);
      return;
    }
    let idx = items.findIndex(it => it.btn === selectedCommentBtn || it.row === selectedCommentRow);
    if (idx < 0) {
      const clip = (scroller || panel).getBoundingClientRect();
      const vis = items.findIndex(it => {
        const r = it.row.getBoundingClientRect();
        return r.bottom > clip.top + 8 && r.top < clip.bottom - 8;
      });
      if (dir > 0) idx = vis >= 0 ? vis : 0;
      else {
        let lastVis = -1;
        for (let i = items.length - 1; i >= 0; i--) {
          const r = items[i].row.getBoundingClientRect();
          if (r.bottom > clip.top + 8 && r.top < clip.bottom - 8) { lastVis = i; break; }
        }
        idx = lastVis >= 0 ? lastVis : items.length - 1;
      }
    } else {
      idx = clamp(idx + dir, 0, items.length - 1);
    }
    const chosen = items[idx];
    selectedCommentBtn = chosen.btn;
    selectedCommentRow = chosen.row;
    try { chosen.row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    updateCommentRing(panel, scroller);
    lastInfo = `comment ${idx + 1}/${items.length}`;
  }

  function findVisibleClose(container) {
    if (!container) return null;
    return [...container.querySelectorAll(CLOSE_SELECTOR)].find(isVisible) || null;
  }

  function climbCommentsPanel(start, video) {
    let best = start;
    let p = start && start.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      if (video && p.contains(video)) break;
      if (p.tagName === 'ARTICLE' || p.matches('main, [role="main"]')) break;
      best = p;
      if (p.getAttribute('role') === 'dialog') break;
      p = p.parentElement;
    }
    return best;
  }

  function getCommentsPanel(now = performance.now(), force = false) {
    const modal = getPostModal(now);
    const pm = getPageMode();
    // On Home feed comments open a Post Modal; on Messages never treat composer/chat as comments
    if (!modal && (pm === 'home' || pm === 'messages')) {
      if (panelCache) { cachedScroller = null; cachedScrollerPanel = null; clearCommentSelection(); panelCache = null; }
      return null;
    }
    const video = getActiveVideo(modal || undefined);
    if (!force && now - panelCachedAt < 200 && panelCacheVideo === video &&
        (!panelCache || (panelCache.isConnected && isVisible(panelCache)))) {
      return panelCache;
    }
    panelCachedAt = now;
    panelCacheVideo = video;
    let panel = null;
    const scope = modal || document;
    const input = [...scope.querySelectorAll(COMMENT_INPUT_SELECTOR)].find(isVisible);
    if (input) {
      panel = climbCommentsPanel(input, video);
      if (modal && !modal.contains(panel)) panel = null;
    } else {
      // Comments disabled/limited reels still render a "Comments" heading with a Close button
      for (const el of scope.querySelectorAll('h1, h2, h3, span, div[role="heading"]')) {
        if (el.childElementCount === 0 && (el.textContent || '').trim() === 'Comments' && isVisible(el)) {
          const cand = climbCommentsPanel(el, video);
          if (modal || findVisibleClose(cand)) { panel = cand; break; }
        }
      }
    }
    if (panel !== panelCache) { cachedScroller = null; cachedScrollerPanel = null; clearCommentSelection(); }
    panelCache = panel;
    return panel;
  }

  function findCommentsScroller(panel, video, now = performance.now()) {
    if (!panel) return null;
    if (cachedScroller && cachedScrollerPanel === panel && cachedScroller.isConnected &&
        now - cachedScrollerAt < 500 && isScrollable(cachedScroller)) {
      return cachedScroller;
    }
    const cands = [panel, ...panel.querySelectorAll('div, ul, section')]
      .filter(el => (!video || !el.contains(video)) && isScrollable(el) && isVisible(el))
      .map(el => ({ el, r: el.getBoundingClientRect(), overflow: el.scrollHeight - el.clientHeight }))
      .filter(c => c.r.height >= 60);
    cands.sort((a, b) => (b.r.width * b.r.height) - (a.r.width * a.r.height) || b.overflow - a.overflow);
    cachedScroller = cands.length ? cands[0].el : null;
    cachedScrollerPanel = panel;
    cachedScrollerAt = now;
    return cachedScroller;
  }

  function scrollCommentsStep(panel, dir) {
    const sc = findCommentsScroller(panel, getActiveVideo());
    if (!sc) return;
    sc.scrollBy({ top: dir * 240, behavior: 'smooth' });
    lastInfo = dir > 0 ? 'comments down' : 'comments up';
  }

  function maxAxisAnalog(list, snap) {
    let best = 0;
    for (const b of list) {
      if (b.type !== 'axis') continue;
      const raw = Math.max(0, b.dir * ((snap.axis[b.i] || 0) - (b.base || 0)));
      if (raw > best) best = raw;
    }
    return best;
  }

  function toggleComments() {
    const now = performance.now();
    cachedScroller = null;
    cachedScrollerPanel = null;
    const panel = getCommentsPanel(now, true);
    const closeBtn = panel && findVisibleClose(panel);
    const isOpen = !!closeBtn || (commentsOpen && now - commentsOpenedAt <= 1200) || (commentsOpen && !!panel);
    if (isOpen) {
      if (closeBtn) {
        clickIcon(closeBtn);
        lastInfo = 'comments closed (X)';
      } else {
        const btn = findAction(LABELS.comment);
        if (btn) {
          clickIcon(btn);
          lastInfo = 'comments closed (button)';
        } else {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
          lastInfo = 'comments closed (Esc)';
        }
      }
      commentsOpen = false;
      panelCache = null;
      panelCachedAt = -Infinity;
      clearCommentSelection();
      toast('Comments closed');
      return;
    }
    const btn = findAction(LABELS.comment);
    if (btn) {
      clickIcon(btn);
      commentsOpen = true;
      commentsOpenedAt = now;
      panelCache = null;
      panelCachedAt = -Infinity;
      clearCommentSelection();
      lastInfo = 'comments opened';
      toast(`≡ Comments open (D-pad selects · ${btnLabel('A')} likes)`);
      return;
    }
    toast('Comments button not found');
  }

  function toggleMute() {
    const video = getActiveVideo();
    const btn = findAction(LABELS.audio);
    if (btn) clickIcon(btn); else if (video) video.muted = !video.muted;
    lastInfo = 'mute toggled';
    setTimeout(() => { if (video) toast(video.muted ? '⊘ Muted' : '♪ Sound on'); }, 120);
  }

  function saveReel(pad) {
    const icon = findAction(LABELS.save);
    if (!icon) return toast('Save button not found');
    clickIcon(icon);
    rumble(pad, 0.2, 0.4, 70);
    setTimeout(() => {
      const now = findAction(LABELS.save);
      const label = now && now.getAttribute('aria-label');
      toast(label === 'Remove' ? '★\uFE0E Saved' : label === 'Save' ? '☆ Removed from saved' : 'Save toggled');
    }, 200);
  }

  /* ═════════════ SHARE PANEL ═════════════ */
  let shareOpen = false, shareOpenedAt = 0;
  let shareDialogCache = null, shareCachedAt = -Infinity;
  let selectedShareTile = null, shareRing = null;

  const SHARE_IGNORE_TEXT = /^(copy link|facebook|messenger|whatsapp|email|threads|x|twitter|see all|share to|send|send separately|done|close|cancel|share)$/i;
  const SHARE_SEND_TEXT = /^(send(\s+separately)?(\s*\(\d+\))?|done)$/i;

  function clearShareSelection() {
    selectedShareTile = null;
    if (shareRing) shareRing.style.opacity = '0';
  }

  function ensureShareRing() {
    if (!shareRing || !shareRing.isConnected) {
      shareRing = document.createElement('div');
      css(shareRing, {
        position: 'fixed', pointerEvents: 'none', zIndex: '2147483646',
        borderRadius: '16px', background: 'rgba(255,255,255,.10)',
        boxShadow: '0 0 0 1.5px rgba(255,255,255,.45), 0 0 20px rgba(255,255,255,.12)',
        opacity: '0', transition: 'opacity .14s ease', boxSizing: 'border-box'
      });
      mount(shareRing);
    }
    return shareRing;
  }

  function getShareDialog(now = performance.now(), force = false) {
    if (!force && now - shareCachedAt < 180 &&
        (!shareDialogCache || (shareDialogCache.isConnected && isVisible(shareDialogCache)))) {
      return shareDialogCache;
    }
    shareCachedAt = now;
    let found = null;
    const dialogs = [...document.querySelectorAll('div[role="dialog"]')].filter(isVisible);
    for (let i = dialogs.length - 1; i >= 0; i--) {
      const d = dialogs[i];
      if (d.querySelector(COMMENT_INPUT_SELECTOR)) continue;
      const hasSearch = !![...d.querySelectorAll('input[placeholder*="Search" i], input[aria-label*="Search" i], input[name="queryBox"]')].find(isVisible);
      const hasSend = !!findShareSendButton(d);
      let hasTitle = false;
      if (!hasSearch && !hasSend) {
        for (const el of d.querySelectorAll('h1, h2, h3, span, div[role="heading"]')) {
          if (el.childElementCount === 0 && /^(Share|New message)$/i.test((el.textContent || '').trim()) && isVisible(el)) {
            hasTitle = true;
            break;
          }
        }
      }
      if (hasSearch || hasSend || hasTitle) { found = d; break; }
    }
    if (found !== shareDialogCache) clearShareSelection();
    shareDialogCache = found;
    return found;
  }

  function findShareScroller(dialog) {
    if (!dialog) return null;
    const cands = [...dialog.querySelectorAll('div, ul, section')]
      .filter(el => isScrollable(el) && isVisible(el))
      .map(el => ({ el, r: el.getBoundingClientRect() }))
      .filter(c => c.r.height >= 80);
    cands.sort((a, b) => (b.r.width * b.r.height) - (a.r.width * a.r.height));
    return cands.length ? cands[0].el : null;
  }

  function findShareSendButton(dialog) {
    if (!dialog) return null;
    for (const el of dialog.querySelectorAll('button, [role="button"]')) {
      if (!isVisible(el)) continue;
      const txt = (el.textContent || '').trim();
      if (!SHARE_SEND_TEXT.test(txt)) continue;
      return el;
    }
    return null;
  }

  function getShareRecipients(dialog, scroller) {
    if (!dialog) return [];
    const container = scroller || dialog;
    const dRect = dialog.getBoundingClientRect();
    const imgs = [...container.querySelectorAll('img')].filter(img => {
      const r = img.getBoundingClientRect();
      return r.width >= 32 && r.width <= 110 && r.height >= 32 && r.height <= 110;
    });
    if (!imgs.length) return [];
    const countImgs = node => {
      let c = 0;
      for (const im of imgs) { if (node.contains(im)) { c++; if (c > 1) return c; } }
      return c;
    };
    const seen = new Set();
    const items = [];
    for (const img of imgs) {
      let tile = img.closest('[role="button"], button, label');
      if (!tile || !dialog.contains(tile) || countImgs(tile) > 1 || tile.getBoundingClientRect().height > 180) {
        let p = img.parentElement;
        tile = img;
        while (p && p !== container && p !== dialog && p !== document.body) {
          if (countImgs(p) > 1) break;
          const pr = p.getBoundingClientRect();
          if (pr.height > 180 || pr.width > dRect.width * 0.98) break;
          tile = p;
          p = p.parentElement;
        }
      }
      if (seen.has(tile)) continue;
      if (tile.querySelector('input[type="text"], input[type="search"], ' + CLOSE_SELECTOR)) continue;
      const text = (tile.innerText || tile.textContent || '').trim();
      if (!text || SHARE_IGNORE_TEXT.test(text)) continue;
      const r = tile.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) continue;
      seen.add(tile);
      items.push({ tile, r, cx: r.left + r.width / 2, cy: r.top + r.height / 2 });
    }
    items.sort((a, b) => (Math.round(a.cy / 36) - Math.round(b.cy / 36)) || (a.cx - b.cx));
    return items;
  }

  function updateShareRing(dialog, scroller) {
    if (!selectedShareTile || !selectedShareTile.isConnected || !dialog) {
      if (shareRing) shareRing.style.opacity = '0';
      return;
    }
    const ring = ensureShareRing();
    const r = selectedShareTile.getBoundingClientRect();
    const clip = (scroller || dialog).getBoundingClientRect();
    const clipRight = scroller ? clip.left + scroller.clientWidth : clip.right;
    const pad = 2;
    const top = Math.max(r.top - pad, clip.top, 0);
    const bottom = Math.min(r.bottom + pad, clip.bottom, innerHeight);
    const left = Math.max(r.left - pad, clip.left, 0);
    const right = Math.min(r.right + pad, clipRight, innerWidth);
    if (bottom - top < 12 || right - left < 12) {
      ring.style.opacity = '0';
      return;
    }
    ring.style.top = `${top}px`;
    ring.style.left = `${left}px`;
    ring.style.width = `${right - left}px`;
    ring.style.height = `${bottom - top}px`;
    ring.style.opacity = '1';
  }

  function moveShareSelection(dialog, dirX, dirY) {
    const scroller = findShareScroller(dialog);
    const items = getShareRecipients(dialog, scroller);
    if (!items.length) return;
    const idx = items.findIndex(it => it.tile === selectedShareTile);
    let chosen;
    if (idx < 0) {
      chosen = items[0];
    } else if (dirX !== 0) {
      chosen = items[clamp(idx + dirX, 0, items.length - 1)];
    } else {
      const cur = items[idx];
      const candidates = items.filter(it => dirY > 0 ? it.cy > cur.cy + 16 : it.cy < cur.cy - 16);
      if (!candidates.length) {
        chosen = cur;
      } else {
        const minDy = Math.min(...candidates.map(it => Math.abs(it.cy - cur.cy)));
        const row = candidates.filter(it => Math.abs(Math.abs(it.cy - cur.cy) - minDy) <= 24);
        row.sort((a, b) => Math.abs(a.cx - cur.cx) - Math.abs(b.cx - cur.cx));
        chosen = row[0];
      }
    }
    selectedShareTile = chosen.tile;
    try { chosen.tile.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    updateShareRing(dialog, scroller);
    lastInfo = `share ${items.indexOf(chosen) + 1}/${items.length}`;
  }

  function readShareSelected(tile) {
    if (!tile || !tile.isConnected) return null;
    const cb = tile.querySelector('input[type="checkbox"]');
    if (cb) return !!cb.checked;
    const ac = tile.getAttribute('aria-checked') || tile.getAttribute('aria-selected') || tile.getAttribute('aria-pressed');
    if (ac === 'true') return true;
    if (ac === 'false') return false;
    return null;
  }

  function toggleShareRecipient(pad) {
    if (!selectedShareTile || !selectedShareTile.isConnected) {
      toast('Use D-pad to highlight someone');
      return;
    }
    const tile = selectedShareTile;
    const name = ((tile.innerText || '').split('\n').map(s => s.trim()).find(Boolean) || '').slice(0, 22);
    if (typeof tile.click === 'function') tile.click();
    else tile.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    rumble(pad, 0.15, 0.35, 50);
    lastInfo = name ? `selected ${name}` : 'recipient toggled';
    setTimeout(() => {
      const sel = readShareSelected(tile);
      if (sel === true) toast(name ? `✓\uFE0E ${name}` : '✓\uFE0E Selected');
      else if (sel === false) toast(name ? `− ${name}` : 'Removed');
      else if (name) toast(`• ${name}`);
    }, 80);
  }

  function sendShare(dialog, pad) {
    const btn = findShareSendButton(dialog);
    const disabled = !btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true';
    if (disabled) {
      toast(`Select someone first (D-pad + ${btnLabel('B')})`);
      return;
    }
    if (typeof btn.click === 'function') btn.click();
    else btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    rumble(pad, 0.35, 0.6, 100);
    clearShareSelection();
    shareOpen = false;
    shareDialogCache = null;
    shareCachedAt = -Infinity;
    lastInfo = 'share sent';
    toast('↗\uFE0E Sent');
  }

  function shareReel() {
    const now = performance.now();
    const dialog = getShareDialog(now, true);
    const isOpen = !!dialog || (shareOpen && now - shareOpenedAt <= 900);
    if (isOpen) {
      const closeBtn = dialog && findVisibleClose(dialog);
      if (closeBtn) {
        clickIcon(closeBtn);
        lastInfo = 'share closed (X)';
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
        lastInfo = 'share closed (Esc)';
      }
      shareOpen = false;
      shareDialogCache = null;
      shareCachedAt = -Infinity;
      clearShareSelection();
      toast('Share closed');
      return;
    }
    const icon = findAction(LABELS.share);
    if (icon) {
      clearCommentSelection();
      clickIcon(icon);
      shareOpen = true;
      shareOpenedAt = now;
      shareDialogCache = null;
      shareCachedAt = -Infinity;
      clearShareSelection();
      lastInfo = 'share opened';
      toast(`↗\uFE0E Share open (D-pad · ${btnLabel('B')} select · ${btnLabel('A')} send)`);
    } else toast('Share button not found');
  }
  let autoScrollEnabled = false;
  let autoScrollVideo = null, autoScrollSrc = '', autoScrollPrevTime = 0;
  let autoScrollCooldownUntil = 0, autoScrollIgnoreWrapUntil = 0;

  function toggleAutoScroll(pad) {
    autoScrollEnabled = !autoScrollEnabled;
    autoScrollVideo = null;
    autoScrollSrc = '';
    autoScrollPrevTime = 0;
    autoScrollCooldownUntil = 0;
    lastInfo = autoScrollEnabled ? 'auto-scroll on' : 'auto-scroll off';
    updateAutoBadge(true);
    rumble(pad, autoScrollEnabled ? 0.2 : 0.14, autoScrollEnabled ? 0.4 : 0.24, 65);
    toast(autoScrollEnabled ? '↻\uFE0E Auto-scroll on' : '↻\uFE0E Auto-scroll off');
  }

  function autoScrollTick(now) {
    if (!autoScrollEnabled || !settings.enabled || wiz || helpEl) return;
    if (getPageMode() !== 'reels') return;
    if (now < autoScrollCooldownUntil) return;
    if (getShareDialog(now) || getPostModal(now) || (shareOpen && now - shareOpenedAt <= 900)) return;
    const v = getActiveVideo();
    if (!v || v.paused || !isFinite(v.duration) || v.duration <= 1.0) return;
    const panel = getCommentsPanel(now);
    const panelHasClose = !!(panel && findVisibleClose(panel));
    const sc = panel ? findCommentsScroller(panel, v, now) : null;
    if ((commentsOpen && now - commentsOpenedAt <= 1200) || panelHasClose || !!sc) return;

    const src = v.currentSrc || v.src || '';
    if (v !== autoScrollVideo || src !== autoScrollSrc) {
      autoScrollVideo = v;
      autoScrollSrc = src;
      autoScrollPrevTime = v.currentTime;
      return;
    }
    const cur = v.currentTime;
    const dur = v.duration;
    const prev = autoScrollPrevTime;
    const looped = now >= autoScrollIgnoreWrapUntil && prev >= Math.max(0.5, dur - 0.9) && cur < 1.0 && cur < prev - 0.5;
    if (v.ended || looped) {
      autoScrollCooldownUntil = now + 1500;
      autoScrollPrevTime = cur;
      lastInfo = 'auto-scroll next';
      navigateReel(1);
      return;
    }
    autoScrollPrevTime = cur;
  }

  function seek(sec) {
    const v = getActiveVideo();
    if (!v || !isFinite(v.duration)) {
      clickCarouselArrow(sec > 0 ? 1 : -1);
      return;
    }
    v.currentTime = clamp(v.currentTime + sec, 0, v.duration);
    autoScrollPrevTime = v.currentTime;
    autoScrollIgnoreWrapUntil = performance.now() + 800;
    toast(sec > 0 ? `» +${sec}s` : `« ${sec}s`);
  }
  function togglePlay() {
    const v = getActiveVideo();
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); toast('▸ Playing'); } else { v.pause(); toast('❚❚ Paused'); }
  }
  const VOLUME_KEY = 'iac_volume';
  const nativeVolDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
  const setNativeVol = (el, vol) => {
    if (nativeVolDesc && nativeVolDesc.set) nativeVolDesc.set.call(el, vol);
    else el.volume = vol;
  };
  const getNativeVol = el =>
    (nativeVolDesc && nativeVolDesc.get) ? nativeVolDesc.get.call(el) : el.volume;

  let targetVolume = (() => {
    try {
      const raw = localStorage.getItem(VOLUME_KEY);
      if (raw === null || raw === '') return null;
      const n = parseFloat(raw);
      return isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 100) / 100)) : null;
    } catch (_) { return null; }
  })();
  let applyingVolume = false;

  function applyVolume(el) {
    if (targetVolume === null || !el || el.tagName !== 'VIDEO') return;
    if (Math.abs(getNativeVol(el) - targetVolume) <= 0.005) return;
    applyingVolume = true;
    try { setNativeVol(el, targetVolume); } catch (_) {}
    finally { applyingVolume = false; }
  }

  function applyVolumeToAll() {
    if (targetVolume === null) return;
    for (const v of document.querySelectorAll('video')) applyVolume(v);
  }

  // Defend user's LT/RT volume against Instagram resetting video.volume back to 0.5
  if (nativeVolDesc && nativeVolDesc.configurable && nativeVolDesc.get && nativeVolDesc.set) {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      enumerable: nativeVolDesc.enumerable,
      get() { return nativeVolDesc.get.call(this); },
      set(val) {
        if (!applyingVolume && targetVolume !== null && this && this.tagName === 'VIDEO') {
          return nativeVolDesc.set.call(this, targetVolume);
        }
        return nativeVolDesc.set.call(this, val);
      }
    });
  }

  for (const evt of ['play', 'playing', 'loadedmetadata', 'durationchange', 'volumechange']) {
    document.addEventListener(evt, e => {
      if (targetVolume !== null && e.target && e.target.tagName === 'VIDEO') {
        applyVolume(e.target);
      }
    }, true);
  }

  function adjustVolume(delta) {
    const v = getActiveVideo();
    if (targetVolume === null) {
      targetVolume = v ? Math.round(getNativeVol(v) * 100) / 100 : 0.5;
    }
    targetVolume = Math.round(clamp(targetVolume + delta, 0, 1) * 100) / 100;
    try { localStorage.setItem(VOLUME_KEY, String(targetVolume)); } catch (_) {}
    if (delta > 0 && targetVolume > 0 && v && v.muted) {
      const muteBtn = findAction(['Audio is muted', 'Unmute']);
      if (muteBtn) clickIcon(muteBtn);
      else v.muted = false;
    }
    applyVolumeToAll();
    lastInfo = `vol ${Math.round(targetVolume * 100)}%`;
    toast(`♪ Volume ${Math.round(targetVolume * 100)}%`);
  }

  /* ═════════════ BINDINGS ═════════════ */
  // A binding is one of: {type:'btn', i} · {type:'hat', dir} · {type:'axis', i, dir, base}
  const ax = (i, dir, base = 0) => ({ type: 'axis', i, dir, base });
  const bt = i => ({ type: 'btn', i });
  const hat = dir => ({ type: 'hat', dir });

  // slot → what it does, and (optional) [delayBeforeRepeat, repeatEvery] in ms while held
  const SLOTS = {
    nextA: { a: 'next' }, nextB: { a: 'next' }, nextC: { a: 'tabNext' },
    prevA: { a: 'prev' }, prevB: { a: 'prev' }, prevC: { a: 'tabPrev' },
    like: { a: 'like' }, comments: { a: 'comments' }, mute: { a: 'mute' }, save: { a: 'save' },
    share: { a: 'share' }, help: { a: 'help' }, play: { a: 'play' }, autoScroll: { a: 'autoScroll' },
    seekBack: { a: 'seekBack', rep: [350, 120] }, seekFwd: { a: 'seekFwd', rep: [350, 120] },
    volUp: { a: 'volUp', rep: [350, 100] }, volDown: { a: 'volDown', rep: [350, 100] }
  };

  function isPlayStationPad(pad) {
    if (!pad || !pad.id) return false;
    return /\b054c\b|dual\s*sense|dual\s*shock|playstation|ps[345]\b|sixaxis|\bsony\b/i.test(pad.id);
  }

  function isKnownPsDirectInput(pad) {
    return pad.mapping !== 'standard' && isPlayStationPad(pad) && pad.buttons.length >= 12 && pad.axes.length >= 10;
  }

  function defaultBindings(pad) {
    if (pad.mapping === 'standard') {
      return {
        nextA: [ax(3, 1), ax(1, 1)], prevA: [ax(3, -1), ax(1, -1)],   // right stick + left stick
        nextB: [bt(13)], prevB: [bt(12)],                              // D-pad
        nextC: [bt(5)],  prevC: [bt(4)],                               // RB / LB (PS: R1 / L1)
        like: [bt(0)], comments: [bt(1)], mute: [bt(2)], save: [bt(3)],
        seekBack: [bt(14)], seekFwd: [bt(15)], play: [bt(9)], help: [bt(8)], share: [bt(11)],
        autoScroll: [bt(10)],
        volUp: [bt(7)], volDown: [bt(6)]
      };
    }
    // Windows DirectInput DualShock 4 / DualSense / DualSense Edge HID layout
    if (isKnownPsDirectInput(pad)) {
      return {
        nextA: [ax(5, 1), ax(1, 1)], prevA: [ax(5, -1), ax(1, -1)],   // right stick + left stick
        nextB: [hat('down'), bt(13)], prevB: [hat('up'), bt(12)],      // D-pad (axis 9 hat)
        nextC: [bt(5)], prevC: [bt(4)],                                // R1 / L1
        like: [bt(1)], comments: [bt(2)], mute: [bt(0)], save: [bt(3)], // Cross / Circle / Square / Triangle
        seekBack: [hat('left'), bt(14)], seekFwd: [hat('right'), bt(15)],
        play: [bt(9)], help: [bt(8)], share: [bt(11)],                 // Options / Share / R3
        autoScroll: [bt(10)],                                          // L3
        volUp: [bt(7)], volDown: [bt(6)]                               // R2 / L2
      };
    }
    // Non-standard layout (e.g. generic DirectInput mode): sensible guesses covering the common cases.
    // The on-screen setup (click the top-right pill) teaches the exact layout.
    const eight = pad.axes.length === 8;   // Linux-style: D-pad on axes 6/7
    return {
      nextA: [ax(1, 1)], prevA: [ax(1, -1)],
      nextB: [hat('down'), bt(13), ...(eight ? [ax(7, 1)] : [])],
      prevB: [hat('up'), bt(12), ...(eight ? [ax(7, -1)] : [])],
      nextC: [bt(5)], prevC: [bt(4)],
      like: [bt(0)], comments: [bt(1)], mute: [bt(2)], save: [bt(3)],
      seekBack: [hat('left'), bt(14), ...(eight ? [ax(6, -1)] : [])],
      seekFwd: [hat('right'), bt(15), ...(eight ? [ax(6, 1)] : [])],
      play: [bt(7)], help: [bt(6)], share: [bt(9)], autoScroll: [], volUp: [], volDown: []
    };
  }

  function getBindings(pad) {
    const key = pad.index + '|' + pad.id + '|' + pad.mapping;
    if (!bindingCache[key]) bindingCache[key] = { ...defaultBindings(pad), ...(maps[pad.id] || {}) };
    return bindingCache[key];
  }

  // Normalise a raw pad into buttons / axes / virtual D-pad ("hat")
  function snapshot(pad, st) {
    const btn = Array.from(pad.buttons, b => !!(b.pressed || b.value > 0.5));
    const axis = Array.from(pad.axes);
    const h = { up: false, down: false, left: false, right: false };
    // Windows DirectInput D-pad: axis 9, neutral ≈ 1.29, then 8 evenly spaced values
    if (pad.mapping !== 'standard' && axis.length > 9) {
      const v = axis[9];
      if (isKnownPsDirectInput(pad) || Math.abs(v) > 1.1) st.isHat = true;
      if (st.isHat && Math.abs(v) <= 1.05) {
        const idx = Math.round((v + 1) * 3.5);
        if (Math.abs(v - (idx / 3.5 - 1)) < 0.08) {
          h.up = idx === 7 || idx === 0 || idx === 1;
          h.right = idx >= 1 && idx <= 3;
          h.down = idx >= 3 && idx <= 5;
          h.left = idx >= 5 && idx <= 7;
        }
      }
    }
    return { btn, axis, hat: h, hatAxis: st.isHat ? 9 : -1 };
  }

  function slotState(slot, list, snap, st) {
    let active = false, analog = 0, analogBinding = null;
    list.forEach((b, k) => {
      const key = slot + '#' + k;
      let val;
      if (b.type === 'btn') val = snap.btn[b.i] ? 1 : 0;
      else if (b.type === 'hat') val = snap.hat[b.dir] ? 1 : 0;
      else val = Math.max(0, b.dir * ((snap.axis[b.i] || 0) - (b.base || 0)));
      const releaseThreshold = Math.min(0.3, settings.threshold * 0.5);
      const on = b.type === 'axis' ? val > (st.act[key] ? releaseThreshold : settings.threshold) : val > 0.5;
      st.act[key] = on;
      if (on) {
        active = true;
        if (b.type === 'axis' && val > analog) { analog = val; analogBinding = b; }
      }
    });
    return { active, analog, analogBinding };
  }

  /* ═════════════ SETUP WIZARD ═════════════ */
  const getSteps = () => {
    const ps = activePadFamily === 'ps';
    return [
      { slot: 'nextA', text: 'Push the STICK you want to scroll with DOWN  (next reel)' },
      { slot: 'prevA', text: 'Push that same STICK UP  (previous reel)' },
      { slot: 'nextB', text: 'Press D-PAD DOWN' },
      { slot: 'prevB', text: 'Press D-PAD UP' },
      { slot: 'like', text: ps ? 'Press the button for LIKE  (usually ✕ Cross)' : 'Press the button for LIKE  (usually A)' },
      { slot: 'comments', text: ps ? 'Press the button for COMMENTS  (usually ○ Circle)' : 'Press the button for COMMENTS  (usually B)' },
      { slot: 'mute', text: ps ? 'Press the button for MUTE  (usually □ Square)' : 'Press the button for MUTE  (usually X)' },
      { slot: 'save', text: ps ? 'Press the button for SAVE  (usually △ Triangle)' : 'Press the button for SAVE  (usually Y)' },
      { slot: 'seekBack', text: 'Press D-PAD LEFT  (seek back)' },
      { slot: 'seekFwd', text: 'Press D-PAD RIGHT  (seek forward)' },
      { slot: 'play', text: ps ? 'Press the button for PLAY / PAUSE  (usually Options)' : 'Press the button for PLAY / PAUSE  (usually Start)' }
    ];
  };
  let wiz = null, wizEl = null;

  function describe(b) {
    if (b.type === 'btn') return `Button ${b.i}`;
    if (b.type === 'hat') return `D-pad ${b.dir}`;
    return `Axis ${b.i} ${b.dir > 0 ? '+' : '−'}`;
  }

  function startWizard() {
    wiz = { i: 0, pending: {}, phase: 'handsoff', t0: 0, rest: null, padIndex: null, padId: null, captured: '' };
    window.addEventListener('keydown', wizKey, true);
    renderWizard();
  }
  function endWizard() {
    wiz = null;
    window.removeEventListener('keydown', wizKey, true);
    if (wizEl) { wizEl.remove(); wizEl = null; }
  }
  function wizKey(e) {
    if (!wiz) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); wizAdvance(); }
    else if (e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); endWizard(); toast('Setup cancelled', true); }
  }
  function wizAdvance() {
    const steps = getSteps();
    wiz.i++;
    if (wiz.i >= steps.length) return wizFinish();
    wiz.phase = 'release';
    renderWizard();
  }
  function wizFinish() {
    if (wiz.padId && Object.keys(wiz.pending).length) {
      maps[wiz.padId] = { ...(maps[wiz.padId] || {}), ...wiz.pending };
      bindingCache = {};
      saveMaps();
      toast('✓\uFE0E Controller setup saved', true);
    }
    endWizard();
  }
  function renderWizard() {
    if (!wizEl || !wizEl.isConnected) {
      wizEl = document.createElement('div');
      css(wizEl, {
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: '2147483647',
        background: GLASS_MODAL_BG,
        backdropFilter: GLASS_MODAL_BLUR, webkitBackdropFilter: GLASS_MODAL_BLUR,
        border: 'none',
        boxShadow: '0 18px 50px rgba(0,0,0,.22)',
        color: 'rgba(255,255,255,.96)', padding: '26px 28px 20px', borderRadius: '26px',
        textShadow: '0 1px 4px rgba(0,0,0,.35)',
        font: `400 14.5px/1.5 ${UI_FONT}`, letterSpacing: '-0.01em',
        textAlign: 'center', width: '396px', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box',
        pointerEvents: 'none', webkitFontSmoothing: 'antialiased'
      });
      mount(wizEl);
    }
    const steps = getSteps();
    const step = steps[wiz.i];
    const pct = wiz.phase === 'handsoff' ? 0 : Math.round(((wiz.i + (wiz.phase === 'pause' ? 1 : 0)) / steps.length) * 100);
    const bar =
      `<div style="height:4px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden;margin-bottom:20px">` +
      `<div style="height:100%;width:${pct}%;border-radius:999px;background:#5e5ce6;transition:width .28s cubic-bezier(.22,1,.36,1)"></div></div>`;
    let body;
    if (wiz.phase === 'handsoff') {
      body =
        `<div style="width:44px;height:44px;margin:0 auto 14px;border-radius:14px;background:rgba(255,255,255,.10);border:none;display:flex;align-items:center;justify-content:center;color:#fff">${PAD_ICON.replace('width="15" height="15"', 'width="22" height="22"')}</div>` +
        `<div style="font-size:18px;font-weight:600;letter-spacing:-0.02em;margin-bottom:6px">Controller Setup</div>` +
        `<div style="font-size:13.5px;color:rgba(240,240,248,.86);line-height:1.45;max-width:300px;margin:0 auto">Set the controller down and leave it untouched for a moment…</div>`;
    } else if (wiz.phase === 'pause') {
      body =
        `<div style="width:44px;height:44px;margin:0 auto 12px;border-radius:999px;background:rgba(48,209,88,.20);border:none;display:flex;align-items:center;justify-content:center;color:#30d158;font-size:20px;font-weight:700">✓\uFE0E</div>` +
        `<div style="font-size:17px;font-weight:600;letter-spacing:-0.02em">${wiz.captured}</div>` +
        `<div style="font-size:12px;color:rgba(235,235,245,.66);margin-top:3px">Captured</div>`;
    } else {
      body =
        `<div style="display:inline-block;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.09);border:none;color:rgba(235,235,245,.82);font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;margin-bottom:12px">Step ${wiz.i + 1} of ${steps.length}</div>` +
        `<div style="font-size:17px;font-weight:600;letter-spacing:-0.02em;line-height:1.35;margin:0 auto 4px;max-width:300px">${step.text}</div>`;
    }
    wizEl.innerHTML =
      bar + body +
      `<div style="margin-top:18px;padding-top:10px;font-size:11.5px;color:rgba(235,235,245,.68);display:flex;align-items:center;justify-content:center;gap:12px">` +
      `<span>${KBD('Esc')} Skip</span><span style="opacity:.35">·</span><span>${KBD('Backspace')} Cancel</span></div>`;
  }

  // Anything the person is pressing/pushing relative to the resting state
  function findInput(snap, rest) {
    for (const dir of ['up', 'down', 'left', 'right']) if (snap.hat[dir]) return { type: 'hat', dir };
    for (let i = 0; i < snap.btn.length; i++) if (snap.btn[i] && !rest.btn[i]) return { type: 'btn', i };
    for (let i = 0; i < snap.axis.length; i++) {
      if (i === snap.hatAxis) continue;
      const d = snap.axis[i] - (rest.axis[i] || 0);
      if (Math.abs(d) > 0.7) return { type: 'axis', i, dir: d > 0 ? 1 : -1, base: rest.axis[i] || 0 };
    }
    return null;
  }

  function wizardTick(pad, snap, now) {
    if (wiz.padIndex == null) { wiz.padIndex = pad.index; wiz.padId = pad.id; }
    if (pad.index !== wiz.padIndex) return;
    if (wiz.phase === 'handsoff') {
      if (!wiz.t0) wiz.t0 = now;
      if (now - wiz.t0 < 1200) return;
      wiz.rest = { btn: snap.btn.slice(), axis: snap.axis.slice() };
      wiz.phase = 'release';
      renderWizard();
      return;
    }
    if (wiz.phase === 'pause') { if (now >= wiz.until) wizAdvance(); return; }
    const input = findInput(snap, wiz.rest);
    if (wiz.phase === 'release') { if (!input) { wiz.phase = 'listen'; } return; }
    if (wiz.phase === 'listen' && input) {
      wiz.pending[getSteps()[wiz.i].slot] = [input];
      wiz.captured = describe(input);
      wiz.phase = 'pause';
      wiz.until = now + 550;
      rumble(pad, 0.2, 0.4, 60);
      renderWizard();
    }
  }

  /* ═════════════ MAIN LOOP ═════════════ */
  const state = {};
  let lastFrame = performance.now(), lastStatus = 0, firstPadAt = 0;
  const autoWizardDone = {};

  function fire(action, pad, now, st) {
    switch (action) {
      case 'next':  if (now - st.lastNav > 250) { st.lastNav = now; navigateReel(1); } break;
      case 'prev':  if (now - st.lastNav > 250) { st.lastNav = now; navigateReel(-1); } break;
      case 'tabNext': switchTab(1); break;
      case 'tabPrev': switchTab(-1); break;
      case 'like': likeReel(pad); break;
      case 'comments': toggleComments(); break;
      case 'mute': toggleMute(); break;
      case 'save': saveReel(pad); break;
      case 'share': shareReel(); break;
      case 'autoScroll': toggleAutoScroll(pad); break;
      case 'help': toggleHelp(); break;
      case 'play': togglePlay(); break;
      case 'seekBack': seek(-SEEK_SECONDS); break;
      case 'seekFwd': seek(SEEK_SECONDS); break;
      case 'volUp': adjustVolume(0.05); break;
      case 'volDown': adjustVolume(-0.05); break;
    }
  }

  function handlePad(pad, now, dt) {
    const st = state[pad.index] || (state[pad.index] = { act: {}, slot: {}, lastNav: 0, isHat: false });
    activePadFamily = isPlayStationPad(pad) ? 'ps' : 'xbox';
    const snap = snapshot(pad, st);
    st.lastSnap = snap;

    if (wiz) { wizardTick(pad, snap, now); return; }
    if (!settings.enabled) return;

    // First time we see a non-standard layout with no saved setup (and not a known PS DirectInput layout): offer setup automatically
    if (gotState && pad.mapping !== 'standard' && !isKnownPsDirectInput(pad) && !maps[pad.id] && !autoWizardDone[pad.id]) {
      autoWizardDone[pad.id] = true;
      startWizard();
      return;
    }

    if (location.pathname !== lastPath) {
      const prevPath = lastPath;
      lastPath = location.pathname;
      const stayedInDm = /^\/direct\//.test(prevPath) && /^\/direct\//.test(lastPath);
      if (!stayedInDm) clearPageSelections();
      if (/^\/direct\//.test(lastPath)) openedReelFromDm = false;
      clearCommentSelection();
      clearShareSelection();
      panelCache = null; panelCachedAt = -Infinity;
      postModalCache = null; postModalCachedAt = -Infinity;
      shareDialogCache = null; shareCachedAt = -Infinity;
      commentsOpen = false; shareOpen = false;
    }

    const B = getBindings(pad);

    // While the guide is open, block every other control; Back/View or B closes it
    if (helpEl) {
      hideFocusRing();
      for (const slot in SLOTS) {
        const r = slotState(slot, B[slot] || [], snap, st);
        const s = st.slot[slot] || (st.slot[slot] = { on: false, nextAt: 0 });
        if (r.active && !s.on && (slot === 'help' || slot === 'comments')) {
          toggleHelp();
        }
        s.on = r.active;
      }
      return;
    }

    const pageMode = getPageMode();
    const shareDialog = getShareDialog(now);
    if (shareDialog) shareOpen = true;
    else if (shareOpen && now - shareOpenedAt > 900) shareOpen = false;
    const shareMode = !!shareDialog || (shareOpen && now - shareOpenedAt <= 900);
    const shareScroller = shareDialog ? findShareScroller(shareDialog) : null;
    if (!shareMode) clearShareSelection();
    else {
      hideFocusRing();
      clearCommentSelection();
      updateShareRing(shareDialog, shareScroller);
    }

    const postModal = shareMode ? null : getPostModal(now);
    const postModalMode = !shareMode && !!postModal;
    const panel = shareMode ? null : getCommentsPanel(now);
    const panelHasClose = !!(panel && findVisibleClose(panel));
    if (panelHasClose) commentsOpen = true;
    else if (!panel && commentsOpen && now - commentsOpenedAt > 1200 && !postModalMode) commentsOpen = false;
    const modalVideo = postModal ? getActiveVideo(postModal) : getActiveVideo();
    const scroller = panel ? findCommentsScroller(panel, modalVideo, now) : null;
    const commentsMode = !shareMode && (postModalMode || (commentsOpen && now - commentsOpenedAt <= 1200) || panelHasClose || !!scroller);
    if (!commentsMode) clearCommentSelection();
    else {
      hideFocusRing();
      updateCommentRing(panel || postModal, scroller);
    }

    if (!shareMode && !commentsMode) {
      if (pageMode === 'home') {
        const post = ensureHomePostSelected();
        drawHomePostRing(post);
      } else if (pageMode === 'grid') {
        if (selectedGridTile && selectedGridTile.isConnected) drawFocusRing(selectedGridTile, null, 2, 10);
        else hideFocusRing();
      } else if (pageMode === 'messages') {
        const threads = getMessageThreads();
        if (dmFocus === 'chat' && selectedDmItem && selectedDmItem.isConnected) {
          drawFocusRing(selectedDmItem, findMessagesScroller(threads, 'chat'), 4, selectedDmKind === 'reel' ? 14 : 16);
        } else if (dmFocus === 'inbox' && selectedThread && selectedThread.isConnected && threads.includes(selectedThread)) {
          drawFocusRing(selectedThread, findMessagesScroller(threads, 'list'), 2, 12);
        } else hideFocusRing();
      } else {
        hideFocusRing();
      }
    }

    if (shareMode && shareScroller) {
      const DEADZONE = 0.18;
      const down = maxAxisAnalog(B.nextA || [], snap);
      const up = maxAxisAnalog(B.prevA || [], snap);
      const net = (down > DEADZONE ? (down - DEADZONE) / (1 - DEADZONE) : 0)
                - (up > DEADZONE ? (up - DEADZONE) / (1 - DEADZONE) : 0);
      if (net !== 0) {
        shareScroller.scrollTop += Math.sign(net) * net * net * 1.1 * dt;
        lastInfo = net > 0 ? 'share scroll ↓' : 'share scroll ↑';
      }
    }

    let commentsStickUsed = false;
    if (commentsMode) {
      const DEADZONE = 0.18;
      const down = maxAxisAnalog(B.nextA || [], snap);
      const up = maxAxisAnalog(B.prevA || [], snap);
      const net = (down > DEADZONE ? (down - DEADZONE) / (1 - DEADZONE) : 0)
                - (up > DEADZONE ? (up - DEADZONE) / (1 - DEADZONE) : 0);
      if (net !== 0) {
        commentsStickUsed = true;
        const sc = findCommentsScroller(panel || postModal, modalVideo, now);
        if (sc) {
          sc.scrollTop += Math.sign(net) * net * net * 1.1 * dt;
          lastInfo = net > 0 ? 'comments scroll ↓' : 'comments scroll ↑';
        }
      }
    }

    if (!shareMode && !commentsMode && pageMode === 'messages') {
      const DEADZONE = 0.18;
      const down = maxAxisAnalog(B.nextA || [], snap);
      const up = maxAxisAnalog(B.prevA || [], snap);
      const net = (down > DEADZONE ? (down - DEADZONE) / (1 - DEADZONE) : 0)
                - (up > DEADZONE ? (up - DEADZONE) / (1 - DEADZONE) : 0);
      if (net !== 0) {
        const threads = getMessageThreads();
        const sc = dmFocus === 'chat'
          ? (findMessagesScroller(threads, 'chat') || findMessagesScroller(threads, 'list'))
          : (findMessagesScroller(threads, 'list') || findMessagesScroller(threads, 'chat'));
        if (sc) {
          sc.scrollTop += Math.sign(net) * net * net * 1.1 * dt;
          lastInfo = net > 0 ? 'dm scroll ↓' : 'dm scroll ↑';
        }
      }
    }

    for (const slot in SLOTS) {
      const def = SLOTS[slot];
      const r = slotState(slot, B[slot] || [], snap, st);
      const s = st.slot[slot] || (st.slot[slot] = { on: false, nextAt: 0 });

      // LB / RB always switch Instagram tabs cleanly from anywhere
      if (slot === 'nextC' || slot === 'prevC') {
        if (r.active && !s.on) fire(def.a, pad, now, st);
        s.on = r.active;
        continue;
      }

      if (shareMode) {
        if (slot === 'nextA' || slot === 'prevA') { s.on = r.active; continue; }
        if (slot === 'nextB' || slot === 'prevB' || slot === 'seekBack' || slot === 'seekFwd') {
          if (r.active && shareDialog) {
            const dx = slot === 'seekFwd' ? 1 : slot === 'seekBack' ? -1 : 0;
            const dy = slot === 'nextB' ? 1 : slot === 'prevB' ? -1 : 0;
            if (!s.on) { moveShareSelection(shareDialog, dx, dy); s.nextAt = now + 360; }
            else if (now >= s.nextAt) { moveShareSelection(shareDialog, dx, dy); s.nextAt = now + 160; }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'comments') {
          if (r.active && !s.on && shareDialog) toggleShareRecipient(pad);
          s.on = r.active;
          continue;
        }
        if (slot === 'like') {
          if (r.active && !s.on && shareDialog) sendShare(shareDialog, pad);
          s.on = r.active;
          continue;
        }
      }

      if (postModalMode) {
        if (slot === 'nextA' || slot === 'prevA') {
          if (!commentsStickUsed && !r.analogBinding && r.active) {
            if (!s.on) { scrollCommentsStep(panel || postModal, slot === 'nextA' ? 1 : -1); s.nextAt = now + 320; }
            else if (now >= s.nextAt) { scrollCommentsStep(panel || postModal, slot === 'nextA' ? 1 : -1); s.nextAt = now + 160; }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'nextB' || slot === 'prevB') {
          if (r.active) {
            const dir = slot === 'nextB' ? 1 : -1;
            if (!s.on) { moveCommentSelection(panel || postModal, scroller, dir); s.nextAt = now + 400; }
            else if (now >= s.nextAt) { moveCommentSelection(panel || postModal, scroller, dir); s.nextAt = now + 180; }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'comments') {
          if (r.active && !s.on) closePostModal(postModal);
          s.on = r.active;
          continue;
        }
      }

      // With comments open on Reels / single post, sticks scroll smoothly above and D-pad selects
      if (!postModalMode && commentsMode && (slot === 'nextA' || slot === 'prevA')) {
        if (!commentsStickUsed && !r.analogBinding && r.active) {
          if (!s.on) { scrollCommentsStep(panel, slot === 'nextA' ? 1 : -1); s.nextAt = now + 320; }
          else if (now >= s.nextAt) { scrollCommentsStep(panel, slot === 'nextA' ? 1 : -1); s.nextAt = now + 160; }
        }
        s.on = r.active;
        continue;
      }
      if (!postModalMode && commentsMode && (slot === 'nextB' || slot === 'prevB')) {
        if (r.active) {
          const dir = slot === 'nextB' ? 1 : -1;
          if (!s.on) { moveCommentSelection(panel, scroller, dir); s.nextAt = now + 400; }
          else if (now >= s.nextAt) { moveCommentSelection(panel, scroller, dir); s.nextAt = now + 180; }
        }
        s.on = r.active;
        continue;
      }

      // Home feed: discrete post-by-post selection (both sticks and D-pad; no free scroll!)
      if (!shareMode && !commentsMode && pageMode === 'home') {
        if (slot === 'nextA' || slot === 'prevA' || slot === 'nextB' || slot === 'prevB') {
          if (r.active) {
            const dir = (slot === 'nextA' || slot === 'nextB') ? 1 : -1;
            if (!s.on) { moveHomePost(dir); s.nextAt = now + 450; }
            else if (now >= s.nextAt) { moveHomePost(dir); s.nextAt = now + 280; }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'comments') {
          if (r.active && !s.on) openSelectedPostComments();
          s.on = r.active;
          continue;
        }
      }

      // Explore / Profile post grids: 2D tile selection
      if (!shareMode && !commentsMode && pageMode === 'grid') {
        if (slot === 'nextA' || slot === 'prevA' || slot === 'nextB' || slot === 'prevB' || slot === 'seekBack' || slot === 'seekFwd') {
          if (r.active) {
            const dx = slot === 'seekFwd' ? 1 : slot === 'seekBack' ? -1 : 0;
            const dy = (slot === 'nextA' || slot === 'nextB') ? 1 : (slot === 'prevA' || slot === 'prevB') ? -1 : 0;
            if (!s.on) { moveGridSelection(dx, dy); s.nextAt = now + 380; }
            else if (now >= s.nextAt) { moveGridSelection(dx, dy); s.nextAt = now + 170; }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'like' || slot === 'comments') {
          if (r.active && !s.on) openSelectedGridTile();
          s.on = r.active;
          continue;
        }
      }

      // If a shared Reel was opened from DMs as its own /reel/ page, B goes straight back to the DM chat
      if (!postModalMode && pageMode === 'post' && openedReelFromDm && !panelHasClose && slot === 'comments') {
        if (r.active && !s.on) {
          openedReelFromDm = false;
          history.back();
          toast('≡ Back to chat');
        }
        s.on = r.active;
        continue;
      }

      // Direct Messages: inbox (pick conversation) ↔ chat (pick msg/reel, A likes msg or opens reel, B returns to inbox)
      if (!shareMode && !commentsMode && pageMode === 'messages') {
        if (slot === 'nextA' || slot === 'prevA') { s.on = r.active; continue; }
        if (slot === 'nextB' || slot === 'prevB') {
          if (r.active) {
            const dir = slot === 'nextB' ? 1 : -1;
            const fn = dmFocus === 'chat' ? moveDmItemSelection : moveThreadSelection;
            if (!s.on) { fn(dir); s.nextAt = now + 380; }
            else if (now >= s.nextAt) { fn(dir); s.nextAt = now + 170; }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'seekFwd') {
          if (r.active && !s.on && dmFocus === 'inbox') {
            const threads = getMessageThreads();
            if (findMessagesScroller(threads, 'chat')) { dmFocus = 'chat'; moveDmItemSelection(-1); }
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'like') {
          if (r.active && !s.on) {
            if (dmFocus === 'chat') activateDmItem(pad);
            else openSelectedThread(pad);
          }
          s.on = r.active;
          continue;
        }
        if (slot === 'comments') {
          if (r.active && !s.on) {
            if (dmFocus === 'chat') {
              backToDmInbox();
            } else {
              const back = findAction(['Back', 'Go back'], { root: document.body, includeComments: true });
              if (back) clickIcon(back);
            }
          }
          s.on = r.active;
          continue;
        }
      }

      if (r.active) {
        if (!s.on) { fire(def.a, pad, now, st); s.nextAt = now + (def.rep ? def.rep[0] : Infinity); }
        else if (def.rep && now >= s.nextAt) { fire(def.a, pad, now, st); s.nextAt = now + def.rep[1]; }
      }
      s.on = r.active;
    }
  }

  const shortName = id => (id.split('(')[0].trim() || id).slice(0, 40);

  function updateStatus(now, live, err) {
    if (now - lastStatus < 250) return;
    lastStatus = now;
    const pad = live[0];
    lastErr = err;
    if (err) {
      if (loggedErr !== err) {
        loggedErr = err;
        console.warn(TAG, 'getGamepads failed:', err);
      }
      const msg = /permissions policy|disallowed/i.test(err)
        ? 'Gamepad API blocked — reload this tab (or check Shields)'
        : `Gamepad API blocked: ${err}`;
      setBadge(msg, 'bad');
      updateAutoBadge(false);
      updateDebug(null);
      return;
    }
    loggedErr = '';
    if (typeof navigator.getGamepads !== 'function') { setBadge('This browser/page has no Gamepad API', 'bad'); updateAutoBadge(false); return; }
    if (!pad) {
      firstPadAt = 0;
      setBadge('IAC is on. Click this page, then press any controller button', 'wait');
      updateAutoBadge(false);
      updateDebug(null);
      return;
    }
    if (!firstPadAt) firstPadAt = now;
    const focused = document.hasFocus();
    const layout = pad.mapping === 'standard' ? '' : ' · custom layout';
    const text = `${shortName(pad.id)}${layout}${focused ? '' : ' · click the page to focus it'}`;
    setBadge(text, focused ? 'ok' : 'warn');
    updateAutoBadge(true);
    updateDebug(pad, state[pad.index]);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(now - lastFrame, 50));
    lastFrame = now;
    let pads = [], err = null;
    try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; }
    catch (e) { err = (e && e.message) || String(e); }
    const live = pads.filter(p => p && p.connected);
    for (const pad of live) {
      try { handlePad(pad, now, dt); } catch (e) { console.error(TAG, e); }
    }
    try { autoScrollTick(now); } catch (e) { console.error(TAG, e); }
    try { syncPortraitReelsLayout(now); } catch (e) { console.error(TAG, e); }
    if (targetVolume !== null) applyVolumeToAll();
    updateStatus(now, live, err);
  }

  const onPortraitRouteChange = () => {
    try { syncPortraitReelsLayout(performance.now(), true); } catch (_) {}
  };
  window.addEventListener('resize', onPortraitRouteChange);
  window.addEventListener('orientationchange', onPortraitRouteChange);
  window.addEventListener('popstate', onPortraitRouteChange);
  window.addEventListener('hashchange', onPortraitRouteChange);
  for (const fnName of ['pushState', 'replaceState']) {
    const orig = history[fnName];
    if (typeof orig === 'function') {
      history[fnName] = function (...args) {
        const ret = orig.apply(this, args);
        onPortraitRouteChange();
        return ret;
      };
    }
  }

  window.addEventListener('gamepadconnected', e => {
    console.info(TAG, 'gamepad connected:', e.gamepad.id, 'mapping:', e.gamepad.mapping || '(non-standard)');
    toast(`Connected: ${shortName(e.gamepad.id)}`);
  });
  window.addEventListener('gamepaddisconnected', () => toast('Controller disconnected'));

  requestAnimationFrame(loop);
})();
