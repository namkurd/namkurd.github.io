/* Home: a condensed, collapsed matchup card for the selected manager's matchup this week.
 * Same numbers as a Matchups card in Rumble Central: score, projection (pregame projection blended with the game clock), win chance, record. Tap = open Matchups there.
 * DTFHomeMatchup.mount(el, savedLeagueOrNull) */
(function () {
  var HMCSS = `.hm{--c:var(--dtf-accent);position:relative;display:block;margin:0;flex:1 1 0;min-width:0;padding:6px 12px 4px;border:1px solid color-mix(in srgb,var(--c) 55%,var(--dtf-border));border-radius:12px;color:var(--dtf-text);text-decoration:none;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 12%,var(--dtf-panel)),var(--dtf-panel) 70px)}
.hm[hidden]{display:none}.hm:hover{border-color:var(--c)}
.hm-wk{position:absolute;top:-7px;left:50%;transform:translateX(-50%);white-space:nowrap;z-index:2;font-size:.54rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--dtf-dim);background:var(--dtf-bg);padding:0 5px;border-radius:6px}
.hm-top{display:flex;justify-content:space-between;align-items:baseline;gap:6px;min-width:0}
.hm-l,.hm-r{display:flex;align-items:baseline;gap:5px;min-width:0}.hm-r{justify-content:flex-end;text-align:right}
.hm-n{flex:0 1 auto;min-width:0;color:var(--c);font-weight:800;font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-rc{flex:none;display:inline-flex;gap:3px;white-space:nowrap;font-variant-numeric:tabular-nums}.hm-rc .rk{font-style:normal;font-weight:800;font-size:.6rem;line-height:1;padding:2px 5px;border-radius:999px}.hm-rc .rk.r{color:#ffd45a;background:rgba(255,196,60,.14);border:1px solid rgba(255,196,60,.4)}.hm-rc .rk.h{color:#8fc7ff;background:rgba(80,160,255,.14);border:1px solid rgba(80,160,255,.4)}
@media (max-width:384px){.hm-top .hm-l:has(.hm-rc){flex-direction:column;align-items:flex-start;gap:0}.hm-top .hm-r:has(.hm-rc){flex-direction:column-reverse;align-items:flex-end;gap:0}}
.hm-mid{display:flex;align-items:flex-end;gap:8px;margin-top:1px}
.hm-sc{flex:none;display:flex;flex-direction:column;line-height:1;min-width:0}.hm-sc.r{align-items:flex-end;text-align:right}
.hm-s{font-weight:800;font-size:1.8rem;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--dtf-text)}
.hm-pj{margin-top:2px;font-size:.6rem;font-weight:600;color:var(--dtf-dim);white-space:nowrap;font-variant-numeric:tabular-nums}.hm-pj b{font-size:.74rem;color:var(--dtf-text)}
.hm-wf{flex:1;min-width:0}
.hm-note{font-size:.8rem;text-transform:uppercase;letter-spacing:.04em}.hm-note.bye{color:#4ade80}.hm-note.out{color:var(--dtf-bad,#e5484d)}
.hm-sm{font-size:.6rem;color:var(--dtf-dim);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;line-height:1.1}.hm-sm b{color:var(--dtf-text)}
.hm-hd{display:grid;grid-template-columns:minmax(0,1fr) 24px minmax(0,1fr);align-items:start}.hm-hs{min-width:0}.hm-hs.r{text-align:right}
.hm-ht{display:flex;align-items:baseline;gap:5px;min-width:0}.hm-hs.r .hm-ht{flex-direction:row-reverse}
.hm-hpj{margin-left:auto;flex:none;font-size:.56rem;font-weight:600;color:var(--dtf-dim);white-space:nowrap;font-variant-numeric:tabular-nums}.hm-hpj b{font-size:.64rem;color:var(--dtf-text)}.hm-hs.r .hm-hpj{margin-left:0;margin-right:auto}
.hm-vs{text-align:center;font-size:.6rem;font-weight:800;color:var(--dtf-dim);line-height:1.5}
.hm-hrow{display:flex;align-items:center;justify-content:space-between;gap:5px}.hm-hs:not(.r) .hm-hrow{flex-direction:row-reverse}.hm-hrow .hm-s{flex:none;font-size:1.45rem}
.hm-hinf{flex:1 1 0;min-width:0;overflow:hidden}.hm-hs.r .hm-hinf{text-align:right}.hm-hst{display:block;font-size:.54rem;color:var(--dtf-dim);white-space:nowrap;overflow:hidden;line-height:1.25;font-variant-numeric:tabular-nums}.hm-hst b{color:var(--dtf-text)}`;
  var G = 'https://api.sleeper.app/v1', PAL = ['#a855f7', '#c98500', '#d6399e', '#008300', '#14b8a6', '#a13d54'], busy = 0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v) { return typeof v === 'number' && !isNaN(v) ? v : 0; }
  function get(u) { return fetch(u, { priority: 'high' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  // ---- game clock + projection model (the same as Rumble Central)
  function gStatus(g) {
    var m = (g && g.metadata) || {}; if (m.is_over === true) return 'complete'; if (m.is_in_progress === true) return 'in_progress';
    var st = String((g && g.status) || '').toLowerCase();
    if (st.indexOf('final') >= 0 || st === 'complete' || st === 'post_game' || (g && g.quarter === 'F') || m.quarter === 'F') return 'complete';
    if (st.indexOf('progress') >= 0 || st === 'halftime' || st === 'live' || st === 'in_game') return 'in_progress';
    return parseInt(m.quarter_num, 10) >= 1 ? 'in_progress' : 'pre_game';
  }
  function clockMin(m) { var r = m && m.time_remaining; if (typeof r === 'string' && r.indexOf(':') >= 0) { var p = r.split(':'), a = parseInt(p[0], 10), b = parseInt(p[1], 10); if (!isNaN(a) && !isNaN(b)) return a + b / 60; } return null; }
  function remFrac(m) { var q = parseInt(m && m.quarter_num, 10); if (!q || q < 1) return 1; if (q >= 5) return 0; var c = clockMin(m), rem = c == null ? 15 : c; return Math.max(0, Math.min(1, 1 - ((q - 1) * 15 + (15 - rem)) / 60)); }
  function sched(games) {
    var map = {};
    games.forEach(function (g) { if (!g) return; var m = g.metadata || {}, st = gStatus(g), rem = st === 'complete' ? 0 : st === 'in_progress' ? remFrac(m) : 1, a = m.away_team || g.away_team, h = m.home_team || g.home_team; if (a) map[a] = { status: st, rem: rem }; if (h) map[h] = { status: st, rem: rem }; });
    return map;
  }
  // live actuals are scored from Sleeper's raw stat lines (like Rumble Central), not the matchup feed, which lags a few minutes behind the plays
  function dotA(src, sc) {
    if (!src) return 0; var t = 0;
    for (var k in sc) {
      var w = sc[k]; if (typeof w !== 'number') continue; var v = src[k];
      if (typeof v !== 'number' && k === 'fgmiss') { var tt = 0, saw = false; for (var x in src) if (x.indexOf('fgmiss_') === 0 && typeof src[x] === 'number') { tt += src[x]; saw = true; } if (saw) v = tt; }
      if (typeof v === 'number') t += w * v;
    }
    return t;
  }
  function dot(src, sc) { if (!src) return 0; var t = 0; for (var k in sc) if (typeof sc[k] === 'number' && typeof src[k] === 'number') t += sc[k] * src[k]; return t; }
  function blend(act, pre, rem) {
    if (rem <= 0) return act;
    var pace = pre > 0 ? Math.max(0, act / pre) : 0, floor, k;
    if (rem > 0.75) { floor = 0.90; k = 1.75; } else if (rem <= 0.25) { floor = 0.15; k = 1.40; } else { floor = 0.40; k = 1.10; }
    return act + rem * pre * (floor + (1 - floor) * Math.exp(-k * pace));
  }
  var SD = { QB: 3.18, RB: 3.49, WR: 3.57, TE: 3.49, K: 2.87, DEF: 4.19 };
  function cdf(z) { var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
  function winChance(gap, mine, theirs) {
    var exp = 0, v = 0;
    function add(l, s) { l.forEach(function (p) { var r = Math.max(0, p.proj - p.act); exp += s * r; var sd = (SD[p.pos] || 2.3) * Math.sqrt(r); v += sd * sd; }); }
    add(mine, 1); add(theirs, -1);
    var d = gap + exp; if (v <= 0) return d > 0.004 ? 1 : d < -0.004 ? 0 : 0.5;
    return cdf(d / Math.sqrt(v));
  }
  // Playoff round names follow the league's own Sleeper format: first playoff week, number of playoff teams
  function roundLabel(wk, st) {
    var start = num(st.playoff_week_start), teams = num(st.playoff_teams);
    if (!start || teams < 2 || wk < start) return { label: 'Week ' + wk, round: 0 };
    var R = Math.ceil(Math.log(teams) / Math.LN2), idx = wk - start;
    if (idx >= R) { if (num(st.playoff_round_type) === 1 && idx === R) return { label: 'Finals', round: R }; return { label: 'Week ' + wk, round: 0 }; }   // a two-week final counts its second week
    var fromEnd = R - 1 - idx, nm = fromEnd === 0 ? 'Finals' : fromEnd === 1 ? 'Semi Finals' : fromEnd === 2 ? (teams === 6 || teams === 5 ? 'Wild Card' : 'Quarter Finals') : fromEnd === 3 ? 'Wild Card' : 'Round ' + (idx + 1);
    return { label: nm, round: idx + 1, R: R, teams: teams, pow: Math.pow(2, R) };
  }
  // Where is this roster in the winners bracket? -> 'alive' | 'out' (lost, or never made it)
  function bracketState(br, rid) {
    var inB = false, lost = false;
    (br || []).forEach(function (m) { if (m.t1 === rid || m.t2 === rid) inB = true; if (m.l === rid) lost = true; });
    return lost || !inB ? 'out' : 'alive';
  }
  // ---- who am I, in which league
  function me(LG) {   // -> Promise<{lid, uid|null, rid|null}>
    if (window.DTFViewAs && window.DTFViewAs.name) LG = null;   // My Team: looking at another manager's team
    if (LG) {
      var lid = String(LG.id), uid = null;
      try { uid = (JSON.parse(ls('dtf.mine') || '{}') || {})[lid] || null; } catch (e) {}
      return Promise.resolve({ lid: lid, uid: uid, rid: uid ? null : (ls('rumbles.me.' + lid) || null), name: ls('rumbles.me.' + lid + '.name') });
    }
    var nm = null; try { var v = JSON.parse(ls('dtf.me') || 'null'); nm = v && v.name; } catch (e) { nm = ls('dtf.me'); }
    if (window.DTFViewAs && window.DTFViewAs.name) nm = window.DTFViewAs.name;
    if (!nm) return Promise.resolve(null);
    var ik = 'dtf.hmme.' + String(nm).toLowerCase(), hit = null;   // who the DTF manager is rarely changes: reuse it, so the card's data requests start at once
    try { hit = JSON.parse(ls(ik) || 'null'); } catch (e) {}
    if (hit && hit.lid && hit.uid) return Promise.resolve(hit);
    return Promise.all([get('/league.json'), get('/managers.json')]).then(function (a) {
      var m = (a[1].managers || []).filter(function (x) { return String(x.name).toLowerCase() === String(nm).toLowerCase(); })[0];
      var w = m ? { lid: String(a[0].league_id), uid: m.sleeper_user_id, rid: m.roster_id, dtf: true, name: m.name } : null;
      if (w) try { localStorage.setItem(ik, JSON.stringify(w)); } catch (e) {}
      return w;
    });
  }
  // The projections feed is big (every player in the league), so keep just the players who have a projection, only the stats this league scores, for 20 minutes
  function offPos(p) {   // defender also eligible on offense (Travis Hunter DB/WR): plays offense here
    var pos = p && p.position, fp = (p && p.fantasy_positions) || [], o = ['QB', 'RB', 'WR', 'TE'];
    if (!pos || o.indexOf(pos) >= 0 || pos === 'K' || pos === 'DEF' || pos === 'FB') return pos;
    for (var i = 0; i < fp.length; i++) if (o.indexOf(fp[i]) >= 0) return fp[i];
    return pos;
  }
  function loadProj(season, wk, lid, scoring) {
    var key = 'dtf.hmproj.' + season + '.' + wk + '.' + lid, now = Date.now(), old = null;
    try { old = JSON.parse(ls(key) || 'null'); } catch (e) {}
    if (old && old.t && now - old.t < 20 * 60000 && Object.keys(old.p || {}).length) return Promise.resolve(old.p);
    function fetchIt(n) {
      var idp = Object.keys(scoring || {}).some(function (k) { return /^idp_/.test(k) && scoring[k]; });   // only the positions that can score here
      return get('https://api.sleeper.app/projections/nfl/' + season + '/' + wk + '?season_type=regular' + (window.DTFCore ? DTFCore.posQ(idp ? ['DL'] : null) : '')).then(function (arr) {
        var out = {}; (arr || []).forEach(function (e) {
          if (!e || !e.player_id || !e.stats) return; var s = {}, any = false;
          for (var k in scoring) if (typeof e.stats[k] === 'number' && typeof scoring[k] === 'number') { s[k] = e.stats[k]; if (e.stats[k]) any = true; }
          if (any) out[e.player_id] = { s: s, pos: offPos(e.player), team: e.team || (e.player && e.player.team) };
        });
        if (!Object.keys(out).length) throw new Error('empty');
        try { localStorage.setItem(key, JSON.stringify({ t: now, p: out })); } catch (e) {}
        return out;
      }).catch(function (e) { if (n < 2) return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return fetchIt(n + 1); }); throw e; });
    }
    return fetchIt(0).catch(function () { return (old && old.p) || {}; });
  }
  function build(W) {
    var histP = W.dtf ? get('/SleeperLiveRumbles/rumbles_history.json').catch(function () { return null; }) : Promise.resolve(null), pp = null;
    return Promise.all([get(G + '/league/' + W.lid), get(G + '/league/' + W.lid + '/rosters'), get(G + '/state/nfl').catch(function () { return {}; })]).then(function (a) {
      var lg = a[0], rosters = a[1], st = a[2], season = lg.season || st.season, wk = Math.max(1, Math.min(18, W.wk || (st.season_type === 'post' || st.season_type === 'off' ? 18 : st.leg || st.week) || 1)), my = null;
      rosters.forEach(function (r) { if ((W.uid && r.owner_id === W.uid) || (!W.uid && W.rid && String(r.roster_id) === String(W.rid))) my = r; });
      if (!my) return null;
      return Promise.all([get(G + '/league/' + W.lid + '/matchups/' + wk), get(G + '/league/' + W.lid + '/users'),
        // the big projections feed must not hold the card up: after 1.5s paint with what we have, then repaint when it lands
        Promise.race([(pp = loadProj(season, wk, W.lid, lg.scoring_settings || {})), new Promise(function (r) { setTimeout(function () { r(null); }, 1500); })]),
        get('https://api.sleeper.app/scores/nfl/regular/' + season + '/' + wk).catch(function () { return []; }),
        histP,
        get('https://api.sleeper.app/stats/nfl/' + season + '/' + wk + '?season_type=regular').catch(function () { return []; }),
        (roundLabel(wk, lg.settings || {}).round ? get(G + '/league/' + W.lid + '/winners_bracket').catch(function () { return null; }) : Promise.resolve(null)),
        (roundLabel(wk, lg.settings || {}).round ? get(G + '/league/' + W.lid + '/losers_bracket').catch(function () { return null; }) : Promise.resolve(null))]).then(function (b) {
        var ms = b[0], mine = ms.filter(function (m) { return m.roster_id === my.roster_id; })[0], RL = roundLabel(wk, lg.settings || {}), out = RL.round && b[6] && b[6].length ? bracketState(b[6], my.roster_id) === 'out' : false;
        var noGame = !mine || mine.matchup_id == null, opp = null, brM = null;
        // A playoff week: the bracket says who plays whom. Sleeper's matchup feed can still hold regular-season-style pairings for the week (a first-round bye is "paired" with someone), so a team the bracket has no game for this round is on a bye / out, whatever the feed says.
        if (RL.round && b[6] && b[6].length) {
          brM = b[6].filter(function (m) { return m.r === RL.round && (m.t1 === my.roster_id || m.t2 === my.roster_id); })[0] || null;
          if (!brM) noGame = true;
          else { var orid = brM.t1 === my.roster_id ? brM.t2 : brM.t1; if (orid == null) return null; opp = ms.filter(function (m) { return m.roster_id === orid; })[0] || null; if (!opp || !mine) return null; }
        } else if (!noGame) opp = ms.filter(function (m) { return m.matchup_id === mine.matchup_id && m.roster_id !== my.roster_id; })[0];
        var cons = false;   // out of the winners bracket: the consolation bracket may still have a game this round
        if (noGame && RL.round && b[7] && b[7].length) {
          var cm = b[7].filter(function (m) { return m.r === RL.round && (m.t1 === my.roster_id || m.t2 === my.roster_id); })[0];
          if (cm) { var crid = cm.t1 === my.roster_id ? cm.t2 : cm.t1; if (typeof crid === 'number') { var co = ms.filter(function (m) { return m.roster_id === crid; })[0]; if (co && mine) { opp = co; noGame = false; cons = true; } } }
        }
        if (!noGame && !opp) return null;
        if (noGame && !(RL.round && b[6] && b[6].length)) return null;
        var un = {}; b[1].forEach(function (u) { un[u.user_id] = u.display_name; });
        var proj = b[2] || {}, late = b[2] === null ? pp : null;
        var sc = sched(b[3] || []), scoring = lg.scoring_settings || {}, hist = b[4], stats = {}, gs0 = Object.keys(sched(b[3] || [])).map(function (k) { return sched(b[3] || [])[k].status; }), liveWk = gs0.length && !gs0.every(function (x) { return x === 'complete'; });
        (b[5] || []).forEach(function (e) { if (e && e.player_id) stats[e.player_id] = e.stats || {}; });
        var rr = function (r) { return rosters.filter(function (x) { return x.roster_id === r; })[0] || {}; };
        function team(m) {
          var ros = rr(m.roster_id), s = ros.settings || {}, pp = m.players_points || {};
          var st = (m.starters || []).filter(function (p) { return p && p !== '0'; }).map(function (pid) {
            var e = proj[pid] || {}, g = sc[e.team], act = liveWk ? dotA(stats[pid], scoring) : num(pp[pid]), pre = dot(e.s, scoring), rem = g ? (e.pos === 'DEF' && g.rem < 1 ? 0 : g.rem) : null;
            return { pid: pid, team: e.team, act: act, pos: e.pos, status: g ? g.status : '', proj: g ? blend(act, pre, rem) : (act > 0 ? act : pre) };
          });
          var h = hist && (hist.standings || []).filter(function (x) { return x.roster_id === m.roster_id; })[0];
          return { owner: ros.owner_id, name: (h && h.manager) || un[ros.owner_id] || ('Team ' + m.roster_id), pts: liveWk ? st.reduce(function (t, x) { return t + x.act; }, 0) : num(m.points), proj: st.reduce(function (t, x) { return t + x.proj; }, 0), st: st, w: s.wins || 0, l: s.losses || 0, rm: h ? h.rumbles : null, cand: st.map(function (x) { return { id: x.pid, pos: x.pos, team: x.team, status: x.status, proj: x.proj, actual: x.act, home: true }; }) };
        }
        if (noGame) {   // a playoff week with no game: either a first-round bye, or out
          var bye = !out && RL.round === 1 && RL.teams < RL.pow;
          return { A: team(mine || { roster_id: my.roster_id }), note: bye ? 'bye' : 'out', label: RL.label, wk: wk, col: PAL[0], dtf: !!W.dtf };
        }
        var A = team(mine), B = team(opp), gs = Object.keys(sc).map(function (k) { return sc[k].status; });
        var kind = !gs.length || gs.every(function (x) { return x === 'complete'; }) ? 'past' : gs.every(function (x) { return x === 'pre_game'; }) ? 'fut' : 'live';
        if (kind === 'fut') { A.pts = A.proj; B.pts = B.proj; }
        var pct = late ? 50 : kind === 'past' ? (A.pts > B.pts + 0.004 ? 100 : A.pts < B.pts - 0.004 ? 0 : 50) : Math.max(1, Math.min(99, Math.round(winChance(kind === 'fut' ? 0 : A.pts - B.pts, A.st, B.st) * 100)));
        if (late && kind === 'fut') return { late: late, skip: true };   // before kickoff the numbers ARE the projections: wait for them
        return { A: A, B: B, kind: kind, playing: gs.indexOf('in_progress') >= 0, pct: pct, wk: wk, season: season, col: PAL[mine.matchup_id % PAL.length], dtf: !!W.dtf, late: late, label: cons ? 'Consolation' : out ? 'Eliminated' : RL.label };
      });
    });
  }
  var hmCss = false;
  function addCss() { if (hmCss || document.getElementById('hm-css')) { hmCss = true; return; } hmCss = true; var st = document.createElement('style'); st.id = 'hm-css'; st.textContent = HMCSS; document.head.appendChild(st); }   // one stylesheet for every page that shows the tile (Home, My Team)
  function html(d) {
    addCss();
    var rec = function (t, mir) { var r = t.rm != null ? '<i class="rk r" title="Rumbles">' + t.rm + '</i>' : '', h = '<i class="rk h" title="Head-to-head record">' + t.w + '-' + t.l + '</i>'; return mir ? h + r : r + h; };   // (the right side is the left one mirrored: the Rumbles chip is the one next to the name on both)
    if (d.note) {
      var t0 = d.A;
      return '<span class="hm-wk">' + esc(d.label || '') + '</span><div class="hm-top"><div class="hm-l"><span class="hm-n">' + esc(t0.name) + '</span><span class="hm-rc">' + rec(t0) + '</span></div><div class="hm-r"><span class="hm-s hm-note ' + d.note + '">' + (d.note === 'bye' ? 'On a bye' : 'Eliminated') + '</span></div></div>' +
        '<div class="hm-sm" style="margin-top:3px">' + (t0.proj > 0 ? 'proj <b>' + t0.proj.toFixed(2) + '</b> \u00b7 ' : '') + (d.note === 'bye' ? 'Advances to the next round' : 'Out of the playoffs') + '</div>';
    }
    var A = d.A, B = d.B, lead = d.pct >= 50 ? A : B;
    var big = function (t) { return d.kind === 'fut' ? '0.00' : t.pts.toFixed(2); };   // the actual score: nothing yet before kickoff; the projection sits by the vs
    var pj = function (t, mir) { if (d.kind === 'past') return ''; var v = d.late ? '\u2013' : t.proj.toFixed(2); return '<span class="hm-hpj">' + (mir ? '<b>' + v + '</b> proj' : 'proj <b>' + v + '</b>') + '</span>'; };
    var stat = function (t, mir) { var r = t.rm != null ? '<b>' + t.rm + '</b> Rmbls' : '', h = 'H2H <b>' + t.w + '-' + t.l + '</b>'; return '<span class="hm-hst">' + (mir ? (r ? h + ' \u00b7 ' + r : h) : (r ? r + ' \u00b7 ' + h : h)) + '</span>'; };
    var side = function (t, mir) { return '<div class="hm-hs' + (mir ? ' r' : '') + '"><div class="hm-ht"><span class="hm-n">' + esc(t.name) + '</span>' + pj(t, mir) + '</div><div class="hm-hrow"><span class="hm-s">' + big(t) + '</span><div class="hm-hinf">' + stat(t, mir) + '</div></div></div>'; };   // (both sides are built the same and flipped: the scores meet in the middle)
    var field = window.DTFWP ? DTFWP.html({ compact: true, key: 'hm:' + A.name + ':' + B.name, wp: d.pct, done: d.kind === 'past', week: d.wk, season: d.season, left: { name: A.name, color: 'var(--c)', owner: A.owner }, right: { name: B.name, color: 'var(--dtf-bad,#e5484d)', owner: B.owner }, runner: DTFWP.dot(d.pct).coin && d.kind !== 'past' ? null : DTFWP.pick((lead === A ? A : B).cand) }) : '';
    return '<span class="hm-wk">' + esc(d.label || 'Week ' + d.wk) + '</span>' +
      '<div class="hm-hd">' + side(A, false) + '<span class="hm-vs">vs</span>' + side(B, true) + '</div><div class="hm-wf">' + field + '</div>';
  }
  function mount(el, LG, opts) {
    if (!el) return;
    if (!window.DTFWP && !document.getElementById('dtfwp-js')) { var ws = document.createElement('script'); ws.id = 'dtfwp-js'; ws.src = '/shell/wpbar.js?v=58'; ws.onload = function () { try { window.dispatchEvent(new Event('dtf:me')); } catch (e) {} }; document.head.appendChild(ws); }   // the win-chance bar is shared (DTFWP)
    var again = 0, lastSig = '', tile = document.getElementById('hmt'), sk = null;
    try { var nm0 = LG ? null : (function () { var v = JSON.parse(ls('dtf.me') || 'null'); return v && v.name; })(); sk = opts && opts.week ? null : 'dtf.hmcard.' + (LG ? String(LG.id) : String(nm0 || '').toLowerCase()); } catch (e) {}
    function show(d) {
      el.href = '/SleeperLiveRumbles/matchups.html'; el.style.setProperty('--c', d.col); el.setAttribute('aria-label', 'Week ' + d.wk + ' matchup: open Matchups'); el.innerHTML = html(d); el.hidden = false; if (window.DTFWP) DTFWP.mount(el);
      var sig = el.offsetHeight + '|' + (tile && !tile.hidden); if (sig !== lastSig) { lastSig = sig; try { window.dispatchEvent(new Event('dtf:refit')); } catch (e) {} }   // Home re-fits itself to one screen, only when this changed its size
    }
    // The last card we showed, straight from storage: it is on screen before any network request has come back, then the fresh numbers replace it
    try { var snap = sk && JSON.parse(ls(sk) || 'null'); if (snap && snap.d && Date.now() - snap.t < 12 * 3600000) show(snap.d); } catch (e) {}
    function paint() {
      if (busy) { again = 1; return; } busy = 1; var guard = setTimeout(function () { busy = 0; }, 25000);
      me(LG).then(function (W) { if (W && opts && opts.week) { W = Object.assign({}, W, { wk: opts.week() }); } return W ? build(W) : null; }).then(function (d) {
        busy = 0; clearTimeout(guard); if (again) { again = 0; setTimeout(paint, 0); }
        if (d && d.late) d.late.then(function () { setTimeout(paint, 0); }, function () {});
        if (d && d.skip) return;
        if (!d) { el.hidden = true; try { localStorage.removeItem(sk); } catch (e) {} return; }
        show(d);
        // the home screen, once per visit, with a game of his or his opponent's on right now: go straight to the full Matchups page in Rumble Central
        try { if (d.kind === 'live' && d.playing && d.dtf && /^\/(index\.html)?$/.test(location.pathname) && !sessionStorage.getItem('dtf.autoMu') && !/[?&]stay\b/.test(location.search)) { sessionStorage.setItem('dtf.autoMu', '1'); try { if (!localStorage.getItem('dtf.mu.hint')) localStorage.setItem('dtf.mu.hint', JSON.stringify({ lid: localStorage.getItem('dtf.league') || '', w: [[Date.now() - 60000, Date.now() + 3.5 * 3600000]], at: Date.now() })); } catch (e) { /* fine */ } location.replace('/SleeperLiveRumbles/matchups.html'); return; } } catch (e) { /* stays home */ }
        if (!d.late && sk) try { localStorage.setItem(sk, JSON.stringify({ t: Date.now(), d: d }, function (k, v) { return k === 'st' || k === 'late' ? undefined : v; })); } catch (e) {}
      }).catch(function () { busy = 0; clearTimeout(guard); if (!el.innerHTML) el.hidden = true; });
    }
    function tilePaint() { var n = 0; try { n = JSON.parse(ls('dtf.leagues') || '[]').filter(function (x) { return x && x.id; }).length; } catch (e) {} if (tile) tile.hidden = n < 1; }   // DTF Club plus at least one saved league
    tilePaint(); window.addEventListener('storage', tilePaint);
    paint(); window.addEventListener('dtf:me', paint); if (opts && opts.week) window.addEventListener('dtf:wk', function () { el.hidden = true; paint(); });
    setInterval(function () { if (!document.hidden) paint(); }, 30000);
  }
  window.DTFHomeMatchup = { mount: mount, me: me };
})();
