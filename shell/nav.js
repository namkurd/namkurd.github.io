/* Rumble Hub shell: <script src="/shell/nav.js" defer></script>
 * Global nav (bottom tabs on phones, top bar on desktop), a context bar (back, tool name, refresh, view tabs),
 * the install manifest, and window.DTF. Safe on any page; hidden in iframes and with ?embed=1.
 *
 * A tool declares its views BEFORE the script tag (all optional):
 *   <script>window.DTF_VIEWS = { hide: '.tabs', items: [
 *     { label: 'Records', sel: '#tab-records' },          // click this element of the tool to switch (history entry added)
 *     { label: 'Players', sel: '#tab-players', native: 1 }, // tool already makes its own history entries (e.g. hash routes)
 *     { label: 'Sit / start', href: 'lineup.html' } ] };    // separate page, or '#anchor' on this page
 *   </script>
 *
 * A tool lists its tooltip elements so they always fit the screen (before the script tag):
 *   <script>window.DTF_TIPS = ['#tip', '.tooltip'];</script>
 * Whenever one of them is shown, the shell keeps it between the bars and inside the screen, caps its size, and makes it
 * scrollable (on touch screens it also becomes tappable/scrollable and ignores taps that would dismiss it).
 */
(function () {
  'use strict';
  if (window.DTF && window.DTF.registry) return;   // loaded twice: once is enough (shell/core.js may already have made window.DTF for pAttr)
  var W = window, D = document, root = D.documentElement;
  var embedded = false;
  try { embedded = W.self !== W.top || /[?&]embed=1\b/.test(location.search); } catch (e) { embedded = true; }

  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {}
    return null;
  }

  // Minimal registry used only if /tools.json cannot be fetched.
  var FALLBACK = { tabs: 'home:Home,live:Live,history:History,moves:Moves,league:League'.split(',').map(function (t) { t = t.split(':'); return { id: t[0], label: t[1] }; }),
    tools: ('rumbles|Rumble Central|live|/SleeperLiveRumbles/rumbles.html,recordbook|Record Book|history|/Recordbook/,lifetime|Lifetime & H2H|history|/lifetime/,' +
      'trades|Trade Network|moves|/SleeperTradeNodes/,fab|FAB & Sit/Start|moves|/FAB-Management/,' +
      'auction|Auction Archive|moves|/SleeperAuction/,rulebook|Rulebook|league|/Rulebook/').split(',').map(function (t) { t = t.split('|'); return { id: t[0], name: t[1], tab: t[2], path: t[3] }; }),
    pages: [], external: [] };

  var DTF = W.DTF = Object.assign(W.DTF || {}, { tools: FALLBACK.tools, registry: FALLBACK, ready: null });   // keep what shell/core.js put there (pAttr)

  // Who you are: one choice, stored as {id, name} under dtf.me, shared by every tool on this origin (Rumble Central reads it too).
  function readMe() {
    var raw = ls('dtf.me'); if (!raw) return null;
    try { var v = JSON.parse(raw); return v && v.name ? v : null; } catch (e) { return { id: String(raw).toLowerCase(), name: raw }; }
  }
  DTF.me = function () { var m = readMe(); return m && m.id; };
  DTF.meName = function () { var m = readMe(); return m && m.name; };
  DTF.setMe = function (m) {
    if (typeof m === 'string') m = { id: m.toLowerCase(), name: m };
    ls('dtf.me', m ? JSON.stringify({ id: m.id, name: m.name }) : null);
    try { W.dispatchEvent(new CustomEvent('dtf:me', { detail: m || null })); } catch (e) {}
  };
  // Leagues: DTF Club is the default. Others are saved by Sleeper league id (dtf.leagues = [{id, name, season, avatar}]) and one can be active (dtf.league = its id).
  // Tools read dtf.league when they load, so switching reloads the page.
  function readLeagues() { try { var v = JSON.parse(ls('dtf.leagues') || '[]'); return Array.isArray(v) ? v.filter(function (x) { return x && x.id; }) : []; } catch (e) { return []; } }
  function writeLeagues(a) { ls('dtf.leagues', JSON.stringify(a)); }
  DTF.leagues = readLeagues;
  DTF.league = function () { var id = ls('dtf.league'); return id ? readLeagues().filter(function (x) { return String(x.id) === String(id); })[0] || null : null; };   // null = DTF Club
  DTF.leagueName = function () { var l = DTF.league(); return l ? l.name : 'DTF Club'; };
  DTF.setLeague = function (id) { ls('dtf.league', id ? String(id) : null); try { W.dispatchEvent(new CustomEvent('dtf:league', { detail: DTF.league() })); } catch (e) {} };
  DTF.addLeague = function (raw) {   // a Sleeper league id (or a link containing it): checked against Sleeper, then saved
    var m = String(raw || '').match(/\d{6,}/), id = m && m[0];
    if (!id) return Promise.reject(new Error('Enter the numeric league ID from Sleeper.'));
    var have = readLeagues().filter(function (x) { return String(x.id) === id; })[0];
    if (have) return Promise.resolve(have);
    return fetch('https://api.sleeper.app/v1/league/' + id).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      if (!j || !j.league_id) throw new Error('Sleeper has no league with that ID.');
      var l = { id: String(j.league_id), name: j.name || ('League ' + id), season: j.season || '', avatar: j.avatar || '' };
      var a = readLeagues(); a.push(l); writeLeagues(a); return l;
    }, function (e) { throw e && e.message ? e : new Error('Couldn\u2019t reach Sleeper. Check the ID and try again.'); });
  };
  DTF.removeLeague = function (id) {
    writeLeagues(readLeagues().filter(function (x) { return String(x.id) !== String(id); }));
    if (ls('dtf.league') === String(id)) ls('dtf.league', null);
  };
  DTF.pickLeague = function () { if (UI.league) UI.league(); };
  var mgrP = null;
  DTF.managers = function () { return mgrP || (mgrP = fetch('/managers.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { return j.managers || []; }).catch(function () { mgrP = null; return []; })); };
  DTF.pickMe = function () { if (UI.pick) UI.pick(); };
  DTF.onRefresh = function (fn) { W.addEventListener('dtf:refresh', fn); };
  DTF.refresh = function () { if (W.dispatchEvent(new CustomEvent('dtf:refresh', { cancelable: true }))) location.reload(); };
  DTF.link = function (id, name, params) {
    var t = (DTF.tools || []).filter(function (x) { return x.id === id; })[0];
    if (!t) return '#';
    var tpl = name && t.links && t.links[name] ? t.links[name] : t.path;
    return tpl.replace(/\{(\w+)\}/g, function (_, k) { return params && params[k] != null ? encodeURIComponent(params[k]) : ''; });
  };

  // ---- head injection (iOS reads these only from the page where Add to Home Screen is tapped)
  function head(sel, make) { if (!D.head.querySelector(sel)) D.head.appendChild(make()); }
  function el(tag, attrs) { var n = D.createElement(tag); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; }
  function injectHead() {
    head('link[rel="manifest"]', function () { return el('link', { rel: 'manifest', href: '/manifest.webmanifest' }); });
    head('link[rel="apple-touch-icon"]', function () { return el('link', { rel: 'apple-touch-icon', href: '/shell/icons/apple-touch-icon-180.png' }); });
    head('link[rel~="icon"]', function () { return el('link', { rel: 'icon', href: '/shell/icons/favicon-32.png' }); });
    head('meta[name="color-scheme"]', function () { return el('meta', { name: 'color-scheme', content: 'dark' }); });
    head('meta[name="theme-color"]', function () { return el('meta', { name: 'theme-color', content: '#0f1115' }); });
    head('meta[name="apple-mobile-web-app-capable"]', function () { return el('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }); });
    head('meta[name="mobile-web-app-capable"]', function () { return el('meta', { name: 'mobile-web-app-capable', content: 'yes' }); });
    head('meta[name="apple-mobile-web-app-title"]', function () { return el('meta', { name: 'apple-mobile-web-app-title', content: 'Rumble Hub' }); });
    head('meta[name="apple-mobile-web-app-status-bar-style"]', function () { return el('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }); });
    var vp = D.head.querySelector('meta[name="viewport"]');
    if (vp && !/viewport-fit/.test(vp.content)) vp.content += ', viewport-fit=cover';
  }

  function sw() {
    if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && location.hostname !== 'localhost')) return;
    // Rumble Central used to register its own no-op worker at /SleeperLiveRumbles/; it would shadow the root one.
    navigator.serviceWorker.getRegistrations().then(function (rs) {
      rs.forEach(function (r) { if (/\/SleeperLiveRumbles\/$/.test(r.scope)) r.unregister(); });
    }).catch(function () {});
    var had = !!navigator.serviceWorker.controller, pend = false;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (reg) {
      // an installed app can stay open for days on an old copy: look for a new version whenever it comes back to the foreground
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { if (pend) location.reload(); return; }
        if (pend) return location.reload();
        try { reg.update(); } catch (e) {}
      });
      try { reg.update(); } catch (e) {}
    }).catch(function () {});
    // a new version took over: reload it in the background (never while you are looking at the page and might be mid-edit)
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!had) { had = true; return; }
      try { if (sessionStorage.getItem('dtf.swr') === String(Date.now() / 6e4 | 0)) return; sessionStorage.setItem('dtf.swr', String(Date.now() / 6e4 | 0)); } catch (e) {}
      if (document.hidden) location.reload(); else pend = true;
    });
  }

  function loadRegistry() {
    try {
      var c = sessionStorage.getItem('dtf.registry');
      if (c) {   // paint from the session copy, but refresh it in the background so a changed menu shows on the next page
        fetch('/tools.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) try { sessionStorage.setItem('dtf.registry', JSON.stringify(j)); } catch (e) {} }).catch(function () {});
        return Promise.resolve(JSON.parse(c));
      }
    } catch (e) {}
    return fetch('/tools.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      try { sessionStorage.setItem('dtf.registry', JSON.stringify(j)); } catch (e) {}
      return j;
    });
  }

  function dirOf(p) { return p.replace(/[^\/]*$/, ''); }
  function activeItem(reg) {
    var p = location.pathname.replace(/index\.html$/, '');
    if (p === '/') return { tab: 'home' };
    if (p === '/league/') { var lv = (/[?&]v=(\w+)/.exec(location.search) || [])[1]; return (reg.tools || []).filter(function (x) { return x.lv === lv; })[0] || null; }
    var best = null;
    [].concat(reg.tools || [], reg.pages || [], reg.external || []).filter(function (x) { return x.path; }).forEach(function (x) {
      var d = dirOf(x.path), hit = p === x.path || (d !== '/' && p.indexOf(d) === 0);
      if (hit && (!best || dirOf(x.path).length > dirOf(best.path).length)) best = x;
    });
    return best;
  }

  var ICONS = {
    home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    live: 'M13 2L4 14h6l-1 8 9-12h-6z',
    history: 'M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2 5l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4 2 .8-1.4-3.3-1.9V8z',
    moves: 'M7 7h11l-3-3 1.4-1.4L22 8l-5.6 5.4L15 12l3-3H7zm10 10H6l3 3-1.4 1.4L2 16l5.6-5.4L9 12l-3 3h11z',
    league: 'M5 3h11a3 3 0 0 1 3 3v15H8a3 3 0 0 1-3-3zm3 0v15a1 1 0 0 0 1 1h8V6a1 1 0 0 0-1-1z'
  };
  // flat two-tone glyphs: grey like the other tab icons until the tab is active, then colored
  var FLAT = {
    live: '<path class="f1" d="M13 2.500c4 0 7 2.500 7 6.500v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-4.500C5 6 8.500 2.500 13 2.500z"/><ellipse class="f1" cx="4.800" cy="11.500" rx="2.600" ry="3.300"/><path class="f2" d="M10 7.500h7M10 11h7" stroke="var(--bg2)" stroke-width="1.600" stroke-linecap="round" fill="none"/><rect class="f3" x="7" y="19" width="10" height="3" rx="1"/>',
    history: '<path class="f3" d="M5 2h14v2H5zM5 20h14v2H5z"/><path class="f1" d="M6 4h12c0 3-3 5-4.5 8 1.5 3 4.5 5 4.5 8H6c0-3 3-5 4.5-8C9 9 6 7 6 4z"/><path class="f2" d="M8.5 18.5c0-1.5 3.5-3 3.5-3s3.500 1.500 3.500 3z"/>',
    league: '<path class="f1" d="M7 2h11a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7z"/><path class="f3" d="M3.500 5h5v2h-5zM3.500 11h5v2h-5zM3.500 17h5v2h-5z"/><path class="f2" d="M11 6h6v2h-6z"/>'
  };
  function icon(id) { if (FLAT[id]) return '<svg class="fl ' + id + '" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' + FLAT[id] + '</svg>'; return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="' + (ICONS[id] || ICONS.league) + '"/></svg>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // Design: phone = one slim top bar (view tabs; back/refresh only in the installed app) that hides while you scroll down,
  // plus a bottom tab bar whose group tabs show the tool you are in. Desktop = one top bar listing every tool, view tabs underneath.
  var CSS = ':host{all:initial}*{box-sizing:border-box}button{font:inherit;color:inherit}a{color:inherit}' +
    ':focus-visible{outline:2px solid var(--ac);outline-offset:-2px;border-radius:8px}' +
    '.bar,.ctx{background:var(--bg);-webkit-backdrop-filter:saturate(1.4) blur(14px);backdrop-filter:saturate(1.4) blur(14px)}' +
    '.bar{transform:translateZ(0);position:fixed;z-index:25;left:0;right:0;bottom:0;display:flex;border-top:1px solid var(--bd);padding-bottom:calc(env(safe-area-inset-bottom) * .4);font:600 11px/1.1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.bar>a,.bar>button{flex:1;min-width:0;height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:var(--dim);background:none;border:0;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.bar .ic{display:flex;align-items:center;justify-content:center;width:56px;height:28px;border-radius:14px;transition:background .15s}' +
    '.bar .fl .f1,.bar .fl .f3{fill:currentColor}.bar .fl .f2{fill:var(--bg2);opacity:.9}.bar .on .live .f1{fill:#e5484d}.bar .on .live .f2{fill:#f4a4a6}.bar .on .live .f3{fill:#f5c542}.bar .on .history .f1{fill:#9bd3f0}.bar .on .history .f2{fill:#f5b942}.bar .on .history .f3{fill:#b0763c}.bar .on .league .f1{fill:#4f8ff0}.bar .on .league .f2{fill:#fff}.bar .on .league .f3{fill:#f5b942}' +
    '.bar .on{color:var(--tx)}.bar .on .ic{background:var(--acbg);color:var(--ac)}.bar .lb{max-width:100%;padding:0 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.bar .grp .lb::after{content:" \\25B4";font-size:8px;opacity:.7}.dk{display:none}' +
    '.ctx{position:fixed;z-index:25;top:0;left:0;right:0;height:calc(44px + env(safe-area-inset-top));padding-top:env(safe-area-inset-top);border-bottom:1px solid var(--bd);display:flex;align-items:stretch;font:14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--tx);transition:transform .22s ease}' +
    '.ctx,.ctx button,.bar>a,.bar>button{touch-action:manipulation}.vt button.dis{opacity:.4}' +
    '.ctx[hidden]{display:none}.ctx.away{transform:translateY(-100%)}' +
    '.ib{flex:none;width:44px;background:none;border:0;font-size:22px;cursor:pointer;color:var(--tx);-webkit-tap-highlight-color:transparent}.ib[hidden]{display:none}' +
    '.ttl{flex:1;min-width:0;align-self:center;text-align:center;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 8px}' +
    '.vt{flex:1;min-width:0;display:flex;overflow-x:auto;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 12px,#000 calc(100% - 12px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 12px,#000 calc(100% - 12px),transparent 100%)}.vt::-webkit-scrollbar{display:none}' +
    '.vt button{flex:none;position:relative;height:44px;padding:0 16px;background:none;border:0;color:var(--dim);cursor:pointer;white-space:nowrap;font-weight:500;-webkit-tap-highlight-color:transparent}' +
    '.vt button.on{color:var(--tx);font-weight:700}.vt button.on::after{content:"";position:absolute;left:14px;right:14px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:var(--ac)}' +
    '.sheet{position:fixed;z-index:2147483000;left:8px;right:8px;bottom:calc(64px + calc(env(safe-area-inset-bottom) * .4));background:var(--bg2);border:1px solid var(--bd);border-radius:16px;padding:6px;font:15px system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.45);transform-origin:bottom center;animation:up .16s ease-out}' +
    '@keyframes up{from{opacity:0;transform:translateY(10px) scale(.98)}}@media(prefers-reduced-motion:reduce){.sheet{animation:none}.ctx{transition:none}}' +
    '.sheet a{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px;padding:8px 12px;border-radius:10px;color:var(--tx);text-decoration:none}.sheet a:active,.sheet a:hover{background:var(--acbg)}' +
    '.sheet a .lgw{position:relative;flex:none;width:36px;height:36px;margin-right:2px}.sheet a .lgw .lg{margin:0}.sheet a .lgw .jn{position:absolute;left:0;right:0;top:37%;text-align:center;font:normal 800 11.8px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.45);pointer-events:none}'+
    '.sheet a .lg{flex:none;width:36px;height:36px;padding:4px;box-sizing:border-box;object-fit:contain;border-radius:10px;background:linear-gradient(150deg,color-mix(in srgb,var(--c) 32%,#0f1115),#0f1115);margin-right:2px}.sheet a>span{flex:1;min-width:0}.sheet a small{display:block;color:var(--dim);font-size:12px;margin-top:1px}.sheet a.on b{color:var(--ac)}.sheet a.on::after{content:"\\2713";color:var(--ac);font-weight:700}.sheet a.xt::after{content:"\\2197";color:var(--dim)}' +
    '.lgl{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}.lgr{display:flex;align-items:center;gap:8px}.lgr .pk{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:48px;padding:6px 12px;border-radius:12px;border:1px solid var(--bd);background:none;color:var(--tx);font:inherit;text-align:left;cursor:pointer}.lgr .pk small{display:block;color:var(--dim);font-size:12px}.lgr .pk.on{border-color:var(--ac);background:var(--acbg)}.lgr .pk.on b{color:var(--ac)}.lgr .rm{flex:none;width:36px;height:36px;border-radius:10px;border:1px solid var(--bd);background:none;color:var(--dim);font:inherit;font-size:18px;cursor:pointer}.lga{display:flex;gap:8px}.lga input{flex:1;min-width:0;height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);font:inherit}.lga button{flex:none;height:44px;padding:0 16px;border-radius:12px;border:0;background:var(--ac);color:#1a1206;font:inherit;font-weight:700;cursor:pointer}.lga button:disabled{opacity:.5}.lgs{min-height:18px;margin:8px 2px 0;font-size:13px;color:var(--dim)}.lgs.err{color:#ef6f6f}' +
    '.sheet[hidden],.scrim[hidden]{display:none}.who{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}.who[hidden]{display:none}.wc{width:min(480px,100%);max-height:82dvh;overflow:auto;background:var(--bg2);border:1px solid var(--bd);border-radius:18px 18px 0 0;padding:16px 14px calc(14px + env(safe-area-inset-bottom));font:15px system-ui,-apple-system,sans-serif;color:var(--tx)}.wc h3{margin:0 0 4px;font-size:17px}.wc p{margin:0 0 12px;color:var(--dim);font-size:13px}.wg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.wg button{height:46px;border-radius:12px;border:1px solid var(--bd);background:none;color:var(--tx);font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}.wg button.on{border-color:var(--ac);background:var(--acbg);color:var(--ac);font-weight:700}.wf{display:flex;justify-content:space-between;margin-top:12px}.wf button{background:none;border:0;color:var(--dim);font:inherit;cursor:pointer;padding:8px 4px}.scrim{position:fixed;inset:0;z-index:2147482999;background:rgba(0,0,0,.35)}' +
    '@media(min-width:900px){.who{align-items:center}.wc{border-radius:18px}.bar{top:0;bottom:auto;height:48px;border-top:0;border-bottom:1px solid var(--bd);padding:0 16px;justify-content:flex-start;align-items:center;gap:2px;font:500 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.bar>a,.bar>button{flex:none;height:36px;flex-direction:row;gap:0;padding:0 12px;border-radius:8px}.bar>a:hover,.bar>button:hover{background:var(--acbg);color:var(--tx)}.bar .ic,.mb{display:none}.bar .on{background:var(--acbg);color:var(--ac)}.bar .on .lb{font-weight:700}' +
    '.bar .grp .lb::after{content:none}.bar .brand{font-weight:800;color:var(--tx);margin-right:10px;letter-spacing:.02em}.bar .sp{flex:1}.dk{display:flex}' +
    '.bar .ni,.bar .nw{display:none}.bar .lb{white-space:nowrap}' +
    '.ctx{top:48px;height:44px;padding:0 16px;border-bottom:1px solid var(--bd)}.ctx.nov,.ctx .ib,.ctx .ttl{display:none}.vt{-webkit-mask-image:none;mask-image:none}.vt button{padding:0 14px}.vt button:first-child{margin-left:-14px}' +
    '.sheet{left:auto;right:16px;top:52px;bottom:auto;min-width:260px;transform-origin:top right}}'+
    '@media(min-width:1560px){.bar .nw{display:block;position:relative;flex:none;width:22px;height:22px;margin-right:7px}.bar .nw .ni{margin:0}.bar .nw .jn{position:absolute;left:0;right:0;top:37%;text-align:center;font:normal 800 7.2px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.45);pointer-events:none}.bar .ni{display:block;flex:none;width:22px;height:22px;padding:2px;box-sizing:border-box;margin-right:7px;object-fit:contain;border-radius:6px;background:linear-gradient(150deg,color-mix(in srgb,var(--c) 32%,#0f1115),#0f1115)}.bar>a{align-items:center}}';

  var VIEWS = null;   // the tool's declared views, normalized
  var UI = {};

  function isOn(e) {
    return e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || /(^|\s)(active|on)(\s|$)/.test(e.className || '');
  }
  function currentView() {
    var i, it, path = location.pathname.split('/').pop() || 'index.html';
    for (i = 0; i < VIEWS.items.length; i++) {
      it = VIEWS.items[i];
      if (it.sel) { var e = D.querySelector(it.sel); if (e && isOn(e)) return i; }
      else if (it.href && it.href.charAt(0) === '#') { if (location.hash === it.href) return i; }
      else if (it.href && it.href.split(/[?#]/)[0].split('/').pop() === path) return i;
    }
    var f = VIEWS.items[0];
    return f && f.href && f.href.charAt(0) === '#' && !location.hash ? 0 : -1;
  }
  function dead(e) { return !!e && (e.disabled || e.getAttribute('aria-disabled') === 'true' || /(^|\s)off(\s|$)/.test(e.className || '')); }   // a view the tool has switched off (e.g. past seasons)
  function revealActive(cur) {   // keep the active tab in view in a strip that scrolls sideways (after layout, so the width is known)
    function go() {
      var v = UI.vt, on = v && v.children[cur]; if (!on || !v.clientWidth) return;
      var vr = v.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.left < vr.left || r.right > vr.right) v.scrollLeft += (r.left - vr.left) - (v.clientWidth - r.width) / 2;
    }
    W.requestAnimationFrame(go); setTimeout(go, 350);
  }
  function paintViews() {
    if (!VIEWS || !UI.vt) return;
    var cur = currentView();
    [].forEach.call(UI.vt.children, function (b, i) {
      var it = VIEWS.items[i], off = it && it.sel && dead(D.querySelector(it.sel));
      b.className = (i === cur ? 'on' : '') + (off ? ' dis' : '');
      if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    revealActive(cur);
  }
  function pick(i, fromHistory) {
    var it = VIEWS.items[i];
    holdBar(); away(false);   // the scroll a view switch causes (page height, #anchors) must not hide the bar under the finger
    if (it.sel) {
      var e = D.querySelector(it.sel); if (!e) return;
      if (!fromHistory && dead(e)) return;   // switched off by the tool: don't add history or pretend
      var same = !fromHistory && i === currentView();   // tapping the tab you are on adds no history entry
      if (!fromHistory && !it.native && !same) { try { history.pushState(Object.assign({}, history.state, { dtfView: i }), ''); } catch (x) {} }
      // answer the tap first: highlight the tab, then let the tool do its (sometimes heavy) switch on the next frame
      [].forEach.call(UI.vt ? UI.vt.children : [], function (b, k) { b.className = k === i ? 'on' : ''; });
      if (fromHistory) e.click(); else W.requestAnimationFrame(function () { setTimeout(function () { e.click(); paintViews(); holdBar(); }, 0); });
    } else if (it.href) {
      if (it.href.charAt(0) === '#') { if (location.hash !== it.href) location.hash = it.href; } else location.href = it.href;
    }
    setTimeout(paintViews, 0);
  }
  function initViews() {
    var cfg = W.DTF_VIEWS;
    if (!cfg || !cfg.items || !cfg.items.length) return;
    VIEWS = cfg;
    if (cfg.hide) { var st = D.createElement('style'); st.textContent = 'body.dtf-has-nav ' + cfg.hide.split(',').join(',body.dtf-has-nav ') + '{display:none!important}'; D.head.appendChild(st); }
    VIEWS.initial = Math.max(0, currentView());
    try { history.replaceState(Object.assign({}, history.state, { dtfView: VIEWS.initial }), ''); } catch (e) {}
    W.addEventListener('popstate', function (ev) {
      var s = ev.state;
      if (s && typeof s.dtfView === 'number') pick(s.dtfView, true);
      else if (s === null && !VIEWS.items.some(function (x) { return x.native || !x.sel; }) && VIEWS.items[VIEWS.initial]) pick(VIEWS.initial, true);
    });
    W.addEventListener('hashchange', function () { holdBar(); paintViews(); });
    VIEWS.items.forEach(function (it) {
      var e = it.sel && D.querySelector(it.sel);
      if (e && W.MutationObserver) new MutationObserver(paintViews).observe(e, { attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-selected'] });
    });
  }

  // ---- tooltips: keep every declared tooltip on screen, between the bars, and scrollable when it is bigger than the space
  function safeBox() {
    var t = 6, b = W.innerHeight - 6, h = D.querySelector('dtf-nav'), sr = h && h.shadowRoot;
    if (sr) {
      var c = sr.querySelector('.ctx'), dk = sr.querySelector('.bar.dsk'), mb = sr.querySelector('.bar.mbar'), r;
      if (c && !c.hidden && getComputedStyle(c).display !== 'none' && !c.classList.contains('away')) { r = c.getBoundingClientRect(); if (r.height) t = Math.max(t, r.bottom + 6); }
      if (dk && getComputedStyle(dk).display !== 'none') t = Math.max(t, dk.getBoundingClientRect().bottom + 6);
      if (mb && getComputedStyle(mb).display !== 'none') b = Math.min(b, mb.getBoundingClientRect().top - 6);
    }
    return { l: 6, t: t, r: W.innerWidth - 6, b: b };
  }
  DTF.safeBox = safeBox;
  // 'yes', 'no', or 'fading' (an opacity transition is still running, so look again shortly)
  function tipState(el) {
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || !el.offsetWidth) return 'no';
    if (parseFloat(cs.opacity) > 0.05) return 'yes';
    return parseFloat(cs.transitionDuration) > 0 ? 'fading' : 'no';
  }
  var fitting = false;
  function fitTip(el) {
    if (fitting) return false;
    var state = tipState(el);
    if (state !== 'yes') {
      if (el.hasAttribute('data-dtf-fit')) {   // it was hidden again: give back its taps so an invisible tooltip never blocks the page
        fitting = true; el.style.removeProperty('pointer-events'); el.style.removeProperty('touch-action'); el.removeAttribute('data-dtf-fit'); fitting = false;
      }
      return state === 'fading';
    }
    fitting = true;
    try {
      var sb = safeBox(), st = el.style, aw = sb.r - sb.l, ah = sb.b - sb.t, cs = getComputedStyle(el);
      var mw = parseFloat(cs.maxWidth), mh = parseFloat(cs.maxHeight);
      if (!(mw <= aw)) st.setProperty('max-width', aw + 'px', 'important');
      if (!(mh <= ah)) st.setProperty('max-height', ah + 'px', 'important');
      st.setProperty('overflow', 'auto', 'important'); st.setProperty('overscroll-behavior', 'contain', 'important');
      st.setProperty('-webkit-overflow-scrolling', 'touch');
      st.translate = '';                       // measure where the tool put it, then nudge it inside the safe box
      var r = el.getBoundingClientRect(), dx = 0, dy = 0;
      if (r.right > sb.r) dx = sb.r - r.right;
      if (r.left + dx < sb.l) dx = sb.l - r.left;
      if (r.bottom > sb.b) dy = sb.b - r.bottom;
      if (r.top + dy < sb.t) dy = sb.t - r.top;
      if (dx || dy) st.translate = Math.round(dx) + 'px ' + Math.round(dy) + 'px';
      var more = el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
      if (more && W.matchMedia && W.matchMedia('(hover: none)').matches) {   // touch: let a long tooltip be scrolled, and don't let taps on it dismiss it
        st.setProperty('pointer-events', 'auto', 'important'); st.setProperty('touch-action', 'pan-x pan-y', 'important');
        if (!el.__dtfTap) { el.__dtfTap = 1; ['click', 'pointerdown', 'touchstart', 'mousedown'].forEach(function (n) { el.addEventListener(n, function (e) { e.stopPropagation(); }); }); }
      } else { st.removeProperty('pointer-events'); st.removeProperty('touch-action'); }
      el.setAttribute('data-dtf-fit', more ? 'scroll' : 'ok');
    } catch (e) { if (W.console) console.warn('dtf tip fit failed', e); }
    fitting = false;
    return false;
  }
  function initTips() {
    var sels = W.DTF_TIPS; if (!sels || !sels.length || !W.MutationObserver) return;
    var queued = false, seen = [];
    function run() { queued = false; var again = false; seen.forEach(function (el) { if (fitTip(el)) again = true; }); if (again) setTimeout(ping, 160); }
    function ping() { if (!queued && !fitting) { queued = true; W.requestAnimationFrame(run); } }
    function watch() {
      sels.forEach(function (sel) {
        [].forEach.call(D.querySelectorAll(sel), function (el) {
          if (seen.indexOf(el) > -1) return;
          seen.push(el);
          new MutationObserver(function () { if (!fitting) ping(); }).observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'], childList: true, subtree: true, characterData: true });
        });
      });
    }
    // moving from a trigger onto a tooltip you are scrolling must not read as "mouse left the trigger" (hover-model tools hide on that)
    W.addEventListener('mouseout', function (e) { var t = e.relatedTarget; if (t && t.closest && t.closest('[data-dtf-fit="scroll"]')) e.stopPropagation(); }, true);
    watch();
    new MutationObserver(watch).observe(D.body, { childList: true });   // tooltips a tool creates later
    W.addEventListener('resize', ping);
  }

  function standalone() { return !!((W.matchMedia && W.matchMedia('(display-mode: standalone)').matches) || navigator.standalone); }
  function isHome() { return location.pathname === '/' || location.pathname === '/index.html'; }
  function mobile() { return W.innerWidth < 900; }
  var AWAY = false;
  // The iOS status-bar / notch inset in px, measured with a probe (env() inside a JS-set custom property is not reliable on iOS Safari).
  var probe = null;
  function inset() {
    if (!probe) { probe = D.createElement('div'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top)'; D.body.appendChild(probe); }
    return parseFloat(getComputedStyle(probe).paddingTop) || 0;
  }
  // Space taken by the fixed top UI, in px. Known without measuring the bar, so the page never shifts when the nav appears.
  function topPad() {
    if (!mobile()) return 48 + (VIEWS && !isHome() ? 44 : 0);
    if (isHome()) return standalone() ? inset() : 0;
    return VIEWS || standalone() ? 44 + inset() : 0;
  }
  // --dtf-top-pad is static (body padding); --dtf-top-h follows the bar while it hides on scroll (tools offset sticky things with it)
  function setTop() {
    var pad = topPad();
    // the bar's real height wins over the estimate (the estimate can disagree with what is drawn, which left a blank band above the page)
    if (pad > 0 && mobile() && UI.ctx && !UI.ctx.hidden) { var bh = Math.round(UI.ctx.getBoundingClientRect().height); if (bh > 0 && Math.abs(bh - pad) > 1) pad = bh; }
    var h = AWAY && mobile() ? (standalone() ? inset() : 0) : pad;
    root.style.setProperty('--dtf-top-pad', pad + 'px'); root.style.setProperty('--dtf-top-h', h + 'px');
    statusCover(AWAY && mobile() && standalone() && h > 0 && !isHome());
  }
  // With the top bar hidden, the strip under the status bar belongs to no one: scrolled content showed through it above a tool's own sticky bar.
  var cover = null;
  function statusCover(on) {
    if (!on) { if (cover) cover.style.display = 'none'; return; }
    if (!cover) { cover = D.createElement('div'); cover.setAttribute('aria-hidden', 'true'); D.body.appendChild(cover); }
    var bg = ''; [D.body, D.documentElement].some(function (n) { var c = W.getComputedStyle(n).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; return true; } });
    cover.style.cssText = 'position:fixed;z-index:1000;top:0;left:0;right:0;height:var(--dtf-top-h);pointer-events:none;background:' + (bg || '#0f1115');
  }
  // iOS can leave the layout viewport shorter than the screen after the page height changes a lot (a card expanding, a sheet closing): fixed UI
  // (this bar, the player card) then sits part-way up the screen. A 1px scroll nudge makes WebKit recompute it.
  function keepViewport() {
    var vv = W.visualViewport, t = 0;
    function heal() {
      var lh = D.documentElement.clientHeight, vh = vv ? vv.height : W.innerHeight;
      if (!vv || vv.scale > 1.01 || lh >= vh - 30) return;
      var y = W.scrollY; W.scrollTo(0, y + 1); W.scrollTo(0, y);
    }
    function soon() { clearTimeout(t); t = setTimeout(heal, 180); }
    if (vv) { vv.addEventListener('resize', soon); vv.addEventListener('scroll', soon); }
    W.addEventListener('scroll', soon, { passive: true }); W.addEventListener('pageshow', soon); W.addEventListener('orientationchange', soon);
    if (W.ResizeObserver) { try { new ResizeObserver(soon).observe(D.body); } catch (e) {} }
    DTF.heal = heal;
  }
  var holdUntil = 0;   // a view switch changes the page height, and the resulting scroll must not hide the bar under the finger
  function holdBar() { holdUntil = Date.now() + 900; }
  function away(on) { if (on === AWAY || !UI.ctx) return; AWAY = on; UI.ctx.classList.toggle('away', on); setTop(); }
  function autoHide() {
    var last = W.scrollY, tick = false;
    W.addEventListener('scroll', function () {
      if (tick) return; tick = true;
      W.requestAnimationFrame(function () {
        tick = false;
        if (!mobile() || !UI.ctx || UI.ctx.hidden) return;
        var y = W.scrollY, dy = y - last;
        if (Date.now() < holdUntil) { last = y; return; }
        if (y <= 60) { away(false); last = y; return; }
        if (Math.abs(dy) < 8) return;
        last = y; away(dy > 0 && y > 120);
      });
    }, { passive: true });
    D.addEventListener('focusin', function () { away(false); });
    pinBars();
  }
  // iOS can leave the fixed bars where the page WAS when its height changes under a scrolled view (a card collapsed then expanded).
  // After any height change or tap: clamp the scroll position to the new page and make the browser re-place the fixed bars.
  function pinBars() {
    var t = 0, lastH = 0;
    function fix() {
      var h = D.querySelector('dtf-nav'), max = Math.max(0, D.documentElement.scrollHeight - W.innerHeight);
      if (W.scrollY > max) W.scrollTo(W.scrollX, max);
      if (h) { var v = h.style.display; h.style.display = 'none'; void h.offsetHeight; h.style.display = v; }
    }
    function soon(ms) { clearTimeout(t); t = setTimeout(function () { W.requestAnimationFrame(fix); }, ms); }
    if (W.ResizeObserver) { try { new W.ResizeObserver(function () { var n = D.documentElement.scrollHeight; if (Math.abs(n - lastH) > 4) { lastH = n; soon(120); } }).observe(D.documentElement); } catch (e) {} }
    D.addEventListener('click', function () { soon(60); setTimeout(function () { soon(0); }, 450); }, true);
    W.addEventListener('orientationchange', function () { soon(250); });
  }

  function build(reg) {
    var tabs = reg.tabs || FALLBACK.tabs, act = activeItem(reg) || {}, home = act.tab === 'home', sa = standalone();
    var host = D.createElement('dtf-nav'), s = host.attachShadow({ mode: 'open' });
    var vars = '--bg:rgba(20,23,29,.97);--bg2:#1b1f27;--bd:#2a2f3a;--tx:#e8eaf0;--dim:#9097a8;--ac:#f0914a;--acbg:rgba(240,145,74,.16)';   // dark only
    var lgNow = DTF.league();   // a saved secondary league: only the tools that can show another league are offered
    var okFor = function (x) { return !lgNow || x.leagues || x.id === 'rumbles' || x.id === 'sleeper' || x.id === 'install'; };   // no Slack, podcast or DTF-only tools for another league
    var fix = function (x) { return lgNow && x.id === 'sleeper' ? Object.assign({}, x, { name: 'Sleeper league', url: 'https://sleeper.com/leagues/' + lgNow.id }) : x; };
    function items(tab) { return [].concat(reg.tools || [], reg.pages || [], reg.external || []).filter(function (x) { return x.tab === tab && okFor(x); }).map(fix); }
    var name = act.name || (home ? 'Rumble Hub' : D.title || 'Rumble Hub');
    var ctxHidden = home || (!VIEWS && !sa);
    var html = '<style>:host{' + vars + '}' + CSS + '.dsk{display:none}@media(min-width:900px){.bar.mbar{display:none}.bar.dsk{display:flex}.sheet{top:52px;bottom:auto;right:auto;width:380px;max-height:calc(100vh - 70px);overflow:auto;transform-origin:top left}.bar .cv{margin-left:6px;font-size:10px;opacity:.7}}</style>' +
      '<div class="ctx' + (VIEWS ? '' : ' nov') + '"' + (ctxHidden ? ' hidden' : '') + '><button class="ib" id="back" aria-label="Back" hidden>‹</button>' +
      (VIEWS ? '<div class="vt" role="tablist" aria-label="' + esc(name) + ' views"></div>' : '<div class="ttl">' + esc(name) + '</div>') +
      '<button class="ib" id="rf" aria-label="Refresh"' + (sa ? '' : ' hidden') + '>⟳</button></div>' +
      '<div class="scrim" hidden></div><div class="sheet" role="dialog" aria-label="Menu" hidden></div>' +
      '<div class="who lgm" hidden><div class="wc" role="dialog" aria-label="Leagues"><h3>Leagues</h3><p>Pick the league the app shows. Another league uses its own scoring and Rumble Central only.</p><div class="lgl"></div><div class="lga"><input inputmode="numeric" autocomplete="off" placeholder="Sleeper league ID" aria-label="Sleeper league ID"><button type="button">Add</button></div><div class="lgs" aria-live="polite"></div><div class="wf"><span></span><button id="lgx">Close</button></div></div></div>' +
      '<div class="who" hidden><div class="wc" role="dialog" aria-label="Who are you?"><h3>Who are you?</h3><p>Pick your team once. It is remembered on this phone and used across the app.</p><div class="wg"></div><div class="wf"><button id="wclear">Not in this list</button><button id="wx">Close</button></div></div></div>';
    // phone: bottom tabs. A group tab shows the tool you are in; a single-tool tab goes straight there.
    html += '<nav class="bar mbar" aria-label="Rumble Hub">';
    tabs.forEach(function (t) {
      if (lgNow && t.id !== 'home' && t.id !== 'league' && !items(t.id).length) return;   // nothing in it for this league
      var list = items(t.id), on = act.tab === t.id, cur = on && act.name ? (act.short || act.name) : null;
      var inner = '<span class="ic">' + icon(t.id) + '</span><span class="lb">' + esc(t.id !== 'home' && list.length > 1 && cur ? cur : t.label) + '</span>';
      var one = t.id === 'home' ? { path: '/' } : list.length === 1 && (list[0].path || list[0].url) ? list[0] : null;
      if (one) html += '<a href="' + esc(one.path || one.url) + '" data-t="' + t.id + '"' + (on ? ' class="on" aria-current="page"' : '') + '>' + inner + '</a>';
      else html += '<button class="grp' + (on ? ' on' : '') + '" data-t="' + t.id + '" aria-haspopup="dialog" aria-expanded="false">' + inner + '</button>';
    });
    // desktop: every tool on one bar
    html += '</nav><nav class="bar dsk" aria-label="Rumble Hub"><a class="brand" href="/">Rumble Hub</a>';
    // desktop: the same five groups as the phone's tabs, each a menu (one tool alone goes straight there), so the two read the same
    tabs.forEach(function (t) {
      if (t.id === 'home') return;
      var list = items(t.id); if (!list.length) return;
      var on = act.tab === t.id, cur = on && act.name ? (act.short || act.name) : '';
      var lb = '<span class="lb">' + esc(t.label) + (cur && list.length > 1 ? ' \u00b7 ' + esc(cur) : '') + '</span>';
      if (list.length === 1 && (list[0].path || list[0].url)) html += '<a href="' + esc(list[0].path || list[0].url) + '"' + (on ? ' class="on" aria-current="page"' : '') + '>' + lb + '</a>';
      else html += '<button class="grp' + (on ? ' on' : '') + '" data-t="' + t.id + '" aria-haspopup="dialog" aria-expanded="false">' + lb + '<span class="cv">\u25BE</span></button>';
    });
    html += '<span class="sp"></span></nav>';
    s.innerHTML = html;
    UI.ctx = s.querySelector('.ctx'); UI.vt = s.querySelector('.vt');
    var sheet = s.querySelector('.sheet'), scrim = s.querySelector('.scrim'), opener = null, openY = 0;
    function close() { sheet.hidden = scrim.hidden = true; if (opener) { opener.setAttribute('aria-expanded', 'false'); opener.focus({ preventScroll: true }); opener = null; } }
    function open(btn, list) {
      if (!sheet.hidden && opener === btn) return close();
      if (opener) opener.setAttribute('aria-expanded', 'false');
      opener = btn; btn.setAttribute('aria-expanded', 'true');
      var lgRow = (btn.getAttribute('data-t') === 'league' || btn.id === 'more') ? '<a href="#" data-lg="1" class="me"><span><b>League: ' + esc(DTF.leagueName()) + '</b><small>Add or switch league</small></span></a>' : '';
      var meRow = (btn.getAttribute('data-t') === 'league' || btn.id === 'more') && !lgNow ? '<a href="#" data-me="1" class="me"><span><b>' + (DTF.meName() ? 'You: ' + esc(DTF.meName()) : 'Who are you?') + '</b><small>' + (DTF.meName() ? 'Tap to change' : 'Pick your team') + '</small></span></a>' : '';
      sheet.innerHTML = lgRow + meRow + list.map(function (x) {
        var ext = !x.path;
        return '<a href="' + esc(x.path || x.url) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + ' class="' + (act.id === x.id ? 'on ' : '') + (ext ? 'xt' : '') + '">' + (x.logo ? (x.id === 'players' ? '<span class="lgw"><img class="lg" src="' + esc(x.logo) + '" alt="" width="36" height="36" style="--c:' + esc(x.color || '#888') + '"><i class="jn">' + String((function () { var n = new Date(); return n.getMonth() < 2 ? n.getFullYear() - 1 : n.getFullYear(); })()).slice(-2) + '</i></span>' : '<img class="lg" src="' + esc(x.logo) + '" alt="" width="36" height="36" style="--c:' + esc(x.color || '#888') + '">') : '') + '<span><b>' + esc(x.name) + '</b>' + (x.description ? '<small>' + esc(x.description) + '</small>' : '') + '</span></a>';
      }).join('');
      if (W.innerWidth >= 900) { var r = btn.getBoundingClientRect(); sheet.style.left = Math.max(8, Math.min(r.left, W.innerWidth - 388)) + 'px'; } else sheet.style.left = '';
      sheet.hidden = scrim.hidden = false; openY = W.scrollY;
    }
    s.querySelectorAll('button[data-t]').forEach(function (b) { b.addEventListener('click', function () { open(b, items(b.getAttribute('data-t'))); }); });
    var more = s.getElementById('more'); if (more) more.addEventListener('click', function () { open(more, (reg.external || []).filter(okFor).map(fix)); });
    scrim.addEventListener('click', close);
    sheet.addEventListener('click', function (e) { var a = e.target.closest('a'); if (!a) return; if (a.hasAttribute('data-me')) { e.preventDefault(); close(); DTF.pickMe(); return; } if (a.hasAttribute('data-lg')) { e.preventDefault(); close(); DTF.pickLeague(); return; } close(); });
    // the "Who are you?" picker (also opened from Home)
    var who = s.querySelector('.who:not(.lgm)'), wg = s.querySelector('.wg');
    function wclose() { who.hidden = true; }
    UI.pick = function () {
      who.hidden = false; wg.innerHTML = '<span style="color:var(--dim)">Loading…</span>';
      DTF.managers().then(function (list) {
        var me = DTF.meName();
        wg.innerHTML = list.length ? list.map(function (m) { return '<button data-id="' + esc(m.id) + '" data-n="' + esc(m.name) + '"' + (me === m.name ? ' class="on"' : '') + '>' + esc(m.name) + '</button>'; }).join('') : '<span style="color:var(--dim)">Couldn\u2019t load the list. Try again in a moment.</span>';
      });
    };
    wg.addEventListener('click', function (e) { var b = e.target.closest('button[data-id]'); if (b) { DTF.setMe({ id: b.dataset.id, name: b.dataset.n }); wclose(); } });
    s.getElementById('wclear').addEventListener('click', function () { DTF.setMe(null); wclose(); });
    s.getElementById('wx').addEventListener('click', wclose);
    who.addEventListener('click', function (e) { if (e.target === who) wclose(); });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!lgm.hidden) lgm.hidden = true; else if (!who.hidden) who.hidden = true; else if (!sheet.hidden) close(); } });
    W.addEventListener('scroll', function () { if (!sheet.hidden && Math.abs(W.scrollY - openY) > 12) close(); }, { passive: true });   // the 1px nudge that re-seats the bars after a tap must not read as the page scrolling away
    // the leagues picker: switch to a saved league, add one by its Sleeper ID, or remove one
    var lgm = s.querySelector('.lgm'), lgl = lgm.querySelector('.lgl'), lgi = lgm.querySelector('input'), lga = lgm.querySelector('.lga button'), lgs = lgm.querySelector('.lgs');
    function lgmsg(t, err) { lgs.textContent = t || ''; lgs.className = 'lgs' + (err ? ' err' : ''); }
    function lgdraw() {
      var cur = DTF.league(), cid = cur ? String(cur.id) : '';
      var rows = [{ id: '', name: 'DTF Club', sub: 'Default league' }].concat(DTF.leagues().map(function (l) { return { id: String(l.id), name: l.name, sub: (l.season ? l.season + ' \u00b7 ' : '') + 'ID ' + l.id, rm: 1 }; }));
      lgl.innerHTML = rows.map(function (r) {
        return '<div class="lgr"><button class="pk' + (r.id === cid ? ' on' : '') + '" data-id="' + esc(r.id) + '"><span><b>' + esc(r.name) + '</b><small>' + esc(r.sub) + '</small></span>' + (r.id === cid ? '<span>\u2713</span>' : '') + '</button>' +
          (r.rm ? '<button class="rm" data-rm="' + esc(r.id) + '" aria-label="Remove ' + esc(r.name) + '">\u00d7</button>' : '') + '</div>';
      }).join('');
    }
    function lgswitch(id) {
      if ((ls('dtf.league') || '') === id) { lgm.hidden = true; return; }
      DTF.setLeague(id || null);
      // a tool that cannot show another league sends you Home; everything else reloads in place
      var tool = activeItem(DTF.registry || FALLBACK) || {};
      if (id && tool.id && !tool.leagues) location.href = '/'; else location.reload();
    }
    UI.league = function () { lgmsg(''); lgi.value = ''; lgdraw(); lgm.hidden = false; };
    lgl.addEventListener('click', function (e) {
      var rm = e.target.closest('button[data-rm]'), pk = e.target.closest('button.pk');
      if (rm) { var wasOn = String(ls('dtf.league')) === rm.getAttribute('data-rm'); DTF.removeLeague(rm.getAttribute('data-rm')); if (wasOn) { location.reload(); return; } lgdraw(); return; }
      if (pk) lgswitch(pk.getAttribute('data-id'));
    });
    function lgadd() {
      lga.disabled = true; lgmsg('Checking Sleeper\u2026');
      DTF.addLeague(lgi.value).then(function (l) { lgi.value = ''; lgmsg('Added ' + l.name + '.'); lgdraw(); }, function (err) { lgmsg(err && err.message || 'Couldn\u2019t add that league.', true); }).then(function () { lga.disabled = false; });
    }
    lga.addEventListener('click', lgadd);
    lgi.addEventListener('keydown', function (e) { if (e.key === 'Enter') lgadd(); });
    lgm.querySelector('#lgx').addEventListener('click', function () { lgm.hidden = true; });
    lgm.addEventListener('click', function (e) { if (e.target === lgm) lgm.hidden = true; });
    var back = s.getElementById('back');
    if (sa && !home && history.length > 1) back.hidden = false;
    back.addEventListener('click', function () { history.back(); });
    s.getElementById('rf').addEventListener('click', DTF.refresh);
    if (VIEWS) {
      UI.vt.innerHTML = VIEWS.items.map(function (it, i) { return '<button role="tab" data-i="' + i + '">' + esc(it.label) + '</button>'; }).join('');
      UI.vt.addEventListener('click', function (e) { var b = e.target.closest('button[data-i]'); if (b) { away(false); pick(+b.getAttribute('data-i')); } });
      paintViews();
    }
    if (sa) root.classList.add('dtf-standalone');
    return host;
  }

  function layout() {
    var css = D.createElement('style');
    css.textContent = ':root{--dtf-top-pad:0px;--dtf-top-h:0px;--dtf-nav-h:0px}' +
      'body.dtf-has-nav{padding-top:var(--dtf-top-pad);padding-bottom:calc(56px + calc(env(safe-area-inset-bottom) * .4));--dtf-nav-h:calc(56px + calc(env(safe-area-inset-bottom) * .4))}' +
      '@media(min-width:900px){body.dtf-has-nav{padding-bottom:0;--dtf-nav-h:0px}}';
    D.head.appendChild(css);
    D.body.classList.add('dtf-has-nav');
    setTop();   // reserve the space before the registry arrives, so nothing jumps
  }

  var hiddenAt = 0;
  D.addEventListener('visibilitychange', function () {
    if (D.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000) DTF.refresh();
    hiddenAt = 0;
  });

  function start() {
    try { injectHead(); sw(); initTips(); } catch (e) {}
    if (embedded) { DTF.ready = Promise.resolve(DTF.registry); return; }
    try { initViews(); layout(); autoHide(); keepViewport(); } catch (e) {}
    DTF.ready = loadRegistry().catch(function () { return FALLBACK; }).then(function (reg) {
      if (DTF.league()) [].concat(reg.tools || [], reg.pages || []).forEach(function (x) { if (x.lv) x.path = '/league/?v=' + x.lv; });   // another league: the simplified Sleeper-built versions of the history tools
      DTF.registry = reg; DTF.tools = reg.tools || FALLBACK.tools;
      try {
        D.body.appendChild(build(reg)); setTop();
        W.addEventListener('resize', setTop);
        W.addEventListener('orientationchange', function () { setTimeout(setTop, 250); }); W.addEventListener('pageshow', setTop); W.addEventListener('load', function () { setTimeout(setTop, 300); });
      } catch (e) { if (W.console) console.warn('dtf-nav failed', e); }
      return reg;
    });
  }
  // one rule for every page: anything carrying data-news="<sleeper player id>" (+ data-n name, data-pos, data-team, and data-l on an ancestor for the league) opens the player card.
  // DTF.pAttr(id, name, pos, team) returns those attributes for a renderer to drop into its markup.
  (function () {
    if (W.__dtfPC) return; W.__dtfPC = 1;   // shell/core.js already set this up (same rule, kept here for tools that load nav.js alone)
    var st = D.createElement('style'); st.textContent = '[data-news],[data-pname]{cursor:pointer}'; (D.head || D.documentElement).appendChild(st);
    W.DTF = W.DTF || {}; var Q = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    W.DTF.pAttr = function (id, name, pos, team) { return ' data-news="' + Q(id) + '" data-n="' + Q(name) + '" data-pos="' + Q(pos) + '" data-team="' + Q(team) + '"'; };
    var SL = null; function slim() { return SL || (SL = fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })); }
    var norm = function (x) { return String(x || '').toLowerCase().replace(/[.'\u2019]/g, '').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim(); };
    // pages that only have a name (no Sleeper id) mark it data-pname="Full Name" (+ data-pos): the id is looked up when it is tapped
    function byName(n, pos) {
      return slim().then(function (db) { var k = norm(n), best = null; Object.keys(db).forEach(function (id) { var p = db[id]; if (norm(p.full_name) !== k) return; var sc = (p.team ? 2 : 0) + (pos && p.position === pos ? 4 : 0); if (!best || sc > best.sc) best = { id: id, p: p, sc: sc }; }); return best; });
    }
    D.addEventListener('click', function (e) {
      if (e.__pc) return; var t = e.target && e.target.closest ? e.target.closest('[data-news],[data-pname]') : null; if (!t) return;
      e.__pc = 1; e.preventDefault(); e.stopPropagation();
      if (!t.getAttribute('data-news')) {
        byName(t.getAttribute('data-pname'), t.getAttribute('data-pos')).then(function (b) { if (!b) return; var lg0 = t.closest('[data-l]'), go0 = function () { W.DTFNews.open({ id: b.id, name: b.p.full_name, pos: b.p.position, team: b.p.team, lid: lg0 ? lg0.getAttribute('data-l') : null }); }; if (W.DTFNews) go0(); else { var s0 = D.createElement('script'); s0.src = '/shell/player-news.js'; s0.onload = go0; D.head.appendChild(s0); } });
        return;
      }
      var lg = t.closest('[data-l]'), go = function () { W.DTFNews.open({ id: t.getAttribute('data-news'), name: t.getAttribute('data-n'), pos: t.getAttribute('data-pos'), team: t.getAttribute('data-team'), lid: lg ? lg.getAttribute('data-l') : null }); };
      if (W.DTFNews) go(); else { var sc = D.createElement('script'); sc.src = '/shell/player-news.js'; sc.onload = go; D.head.appendChild(sc); }
    }, true);
  })();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
