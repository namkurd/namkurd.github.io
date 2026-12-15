/* Loading screen for a Sleeper league other than DTF Club, shown while a tool builds its data from Sleeper (a few seconds the first time).
 * It cycles through facts about THAT league - biggest scores, closest games, streaks, titles, trades, big FAB bids - worked out from the
 * league's own history as soon as it arrives. Repeat visits (data cached on this device) skip the screen unless the load is slow.
 *   <script src="/shell/league-loading.js"></script>   (loads nothing else; needs shell/league-players.js for the facts)
 *   DTFLoading.start(title)  -> shows it (only when a league is saved, and the page is cold or slow)
 *   DTFLoading.done(kind)    -> hides it and remembers the tool is warm on this device */
(function () {
  'use strict';
  var W = window, LID = null, el = null, fe = null, timer = 0, slow = 0, shown = 0, t0 = 0, facts = [], idx = 0, finished = false;
  try { LID = localStorage.getItem('dtf.league'); } catch (e) {}
  var KIND = (location.pathname.split('/').filter(Boolean)[0] || 'home').toLowerCase();
  function warmKey() { return 'dtfl.warm.' + LID + '.' + KIND; }
  function isWarm() { try { return !!localStorage.getItem(warmKey()); } catch (e) { return false; } }
  var GENERIC = [
    'Everything here is rebuilt from Sleeper for your league, using its own scoring settings.',
    'The first load pulls every season of your league’s history. After that it is kept on this device and opens quickly.',
    'Points above replacement compare a player with what a freely available player at his position would have scored.'
  ];
  function esc(x) { return String(x).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function css() {
    var st = document.createElement('style');
    st.textContent = '#dtfl{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg,#0f1115);color:var(--text,#e8eaf0);font-family:var(--font-body,system-ui,sans-serif);transition:opacity .3s}' +
      '#dtfl.out{opacity:0;pointer-events:none}#dtfl .in{width:min(640px,100%);text-align:center}' +
      '#dtfl .ring{width:46px;height:46px;margin:0 auto 16px;border-radius:50%;border:3px solid rgba(128,128,128,.25);border-top-color:var(--accent,#3CCBB0);animation:dtflspin .9s linear infinite}' +
      '#dtfl .t{font-size:1.4rem;font-weight:800}#dtfl .s{margin-top:4px;opacity:.7;font-size:.95rem}' +
      '#dtfl .card{margin-top:26px;min-height:120px;padding:18px 22px 20px;border:1px solid var(--border,rgba(128,128,128,.3));border-radius:16px;background:var(--surface,rgba(128,128,128,.08));text-align:left}' +
      '#dtfl .k{font-size:.66rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--accent,#3CCBB0);margin-bottom:10px}' +
      '#dtfl .f{font-size:1.12rem;line-height:1.55;text-wrap:pretty;transition:opacity .3s,transform .3s}#dtfl .f.sw{opacity:0;transform:translateY(6px)}' +
      '#dtfl .n{font-size:1.5rem;font-weight:800;color:var(--accent,#3CCBB0);display:block;margin-bottom:2px}' +
      '@keyframes dtflspin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){#dtfl .ring{animation-duration:3s}}';
    document.head.appendChild(st);
  }
  function paint(f) {
    if (typeof f === 'string') fe.innerHTML = esc(f);
    else fe.innerHTML = '<span class="n">' + esc(f.n) + '</span>' + esc(f.t);
  }
  function tick() {
    fe.classList.add('sw');
    setTimeout(function () { paint(facts[idx++ % facts.length]); fe.classList.remove('sw'); }, 280);
  }
  function show(title) {
    if (el || finished) return; shown = 1; t0 = Date.now(); css();
    el = document.createElement('div'); el.id = 'dtfl'; el.setAttribute('role', 'status');
    el.innerHTML = '<div class="in"><div class="ring"></div><div class="t">' + esc(title || 'Loading your league') + '</div><div class="s" id="dtfl-s">Reading the league history from Sleeper…</div><div class="card"><div class="k">Did you know</div><div class="f" id="dtfl-f"></div></div></div>';
    document.body.appendChild(el); fe = document.getElementById('dtfl-f');
    paint(facts[idx++ % facts.length]);
    timer = setInterval(tick, 3600);
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  // facts about the league, from its own history
  function compute(chain, db) {
    var out = [], games = [], streak = {}, titles = {}, trades = {}, nTrades = 0, bid = null, topPl = null, seasonPts = [], tx = 0, mgrs = {};
    chain.forEach(function (S) {
      var y = S.league.season, un = {}; S.users.forEach(function (u) { un[u.user_id] = u.display_name || u.user_id; });
      var rn = {}; S.rosters.forEach(function (r) { rn[r.roster_id] = (r.owner_id && un[r.owner_id]) || ('Team ' + r.roster_id); mgrs[rn[r.roster_id]] = 1; });
      var fin = (S.bracket || []).filter(function (g) { return g.p === 1 && g.w; })[0];
      if (fin && rn[fin.w]) titles[rn[fin.w]] = (titles[rn[fin.w]] || []).concat(y);
      var tot = {};
      S.weeks.forEach(function (ms, wi) {
        var w = wi + 1, by = {};
        ms.forEach(function (m) {
          if (!(m.pts > 0)) return; tot[m.r] = (tot[m.r] || 0) + m.pts;
          if (m.m != null) (by[m.m] = by[m.m] || []).push(m);
          Object.keys(m.pp || {}).forEach(function (pid) { var v = m.pp[pid]; if (m.s.indexOf(pid) >= 0 && db[pid] && (!topPl || v > topPl.v)) topPl = { v: v, pid: pid, m: rn[m.r], y: y, w: w }; });
        });
        Object.keys(by).forEach(function (k) {
          var g = by[k]; if (g.length !== 2) return;
          games.push({ y: y, w: w, a: rn[g[0].r], pa: g[0].pts, b: rn[g[1].r], pb: g[1].pts });
        });
      });
      Object.keys(tot).forEach(function (r) { seasonPts.push({ m: rn[r], y: y, v: tot[r] }); });
      S.tx.forEach(function (t) {
        tx++;
        if (t.ty === 'trade' && t.r && t.r.length > 1) { nTrades++; t.r.forEach(function (r) { trades[rn[r]] = (trades[rn[r]] || 0) + 1; }); }
        if (t.ty === 'waiver' && t.bid && (!bid || t.bid > bid.v)) { var pid = Object.keys(t.a || {})[0]; bid = { v: t.bid, m: rn[t.a[pid]], y: y, pid: pid }; }
      });
    });
    function name(pid) { var p = db[pid]; return p ? (p.position === 'DEF' ? ((p.first_name || '') + ' ' + (p.last_name || '')).trim() : (p.full_name || '')) : ''; }
    function r1(x) { return Math.round(x * 10) / 10; }
    var best = null, low = null, blow = null, close = null;
    games.forEach(function (g) {
      [[g.a, g.pa], [g.b, g.pb]].forEach(function (x) { if (!best || x[1] > best.v) best = { v: x[1], m: x[0], y: g.y, w: g.w }; if (!low || x[1] < low.v) low = { v: x[1], m: x[0], y: g.y, w: g.w }; });
      var d = Math.abs(g.pa - g.pb), win = g.pa > g.pb ? g.a : g.b, lose = g.pa > g.pb ? g.b : g.a;
      if (!blow || d > blow.d) blow = { d: d, w: win, l: lose, y: g.y, wk: g.w };
      if (d > 0 && (!close || d < close.d)) close = { d: d, w: win, l: lose, y: g.y, wk: g.w };
    });
    if (best) out.push({ n: r1(best.v) + ' points', t: 'is the highest score in your league’s history, by ' + best.m + ' in week ' + best.w + ' of ' + best.y + '.' });
    if (low && low.v > 0) out.push({ n: r1(low.v) + ' points', t: 'is the lowest score ever, by ' + low.m + ' in week ' + low.w + ' of ' + low.y + '. Ouch.' });
    if (blow) out.push({ n: r1(blow.d) + '-point margin', t: ': the biggest blowout, ' + blow.w + ' over ' + blow.l + ' in week ' + blow.wk + ' of ' + blow.y + '.' });
    if (close) out.push({ n: r1(close.d) + ' points', t: 'was the closest finish: ' + close.w + ' edged ' + close.l + ' in week ' + close.wk + ' of ' + close.y + '.' });
    // longest win streak
    var runs = {}, bestRun = null;
    games.slice().sort(function (p, q) { return (p.y - q.y) || (p.w - q.w); }).forEach(function (g) {
      [[g.a, g.pa > g.pb, g.pa === g.pb], [g.b, g.pb > g.pa, g.pa === g.pb]].forEach(function (x) {
        var r = runs[x[0]] = runs[x[0]] || { n: 0 };
        if (x[1]) { r.n++; if (!bestRun || r.n > bestRun.n) bestRun = { n: r.n, m: x[0], y: g.y, w: g.w }; } else if (!x[2]) r.n = 0;
      });
    });
    if (bestRun && bestRun.n >= 4) out.push({ n: bestRun.n + ' wins in a row', t: 'is the longest win streak, by ' + bestRun.m + ', ending in week ' + bestRun.w + ' of ' + bestRun.y + '.' });
    var tk = Object.keys(titles).sort(function (a, b) { return titles[b].length - titles[a].length; });
    if (tk.length) out.push({ n: titles[tk[0]].length + (titles[tk[0]].length === 1 ? ' title' : ' titles'), t: ': ' + tk[0] + ' leads the league (' + titles[tk[0]].join(', ') + ').' });
    var tm = Object.keys(trades).sort(function (a, b) { return trades[b] - trades[a]; });
    if (nTrades) out.push({ n: nTrades + ' trades', t: 'have been made in this league' + (tm.length ? ', and ' + tm[0] + ' was in ' + trades[tm[0]] + ' of them.' : '.') });
    if (bid) out.push({ n: '$' + bid.v, t: 'is the biggest FAB bid ever won' + (name(bid.pid) ? ': ' + bid.m + ' on ' + name(bid.pid) : ' by ' + bid.m) + ' in ' + bid.y + '.' });
    if (topPl && name(topPl.pid)) out.push({ n: r1(topPl.v) + ' points', t: 'is the biggest game by a starter: ' + name(topPl.pid) + ' for ' + topPl.m + ', week ' + topPl.w + ' of ' + topPl.y + '.' });
    seasonPts.sort(function (a, b) { return b.v - a.v; });
    if (seasonPts.length) out.push({ n: Math.round(seasonPts[0].v) + ' points', t: 'is the most scored in a season: ' + seasonPts[0].m + ' in ' + seasonPts[0].y + '.' });
    if (tx > 50) out.push({ n: tx.toLocaleString() + ' moves', t: 'across ' + chain.length + ' seasons and ' + Object.keys(mgrs).length + ' managers: trades, waivers and free-agent pickups.' });
    return out;
  }
  function loadFacts() {
    if (!LID || !W.DTFLeaguePlayers) return;
    var ck = 'dtfl.facts.' + LID;
    try { var c = JSON.parse(localStorage.getItem(ck) || 'null'); if (c && c.length) { facts = shuffle(c.slice()).concat(GENERIC.slice(0, 1)); } } catch (e) {}
    Promise.all([W.DTFLeaguePlayers.chain(LID), fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })]).then(function (a) {
      var f = compute(a[0], a[1] || {}); if (!f.length) return;
      try { localStorage.setItem(ck, JSON.stringify(f)); } catch (e) {}
      if (!finished) { facts = shuffle(f.slice()).concat(GENERIC.slice(0, 1)); idx = 0; if (fe) { var s = document.getElementById('dtfl-s'); if (s) s.textContent = 'Building it from your league’s own scoring…'; paint(facts[idx++]); } }
    }).catch(function () {});
  }
  function start(title) {
    if (!LID) return; facts = GENERIC.slice(); loadFacts();
    // cached before? only show it if the load turns out slow; cold: right away
    if (isWarm()) slow = setTimeout(function () { show(title); }, 1500); else show(title);
    setTimeout(function () { done(); }, 90000);
  }
  function done() {
    if (finished) return; finished = true; clearTimeout(slow); clearInterval(timer);
    try { localStorage.setItem(warmKey(), '1'); } catch (e) {}
    if (!el) return;
    var wait = Math.max(0, 1200 - (Date.now() - t0));
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320); }, wait);
  }
  W.addEventListener('unhandledrejection', function () { if (el) done(); });
  // just the facts (for another screen with its own look, e.g. Rumble Central's): Promise of ['<number> <sentence>', ...]
  function factList() {
    var ck = 'dtfl.facts.' + LID;
    if (!LID || !W.DTFLeaguePlayers) return Promise.resolve([]);
    return Promise.all([W.DTFLeaguePlayers.chain(LID), fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })]).then(function (a) {
      var f = compute(a[0], a[1] || {}); try { localStorage.setItem(ck, JSON.stringify(f)); } catch (e) {} return f.map(function (x) { return x.n + ' ' + x.t; });
    }).catch(function () { return []; });
  }
  W.DTFLoading = { start: start, done: done, facts: factList };
})();
