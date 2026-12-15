/* Players-page data for ANY Sleeper league, built in the browser from Sleeper's own API (the same shape tools/build_players.py writes for DTF Club).
 *   DTFLeaguePlayers.build(leagueId).then(function (b) { b.index (like data/players/index.json), b.detail[playerId] (like a shard entry) })
 * It walks previous_league_id back through every season: weekly matchups (who was rostered / started, points), transactions (adds, drops, trades, FAB),
 * the draft (auction price or pick number) and the playoff bracket (title / runner-up rosters). Finished seasons are kept in localStorage. */
(function () {
  'use strict';
  var API = 'https://api.sleeper.app/v1', W = window, POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  function get(p) {
    var n = 0;
    function go() { return fetch(API + p).then(function (r) { if (!r.ok) throw new Error('Sleeper HTTP ' + r.status); return r.json(); }).catch(function (e) { if (++n < 3) return new Promise(function (res) { setTimeout(res, 400 * n); }).then(go); throw e; }); }
    return go();
  }
  function pool(items, fn, k) {
    var out = new Array(items.length), i = 0;
    function next() { if (i >= items.length) return Promise.resolve(); var j = i++; return fn(items[j]).then(function (v) { out[j] = v; return next(); }); }
    var ws = []; for (var t = 0; t < Math.min(k, items.length); t++) ws.push(next());
    return Promise.all(ws).then(function () { return out; });
  }
  function r1(x) { return x == null ? null : Math.round(x * 10) / 10; }
  function ck(id) { return 'dtflp.' + id; }
  function cget(id) { try { var v = JSON.parse(localStorage.getItem(ck(id)) || 'null'); return v && v.v === 3 ? v : null; } catch (e) { return null; } }
  function cset(id, s) { try { localStorage.setItem(ck(id), JSON.stringify(Object.assign({ v: 3 }, s))); } catch (e) { /* storage full: fetched again next time */ } }

  // one season, reduced to what the page needs
  function season(lid) {
    var c = cget(lid); if (c) return Promise.resolve(c);
    return get('/league/' + lid).then(function (lg) {
      var done = lg.status === 'complete', wk = []; for (var w = 1; w <= 18; w++) wk.push(w);
      return Promise.all([
        get('/league/' + lid + '/users'), get('/league/' + lid + '/rosters'),
        pool(wk, function (w) { return get('/league/' + lid + '/matchups/' + w).catch(function () { return []; }); }, 6),
        pool(wk, function (w) { return get('/league/' + lid + '/transactions/' + w).catch(function () { return []; }); }, 6),
        get('/league/' + lid + '/winners_bracket').catch(function () { return []; }),
        get('/league/' + lid + '/drafts').catch(function () { return []; })
      ]).then(function (r) {
        var drafts = (r[5] || []).filter(function (d) { return d.status === 'complete'; });
        return Promise.all(drafts.map(function (d) { return get('/draft/' + d.draft_id + '/picks').catch(function () { return []; }).then(function (p) { return { type: d.type, picks: p }; }); })).then(function (dp) {
          var s = {
            league: { league_id: lg.league_id, season: lg.season, status: lg.status, name: lg.name, previous_league_id: lg.previous_league_id, playoff_start: (lg.settings || {}).playoff_week_start },
            users: (r[0] || []).map(function (u) { return { user_id: u.user_id, display_name: u.display_name, team: (u.metadata || {}).team_name || '' }; }),
            rosters: (r[1] || []).map(function (x) { return { roster_id: x.roster_id, owner_id: x.owner_id }; }),
            weeks: r[2].map(function (ms) { return (ms || []).filter(function (m) { return m.players && m.players.length; }).map(function (m) { return { r: m.roster_id, m: m.matchup_id, p: m.players, s: m.starters || [], sp: m.starters_points || [], pp: m.players_points || {}, pts: m.points || 0 }; }); }),
            tx: [].concat.apply([], r[3].map(function (ts, i) { return (ts || []).filter(function (t) { return t.status === 'complete'; }).map(function (t) { return { id: t.transaction_id, w: i + 1, ty: t.type, a: t.adds || {}, d: t.drops || {}, r: t.roster_ids || [], bid: (t.settings || {}).waiver_bid, pk: (t.draft_picks || []).map(function (k) { return [k.season, k.round, k.roster_id, k.previous_owner_id, k.owner_id]; }), c: t.status_updated || t.created || 0 }; }); })),
            bracket: r[4] || [],
            draft: dp.map(function (d) { return { type: d.type, picks: d.picks.map(function (p) { return { pid: p.player_id, r: p.roster_id, no: p.pick_no, amt: p.metadata && p.metadata.amount ? Number(p.metadata.amount) : null }; }) }; })
          };
          if (done) cset(lid, s);
          return s;
        });
      });
    });
  }

  // every season of a league, oldest first (also used by the Managers page)
  function chainOf(lid) {
    function ids(id, out) { if (!id || id === '0') return Promise.resolve(out); return get('/league/' + id).then(function (l) { out.push(String(id)); return ids(l.previous_league_id, out); }); }
    return ids(String(lid), []).then(function (list) { return Promise.all(list.map(season)); }).then(function (ss) { return ss.sort(function (x, y) { return Number(x.league.season) - Number(y.league.season); }); });
  }
  function build(lid) {
    var slim = fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    var chain = [];
    // the season ids first (one tiny request each), then every season in parallel
    function ids(id, out) { if (!id || id === '0') return Promise.resolve(out); return get('/league/' + id).then(function (l) { out.push(String(id)); return ids(l.previous_league_id, out); }); }
    var walk = function (id) { return ids(String(id), []).then(function (list) { return Promise.all(list.map(season)); }).then(function (ss) { chain = ss; }); };
    return Promise.all([walk(lid), slim]).then(function (a) {
      var db = a[1] || {};
      chain.sort(function (x, y) { return Number(x.league.season) - Number(y.league.season); });
      // managers: one per Sleeper user (latest display name wins)
      var uname = {}; chain.forEach(function (s) { s.users.forEach(function (u) { uname[u.user_id] = u.display_name || u.user_id; }); });
      var seen = {}, mgrs = [];
      var rm = {};   // season -> roster_id -> manager name
      chain.forEach(function (s) {
        var m = rm[s.league.season] = {};
        s.rosters.forEach(function (x) { var n = (x.owner_id && uname[x.owner_id]) || ('Team ' + x.roster_id); m[x.roster_id] = n; if (!seen[n]) { seen[n] = 1; mgrs.push(n); } });
      });
      mgrs.sort(); var MI = {}; mgrs.forEach(function (m, i) { MI[m] = i; });
      var P = {};
      function pl(pid) { return P[pid] || (P[pid] = { own: {}, mgr: {}, tx: [], dr: [], ch: [], fn: [], games: [], owners: {}, starters: {}, adds: 0, drops: 0, trades: 0, fab: 0, wp: {}, bp: [] }); }
      var through = {};
      chain.forEach(function (s) {
        var y = Number(s.league.season), M = rm[s.league.season], last = 0;
        s.weeks.forEach(function (ms, wi) {
          var w = wi + 1, tot = 0; ms.forEach(function (m) { tot += m.pts; });
          if (!tot) return; last = w;
          var by = {}; ms.forEach(function (m) { (by[m.m] = by[m.m] || []).push(m.r); });
          ms.forEach(function (m) {
            var name = M[m.r], other = (by[m.m] || []).filter(function (x) { return x !== m.r; })[0], win = other != null ? m.pts > (ms.filter(function (z) { return z.r === other; })[0] || { pts: 0 }).pts : null;
            var sp = {}; m.s.forEach(function (id, i) { if (id && id !== '0') sp[id] = m.sp[i] || 0; });
            m.p.forEach(function (pid) {
              var p = pl(pid), k = name + '|' + y, st = sp[pid] != null;
              var o = p.own[k] || (p.own[k] = { m: name, y: y, a: [] }); for (var q = 0; q < 18; q++) if (!o.a[q]) o.a[q] = '-';
              o.a[w - 1] = st ? 's' : 'b';
              var g = p.mgr[name] || (p.mgr[name] = [0, 0, 0, 0, 0, 0]); g[0]++; p.owners[name] = 1;
              var pts = m.pp[pid] || 0;
              if (st) { g[1]++; g[2] += sp[pid]; p.starters[name] = 1; if (win === true) g[4]++; else if (win === false) g[5]++; p.games.push(sp[pid]); } else { g[3] += pts; p.bp.push([name, y, w, pts]); }
              (p.wp[y] = p.wp[y] || {})[w] = st ? sp[pid] : pts;
            });
          });
        });
        through[y] = last;   // capped to the final's week once the bracket is known (below)
        // transactions
        s.tx.slice().sort(function (a, b) { return a.c - b.c; }).forEach(function (t) {
          var wk = Math.max(1, Math.min(18, t.w)), ids;
          if (t.ty === 'trade') {
            var recv = {}; Object.keys(t.a).forEach(function (pid) { var n = M[t.a[pid]], v = db[pid] || {}; (recv[n] = recv[n] || []).push(((v.position || '') + ' ' + (v.full_name || pid)).trim()); });
            t.pk.forEach(function (k) { var n = M[k[4]]; (recv[n] = recv[n] || []).push("'" + String(k[0]).slice(2) + ' R' + k[1] + ' pick'); });
            Object.keys(t.a).forEach(function (pid) { var p = pl(pid), to = M[t.a[pid]], fr = M[t.r.filter(function (r) { return r !== t.a[pid]; })[0]]; p.trades++; p.tx.push([y, wk, 'trade', to, fr || null, null, [t.id, recv]]); p.owners[to] = 1; });
            Object.keys(t.d).forEach(function (pid) { pl(pid).owners[M[t.d[pid]]] = 1; });
          } else {
            Object.keys(t.a).forEach(function (pid) { var p = pl(pid), bid = t.ty === 'waiver' ? t.bid : null; p.adds++; p.fab += bid || 0; p.tx.push([y, wk, 'add', M[t.a[pid]], null, bid || null]); p.owners[M[t.a[pid]]] = 1; });
            Object.keys(t.d).forEach(function (pid) { var p = pl(pid); p.drops++; p.tx.push([y, wk, 'drop', M[t.d[pid]], null, null]); p.owners[M[t.d[pid]]] = 1; });
          }
        });
        // draft: auction price, or the pick number for a snake / linear draft
        (s.draft || []).forEach(function (d) { d.picks.forEach(function (k) { if (!k.pid) return; var n = M[k.r]; if (!n) return; var p = pl(k.pid); p.dr.push([y, n, k.amt || 0, k.no || null, null, null, k.no ? Math.ceil(k.no / (s.rosters.length || 12)) : null]); p.owners[n] = 1; }); });
        // champion / runner-up: the players on the final's two rosters
        var fin = (s.bracket || []).filter(function (g) { return g.p === 1 && g.w && g.l; })[0] || (s.bracket || []).filter(function (g) { return g.w && g.l; }).sort(function (a, b) { return b.r - a.r; })[0];
        var fw = (s.league.playoff_start || 15) + ((fin && fin.r) || 3) - 1;
        if (fin && s.league.status === 'complete') {
          through[y] = Math.min(last, Math.min(fw, 18));
          [[fin.w, 'ch'], [fin.l, 'fn']].forEach(function (z) {
            var wkm = s.weeks[Math.min(fw, 18) - 1] || [], row = wkm.filter(function (m) { return m.r === z[0]; })[0]; if (!row) return;
            row.p.forEach(function (pid) { pl(pid)[z[1]].push([y, M[z[0]], row.s.indexOf(pid) >= 0 ? 1 : 0]); });
          });
        }
      });
      var cur = Number(chain[chain.length - 1].league.season);
      var cols = ['id', 'name', 'pos', 'team', 'college', 'owners', 'startedBy', 'wkRost', 'wkStart', 'startPct', 'pts', 'ppg', 'adds', 'drops', 'trades', 'fab', 'drafts', 'spent', 'maxBid', 'titles', 'finals', 'plays', 'shotguns', 'injOut', 'startedOut', 'first', 'last', 'best', 'wins', 'losses', 'sackos', 'mg'];
      var rows = [], detail = {};
      Object.keys(P).forEach(function (pid) {
        var p = P[pid], v = db[pid] || {};
        if (!p.games.length && !p.dr.length && !p.ch.length) return;
        var pos = POS.indexOf(v.position) >= 0 ? v.position : (v.position || '?'), name = v.position === 'DEF' ? ((v.first_name || '') + ' ' + (v.last_name || '')).trim() : (v.full_name || pid);
        var mg = {}; function g(m) { return mg[m] || (mg[m] = [MI[m], 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); }
        Object.keys(p.mgr).forEach(function (m) { var a = p.mgr[m], e = g(m); e[1] = a[0]; e[2] = a[1]; e[3] = r1(a[2]); e[13] = a[4]; e[14] = a[5]; });
        p.tx.forEach(function (t) { var e = g(t[3]); if (t[2] === 'add') { e[4]++; e[7] += t[5] || 0; } else if (t[2] === 'drop') e[5]++; else { e[6]++; if (t[4]) g(t[4])[6]++; } });
        p.dr.forEach(function (d) { var e = g(d[1]); e[8]++; e[9] += d[2]; });
        p.ch.forEach(function (c) { g(c[1])[10]++; }); p.fn.forEach(function (c) { g(c[1])[15]++; });
        var wkR = 0, wkS = 0, pts = 0, wins = 0, losses = 0; Object.keys(p.mgr).forEach(function (m) { var a = p.mgr[m]; wkR += a[0]; wkS += a[1]; pts += a[2]; wins += a[4]; losses += a[5]; });
        var ys = {}; p.dr.forEach(function (d) { ys[d[0]] = 1; }); Object.keys(p.own).forEach(function (k) { ys[p.own[k].y] = 1; }); ys = Object.keys(ys).map(Number).sort();
        var spent = p.dr.reduce(function (a, d) { return a + d[2]; }, 0), maxBid = p.dr.reduce(function (a, d) { return Math.max(a, d[2]); }, 0), best = p.games.length ? Math.max.apply(null, p.games) : null;
        rows.push([pid, name, pos, pos === 'DEF' ? pid : (v.team || null), null, Object.keys(p.owners).length, Object.keys(p.starters).length, wkR, wkS, wkR ? Math.round(100 * wkS / wkR) : null, r1(pts), wkS ? r1(pts / wkS) : null, p.adds, p.drops, p.trades, p.fab, p.dr.length, Math.round(spent), Math.round(maxBid) || null, p.ch.length, p.fn.length, 0, 0, 0, 0, ys[0] || null, ys[ys.length - 1] || null, r1(best), wins, losses, 0, Object.keys(mg).map(function (k) { return mg[k]; }).sort(function (a, b) { return a[0] - b[0]; })]);
        var own = Object.keys(p.own).map(function (k) { var o = p.own[k]; return [o.m, o.y, o.a.join('').replace(/-+$/, '')]; }).sort(function (a, b) { return (a[1] - b[1]) || (a[0] < b[0] ? -1 : 1); });
        var bh = {}; p.bp.forEach(function (b) { var e = bh[b[0]] || (bh[b[0]] = [0, 0]); e[0] += b[3]; e[1]++; });
        var wp = {}; Object.keys(p.wp).forEach(function (y) { var o = p.wp[y], n = Math.max.apply(null, Object.keys(o).map(Number)), a = []; for (var w = 1; w <= n; w++) a.push(o[w] != null ? r1(o[w]) : null); wp[y] = a; });
        detail[pid] = {
          bye: {}, own: own, mgr: Object.keys(p.mgr).map(function (m) { var a = p.mgr[m], b = bh[m] || [0, 0]; return [m, a[0], a[1], r1(a[2]), r1(a[3]), a[4], a[5], r1(b[0]), b[1]]; }).sort(function (a, b) { return (b[2] - a[2]) || (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1); }),
          tx: p.tx.sort(function (a, b) { return (a[0] - b[0]) || (a[1] - b[1]); }), dr: p.dr.sort(function (a, b) { return a[0] - b[0]; }), ch: p.ch, sk: [], fn: p.fn, tp: [], sg: [], out: {}, ob: {}, wp: wp,
          best: [], tpn: 0, inj: { O: 0, OS: 0, D: 0, DS: 0, Q: 0, QS: 0, types: [], ppgQ: null, nQ: 0, ppgOk: null, nOk: 0 }
        };
      });
      rows.sort(function (a, b) { return (b[10] || 0) - (a[10] || 0) || (a[1] < b[1] ? -1 : 1); });
      var ys2 = chain.map(function (s) { return Number(s.league.season); });
      var th = {}; ys2.forEach(function (y) { th[String(y)] = through[y] || 0; });
      return { index: { schema: 1, season: cur, shards: 1, cols: cols, managers: mgrs, seasons: ys2, rows: rows, through: th, generic: true }, detail: detail };
    });
  }
  var chainMemo = {};
  W.DTFLeaguePlayers = { build: build, chain: function (l) { return chainMemo[l] || (chainMemo[l] = chainOf(l).catch(function (e) { delete chainMemo[l]; throw e; })); } };
})();
