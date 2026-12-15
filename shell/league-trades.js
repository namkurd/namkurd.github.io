/* Trade Network data for ANY Sleeper league, built in the browser in the same shape SleeperTradeNodes/data.json uses
 * ({managers, trades, liveSeasons, standings}). No player-value (v) pricing - that process is specific to DTF Club - so each side's result is
 * the points the acquired players actually produced for the team that got them ("fp" started / "fpr" rostered / "fpo" playoffs) and the
 * points above replacement while in the starting lineup ("lg"). Needs shell/league-players.js and shell/league-fab.js. */
(function () {
  'use strict';
  var W = window;
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function build(lid) {
    return Promise.all([W.DTFLeaguePlayers.chain(lid), W.DTFLeagueFab.build(lid)]).then(function (a) {
      var chain = a[0], fab = a[1], ids = [];
      chain.forEach(function (s) { s.tx.forEach(function (t) { if (t.ty === 'trade') Object.keys(t.a || {}).forEach(function (p) { ids.push(p); }); }); });
      return W.DTFLeagueFab.loadDB(ids).then(function (db) {
        var meta = {}; fab.seasons.forEach(function (m) { meta[m.s] = m; });
        var trades = [], standings = {}, mgrs = {}, live = [];
        chain.forEach(function (S) {
          var y = Number(S.league.season), m = meta[y] || { repl: { pos: {} }, reg_end: (S.league.playoff_start || 15) - 1, done: 0 }, rp = {};
          Object.keys(m.repl.pos || {}).forEach(function (k) { rp[k] = m.repl.pos[k].ppg; });
          var uname = {}; S.users.forEach(function (u) { uname[u.user_id] = u.display_name || u.user_id; });
          var rn = {}; S.rosters.forEach(function (r) { rn[r.roster_id] = (r.owner_id && uname[r.owner_id]) || ('Team ' + r.roster_id); mgrs[rn[r.roster_id]] = 1; });
          if (S.league.status !== 'complete') live.push(y);
          var ps = S.league.playoff_start || 15, regEnd = ps - 1, done = m.done || 0;
          // standings (regular-season rank; c/s/t from the bracket)
          var rows = S.rosters.map(function (r) { var s = r.settings || {}; return { n: rn[r.roster_id], rid: r.roster_id, w: s.wins || 0, f: (s.fpts || 0) + (s.fpts_decimal || 0) / 100 }; }).sort(function (p, q) { return (q.w - p.w) || (q.f - p.f); });
          var fin = (S.bracket || []).filter(function (g) { return g.p === 1 && g.w; })[0], thr = (S.bracket || []).filter(function (g) { return g.p === 3 && g.w; })[0], st = standings[y] = {};
          rows.forEach(function (x, i) { var o = { r: i + 1, n: rows.length }; if (fin && fin.w === x.rid) o.p = 'c'; else if (fin && fin.l === x.rid) o.p = 's'; else if (thr && thr.w === x.rid) o.p = 't'; st[x.n] = o; });
          var alive = {}; (S.bracket || []).forEach(function (g) { [g.t1, g.t2].forEach(function (t) { if (typeof t === 'number') alive[t + '|' + (ps + g.r - 1)] = 1; }); });
          var mx = {}; S.weeks.forEach(function (ms, i) { var o = mx[i + 1] = {}; ms.forEach(function (q) { o[q.r] = q; }); });
          var txs = S.tx.slice().sort(function (p, q) { return (p.w - q.w) || ((p.c || 0) - (q.c || 0)); });
          S.tx.forEach(function (t) {
            if (t.ty !== 'trade' || !t.r || t.r.length < 2) return;
            var rA = t.r[0], rB = t.r[1], sides = {};
            function side(rid) {
              var gs = [], d = { on: 0, off: 0, w0: null, w1: null, n: 0, wk: {}, pl: [] }, tot = 0;
              Object.keys(t.a || {}).filter(function (p) { return t.a[p] === rid; }).forEach(function (pid) {
                var info = W.DTFLeagueFab.label(db, pid), g = { n: info.p + ' ' + info.n + (info.t ? ' - ' + info.t : ''), v: 0, fp: 0, fpr: 0, fpo: 0, st: 0, bn: 0, stop: null, stopWk: null }, par = 0, pnW = 0;
                var gone = txs.filter(function (x) { return x !== t && (x.w > t.w || (x.w === t.w && (x.c || 0) > (t.c || 0))) && x.d && x.d[pid] === rid; })[0];
                var end = Math.min(gone ? gone.w : 17, done, 17), appeared = false;
                for (var w = t.w; w <= end; w++) {
                  var row = (mx[w] || {})[rid]; if (w > regEnd && !alive[rid + '|' + w]) break; if (!row) continue;
                  if (row.p.indexOf(pid) < 0) { if (appeared || w > t.w + 1) break; continue; }
                  appeared = true;
                  var p = row.pp[pid] || 0, isS = row.s.indexOf(pid) >= 0;
                  if (isS) {
                    g.st++; if (w <= regEnd) g.fp += p; else g.fpo += p;
                    var diff = p - (rp[info.p] || 0); par += diff; d.wk[w] = (d.wk[w] || 0) + diff; pnW++;
                  } else g.bn++;
                  g.fpr += p;
                }
                if (gone) { g.stop = gone.ty === 'trade' ? 'traded' : 'dropped'; g.stopWk = gone.w; }
                g.fp = r2(g.fp + g.fpo); g.fpr = r2(g.fpr); g.fpo = r2(g.fpo);
                tot += par; d.pl.push({ n: g.n, d: r1(par), s: g.st, r: 0 }); gs.push(g);
              });
              var wks = Object.keys(d.wk).map(Number).sort(function (p, q) { return p - q; });
              d.d = r1(tot); d.n = wks.length; d.w0 = wks[0] || null; d.w1 = wks.length ? wks[wks.length - 1] : null; d.wk = wks.map(function (w) { return [w, r1(d.wk[w])]; });
              return { gs: gs, d: d, par: tot };
            }
            var A = side(rA), B = side(rB), fpa = A.gs.reduce(function (s, g) { return s + g.fp; }, 0), fpb = B.gs.reduce(function (s, g) { return s + g.fp; }, 0);
            trades.push({ s: y, w: t.w, a: rn[rA], b: rn[rB], ag: A.gs, bg: B.gs, va: 0, vb: 0, tv: 0, fpa: r2(fpa), fpb: r2(fpb), fpNet: r2(fpa - fpb), id: t.id,
              lga: r1(A.par), lgb: r1(B.par), lgNet: r1(A.par - B.par), lgw: Math.max(A.d.n, B.d.n), lgd: { a: A.d, b: B.d } });
          });
        });
        trades.sort(function (p, q) { return (p.s - q.s) || (p.w - q.w); });
        return { managers: Object.keys(mgrs).sort(), trades: trades, liveSeasons: live, standings: standings, noValues: true };
      });
    });
  }
  W.DTFLeagueTrades = { build: build };
})();
