/* Simplified versions of the history tools for a saved (non-DTF) league, built straight from Sleeper.
 * Used by /league/ (the nav and Home point there for the tools that have no data of their own for another league):
 *   Trade Network, Head-to-Head, FAB (waivers and free agents) + Sit/Start, Players, Managers.
 * DTFViews.mount(el, view, leagueObj) where leagueObj = {id, name, season}. Needs /shell/league-data.js for the multi-season views. */
(function () {
  'use strict';
  var API = 'https://api.sleeper.app/v1', W = window;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f1(x) { return Number(x || 0).toFixed(1); }
  function jg(p) {
    var n = 0;
    function go() { return fetch(API + p).then(function (r) { if (!r.ok) throw new Error('Sleeper HTTP ' + r.status); return r.json(); }).catch(function (e) { if (++n < 3) return new Promise(function (ok) { setTimeout(ok, 400 * n); }).then(go); throw e; }); }
    return go();
  }
  function pool(ids, fn, k) {
    var out = new Array(ids.length), i = 0;
    function next() { if (i >= ids.length) return Promise.resolve(); var j = i++; return fn(ids[j]).then(function (v) { out[j] = v; }, function () { out[j] = null; }).then(next); }
    var ws = []; for (var t = 0; t < Math.min(k, ids.length); t++) ws.push(next());
    return Promise.all(ws).then(function () { return out; });
  }
  var memo = {};
  function once(key, fn) { return memo[key] || (memo[key] = fn()); }

  // ---- seasons of a league (newest first) and the full data of one season
  function chain(id) {
    return once('chain' + id, function () {
      var out = [];
      function walk(lid) { if (!lid || lid === '0') return Promise.resolve(out); return jg('/league/' + lid).then(function (l) { out.push(l); return walk(l.previous_league_id); }); }
      return walk(String(id));
    });
  }
  function season(l) {   // l = league object
    return once('s' + l.league_id, function () {
      return Promise.all([jg('/state/nfl').catch(function () { return {}; }), jg('/league/' + l.league_id + '/users'), jg('/league/' + l.league_id + '/rosters')]).then(function (a) {
        var st = a[0], users = a[1], rosters = a[2], cur = String(st.season) === String(l.season);
        var leg = cur ? Math.max(1, Math.min(18, st.leg || st.week || 1)) : (l.status === 'pre_draft' || l.status === 'drafting' ? 0 : 18), wk = []; for (var w = 1; w <= leg; w++) wk.push(w);
        var un = {}; users.forEach(function (u) { un[u.user_id] = u.display_name; });
        var rn = {}, ro = {}; rosters.forEach(function (r) { rn[r.roster_id] = un[r.owner_id] || ('Team ' + r.roster_id); ro[r.roster_id] = r.owner_id; });
        return Promise.all([pool(wk, function (w) { return jg('/league/' + l.league_id + '/matchups/' + w); }, 6), pool(wk, function (w) { return jg('/league/' + l.league_id + '/transactions/' + w); }, 6)]).then(function (b) {
          var M = b[0].map(function (x) { return x || []; }), T = b[1].map(function (x) { return x || []; });
          while (M.length && !M[M.length - 1].some(function (m) { return m.points > 0; }) && String(st.season) === String(l.season)) { M.pop(); }
          return { lg: l, rn: rn, ro: ro, rosters: rosters, M: M, T: T, leg: M.length };
        });
      });
    });
  }
  // player names, positions and teams, kept on the phone: pid -> [name, pos, team]
  function names(pids) {
    var PN = {}; try { PN = JSON.parse(localStorage.getItem('dtf.pn2') || '{}'); } catch (e) {}
    var miss = pids.filter(function (id) { return !PN[id]; });
    if (!miss.length) return Promise.resolve(PN);
    return fetch(API + '/players/nfl').then(function (r) { return r.json(); }).then(function (all) {
      miss.forEach(function (id) { var p = all[id]; PN[id] = p ? (p.position === 'DEF' ? [id + ' D/ST', 'DEF', id] : [((p.first_name || '').charAt(0) + '. ' + (p.last_name || '')).trim() || id, p.position || '', p.team || '']) : [id, '', '']; });
      try { localStorage.setItem('dtf.pn2', JSON.stringify(PN)); } catch (e) {}
      return PN;
    }).catch(function () { miss.forEach(function (id) { PN[id] = [id, '', '']; }); return PN; });
  }
  function allPids(S) {
    var o = {};
    S.M.forEach(function (ms) { ms.forEach(function (m) { (m.players || []).forEach(function (p) { o[p] = 1; }); }); });
    S.T.forEach(function (ts) { ts.forEach(function (t) { Object.keys(t.adds || {}).forEach(function (p) { o[p] = 1; }); }); });
    return Object.keys(o);
  }
  function entry(S, w, rid) { var ms = S.M[w - 1] || []; for (var i = 0; i < ms.length; i++) if (ms[i].roster_id === rid) return ms[i]; return null; }

  // ---- shared UI bits
  function seasonPick(ls, cur) {
    if (ls.length < 2) return '';
    if (ls.length > 7) return '<select class="vsel" data-k="season" aria-label="Season">' + ls.map(function (l) { return '<option value="' + l.league_id + '"' + (l.league_id === cur ? ' selected' : '') + '>' + esc(l.season) + '</option>'; }).join('') + '</select>';
    return '<div class="seg" data-k="season" role="group" aria-label="Season">' + ls.slice().reverse().map(function (l) { return '<button type="button" data-v="' + l.league_id + '" aria-pressed="' + (l.league_id === cur) + '">' + esc(l.season) + '</button>'; }).join('') + '</div>';
  }
  function pickDefault(ls) { for (var i = 0; i < ls.length; i++) if (ls[i].status !== 'pre_draft' && ls[i].status !== 'drafting') return ls[i]; return ls[0]; }
  function loading(el, what) { el.innerHTML = '<p class="dim">Loading ' + esc(what) + ' from Sleeper…</p>'; }
  function fail(el, e) { el.innerHTML = '<p class="dim">Couldn’t load this from Sleeper (' + esc(e && e.message || e) + '). Try again in a moment.</p>'; }
  function bindSeason(el, render) {
    el.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('select[data-k="season"]')) render(e.target.value); });
    el.addEventListener('click', function (e) { var b = e.target.closest('.seg[data-k="season"] button'); if (!b || b.getAttribute('aria-pressed') === 'true') return; [].forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', x === b); }); render(b.dataset.v); });
  }

  // ---- Trade Network
  function trades(el, L) {
    loading(el, 'trades');
    chain(L.id).then(function (ls) {
      var cur = pickDefault(ls).league_id, filt = '';
      function draw(lid) {
        cur = lid; var l = ls.filter(function (x) { return x.league_id === lid; })[0];
        el.querySelector('.vbody').innerHTML = '<p class="dim">Loading ' + esc(l.season) + '…</p>';
        season(l).then(function (S) {
          var tr = [];
          S.T.forEach(function (ts, wi) { ts.forEach(function (t) { if (t.type === 'trade' && t.status === 'complete') tr.push({ t: t, w: wi + 1 }); }); });
          return names(Object.keys(tr.reduce(function (o, x) { Object.keys(x.t.adds || {}).forEach(function (p) { o[p] = 1; }); return o; }, {}))).then(function (PN) {
            var nm = function (p) { return (PN[p] || [p])[0]; };
            tr.forEach(function (x) {
              x.sides = x.t.roster_ids.map(function (rid) {
                var got = Object.keys(x.t.adds || {}).filter(function (p) { return x.t.adds[p] === rid; });
                var picks = (x.t.draft_picks || []).filter(function (d) { return d.owner_id === rid; });
                var pts = 0; got.forEach(function (p) { for (var w = x.w; w <= S.M.length; w++) (S.M[w - 1] || []).forEach(function (m) { if (m.players && m.players.indexOf(p) >= 0 && m.players_points) pts += m.players_points[p] || 0; }); });
                return { rid: rid, m: S.rn[rid], got: got, picks: picks, pts: pts };
              });
            });
            var pair = {}, cnt = {}; tr.forEach(function (x) { var r = x.t.roster_ids.slice().sort(); for (var i = 0; i < r.length; i++) { cnt[r[i]] = (cnt[r[i]] || 0) + 1; for (var j = i + 1; j < r.length; j++) { var k = r[i] + '-' + r[j]; pair[k] = (pair[k] || 0) + 1; } } });
            var ids = S.rosters.map(function (r) { return r.roster_id; }), n = ids.length, R = 118, C = 150, pos = {};
            ids.forEach(function (id, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; pos[id] = [C + R * Math.cos(a), C + R * Math.sin(a)]; });
            var mx = Math.max.apply(null, [1].concat(Object.keys(pair).map(function (k) { return pair[k]; })));
            var svg = '<svg viewBox="0 0 300 300" class="tnet" role="img" aria-label="Trades between managers">' +
              Object.keys(pair).map(function (k) { var a = k.split('-'); return '<line x1="' + pos[a[0]][0].toFixed(1) + '" y1="' + pos[a[0]][1].toFixed(1) + '" x2="' + pos[a[1]][0].toFixed(1) + '" y2="' + pos[a[1]][1].toFixed(1) + '" stroke="#22d3ee" stroke-opacity="' + (0.25 + 0.6 * pair[k] / mx).toFixed(2) + '" stroke-width="' + (1 + 5 * pair[k] / mx).toFixed(1) + '"><title>' + esc(S.rn[a[0]]) + ' ⇄ ' + esc(S.rn[a[1]]) + ': ' + pair[k] + '</title></line>'; }).join('') +
              ids.map(function (id) { var p = pos[id], on = filt === String(id); return '<g class="tn' + (on ? ' on' : '') + '" data-r="' + id + '" tabindex="0" role="button" aria-label="' + esc(S.rn[id]) + ', ' + (cnt[id] || 0) + ' trades"><circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (7 + Math.min(8, (cnt[id] || 0))) + '"/><text x="' + p[0].toFixed(1) + '" y="' + (p[1] + (p[1] < C ? -(14 + Math.min(8, (cnt[id] || 0))) : 22 + Math.min(8, (cnt[id] || 0)))).toFixed(1) + '" text-anchor="middle">' + esc(S.rn[id]) + '</text></g>'; }).join('') + '</svg>';
            var shown = tr.filter(function (x) { return !filt || x.t.roster_ids.indexOf(+filt) >= 0; }).sort(function (a, b) { return b.w - a.w || b.t.created - a.t.created; });
            var list = shown.map(function (x) {
              var best = Math.max.apply(null, x.sides.map(function (s) { return s.pts; })), tie = x.sides.length === 2 && Math.abs(x.sides[0].pts - x.sides[1].pts) < 5;
              return '<div class="row"><div class="rh"><b>' + x.sides.map(function (s) { return esc(s.m); }).join(' ⇄ ') + '</b><span class="dim">Wk ' + x.w + '</span></div>' + x.sides.map(function (s) {
                var what = s.got.map(nm).concat(s.picks.map(function (d) { return d.season + ' R' + d.round + ' pick'; })).join(', ') || 'nothing';
                return '<div class="gets"><i>' + esc(s.m) + '</i> gets ' + esc(what) + (s.got.length ? ' <em>' + (!tie && s.pts === best ? '▲ ' : '') + f1(s.pts) + ' pts since</em>' : '') + '</div>';
              }).join('') + '</div>';
            }).join('') || '<p class="dim">No completed trades' + (filt ? ' for that manager' : '') + ' in ' + esc(l.season) + '.</p>';
            el.querySelector('.vbody').innerHTML = '<p class="sub">' + tr.length + ' trade' + (tr.length === 1 ? '' : 's') + ' in ' + esc(l.season) + '. Line thickness is how often two managers traded; tap a manager to filter' + (filt ? ' (<a href="#" data-r="">clear</a>)' : '') + '. “pts since” is what the players scored after the deal, on any roster.</p><div class="card">' + svg + '</div><div class="list">' + list + '</div>';
          });
        }).catch(function (e) { fail(el.querySelector('.vbody'), e); });
      }
      el.innerHTML = '<div class="vbar">' + seasonPick(ls, cur) + '</div><div class="vbody"></div>';
      bindSeason(el, draw);
      el.addEventListener('click', function (e) { var g = e.target.closest('[data-r]'); if (!g) return; e.preventDefault(); filt = filt === g.dataset.r ? '' : g.dataset.r; draw(cur); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('.tn')) e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
      draw(cur);
    }).catch(function (e) { fail(el, e); });
  }

  // ---- all seasons of a league: games and finishes (Head-to-Head, Managers)
  function history(L) {
    return once('h' + L.id, function () {
      return W.DTFLeague.raw(L.id).then(function (raw) {
        var games = [], names2 = {}, fin = {}, champs = {};
        raw.order.forEach(function (y) {
          var s = raw.seasons[y], un = {}; s.users.forEach(function (u) { un[u.user_id] = u.display_name; });
          var rn = {}; s.rosters.forEach(function (r) { rn[r.roster_id] = un[r.owner_id] || ('Team ' + r.roster_id); names2[rn[r.roster_id]] = 1; });
          var po = s.league.settings && s.league.settings.playoff_week_start;
          s.weeks.forEach(function (ms, wi) {
            var w = wi + 1, by = {}; (ms || []).forEach(function (m) { if (m.matchup_id != null && m.points != null) (by[m.matchup_id] = by[m.matchup_id] || []).push(m); });
            Object.keys(by).forEach(function (k) { var p = by[k]; if (p.length === 2 && (p[0].points > 0 || p[1].points > 0)) games.push({ y: y, w: w, po: !!(po && w >= po), a: rn[p[0].roster_id], b: rn[p[1].roster_id], pa: p[0].points, pb: p[1].points }); });
          });
          var fb = (s.bracket || []).filter(function (x) { return x.p === 1; })[0];
          if (fb && fb.w) champs[y] = rn[fb.w];
        });
        return { games: games, names: Object.keys(names2), years: raw.order, champs: champs, raw: raw };
      });
    });
  }

  // ---- Head-to-Head
  function h2h(el, L) {
    loading(el, 'every season');
    history(L).then(function (H) {
      var regs = H.games.filter(function (g) { return !g.po; }), M = {};
      function cell(a, b) { var k = a + '|' + b; return M[k] || (M[k] = { w: 0, l: 0, t: 0, pf: 0, pa: 0, g: [] }); }
      regs.forEach(function (g) {
        var x = cell(g.a, g.b), y = cell(g.b, g.a);
        if (g.pa > g.pb) { x.w++; y.l++; } else if (g.pa < g.pb) { x.l++; y.w++; } else { x.t++; y.t++; }
        x.pf += g.pa; x.pa += g.pb; y.pf += g.pb; y.pa += g.pa; x.g.push(g); y.g.push(g);
      });
      var tot = {}; H.names.forEach(function (n) { var w = 0, l = 0; H.names.forEach(function (m) { var c = M[n + '|' + m]; if (c) { w += c.w; l += c.l; } }); tot[n] = w / Math.max(1, w + l); });
      var ns = H.names.filter(function (n) { return H.names.some(function (m) { return M[n + '|' + m]; }); }).sort(function (a, b) { return tot[b] - tot[a]; });
      var yrs = H.years.length, ng = regs.length, y0 = H.years[H.years.length - 1], y1 = H.years[0];
      el.innerHTML = '<p class="sub">This is how every manager has fared against every other manager in the regular season, covering ' + y0 + (y0 === y1 ? '' : ' through ' + y1) + '. It’s built from ' + ng + ' games. Tap a cell for the details.</p>' +
        '<div class="mxw"><table class="mx"><thead><tr><th></th>' + ns.map(function (n) { return '<th>' + esc(n) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        ns.map(function (a) { return '<tr><th>' + esc(a) + '</th>' + ns.map(function (b) {
          if (a === b) return '<td class="self"></td>'; var c = M[a + '|' + b]; if (!c) return '<td class="none0">–</td>';
          var g = c.w + c.l + c.t, p = (c.w + c.t / 2) / g, bg = p > .5 ? 'rgba(var(--heat),' + (0.12 + (p - .5) * 1.1).toFixed(2) + ')' : p < .5 ? 'rgba(var(--heatneg),' + (0.12 + (.5 - p) * 1.1).toFixed(2) + ')' : 'var(--surface-2)';
          return '<td data-a="' + esc(a) + '" data-b="' + esc(b) + '" style="background:' + bg + '" tabindex="0">' + c.w + '-' + c.l + (c.t ? '-' + c.t : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><div id="h2hd" class="row" hidden style="margin-top:12px"></div>';
      function show(td) {
        var a = td.dataset.a, b = td.dataset.b, c = M[a + '|' + b], d = el.querySelector('#h2hd');
        var last = c.g.slice().sort(function (x, y) { return y.y - x.y || y.w - x.w; }).slice(0, 6).map(function (g) { var mine = g.a === a; var s = mine ? g.pa : g.pb, o = mine ? g.pb : g.pa; return '<span>' + g.y + ' Wk ' + g.w + ': ' + (s > o ? 'W' : s < o ? 'L' : 'T') + ' ' + f1(s) + '–' + f1(o) + '</span>'; }).join('');
        d.hidden = false; d.innerHTML = '<div class="rh"><b>' + esc(a) + ' vs ' + esc(b) + '</b><span class="dim">' + c.w + '-' + c.l + (c.t ? '-' + c.t : '') + '</span></div><div class="gets">Avg score ' + f1(c.pf / (c.w + c.l + c.t)) + ' – ' + f1(c.pa / (c.w + c.l + c.t)) + '</div><div class="gets last">' + last + '</div>';
      }
      el.addEventListener('click', function (e) { var td = e.target.closest('td[data-a]'); if (td) show(td); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('td[data-a]')) show(e.target); });
    }).catch(function (e) { fail(el, e); });
  }

  // ---- FAB: waivers and free agents
  function claimsOf(S) {
    var out = [];
    S.T.forEach(function (ts, wi) { ts.forEach(function (t) {
      if (t.status !== 'complete' || (t.type !== 'waiver' && t.type !== 'free_agent') || !t.adds) return;
      Object.keys(t.adds).forEach(function (pid) {
        var rid = t.adds[pid], tot = 0, n = 0;
        for (var w = wi; w < S.M.length; w++) { var m = (S.M[w] || []).filter(function (x) { return x.roster_id === rid; })[0]; if (!m || (m.players || []).indexOf(pid) < 0) break; if ((m.starters || []).indexOf(pid) >= 0 && m.players_points) { tot += m.players_points[pid] || 0; n++; } }
        out.push({ pid: pid, rid: rid, w: wi + 1, pts: tot, n: n, type: t.type, bid: t.settings && t.settings.waiver_bid != null ? t.settings.waiver_bid : null });
      });
    }); });
    return out;
  }
  function fab(el, L, sub) {
    var tab = sub === 'ss' ? 'ss' : 'wv', type = 'all', wk = 0;
    el.innerHTML = '<div class="vtabs" role="tablist"><button type="button" data-t="wv" class="' + (tab === 'wv' ? 'on' : '') + '">Pickups</button><button type="button" data-t="ss" class="' + (tab === 'ss' ? 'on' : '') + '">Sit / start</button></div><div class="vbar"></div><div class="vbody"><p class="dim">Loading waivers and lineups from Sleeper…</p></div>';
    chain(L.id).then(function (ls) {
      var cur = pickDefault(ls).league_id;
      function draw(lid) {
        cur = lid; var l = ls.filter(function (x) { return x.league_id === lid; })[0], body = el.querySelector('.vbody');
        body.innerHTML = '<p class="dim">Loading ' + esc(l.season) + '…</p>';
        season(l).then(function (S) { return names(allPids(S)).then(function (PN) { return tab === 'ss' ? sitstart(body, S, PN, wk, function (w) { wk = w; draw(cur); }) : waivers(body, S, PN, type, function (t) { type = t; draw(cur); }); }); }).catch(function (e) { fail(body, e); });
      }
      el.querySelector('.vbar').innerHTML = seasonPick(ls, cur);
      bindSeason(el, draw);
      el.querySelector('.vtabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-t]'); if (!b) return; tab = b.dataset.t; [].forEach.call(el.querySelectorAll('.vtabs button'), function (x) { x.classList.toggle('on', x === b); }); draw(cur); });
      draw(cur);
    }).catch(function (e) { fail(el, e); });
  }
  function waivers(body, S, PN, type, setType) {
    var all = claimsOf(S), nm = function (p) { return (PN[p] || [p])[0]; }, ps = function (p) { var x = PN[p] || []; return (x[1] || '') + (x[2] ? ' ' + x[2] : ''); };
    var by = {}; all.forEach(function (c) { var m = S.rn[c.rid], o = by[m] || (by[m] = { m: m, n: 0, bid: 0, pts: 0, best: null }); o.n++; o.bid += c.bid || 0; o.pts += c.pts; if (!o.best || c.pts > o.best.pts) o.best = c; });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.pts - a.pts; });
    var shown = all.filter(function (c) { return (type === 'all' || c.type === type) && c.pts > 0; }).sort(function (a, b) { return b.pts - a.pts; }).slice(0, 40);
    body.innerHTML = '<h2>Manager leaderboard</h2><p class="sub" style="margin:-2px 0 8px">' + esc(S.lg.season) + ' · every waiver claim and free-agent add</p><div class="tblw"><table class="tb"><thead><tr><th>Manager</th><th>Adds</th><th>FAAB spent</th><th>Pts started</th><th>Best pickup</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + esc(r.m) + '</td><td>' + r.n + '</td><td>' + (r.bid ? '$' + r.bid : '–') + '</td><td class="g">+' + f1(r.pts) + '</td><td>' + (r.best && r.best.pts > 0 ? esc(nm(r.best.pid)) + ' <span class="dim">' + f1(r.best.pts) + '</span>' : '–') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h2 style="margin-top:10px">Best pickups</h2><div class="seg" style="align-self:flex-start">' + [['all', 'All adds'], ['waiver', 'Waiver claims'], ['free_agent', 'Free agents']].map(function (t) { return '<button type="button" data-ty="' + t[0] + '" aria-pressed="' + (type === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<p class="sub">Ranked by points the player scored in the claimer’s starting lineup after the pickup, until dropped.</p><div class="list">' +
      (shown.map(function (c, i) { return '<div class="row"><div class="rh"><b>' + (i + 1) + '. ' + esc(nm(c.pid)) + ' · ' + esc(S.rn[c.rid]) + '</b><span class="pos">+' + f1(c.pts) + '</span></div><div class="gets">' + esc(ps(c.pid)) + ' · Wk ' + c.w + ' · ' + (c.type === 'waiver' ? 'waiver' + (c.bid != null ? ' $' + c.bid : '') : 'free agent') + ' · started ' + c.n + ' wk' + (c.n === 1 ? '' : 's') + '</div></div>'; }).join('') || '<p class="dim">No pickups to show yet.</p>') + '</div>';
    [].forEach.call(body.querySelectorAll('button[data-ty]'), function (b) { b.addEventListener('click', function () { setType(b.dataset.ty); }); });
  }

  // ---- Sit / Start: the best lineup the roster could have made, from the league's own slots and scoring
  var FLEX = { FLEX: ['RB', 'WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'], REC_FLEX: ['WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], WRRB_WRT: ['RB', 'WR', 'TE'] };
  function bestLineup(slots, m, PN) {
    var pool2 = Object.keys(m.players_points || {}).filter(function (p) { return (m.players || []).indexOf(p) >= 0; }).map(function (p) { return { p: p, pos: (PN[p] || [])[1] || '', pts: m.players_points[p] || 0 }; }).sort(function (a, b) { return b.pts - a.pts; });
    var used = {}, pick = [];
    function fill(slot, ok) { for (var i = 0; i < pool2.length; i++) { var x = pool2[i]; if (!used[x.p] && ok(x.pos)) { used[x.p] = 1; pick.push(x); return; } } }
    slots.filter(function (s) { return !FLEX[s]; }).forEach(function (s) { fill(s, function (pos) { return pos === s || (s === 'DEF' && pos === 'DEF'); }); });
    slots.filter(function (s) { return FLEX[s]; }).sort(function (a, b) { return FLEX[a].length - FLEX[b].length; }).forEach(function (s) { fill(s, function (pos) { return FLEX[s].indexOf(pos) >= 0; }); });
    return pick;
  }
  function sitstart(body, S, PN, wk, setWk) {
    var slots = (S.lg.roster_positions || []).filter(function (s) { return s !== 'BN' && s !== 'IR' && s !== 'TAXI'; }), nm = function (p) { return (PN[p] || [p])[0]; };
    var legWk = S.M.length; if (!legWk) { body.innerHTML = '<p class="dim">No scored weeks yet.</p>'; return; }
    wk = wk && wk <= legWk ? wk : legWk;
    var tot = {}, perWeek = {};
    S.M.forEach(function (ms, wi) { ms.forEach(function (m) {
      if (!m.players_points || !(m.points > 0)) return;
      var best = bestLineup(slots, m, PN), opt = best.reduce(function (s, x) { return s + x.pts; }, 0), act = (m.starters || []).reduce(function (s, p) { return s + (m.players_points[p] || 0); }, 0);
      var t = tot[m.roster_id] || (tot[m.roster_id] = { act: 0, opt: 0, g: 0 }); t.act += act; t.opt += opt; t.g++;
      if (wi + 1 === wk) perWeek[m.roster_id] = { act: act, opt: opt, best: best, m: m };
    }); });
    var rows = Object.keys(tot).map(function (r) { return { m: S.rn[r], a: tot[r].act, o: tot[r].opt, g: tot[r].g }; }).sort(function (a, b) { return b.a / b.o - a.a / a.o; });
    var wkSel = '<select class="vsel" id="wksel">' + S.M.map(function (_, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === wk ? ' selected' : '') + '>Week ' + (i + 1) + '</option>'; }).join('') + '</select>';
    body.innerHTML = '<p class="sub">Best possible lineup from each roster using this league’s slots (' + esc(slots.join(', ')) + ') and scoring, against what was actually started.</p>' +
      '<h2>Season efficiency</h2><div class="tblw"><table class="tb"><thead><tr><th>Manager</th><th>Started</th><th>Best</th><th>Left on bench</th><th>Eff.</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + esc(r.m) + '</td><td>' + f1(r.a) + '</td><td>' + f1(r.o) + '</td><td class="b">−' + f1(r.o - r.a) + '</td><td>' + (r.o ? (100 * r.a / r.o).toFixed(1) : '0') + '%</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h2 style="display:flex;align-items:center;gap:12px;margin-top:10px">Week detail ' + wkSel + '</h2><div class="list">' + Object.keys(perWeek).sort(function (a, b) { return (perWeek[b].opt - perWeek[b].act) - (perWeek[a].opt - perWeek[a].act); }).map(function (r) {
        var x = perWeek[r], startSet = {}; (x.m.starters || []).forEach(function (p) { startSet[p] = 1; });
        var bestSet = {}; x.best.forEach(function (b) { bestSet[b.p] = 1; });
        var should = x.best.filter(function (b) { return !startSet[b.p]; }), shouldnt = (x.m.starters || []).filter(function (p) { return p !== '0' && !bestSet[p]; });
        return '<div class="row"><div class="rh"><b>' + esc(S.rn[r]) + '</b><span class="dim">' + f1(x.act) + ' of ' + f1(x.opt) + (x.opt - x.act > .05 ? ' · <span class="neg">−' + f1(x.opt - x.act) + '</span>' : ' · <span class="pos">perfect</span>') + '</span></div>' +
          (should.length ? '<div class="gets"><i>Should have started</i> ' + should.map(function (b) { return esc(nm(b.p)) + ' ' + f1(b.pts); }).join(', ') + '</div><div class="gets"><i>Instead of</i> ' + shouldnt.map(function (p) { return esc(nm(p)) + ' ' + f1(x.m.players_points[p] || 0); }).join(', ') + '</div>' : '<div class="gets">Started the best possible lineup.</div>') + '</div>';
      }).join('') + '</div>';
    body.querySelector('#wksel').addEventListener('change', function (e) { setWk(+e.target.value); });
  }

  // ---- Players
  function players(el, L) {
    loading(el, 'players');
    chain(L.id).then(function (ls) {
      var cur = pickDefault(ls).league_id, q = '', pos = '', open = '', lim = 60;
      var S, PN, P;
      function build() {
        P = {};
        S.M.forEach(function (ms, wi) { ms.forEach(function (m) { (m.players || []).forEach(function (p) {
          var x = P[p] || (P[p] = { p: p, tot: 0, st: 0, sp: 0, who: {}, log: [], last: 0 }), pts = m.players_points ? (m.players_points[p] || 0) : 0, st = (m.starters || []).indexOf(p) >= 0;
          x.tot += pts; if (st) { x.st++; x.sp += pts; } x.who[S.rn[m.roster_id]] = 1; x.log.push({ w: wi + 1, m: S.rn[m.roster_id], pts: pts, st: st }); x.last = m.roster_id;
        }); }); });
      }
      function paint() {
        var nm = function (p) { return (PN[p] || [p])[0]; }, pp = function (p) { return (PN[p] || [])[1] || ''; }, tm = function (p) { return (PN[p] || [])[2] || ''; };
        var all = Object.keys(P).map(function (k) { return P[k]; }), poss = {}; all.forEach(function (x) { poss[pp(x.p)] = 1; });
        var rows = all.filter(function (x) { return (!pos || pp(x.p) === pos) && (!q || nm(x.p).toLowerCase().indexOf(q.toLowerCase()) >= 0); }).sort(function (a, b) { return b.tot - a.tot; });
        var posO = ['', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'].filter(function (x) { return !x || poss[x]; });
        el.querySelector('.vbody').innerHTML = '<div class="vbar"><input type="search" id="pq" placeholder="Search players" value="' + esc(q) + '" aria-label="Search players"><div class="seg" id="ppos">' + posO.map(function (x) { return '<button type="button" data-p="' + x + '" aria-pressed="' + (x === pos) + '">' + (x || 'All') + '</button>'; }).join('') + '</div></div>' +
          '<p class="sub">Every player who was on a roster in ' + esc(S.lg.season) + ' · points are this league’s scoring while rostered.</p><div class="list">' +
          rows.slice(0, lim).map(function (x, i) {
            return '<div class="row pl" data-p="' + x.p + '"><div class="rh"><b>' + (i + 1) + '. ' + esc(nm(x.p)) + ' <span class="dim">' + esc(pp(x.p) + (tm(x.p) ? ' ' + tm(x.p) : '')) + '</span></b><span class="pos">' + f1(x.tot) + '</span></div><div class="gets">' + esc(S.rn[x.last] || '') + ' · started ' + x.st + ' wk' + (x.st === 1 ? '' : 's') + ' (' + f1(x.sp) + ' pts)' + (Object.keys(x.who).length > 1 ? ' · also on ' + esc(Object.keys(x.who).filter(function (n) { return n !== S.rn[x.last]; }).join(', ')) : '') + '</div>' +
              (open === x.p ? '<div class="log">' + x.log.map(function (g) { return '<span class="' + (g.st ? 'st' : '') + '">Wk ' + g.w + ' ' + esc(g.m) + ' · ' + f1(g.pts) + (g.st ? '' : ' (bench)') + '</span>'; }).join('') + '</div>' : '') + '</div>';
          }).join('') + '</div>' + (rows.length > lim ? '<button class="more" id="pmore">Show more (' + (rows.length - lim) + ')</button>' : '');
        var qe = el.querySelector('#pq'); qe.addEventListener('input', function () { q = qe.value; lim = 60; var c = qe.selectionStart; paint(); var n = el.querySelector('#pq'); n.focus(); try { n.setSelectionRange(c, c); } catch (e) {} });
        el.querySelector('#ppos').addEventListener('click', function (e) { var b = e.target.closest('button[data-p]'); if (!b) return; pos = b.dataset.p; lim = 60; paint(); });
        var mo = el.querySelector('#pmore'); if (mo) mo.addEventListener('click', function () { lim += 60; paint(); });
      }
      function draw(lid) {
        cur = lid; open = ''; var l = ls.filter(function (x) { return x.league_id === lid; })[0];
        el.querySelector('.vbody').innerHTML = '<p class="dim">Loading ' + esc(l.season) + '…</p>';
        season(l).then(function (s) { S = s; return names(allPids(S)); }).then(function (pn) { PN = pn; build(); paint(); }).catch(function (e) { fail(el.querySelector('.vbody'), e); });
      }
      el.innerHTML = '<div class="vbar">' + seasonPick(ls, cur) + '</div><div class="vbody"></div>';
      bindSeason(el, draw);
      el.addEventListener('click', function (e) { var r = e.target.closest('.row.pl'); if (!r || e.target.closest('input,select,button')) return; open = open === r.dataset.p ? '' : r.dataset.p; paint(); });
      draw(cur);
    }).catch(function (e) { fail(el, e); });
  }

  // ---- Managers
  function managers(el, L) {
    loading(el, 'every season');
    history(L).then(function (H) {
      var D = {};
      H.names.forEach(function (n) { D[n] = { n: n, w: 0, l: 0, t: 0, pf: 0, pa: 0, titles: 0, yrs: {}, best: null, worst: null, opp: {} }; });
      H.games.forEach(function (g) {
        [[g.a, g.b, g.pa, g.pb], [g.b, g.a, g.pb, g.pa]].forEach(function (z) {
          var d = D[z[0]], yy = d.yrs[g.y] || (d.yrs[g.y] = { w: 0, l: 0, t: 0, pf: 0, pa: 0 });
          if (!g.po) { var r = z[2] > z[3] ? 'w' : z[2] < z[3] ? 'l' : 't'; d[r]++; yy[r]++; d.pf += z[2]; d.pa += z[3]; yy.pf += z[2]; yy.pa += z[3];
            var o = d.opp[z[1]] || (d.opp[z[1]] = { w: 0, l: 0 }); if (r === 'w') o.w++; else if (r === 'l') o.l++; }
          if (!d.best || z[2] > d.best.pts) d.best = { pts: z[2], y: g.y, w: g.w, vs: z[1], opp: z[3] };
          if (z[2] > 0 && (!d.worst || z[2] < d.worst.pts)) d.worst = { pts: z[2], y: g.y, w: g.w, vs: z[1], opp: z[3] };
        });
      });
      Object.keys(H.champs).forEach(function (y) { if (D[H.champs[y]]) D[H.champs[y]].titles++; });
      var list = Object.keys(D).map(function (k) { return D[k]; }).filter(function (d) { return d.w + d.l + d.t > 0; }).sort(function (a, b) { return (b.w - a.w) || (b.pf - a.pf); });
      var open = '';
      function paint() {
        el.innerHTML = '<div class="mlist">' + list.map(function (d) {
          var g = d.w + d.l + d.t, on = open === d.n, ys = Object.keys(d.yrs).sort(), now = ys[ys.length - 1] === String(H.years[0]);
          var head = '<div class="mr"><b>' + esc(d.n) + '</b><span class="t">' + (d.titles ? d.titles + ' 🏆' : '') + '</span><span>' + d.w + '-' + d.l + (d.t ? '-' + d.t : '') + '</span><span>' + (ys[0] || '') + (ys.length > 1 || !now ? '–' + (now ? 'now' : ys[ys.length - 1]) : '') + '</span></div>';
          if (!on) return '<div class="row mg" data-n="' + esc(d.n) + '">' + head + '</div>';
          var opp = Object.keys(d.opp).map(function (k) { var o = d.opp[k]; return { n: k, w: o.w, l: o.l, g: o.w + o.l }; }).filter(function (o) { return o.g >= 3; });
          var beat = opp.slice().sort(function (a, b) { return (b.w / b.g) - (a.w / a.g) || b.g - a.g; })[0], nem = opp.slice().sort(function (a, b) { return (a.w / a.g) - (b.w / b.g) || b.g - a.g; })[0];
          var gm = function (x) { return x ? esc(x.n) + ' <span class="dim">' + x.w + '-' + x.l + '</span>' : '–'; };
          return '<div class="row mg on" data-n="' + esc(d.n) + '">' + head + '<div class="mrd"><p class="dim" style="margin:0 0 6px">' + f1(d.pf / g) + ' – ' + f1(d.pa / g) + ' average score · ' + (100 * (d.w + d.t / 2) / g).toFixed(1) + '% wins</p><div class="tblw"><table class="tb"><thead><tr><th>Season</th><th>W-L</th><th>PF</th><th>PA</th></tr></thead><tbody>' + Object.keys(d.yrs).sort().reverse().map(function (y) { var s = d.yrs[y]; return '<tr><td>' + y + (H.champs[y] === d.n ? ' 🏆' : '') + '</td><td>' + s.w + '-' + s.l + (s.t ? '-' + s.t : '') + '</td><td>' + f1(s.pf) + '</td><td>' + f1(s.pa) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
            '<div class="gets"><i>Best week</i> ' + (d.best ? f1(d.best.pts) + ' vs ' + esc(d.best.vs) + ' · ' + d.best.y + ' Wk ' + d.best.w : '–') + '</div><div class="gets"><i>Lowest week</i> ' + (d.worst ? f1(d.worst.pts) + ' vs ' + esc(d.worst.vs) + ' · ' + d.worst.y + ' Wk ' + d.worst.w : '–') + '</div>' +
            '<div class="gets"><i>Best matchup</i> ' + gm(beat) + '</div><div class="gets"><i>Toughest matchup</i> ' + gm(nem) + '</div></div></div>';
        }).join('') + '</div>';
      }
      el.addEventListener('click', function (e) { var r = e.target.closest('.row.mg'); if (!r) return; open = open === r.dataset.n ? '' : r.dataset.n; paint(); });
      paint();
    }).catch(function (e) { fail(el, e); });
  }

  var TITLES = { trades: 'Trade Network', h2h: 'Head-to-Head', fab: 'FAB & Sit/Start', players: 'Players', managers: 'Managers' };
  W.DTFViews = {
    titles: TITLES,
    util: { jg: jg, names: names, esc: esc, f1: f1 },
    mount: function (el, view, L, sub) {
      ({ trades: trades, h2h: h2h, fab: function (e, l) { fab(e, l, sub); }, players: players, managers: managers }[view] || function (e) { e.innerHTML = '<p class="dim">Unknown view.</p>'; })(el, L);
    }
  };
})();
