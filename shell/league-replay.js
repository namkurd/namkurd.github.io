/* Win-probability replay data for ANY Sleeper league, built in the browser.
 *   DTFLeagueReplay.doc(leagueId, season, week) -> Promise of a timeline document (the shape Rumble Central's replay reads, like
 *   wp_timeline/week_N.json), or null when that week has no play-by-play yet.
 *   DTFLeagueReplay.weeks(season)               -> Promise of the weeks that have play-by-play for that season.
 * Play-by-play comes from Rumble Central's wp_stats/<season>/week_N.json (league-independent: every play as stat counts). This applies the
 * league's own scoring_settings, keeps the players who were in a lineup that week, and reconciles each player to the points Sleeper
 * really gave him, so a chart always ends on the true final score. Pregame projections are Sleeper's, scored the same way. */
(function () {
  'use strict';
  var API = 'https://api.sleeper.app/v1', W = window, BASE = '/SleeperLiveRumbles/wp_stats/';
  var memo = {}, idx = null;
  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function score(stat, sc) { var p = 0; Object.keys(stat).forEach(function (k) { if (sc[k] != null) p += stat[k] * sc[k]; }); return p; }
  function index() { return idx || (idx = get(BASE + 'index.json').then(function (d) { return d.seasons || {}; }).catch(function () { return {}; })); }
  function weeks(season) { return index().then(function (s) { return (s[String(season)] || []).slice(); }); }
  var DEFAULT_PRE = { QB: 15, RB: 9, WR: 9, TE: 6, K: 7, DEF: 6 };
  function doc(lid, season, week) {
    var key = lid + '|' + season + '|' + week;
    if (memo[key]) return memo[key];
    return (memo[key] = Promise.all([
      get(API + '/league/' + lid), get(API + '/league/' + lid + '/matchups/' + week),
      get(BASE + season + '/week_' + week + '.json').catch(function () { return null; }),
      get(API + '/league/' + lid).then(function (lg) { return fetch('https://api.sleeper.app/projections/nfl/' + season + '/' + week + '?season_type=regular' + (window.DTFCore ? DTFCore.posQ(lg && lg.roster_positions) : '')); }).then(function (r) { return r.ok ? r.json() : []; }).then(function (l) { var o = {}; (Array.isArray(l) ? l : []).forEach(function (x) { if (x && x.player_id && x.stats) o[x.player_id] = x.stats; }); return o; }).catch(function () { return {}; }),
      fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
    ]).then(function (a) {
      var lg = a[0], ms = a[1] || [], pb = a[2], pj = a[3] || {}, db = a[4] || {};
      if (!pb) return null;
      var sc = lg.scoring_settings || {}, want = {};
      ms.forEach(function (m) { (m.starters || []).forEach(function (pid, i) { if (pid && pid !== '0') want[pid] = (m.starters_points || [])[i] || 0; }); });
      var ev = [], tot = {}, teams = {};
      pb.ev.forEach(function (e) {
        if (!(e[1] in want)) return;
        var p = score(e[2], sc); if (Math.abs(p) < 0.005) return;
        ev.push([e[0], e[1], r2(p), e[3]]); tot[e[1]] = (tot[e[1]] || 0) + p;
      });
      Object.keys(want).forEach(function (sid) { var t = pb.tm[sid] || (/^\d+$/.test(sid) ? null : sid); if (t) teams[sid] = t; });
      var weekEnd = 0; Object.keys(pb.g).forEach(function (k) { weekEnd = Math.max(weekEnd, pb.g[k].end); });
      var explained = 0, scored = 0;
      Object.keys(want).forEach(function (sid) {
        var diff = r2(want[sid] - (tot[sid] || 0)); scored += Math.abs(want[sid]); explained += Math.max(0, Math.abs(want[sid]) - Math.abs(diff));
        if (Math.abs(diff) >= 0.01) { var g = pb.g[pb.tg[teams[sid]]]; ev.push([g ? g.end : weekEnd, sid, diff, 'scoring adjustment']); }
      });
      ev.sort(function (x, y) { return x[0] - y[0]; });
      var pre = {}, src = 'avg';
      Object.keys(want).forEach(function (sid) {
        var st = pj[sid]; if (st) { pre[sid] = r2(score(st, sc)); src = 'sleeper'; } else pre[sid] = DEFAULT_PRE[(db[sid] || {}).position] || 8;
      });
      var q = scored ? Math.round(1000 * explained / scored) / 1000 : 1;
      return { v: 1, season: Number(season), week: Number(week), src: 'pbp', t0: pb.t0, q: q, approx: q < 0.9, g: pb.g, tg: pb.tg, tm: teams, ev: ev, pre: pre, preSrc: src };
    }).catch(function () { return null; }));
  }
  W.DTFLeagueReplay = { doc: doc, weeks: weeks };
})();
