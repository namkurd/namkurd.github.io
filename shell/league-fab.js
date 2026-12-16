/* FAB-Management data for ANY Sleeper league, built in the browser: the same shape update_waivers.py writes to data.json for DTF Club
 * (seasons, adds, drops, summary, constants), minus the Sit/Start tab (needs projections) and DTF-only extras (rumbles, podium, sacko).
 *   DTFLeagueFab.build(leagueId).then(function (data) { ... })
 * Points above replacement use the league's own scoring_settings applied to Sleeper's weekly NFL stats; the replacement level per position
 * is the same rule as par.py (rank = avg starters per week + bench buffer x teams). Finished seasons are cached in localStorage. */
(function () {
  'use strict';
  var API = 'https://api.sleeper.app/v1', W = window;
  var BUF = { QB: 0.5, RB: 1, WR: 1, TE: 0.5, K: 0.5, DEF: 0.5 }, POSS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  var HIT = 25, EDGE = 3, SPIKE = 8, PRE = 3, POST = 4, LAST = 17, MINGP = 0.4;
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
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function ck(id) { return 'dtflf.' + id; }
  function cget(id) { try { var v = JSON.parse(localStorage.getItem(ck(id)) || 'null'); return v && v.v === 2 ? v : null; } catch (e) { return null; } }
  function cset(id, o) { try { localStorage.setItem(ck(id), JSON.stringify({ v: 2, d: o })); } catch (e) { /* too big: rebuilt next time */ } }

  var dbP = null;
  function loadDB(ids) {
    if (dbP) return dbP;
    return (dbP = fetch('/data/players_slim.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function () { return {}; }).then(function (s) {
      return ids.every(function (i) { return s[i]; }) ? s : fetch(API + '/players/nfl').then(function (r) { return r.json(); }).then(function (db) { var o = ['QB', 'RB', 'WR', 'TE']; Object.keys(db).forEach(function (id) { var p = db[id]; if (p && p.position && o.indexOf(p.position) < 0 && ['K', 'DEF', 'FB'].indexOf(p.position) < 0) { var f = (p.fantasy_positions || []).filter(function (x) { return o.indexOf(x) >= 0; })[0]; if (f) p.position = f; } }); return db; }).catch(function () { return s; });
    }));
  }
  function label(db, pid) {
    var p = db[pid]; if (!p) return { n: 'Player ' + pid, p: '?', t: '' };
    return { n: p.position === 'DEF' ? ((p.first_name || '') + ' ' + (p.last_name || '')).trim() : (p.full_name || ((p.first_name || '') + ' ' + (p.last_name || '')).trim() || pid), p: p.position || (/^\d+$/.test(pid) ? '?' : 'DEF'), t: p.team || '' };
  }

  // weekly league-scored points of every NFL player, {week: {pid: pts}} (only players with a game)
  function weekPoints(lg, weeks, db) {
    var sc = lg.scoring_settings || {};
    return pool(weeks, function (w) { return get('/stats/nfl/regular/' + lg.season + '/' + w).catch(function () { return null; }); }, 5).then(function (res) {
      var out = {};
      res.forEach(function (st, i) {
        var o = out[weeks[i]] = {}; if (!st) return;
        Object.keys(st).forEach(function (pid) {
          var s = st[pid]; if (!s || pid.indexOf('TEAM_') === 0 || !db[pid]) return;
          if (!(s.gp > 0) && !(s.gms_active > 0)) return;
          var p = 0; Object.keys(s).forEach(function (k) { if (sc[k] != null && typeof s[k] === 'number') p += s[k] * sc[k]; });
          o[pid] = p;
        });
      });
      return out;
    });
  }


  var ELIG = { QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'], DEF: ['DEF'], FLEX: ['RB', 'WR', 'TE'], REC_FLEX: ['WR', 'TE'], WRRB_FLEX: ['WR', 'RB'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'] }, TOSS = 2;
  // Sleeper's pre-game projections scored with the league's settings, {week: {pid: pts}}
  function projections(lg, weeks, db) {
    var sc = lg.scoring_settings || {};
    return pool(weeks, function (w) { return get('/projections/nfl/regular/' + lg.season + '/' + w).catch(function () { return null; }); }, 5).then(function (res) {
      var out = {};
      res.forEach(function (st, i) {
        var o = out[weeks[i]] = {}; if (!st) return;
        Object.keys(st).forEach(function (pid) { var x = st[pid]; if (!x || !db[pid]) return; var p = 0; Object.keys(x).forEach(function (k) { if (sc[k] != null && typeof x[k] === 'number') p += x[k] * sc[k]; }); o[pid] = r2(p); });
      });
      return out;
    });
  }
  function tier(ps, pb) { if (pb == null) return null; var gap = pb - (ps || 0); if (gap > TOSS) return 'against'; if (Math.abs(gap) <= TOSS) return 'flip'; return null; }
  function lineupDecisions(S, lg, db, WP, PJ, rp, rn, season, regEnd, done) {
    var slots = (lg.roster_positions || []).filter(function (x) { return x !== 'BN' && x !== 'IR' && x !== 'TAXI'; }), out = [], calls = [];
    var pos = function (pid) { var p = db[pid]; return (p && p.position) || (/^\d+$/.test(pid) ? '?' : 'DEF'); }, nm = function (pid) { return label(db, pid).n; };
    for (var w = 1; w <= Math.min(done, regEnd); w++) {
      var rows = S.weeks[w - 1] || [], played = WP[w] || {}, pj = PJ[w] || {};
      rows.forEach(function (e) {
        var opp = e.m != null ? rows.filter(function (o) { return o.m === e.m && o.r !== e.r; })[0] : null, pts = e.pp || {}, st = e.s || [];
        var bench = e.p.filter(function (p) { return st.indexOf(p) < 0; }), bad = [], good = [];
        st.forEach(function (pid, i) {
          if (!pid || pid === '0' || i >= slots.length) return;
          var ps = pos(pid); if (rp[ps] == null) return; var sc = pts[pid] || 0;
          if (sc < rp[ps]) bad.push([i, pid, ps, sc]); else good.push([i, pid, ps, sc]);
        });
        var base = function (slot, pid, q, tr, extra) { return Object.assign({ s: season, w: w, m: rn[e.r], slot: slot, my: r2(e.pts || 0), opp: opp ? r2(opp.pts || 0) : null, oppm: opp ? rn[opp.r] : null }, extra); };
        var used = {};
        bad.sort(function (a, b) { return (a[3] - rp[a[2]]) - (b[3] - rp[b[2]]); }).forEach(function (b) {
          var slot = slots[b[0]], el = ELIG[slot] || [slot];
          var c = bench.filter(function (q) { return !used[q] && el.indexOf(pos(q)) >= 0 && rp[pos(q)] != null && (pts[q] || 0) > rp[pos(q)] && (pts[q] || 0) > b[3]; })
            .map(function (q) { return [pts[q] || 0, q, tier(pj[b[1]], pj[q])]; }).filter(function (x) { return x[2]; });
          if (!c.length) return;
          var best = c.sort(function (x, y) { return ((y[2] === 'against') - (x[2] === 'against')) || (y[0] - x[0]); })[0], q = best[1];
          used[q] = 1;
          out.push(base(slot, b[1], q, best[2], { out: { pid: b[1], pl: nm(b[1]), pos: b[2], pts: r2(b[3]), rp: rp[b[2]], played: played[b[1]] != null ? 1 : 0, proj: pj[b[1]] == null ? null : pj[b[1]] },
            inn: { pid: q, pl: nm(q), pos: pos(q), pts: r2(best[0]), rp: rp[pos(q)], proj: pj[q] == null ? null : pj[q] }, tier: best[2] === 'against' ? 'clear' : best[2], lost: r2(best[0] - b[3]) }));
        });
        var usedW = {};
        good.sort(function (a, b) { return (pj[b[1]] || 0) - (pj[a[1]] || 0); }).forEach(function (g) {
          var slot = slots[g[0]], el = ELIG[slot] || [slot];
          var c = bench.filter(function (q) { return !usedW[q] && el.indexOf(pos(q)) >= 0 && rp[pos(q)] != null && (pts[q] || 0) < rp[pos(q)] && (pts[q] || 0) < g[3]; })
            .map(function (q) { return [pj[q], q, tier(pj[g[1]], pj[q])]; }).filter(function (x) { return x[2]; });
          if (!c.length) return;
          var best = c.sort(function (x, y) { return ((y[2] === 'against') - (x[2] === 'against')) || ((y[0] || 0) - (x[0] || 0)); })[0], q = best[1];
          usedW[q] = 1;
          calls.push(base(slot, g[1], q, best[2], { tier: best[2] === 'against' ? 'brain' : 'flip', out: { pid: g[1], pl: nm(g[1]), pos: g[2], pts: r2(g[3]), rp: rp[g[2]], proj: pj[g[1]] == null ? null : pj[g[1]] },
            inn: { pid: q, pl: nm(q), pos: pos(q), pts: r2(pts[q] || 0), rp: rp[pos(q)], proj: pj[q] == null ? null : pj[q] }, gain: r2(g[3] - (pts[q] || 0)) }));
        });
      });
    }
    var wl = {}; out.forEach(function (d) { var k = d.m + '|' + d.w; wl[k] = (wl[k] || 0) + d.lost; });
    out.forEach(function (d) { var t = wl[d.m + '|' + d.w]; d.flipped = d.opp != null && d.my < d.opp && d.opp <= d.my + t ? 1 : 0; d.wkLost = r2(t); });
    return { lineup: out, calls: calls };
  }

  function analyze(S, lg, db) {
    var season = Number(S.league.season), finished = S.league.status === 'complete';
    var ps = S.league.playoff_start || 15, regEnd = ps - 1;
    var played = []; S.weeks.forEach(function (ms, i) { if (ms.some(function (m) { return m.pts > 0; })) played.push(i + 1); });
    var done = played.length ? played[played.length - 1] : 0, nWk = Math.min(done, LAST);
    var wks = []; for (var w = 1; w <= nWk; w++) wks.push(w);
    var uname = {}; S.users.forEach(function (u) { uname[u.user_id] = u.display_name || u.user_id; });
    var rn = {}; S.rosters.forEach(function (r) { rn[r.roster_id] = (r.owner_id && uname[r.owner_id]) || ('Team ' + r.roster_id); });
    return weekPoints(lg, wks, db).then(function (WP) {
      // replacement level (regular-season weeks only)
      var rw = wks.filter(function (w) { return w <= regEnd; }), teams = lg.total_rosters || S.rosters.length, startN = {};
      rw.forEach(function (w) { (S.weeks[w - 1] || []).forEach(function (m) { m.s.forEach(function (p) { if (p && p !== '0' && db[p]) startN[db[p].position] = (startN[db[p].position] || 0) + 1; }); }); });
      var minGp = Math.max(1, Math.ceil(MINGP * rw.length)), repl = { weeks: rw.length, regWeeks: regEnd, teams: teams, minGp: minGp, pos: {} };
      POSS.forEach(function (pos) {
        var st = rw.length ? (startN[pos] || 0) / rw.length : 0, buf = BUF[pos] * teams, rank = Math.max(1, Math.round(st + buf)), cand = [];
        Object.keys(db).forEach(function () { });
        var seen = {};
        rw.forEach(function (w) { Object.keys(WP[w] || {}).forEach(function (pid) { if (db[pid].position === pos) seen[pid] = 1; }); });
        Object.keys(seen).forEach(function (pid) {
          var v = rw.filter(function (w) { return WP[w] && WP[w][pid] != null; }).map(function (w) { return WP[w][pid]; });
          if (v.length >= minGp) cand.push([v.reduce(function (a, b) { return a + b; }, 0) / v.length, pid, v.length]);
        });
        cand.sort(function (a, b) { return b[0] - a[0]; });
        if (cand.length) { var c = cand[Math.min(rank, cand.length) - 1]; repl.pos[pos] = { st: r1(st), buf: r1(buf), rank: rank, ppg: r2(c[0]), who: label(db, c[1]).n, gp: c[2], n: cand.length }; }
      });
      var rp = {}; Object.keys(repl.pos).forEach(function (k) { rp[k] = repl.pos[k].ppg; });

      // playoff weeks each roster was alive in (from the winners bracket)
      var alive = {}, poRids = {};
      (S.bracket || []).forEach(function (g) { [g.t1, g.t2].forEach(function (t) { if (typeof t === 'number') { alive[t + '|' + (ps + g.r - 1)] = 1; poRids[t] = 1; } }); });
      var mx = {}; S.weeks.forEach(function (ms, i) { var o = mx[i + 1] = {}; ms.forEach(function (m) { o[m.r] = { pl: m.p, st: m.s, pts: m.pp }; }); });
      function wpPid(pid, a, b) { var v = []; for (var w = a; w <= b; w++) if (WP[w] && WP[w][pid] != null) v.push(WP[w][pid]); return v; }
      function ppg(pid, a, b) { var v = wpPid(pid, a, b); return [v.length ? v.reduce(function (x, y) { return x + y; }, 0) / v.length : null, v.length]; }

      var txs = S.tx.filter(function (t) { return t.ty === 'waiver' || t.ty === 'free_agent' || t.ty === 'trade' || t.ty === 'commissioner'; }).slice().sort(function (a, b) { return (a.w - b.w) || ((a.c || 0) - (b.c || 0)); });
      var dep = {}, acq = {}, pidDrops = {};
      txs.forEach(function (t, ix) {
        Object.keys(t.d || {}).forEach(function (pid) { var rid = t.d[pid]; (dep[rid + '|' + pid] = dep[rid + '|' + pid] || []).push([ix, t.w, t.ty]); if (t.ty !== 'trade') (pidDrops[pid] = pidDrops[pid] || []).push([ix, t.w, rid]); });
        Object.keys(t.a || {}).forEach(function (pid) { var rid = t.a[pid]; (acq[rid + '|' + pid] = acq[rid + '|' + pid] || []).push([ix, t.w]); });
      });
      function startedByOthers(pid, rid, from, ix) {
        var out = [], back = null; (acq[rid + '|' + pid] || []).forEach(function (x) { if (x[0] > ix && (back == null || x[1] < back)) back = x[1]; });
        var last = Math.min(done, LAST); if (back != null) last = Math.min(last, back - 1);
        var nxt = null; (pidDrops[pid] || []).forEach(function (x) { if (x[2] !== rid && x[0] > ix && (nxt == null || x[1] < nxt)) nxt = x[1]; });
        if (nxt != null) last = Math.min(last, nxt);
        for (var w = from; w <= last; w++) Object.keys(mx[w] || {}).forEach(function (r2_) {
          var e = mx[w][r2_]; if (+r2_ !== rid && e.st.indexOf(pid) >= 0 && (w <= regEnd || alive[r2_ + '|' + w])) out.push([w, Math.round((e.pts[pid] || 0) * 100) / 100, rn[r2_]]);
        });
        return out;
      }
      var adds = [], drops = [];
      txs.forEach(function (t, ix) {
        if (t.ty === 'trade' || t.ty === 'commissioner' || t.w > LAST) return;
        var rids = Object.keys(t.a || {}).map(function (p) { return t.a[p]; }).concat(Object.keys(t.d || {}).map(function (p) { return t.d[p]; }));
        var rid = rids[0]; if (rid == null) return;
        var mgr = rn[rid], wk = t.w, typ = t.ty === 'waiver' ? 'W' : 'F', bid = t.bid || 0, dr = [];
        Object.keys(t.d || {}).filter(function (p) { return t.d[p] === rid; }).forEach(function (pid) {
          var sbl = startedByOthers(pid, rid, wk + 1, ix), lb = label(db, pid), rpp = rp[lb.p];
          var rec = { s: season, w: wk, m: mgr, pid: pid, pl: lb.n, pos: lb.p, tm: lb.t, ty: typ, rp: rpp == null ? null : rpp, sbo: r2(sbl.reduce(function (a, x) { return a + x[1]; }, 0)), sbp: rpp == null ? null : r1(sbl.reduce(function (a, x) { return a + x[1] - rpp; }, 0)), sbl: sbl };
          drops.push(rec); dr.push(rec);
        });
        Object.keys(t.a || {}).filter(function (p) { return t.a[p] === rid; }).forEach(function (pid, i) {
          var lb = label(db, pid), de = null;
          (dep[rid + '|' + pid] || []).forEach(function (x) { if (x[0] > ix && (!de || x[0] < de[0])) de = x; });
          var endWk = Math.min(de ? de[1] : LAST, done), regS = 0, poS = 0, ros = 0, wst = 0, wbn = 0, wl = [], appeared = false;
          for (var w = wk; w <= endWk; w++) {
            var row = (mx[w] || {})[rid];
            if (w > regEnd && !alive[rid + '|' + w]) break;
            if (!row) continue;
            if (row.pl.indexOf(pid) < 0) { if (appeared || w > wk + 1) break; continue; }
            appeared = true;
            var p = row.pts[pid] || 0, isS = row.st.indexOf(pid) >= 0;
            wl.push([w, r2(p), isS ? 1 : 0, WP[w] && WP[w][pid] != null ? 1 : 0]);
            if (isS) { wst++; if (w <= regEnd) regS += p; else poS += p; } else wbn++;
            ros += p;
          }
          var how = de ? (de[2] === 'trade' ? 'traded' : 'dropped') : (finished || done >= regEnd ? 'kept' : 'active'), rpp = rp[lb.p];
          var parS = rpp == null ? null : wl.reduce(function (a, x) { return a + (x[2] ? x[1] - rpp : 0); }, 0), parR = rpp == null ? null : wl.reduce(function (a, x) { return a + (x[3] ? x[1] - rpp : 0); }, 0);
          var first = wl.length ? wl[0][0] : wk + 1, last = Math.min(done, regEnd);
          var pre = ppg(pid, Math.max(1, first - PRE), first - 1), post = ppg(pid, first, Math.min(first + POST - 1, last));
          var preG = pre[0] != null && rpp != null ? r1(pre[0] - rpp) : null, postG = post[0] != null && rpp != null ? r1(post[0] - rpp) : null;
          var sp = first > 1 && WP[first - 1] && WP[first - 1][pid] != null ? WP[first - 1][pid] : null, spk = sp != null && rpp != null ? r1(sp - rpp) : null;
          var base = ppg(pid, Math.max(1, first - 1 - PRE), first - 2), baseG = base[0] != null && rpp != null ? r1(base[0] - rpp) : null, tim = null;
          if (postG != null && post[1] >= 2) {
            var held = wl.filter(function (x) { return x[0] >= first && x[0] < first + POST; }).length;
            if (preG != null && postG >= EDGE && preG <= 0 && held >= 2) tim = 'early';
            else if (spk != null && spk >= SPIKE && (baseG == null || baseG <= 0) && postG <= 0) tim = 'chase';
          }
          var rec = { s: season, w: wk, m: mgr, ty: typ, pid: pid, pl: lb.n, pos: lb.p, tm: lb.t, b: bid, ts: t.c || 0, st: r2(regS + poS), po: r2(poS), ro: r2(ros), rp: rpp == null ? null : rpp,
            par: parS == null ? null : r1(parS), parR: parR == null ? null : r1(parR), pre: preG, post: postG, pren: pre[1], postn: post[1], tim: tim, spk: spk, spkw: spk != null ? first - 1 : null, base: baseG, basen: base[1],
            ws: wst, wb: wbn, end: how, wk: wl };
          if (i === 0 && dr.length) rec.dr = dr.map(function (d) { return { pid: d.pid, pl: d.pl, pos: d.pos, sbo: d.sbo, sbp: d.sbp, rp: d.rp, sbl: d.sbl }; });
          adds.push(rec);
        });
      });
      var bids = {}, traded = {};
      adds.forEach(function (a) { if (a.ty === 'W') bids[a.m] = (bids[a.m] || 0) + a.b; });
      var rows = S.rosters.map(function (r) { var s = r.settings || {}; return { r: r, s: s, w: s.wins || 0, f: (s.fpts || 0) + (s.fpts_decimal || 0) / 100 }; });
      var ord = rows.slice().sort(function (a, b) { return (b.w - a.w) || (b.f - a.f); }), rk = {}; ord.forEach(function (x, i) { rk[x.r.roster_id] = i + 1; });
      var avg = rows.reduce(function (a, x) { return a + x.f; }, 0) / (rows.length || 1);
      var fin = (S.bracket || []).filter(function (g) { return g.p === 1 && g.w; })[0], thr = (S.bracket || []).filter(function (g) { return g.p === 3 && g.w; })[0];
      var tm = rows.map(function (x) {
        var rid = x.r.roster_id, n = rn[rid], place = 'In progress';
        if (finished) place = fin && fin.w === rid ? 'Champion' : fin && fin.l === rid ? 'Runner-up' : thr && thr.w === rid ? '3rd place' : thr && thr.l === rid ? '4th place' : poRids[rid] ? 'Made the playoffs' : 'Missed the playoffs';
        var pw = Object.keys(alive).filter(function (k) { return k.split('|')[0] === String(rid) && Number(k.split('|')[1]) <= done; }).length;
        return { m: n, rid: rid, used: x.s.waiver_budget_used || 0, bids: bids[n] || 0, faab_traded: 0, faab_ok: true, wins: x.w, losses: x.s.losses || 0, ties: x.s.ties || 0, pw: pw, weeks: Math.min(done, regEnd) + pw,
          pf: r1(x.f), pfp: avg ? Math.round(x.f / avg * 100) : null, rank: rk[rid], rumbles: 0, inPO: !!poRids[rid], seed: null, finish: place, fpts: r2(x.f) };
      });
      var scores = {}; for (var sw = 1; sw <= Math.min(done, regEnd); sw++) if ((S.weeks[sw - 1] || []).length) scores[sw] = S.weeks[sw - 1].map(function (e) { return [rn[e.r], r2(e.pts || 0), e.m == null ? null : e.m]; });
      return projections(lg, wks.filter(function (w) { return w <= regEnd; }), db).then(function (PJ) {
      var LD = lineupDecisions(S, lg, db, WP, PJ, rp, rn, season, regEnd, done);
      return { meta: { s: season, league_id: S.league.league_id, done: done, finished: finished, reg_end: regEnd, budget: (lg.settings || {}).waiver_budget || 0, teams: tm, repl: repl }, adds: adds, drops: drops, lineup: LD.lineup, calls: LD.calls, scores: scores }; });
    });
  }

  function rumbles(ws, mgr, my) {
    var me = ws.filter(function (x) { return x[0] === mgr; })[0], p = my == null ? me[1] : my, opp = ws.filter(function (x) { return x[0] !== mgr && x[2] != null && x[2] === me[2]; })[0];
    return ws.filter(function (x) { return x[0] !== mgr && p > x[1]; }).length + (opp && p > opp[1] ? 0 : 0);
  }
  function summarize(seasons, adds, drops, lineup, calls, scores) {
    var G = { flex: ['RB', 'WR', 'TE'], stream: ['QB', 'K', 'DEF'] }, out = {};
    seasons.forEach(function (meta) {
      meta.teams.forEach(function (t) {
        ['flex', 'stream', 'all'].forEach(function (g) {
          var ok = function (pos) { return g === 'all' || G[g].indexOf(pos) >= 0; };
          var A = adds.filter(function (a) { return a.s === meta.s && a.m === t.m && ok(a.pos); }), D = drops.filter(function (d) { return d.s === meta.s && d.m === t.m && ok(d.pos); });
          var par = r1(A.reduce(function (a, x) { return a + (x.par || 0); }, 0)), reg = r1(D.reduce(function (a, d) { return a + Math.max(0, d.sbp || 0); }, 0));
          ((out[meta.s] = out[meta.s] || {})[t.m] = out[meta.s][t.m] || {})[g] = { par: par, parWk: t.weeks ? r2(par / t.weeks) : null, regret: reg, net: r1(par - reg),
            fab: A.reduce(function (a, x) { return a + (x.ty === 'W' ? x.b : 0); }, 0), hits: A.filter(function (x) { return (x.par || 0) >= HIT; }).length,
            early: A.filter(function (x) { return x.tim === 'early'; }).length, chase: A.filter(function (x) { return x.tim === 'chase'; }).length, adds: A.length, weeks: t.weeks };
        });
        var weeks = Math.min(meta.done, meta.reg_end), ws = (scores || {})[meta.s] || {}, o = out[meta.s][t.m];
        [['lineup', ['clear']], ['lineupWithFlips', ['clear', 'flip']]].forEach(function (kt) {
          var L = lineup.filter(function (d) { return d.s === meta.s && d.m === t.m && kt[1].indexOf(d.tier) >= 0; }), by = {};
          L.forEach(function (d) { by[d.w] = (by[d.w] || 0) + d.lost; });
          var tot = Object.keys(by).reduce(function (a, w) { return a + by[w]; }, 0);
          o[kt[0]] = { mistakes: L.length, lost: r1(tot), lostWk: weeks ? r2(tot / weeks) : null,
            winsLost: Object.keys(by).filter(function (w) { var wk = ws[w]; if (!wk) return false; var me = wk.filter(function (x) { return x[0] === t.m; })[0], op = wk.filter(function (x) { return x[0] !== t.m && x[2] != null && x[2] === me[2]; })[0]; return op && me[1] < op[1] && op[1] < me[1] + by[w]; }).length,
            rumblesLost: Object.keys(by).reduce(function (a, w) { var wk = ws[w]; return wk && wk.some(function (x) { return x[0] === t.m; }) ? a + rumbles(wk, t.m, wk.filter(function (x) { return x[0] === t.m; })[0][1] + by[w]) - rumbles(wk, t.m) : a; }, 0), weeks: weeks };
        });
        var C = calls.filter(function (c) { return c.s === meta.s && c.m === t.m; }), F = lineup.filter(function (d) { return d.s === meta.s && d.m === t.m && d.tier === 'flip'; });
        o.calls = { bigBrain: C.filter(function (c) { return c.tier === 'brain'; }).length, bigBrainPts: r1(C.filter(function (c) { return c.tier === 'brain'; }).reduce(function (a, c) { return a + c.gain; }, 0)), flipsWon: C.filter(function (c) { return c.tier === 'flip'; }).length, flipsLost: F.length };
      });
    });
    return out;
  }

  function build(lid) {
    return W.DTFLeaguePlayers.chain(lid).then(function (chain) {
      var ids = []; chain.forEach(function (s) { s.tx.forEach(function (t) { Object.keys(t.a || {}).concat(Object.keys(t.d || {})).forEach(function (p) { ids.push(p); }); }); });
      return loadDB(ids).then(function (db) {
        return pool(chain, function (S) {
          var c = cget(S.league.league_id); if (c) return Promise.resolve(c.d);
          return get('/league/' + S.league.league_id).then(function (lg) {
            return analyze(S, lg, db).then(function (r) { if (S.league.status === 'complete') cset(S.league.league_id, r); return r; });
          });
        }, 2);
      }).then(function (rs) {
        var seasons = rs.map(function (r) { return r.meta; }), adds = [], drops = [], lineup = [], calls = [], scores = {}, mg = {};
        rs.forEach(function (r) { adds = adds.concat(r.adds); drops = drops.concat(r.drops); lineup = lineup.concat(r.lineup); calls = calls.concat(r.calls); scores[r.meta.s] = r.scores; r.meta.teams.forEach(function (t) { mg[t.m] = 1; }); });
        var cur = seasons[seasons.length - 1];
        return { generated: new Date().toISOString(), nfl: { season: String(cur.s), week: cur.done }, hit_threshold: HIT, timing_edge: EDGE, chase_spike: SPIKE, managers: Object.keys(mg).sort(),
          seasons: seasons, summary: summarize(seasons, adds, drops, lineup, calls, scores), adds: adds, drops: drops, lineup: lineup, calls: calls, scores: scores, rumble_bonus: 0 };
      });
    });
  }
  W.DTFLeagueFab = { build: build, label: label, loadDB: loadDB };
})();
