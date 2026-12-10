/* Sleeper data for any saved league (the history tools use it when another league is active: Lifetime, Head-to-Head).
 *   <script src="/shell/league-data.js"></script>
 *   DTFLeague.raw(leagueId).then(function (raw) { ... });
 * raw = { state, order: [year newest first], seasons: { year: { league, users, rosters, weeks, bracket } } } where
 *   league = {league_id, season, status, name, settings:{playoff_week_start, last_scored_leg, playoff_teams}}, users = [{user_id, display_name, avatar}],
 *   rosters = [{roster_id, owner_id}], weeks = [week 1 .. 18 of [{roster_id, matchup_id, points, custom_points}]], bracket = winners bracket (finished leagues).
 * It walks previous_league_id back through every season. A finished season never changes, so it is kept on the phone (localStorage dtfl.*). */
(function () {
  'use strict';
  var API = 'https://api.sleeper.app/v1', W = window;
  function get(p) {
    var n = 0;
    function go() {
      return fetch(API + p).then(function (r) { if (!r.ok) throw new Error('Sleeper HTTP ' + r.status); return r.json(); }).catch(function (e) {
        if (++n < 3) return new Promise(function (res) { setTimeout(res, 400 * n); }).then(go);
        throw e;
      });
    }
    return go();
  }
  function pool(items, fn, k) {   // at most k requests at a time
    var out = new Array(items.length), i = 0;
    function next() { if (i >= items.length) return Promise.resolve(); var j = i++; return fn(items[j]).then(function (v) { out[j] = v; return next(); }); }
    var ws = []; for (var t = 0; t < Math.min(k, items.length); t++) ws.push(next());
    return Promise.all(ws).then(function () { return out; });
  }
  function ck(id) { return 'dtfl.' + id; }
  function cacheGet(id) { try { var v = JSON.parse(localStorage.getItem(ck(id)) || 'null'); return v && v.v === 1 ? v : null; } catch (e) { return null; } }
  function cacheSet(id, s) { try { localStorage.setItem(ck(id), JSON.stringify(Object.assign({ v: 1 }, s))); } catch (e) { /* storage full or blocked: fine, it is fetched again next time */ } }
  function slimLeague(l) { var s = l.settings || {}; return { league_id: l.league_id, season: l.season, status: l.status, name: l.name, previous_league_id: l.previous_league_id, settings: { playoff_week_start: s.playoff_week_start, last_scored_leg: s.last_scored_leg, playoff_teams: s.playoff_teams, num_teams: s.num_teams } }; }
  function season(lid) {
    var c = cacheGet(lid); if (c) return Promise.resolve(c);
    return get('/league/' + lid).then(function (league) {
      var done = league.status === 'complete', weeks = [], wk = []; for (var w = 1; w <= 18; w++) wk.push(w);
      return Promise.all([get('/league/' + lid + '/users'), get('/league/' + lid + '/rosters'), pool(wk, function (w) { return get('/league/' + lid + '/matchups/' + w).catch(function () { return []; }); }, 6), done ? get('/league/' + lid + '/winners_bracket').catch(function () { return []; }) : Promise.resolve([])]).then(function (r) {
        var s = {
          league: slimLeague(league),
          users: (r[0] || []).map(function (u) { return { user_id: u.user_id, display_name: u.display_name, avatar: u.avatar }; }),
          rosters: (r[1] || []).map(function (x) { return { roster_id: x.roster_id, owner_id: x.owner_id }; }),
          weeks: r[2].map(function (ms) { return (ms || []).map(function (m) { return { roster_id: m.roster_id, matchup_id: m.matchup_id, points: m.points, custom_points: m.custom_points }; }); }),
          bracket: r[3] || []
        };
        if (done) cacheSet(lid, s);
        return s;
      });
    });
  }
  W.DTFLeague = {
    raw: function (id) {
      return get('/state/nfl').catch(function () { return {}; }).then(function (state) {
        var out = { state: state, order: [], seasons: {} };
        function walk(lid) {
          if (!lid || lid === '0') return Promise.resolve(out);
          return season(lid).then(function (s) { var y = String(s.league.season); out.seasons[y] = s; out.order.push(y); return walk(s.league.previous_league_id); });
        }
        return walk(String(id));
      });
    }
  };
})();
