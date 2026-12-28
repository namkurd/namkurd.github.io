/* Rumble Hub core: the small helpers every page and tool shares, in one place so one fix lands everywhere.
 *   <script src="/shell/core.js"></script>   (tiny, no dependencies; load it before the page's own scripts)
 *   DTFCore.esc(s)                      HTML-escape
 *   DTFCore.json(url, { timeout, retry, ttl })   fetch JSON with a timeout, a retry with backoff, one request per URL at a time,
 *                                       and (ttl ms) a sessionStorage copy so a page reopened in the same tab answers at once
 *   DTFCore.posQ(rosterPositions)       '&position[]=QB&...' for Sleeper's bulk stats/projections feeds: only the positions a
 *                                       league can start (about a third of the download). Matches fantasy_positions, so a
 *                                       two-way player (Travis Hunter DB/WR) is still included.
 *   DTFCore.players(ids)                pid -> player: the hourly slim file, the full Sleeper list only if an id is missing
 *   DTFCore.season()                    the NFL season a date belongs to (Jan-Aug count toward the season before)
 * Shell modules use these when present and fall back to their own plain fetch, so a tool that doesn't load core.js still works. */
(function () {
  if (window.DTFCore) return;
  var inflight = {}, mem = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function once(url, o) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl && o.timeout ? setTimeout(function () { ctl.abort(); }, o.timeout) : 0;
    return fetch(url, Object.assign({}, o.init || {}, ctl ? { signal: ctl.signal } : {})).then(function (r) {
      clearTimeout(t); if (!r.ok) { var e = new Error('HTTP ' + r.status + ' ' + url); e.status = r.status; throw e; } return r.json();
    }, function (e) { clearTimeout(t); throw e; });
  }
  function json(url, o) {
    o = o || {}; var retry = o.retry == null ? 1 : o.retry, timeout = o.timeout == null ? 15000 : o.timeout, key = 'dtfc.' + url;
    if (o.ttl) {
      if (mem[url] && Date.now() - mem[url].t < o.ttl) return Promise.resolve(mem[url].v);
      try { var c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < o.ttl) { mem[url] = c; return Promise.resolve(c.v); } } catch (e) {}
    }
    if (inflight[url]) return inflight[url];
    var n = 0;
    function go() {
      return once(url, { timeout: timeout, init: o.init }).catch(function (e) {
        if (n++ < retry && !(e.status >= 400 && e.status < 500 && e.status !== 429)) return wait(500 * n).then(go);   // a 404 won't fix itself; a timeout or 5xx might
        throw e;
      });
    }
    var p = inflight[url] = go().then(function (v) {
      delete inflight[url];
      if (o.ttl) { mem[url] = { t: Date.now(), v: v }; try { sessionStorage.setItem(key, JSON.stringify(mem[url])); } catch (e) { /* too big for the tab's storage: memory only */ } }
      return v;
    }, function (e) { delete inflight[url]; throw e; });
    return p;
  }
  var OFF = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'], IDP = ['DL', 'LB', 'DB'];
  function posQ(rp) {
    var want = OFF.slice();
    if ((rp || []).some(function (s) { return /^(DL|LB|DB|DE|DT|CB|S|IDP_FLEX)$/.test(s); })) want = want.concat(IDP);
    return want.map(function (p) { return '&position[]=' + p; }).join('');
  }
  var slimP = null, fullP = null;
  function slim() { return slimP || (slimP = json('/data/players_slim.json', { timeout: 20000 }).catch(function (e) { slimP = null; throw e; })); }
  function full() {
    return fullP || (fullP = json('https://api.sleeper.app/v1/players/nfl', { timeout: 45000 }).then(function (db) {
      var o = ['QB', 'RB', 'WR', 'TE'];   // a defender also eligible on offense plays offense in these leagues
      Object.keys(db || {}).forEach(function (id) { var p = db[id]; if (p && p.position && o.indexOf(p.position) < 0 && p.position !== 'K' && p.position !== 'DEF' && p.position !== 'FB') { var f = (p.fantasy_positions || []).filter(function (x) { return o.indexOf(x) >= 0; })[0]; if (f) p.position = f; } });
      return db;
    }).catch(function (e) { fullP = null; throw e; }));
  }
  function players(ids) {
    ids = (ids || []).filter(function (i) { return i && i !== '0'; });
    return slim().then(function (s) { return ids.every(function (i) { return s[i]; }) ? s : full().catch(function () { return s; }); }, function () { return full(); });
  }
  function season(d) { d = d || new Date(); return d.getMonth() < 8 ? d.getFullYear() - 1 : d.getFullYear(); }
  // one rule for every page: anything carrying data-news="<sleeper id>" (+ data-n, data-pos, data-team; data-l on an ancestor for the league)
  // opens the player card (shell/player-news.js, loaded on first tap). A name with no id: data-pname="Full Name" (+ data-pos).
  // DTF.pAttr(id, name, pos, team) gives those attributes to a renderer. shell/nav.js has the same rule for tools that load it alone.
  (function () {
    if (window.__dtfPC) return; window.__dtfPC = 1;
    var D = document, W = window, st = D.createElement('style'); st.textContent = '[data-news],[data-pname]{cursor:pointer}'; (D.head || D.documentElement).appendChild(st);
    W.DTF = W.DTF || {};
    W.DTF.pAttr = function (id, name, pos, team) { return ' data-news="' + esc(id) + '" data-n="' + esc(name) + '" data-pos="' + esc(pos) + '" data-team="' + esc(team) + '"'; };
    var norm = function (x) { return String(x || '').toLowerCase().replace(/[.'\u2019]/g, '').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim(); };
    function byName(n, pos) {
      return slim().catch(function () { return {}; }).then(function (db) { var k = norm(n), best = null; Object.keys(db).forEach(function (id) { var p = db[id]; if (norm(p.full_name) !== k) return; var sc = (p.team ? 2 : 0) + (pos && p.position === pos ? 4 : 0); if (!best || sc > best.sc) best = { id: id, p: p, sc: sc }; }); return best; });
    }
    function card(o) { var go = function () { W.DTFNews.open(o); }; if (W.DTFNews) go(); else { var sc = D.createElement('script'); sc.src = '/shell/player-news.js'; sc.onload = go; D.head.appendChild(sc); } }
    D.addEventListener('click', function (e) {
      if (e.__pc) return; var t = e.target && e.target.closest ? e.target.closest('[data-news],[data-pname]') : null; if (!t) return;
      e.__pc = 1; e.preventDefault(); e.stopPropagation();
      var lg = t.closest('[data-l]'), lid = lg ? lg.getAttribute('data-l') : null;
      if (t.getAttribute('data-news')) return card({ id: t.getAttribute('data-news'), name: t.getAttribute('data-n'), pos: t.getAttribute('data-pos'), team: t.getAttribute('data-team'), lid: lid });
      byName(t.getAttribute('data-pname'), t.getAttribute('data-pos')).then(function (b) { if (b) card({ id: b.id, name: b.p.full_name, pos: b.p.position, team: b.p.team, lid: lid }); });
    }, true);
  })();
  // one rule for every page: anything carrying data-gs="<team>" data-gw="<week>" (+ data-gy season, data-gl league) opens that game's summary
  // (shell/game-summary.js, loaded on first tap): the scoring plays and every fantasy scorer. Put it on a player's weekly points or a game's final score.
  (function () {
    if (window.__dtfGS) return; window.__dtfGS = 1; var D = document, W = window;
    D.addEventListener('click', function (e) {
      if (W.DTFGame || e.__gs) return; var t = e.target && e.target.closest ? e.target.closest('[data-gs]') : null; if (!t || t.closest('#dtf-gs')) return;
      var team = t.getAttribute('data-gs'), week = t.getAttribute('data-gw'); if (!team || !week) return; e.__gs = 1; e.preventDefault(); e.stopPropagation();
      var sc = D.createElement('script'); sc.src = '/shell/game-summary.js?v=1'; sc.onload = function () { W.DTFGame.open({ team: team, week: week, season: t.getAttribute('data-gy'), lid: t.getAttribute('data-gl'), mine: {} }); }; D.head.appendChild(sc);
    }, true);
  })();
  window.DTFCore = { esc: esc, json: json, posQ: posQ, players: players, slim: slim, season: season, v: 1 };
})();
