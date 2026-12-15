/* Managers-page data for ANY Sleeper league, built in the browser (same shape as data/managers/*.json for DTF Club).
 *   DTFLeagueManagers.build(leagueId).then(function (b) { b.index = { managers: [...] }, b.detail[managerId] })
 * Uses DTFLeaguePlayers.chain() (every season of the league: matchups, rosters, bracket, draft). Needs shell/league-players.js loaded first. */
(function () {
  'use strict';
  var W = window;
  function r1(x) { return Math.round(x * 10) / 10; }
  function slug(n) { return String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team'; }
  function top(a, n, f) { return a.slice().sort(f).slice(0, n); }
  function roundName(r, max) { return r === max ? 'Final' : r === max - 1 ? 'Semifinal' : r === max - 2 ? 'Quarterfinal' : 'Round ' + r; }

  function build(lid) {
    var slim = fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    return Promise.all([DTFLeaguePlayers.chain(lid), slim]).then(function (a) {
      var chain = a[0], db = a[1] || {}, cur = Number(chain[chain.length - 1].league.season);
      var uname = {}, uteam = {}; chain.forEach(function (s) { s.users.forEach(function (u) { uname[u.user_id] = u.display_name || u.user_id; }); });
      var M = {};   // name -> accumulated manager
      function mg(n) { return M[n] || (M[n] = { name: n, id: slug(n), seasons: [], games: [], po: [], plays: {}, picks: [], years: {} }); }
      var seasonPts = {};   // year -> pid -> points as a starter, league-wide (for draft value)
      chain.forEach(function (s) {
        var y = Number(s.league.season), ps = s.league.playoff_start || 15, done = s.league.status === 'complete';
        var names = {}, team = {};
        s.rosters.forEach(function (x) { names[x.roster_id] = (x.owner_id && uname[x.owner_id]) || ('Team ' + x.roster_id); });
        s.users.forEach(function (u) { s.rosters.forEach(function (x) { if (x.owner_id === u.user_id) team[x.roster_id] = u.team || ''; }); });
        // playoff participants per round, from the winners bracket
        var br = s.bracket || [], maxR = br.reduce(function (m, g) { return Math.max(m, g.r || 0); }, 0), winOf = {}, loseOf = {};
        br.forEach(function (g) { winOf[g.m] = g.w; loseOf[g.m] = g.l; });
        function res(t) { return t == null ? null : typeof t === 'object' ? (t.w != null ? winOf[t.w] : loseOf[t.l]) : t; }
        var inRound = {}, inPO = {};
        br.forEach(function (g) { [g.t1, g.t2].forEach(function (t) { var r = res(t); if (r != null) { (inRound[g.r] = inRound[g.r] || {})[r] = 1; inPO[r] = 1; } }); });
        // games
        var through = 0, tot = {}, rec = {}; s.rosters.forEach(function (x) { rec[x.roster_id] = { w: 0, l: 0, pf: 0, pa: 0 }; });
        s.weeks.forEach(function (ms, wi) {
          var w = wi + 1, sum = 0; ms.forEach(function (m) { sum += m.pts; }); if (!sum) return; through = w;
          var avg = sum / ms.length, by = {}; ms.forEach(function (m) { (by[m.m] = by[m.m] || []).push(m); });
          var rnd = w - ps + 1;
          ms.forEach(function (m) {
            var o = (by[m.m] || []).filter(function (z) { return z.r !== m.r; })[0]; if (!o) return;
            var reg = w < ps, isPO = !reg && inRound[rnd] && inRound[rnd][m.r] && inRound[rnd][o.r];
            if (!reg && !isPO) return;   // consolation / toilet bowl games
            var win = m.pts > o.pts, n = names[m.r], g = { s: y, w: w, opp: names[o.r], pts: r1(m.pts), oppPts: r1(o.pts), win: win, reg: reg, avg: avg };
            if (isPO) { g.round = roundName(rnd, maxR); }
            mg(n).games.push(g);
            if (reg) { var e = rec[m.r]; e.pf += m.pts; e.pa += o.pts; if (win) e.w++; else e.l++; }
            m.s.forEach(function (pid, i) {
              if (!pid || pid === '0') return; var pt = m.sp[i] || 0;
              seasonPts[y] = seasonPts[y] || {}; seasonPts[y][pid] = (seasonPts[y][pid] || 0) + pt;
              var pl = mg(n).plays; var e2 = pl[pid] || (pl[pid] = { id: pid, n: 0, pts: 0, from: y, to: y, yrs: {}, games: [] }); e2.n++; e2.pts += pt; e2.to = y; e2.from = Math.min(e2.from, y); e2.yrs[y] = 1; e2.games.push({ pts: pt, s: y, w: w, opp: names[o.r], win: win });
            });
          });
        });
        // standings and result
        var order = s.rosters.map(function (x) { return x.roster_id; }).sort(function (p, q) { return (rec[q].w - rec[p].w) || (rec[q].pf - rec[p].pf); });
        var bestPf = order.slice().sort(function (p, q) { return rec[q].pf - rec[p].pf; })[0];
        var fin = br.filter(function (g) { return g.p === 1; })[0], third = br.filter(function (g) { return g.p === 3; })[0];
        s.rosters.forEach(function (x) {
          var n = names[x.roster_id], e = rec[x.roster_id], rank = order.indexOf(x.roster_id) + 1, result;
          if (!done) result = 'In progress'; else if (fin && fin.w === x.roster_id) result = 'Champion'; else if (fin && fin.l === x.roster_id) result = 'Runner-up'; else if (inPO[x.roster_id]) result = 'Made playoffs'; else result = 'Missed playoffs';
          var m = mg(n); m.years[y] = 1;
          m.seasons.push({ s: y, team: team[x.roster_id] || '', w: e.w, l: e.l, pf: r1(e.pf), pa: r1(e.pa), rank: rank, of: order.length, fieldPct: null, luck: null, seed: rank, result: result, sacko: false, seed1: rank === 1, topPf: bestPf === x.roster_id,
            third: !!(third && third.w === x.roster_id), po: !!inPO[x.roster_id] });
        });
        // draft picks (auction price when there is one)
        (s.draft || []).forEach(function (d) { d.picks.forEach(function (k) { var n = names[k.r]; if (n && k.pid) mg(n).picks.push({ s: y, pid: k.pid, price: k.amt, no: k.no }); }); });
      });
      // per-season position ranks of every player (draft value)
      var posRank = {};
      Object.keys(seasonPts).forEach(function (y) { var by = {}; Object.keys(seasonPts[y]).forEach(function (pid) { var p = (db[pid] || {}).position || '?'; (by[p] = by[p] || []).push(pid); }); posRank[y] = {}; Object.keys(by).forEach(function (p) { by[p].sort(function (u, v) { return seasonPts[y][v] - seasonPts[y][u]; }).forEach(function (pid, i) { posRank[y][pid] = i + 1; }); }); });
      var names = Object.keys(M).sort(), detail = {}, index = [];
      names.forEach(function (n) {
        var m = M[n], S = m.seasons.sort(function (p, q) { return p.s - q.s; }), G = m.games.sort(function (p, q) { return (p.s - q.s) || (p.w - q.w); });
        var ys = S.map(function (x) { return x.s; }), active = ys.indexOf(cur) >= 0;
        var titles = S.filter(function (x) { return x.result === 'Champion'; }).map(function (x) { return x.s; }), ru = S.filter(function (x) { return x.result === 'Runner-up'; }).map(function (x) { return x.s; });
        var W_ = 0, L_ = 0, pf = 0, pa = 0; S.forEach(function (x) { W_ += x.w; L_ += x.l; pf += x.pf; pa += x.pa; });
        var career = { w: W_, l: L_, pf: r1(pf), pa: r1(pa), seasons: S.length, titles: titles, runnerUps: ru, thirds: S.filter(function (x) { return x.third; }).map(function (x) { return x.s; }), playoffs: S.filter(function (x) { return x.po; }).length, sackos: [], seed1: S.filter(function (x) { return x.seed1; }).map(function (x) { return x.s; }), topPf: S.filter(function (x) { return x.topPf; }).map(function (x) { return x.s; }), fieldPct: null };
        var best = S.slice().sort(function (p, q) { return (q.w - p.w) || (q.pf - p.pf); })[0];
        var gm = G.map(function (g) { return g; });
        function gs(a) { return a.map(function (g) { return { s: g.s, w: g.w, opp: g.opp, pts: g.pts, oppPts: g.oppPts, win: g.win, reg: g.reg }; }); }
        var wins = gm.filter(function (g) { return g.win; }), loss = gm.filter(function (g) { return !g.win; });
        function streak(f) { var best = { n: 0 }, run = 0; gm.forEach(function (g) { if (f(g)) { run++; if (run > best.n) best = { n: run, end: [g.s, g.w] }; } else run = 0; }); return best; }
        var reg = gm.filter(function (g) { return g.reg; }), pog = gm.filter(function (g) { return !g.reg; });
        var avg = function (a) { return a.length ? r1(a.reduce(function (t, g) { return t + g.pts; }, 0) / a.length) : null; };
        var games = gm.length ? {
          n: gm.length, avg: avg(gm), regAvg: avg(reg), poAvg: avg(pog),
          high: gs(top(gm, 5, function (p, q) { return q.pts - p.pts; })), bigWins: gs(top(wins, 5, function (p, q) { return (q.pts - q.oppPts) - (p.pts - p.oppPts); })),
          worstLosses: gs(top(loss, 5, function (p, q) { return (q.oppPts - q.pts) - (p.oppPts - p.pts); })), closest: gs(top(gm, 5, function (p, q) { return Math.abs(p.pts - p.oppPts) - Math.abs(q.pts - q.oppPts); })),
          unlucky: gs(top(loss.filter(function (g) { return g.pts > g.avg; }), 5, function (p, q) { return q.pts - p.pts; })), lucky: gs(top(wins.filter(function (g) { return g.pts < g.avg; }), 5, function (p, q) { return p.pts - q.pts; })),
          winStreak: streak(function (g) { return g.win; }), loseStreak: streak(function (g) { return !g.win; })
        } : {};
        // rivals
        var rv = {}; gm.forEach(function (g) { var r = rv[g.opp] || (rv[g.opp] = { opp: g.opp, g: 0, w: 0, l: 0, pf: 0, pa: 0, seq: '', po: { w: 0, l: 0 } }); if (g.reg) { r.g++; r.pf += g.pts; r.pa += g.oppPts; if (g.win) r.w++; else r.l++; } else if (g.win) r.po.w++; else r.po.l++; r.seq += g.win ? 'W' : 'L'; });
        var rl = Object.keys(rv).map(function (k) { var r = rv[k], gg = r.g || 1; return { opp: r.opp, g: r.g, w: r.w, l: r.l, pf: r1(r.pf / gg), pa: r1(r.pa / gg), last5: r.seq.slice(-5), po: r.po.w || r.po.l ? r.po : null }; }).sort(function (p, q) { return q.g - p.g; });
        var played = rl.filter(function (r) { return r.g >= 3; });
        var rivals = { list: rl, since: ys[0], nemesis: (played.slice().sort(function (p, q) { return (p.w - p.l) - (q.w - q.l); })[0] || {}).opp, victim: (played.slice().sort(function (p, q) { return (q.w - q.l) - (p.w - p.l); })[0] || {}).opp, closest: (played.slice().sort(function (p, q) { return Math.abs(p.w - p.l) - Math.abs(q.w - q.l); })[0] || {}).opp, mostPlayed: (rl[0] || {}).opp };
        // playoffs
        var paths = []; S.forEach(function (x) { var pg = G.filter(function (g) { return g.s === x.s && !g.reg; }); if (pg.length) paths.push({ s: x.s, games: pg.map(function (g) { return { round: g.round, w: g.w, win: g.win, opp: g.opp, pts: g.pts, oppPts: g.oppPts }; }) }); });
        var pw = pog.filter(function (g) { return g.win; }).length;
        var playoffs = { apps: career.playoffs, w: pw, l: pog.length - pw, titles: titles, finals: titles.concat(ru).sort(), avgPts: avg(pog), missed: S.length - career.playoffs, paths: paths, heartbreaks: gs(pog.filter(function (g) { return !g.win; }).sort(function (p, q) { return Math.abs(p.pts - p.oppPts) - Math.abs(q.pts - q.oppPts); }).slice(0, 3)).map(function (g, i) { return Object.assign(g, { round: (pog.filter(function (z) { return z.s === g.s && z.w === g.w; })[0] || {}).round }); }) };
        // players
        var pl = Object.keys(m.plays).map(function (k) { var p = m.plays[k], v = db[k] || {}; return { id: k, name: v.position === 'DEF' ? ((v.first_name || '') + ' ' + (v.last_name || '')).trim() : (v.full_name || k), pos: v.position || '', team: v.team || '', n: p.n, pts: r1(p.pts), seasons: Object.keys(p.yrs).length, from: p.from, to: p.to, ppg: r1(p.pts / p.n), games: p.games }; });
        var mostStarted = {}, topGames = {};
        ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].forEach(function (pos) {
          var a = pl.filter(function (p) { return p.pos === pos; });
          mostStarted[pos] = top(a, 5, function (p, q) { return q.n - p.n; }).map(function (p) { return { id: p.id, name: p.name, pos: p.pos, team: p.team, n: p.n, pts: p.pts, from: p.from, to: p.to }; });
          var gg = []; a.forEach(function (p) { p.games.forEach(function (g) { gg.push({ id: p.id, name: p.name, pos: p.pos, team: p.team, pts: r1(g.pts), s: g.s, w: g.w, opp: g.opp, win: g.win }); }); });
          topGames[pos] = top(gg, 5, function (p, q) { return q.pts - p.pts; });
        });
        var players = pl.length ? { topPoints: top(pl, 10, function (p, q) { return q.pts - p.pts; }).map(function (p) { return { id: p.id, name: p.name, pos: p.pos, team: p.team, n: p.n, pts: p.pts, seasons: p.seasons, from: p.from, to: p.to, ppg: p.ppg }; }), mostStarted: mostStarted, topGames: topGames, starts: pl.reduce(function (t, p) { return t + p.n; }, 0), distinct: pl.length } : {};
        // auction draft
        var pk = m.picks.filter(function (p) { return p.price; }), draft = {};
        if (pk.length) {
          var dv = pk.map(function (p) { var v = db[p.pid] || {}, rk = (posRank[p.s] || {})[p.pid]; return { s: p.s, name: v.full_name || p.pid, pos: v.position || '', price: p.price, pts: r1((seasonPts[p.s] || {})[p.pid] || 0), rank: rk || '–', team: v.team || '' }; });
          draft = { picks: pk.length, seasons: Object.keys(pk.reduce(function (o, p) { o[p.s] = 1; return o; }, {})).length, spent: pk.reduce(function (t, p) { return t + p.price; }, 0), priciest: top(dv, 5, function (p, q) { return q.price - p.price; }) };
        }
        var team = (S[S.length - 1] || {}).team;
        detail[m.id] = { name: n, id: m.id, active: active, years: [ys[0], ys[ys.length - 1]], seasons: S.map(function (x) { return { s: x.s, team: x.team, w: x.w, l: x.l, pf: x.pf, pa: x.pa, rank: x.rank, of: x.of, luck: null, seed: x.seed, result: x.result, sacko: false, seed1: x.seed1, topPf: x.topPf }; }), career: career, bestSeason: best && best.s, games: games, rivals: rivals, playoffs: playoffs, players: players, draft: draft, awards: { titles: titles, runnerUps: ru, thirds: career.thirds, sackos: [], seed1: career.seed1, topPf: career.topPf } };
        index.push({ id: m.id, name: n, active: active, years: [ys[0], ys[ys.length - 1]], titles: titles.length, finals: titles.length + ru.length, playoffs: career.playoffs, seasons: S.length, w: W_, l: L_, team: team || '', lastResult: (S[S.length - 1] || {}).result });
      });
      return { index: { schema: '1', season: String(cur), managers: index }, detail: detail };
    });
  }
  W.DTFLeagueManagers = { build: build };
})();
