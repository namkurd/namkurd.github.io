/* The game summary: one sheet for an NFL game, opened from anywhere a player's weekly points or a finished game's score is shown.
 *   Mark an element with data-gs="TEAM" data-gw="WEEK" (optional data-gy="SEASON", data-gl="LEAGUE ID") and tapping it opens that team's game for that week.
 *   DTFGame.open({ team, week, season, lid, mine })   opens it from code (mine: { playerId: true } players to set in bold)
 *   window.DTFGameMine = function (el) { return { playerId: true }; }   a page can say which players are the user's, for the tapped element
 *   DTFGame.result(team, week, season) -> Promise<{ state: 'pre'|'in'|'post', mine, theirs, home, opp, win }>   the game's score from that team's side
 * The sheet: the score, the scoring plays newest first (clock, scorer, the down and distance it came from, the drive, the running score), then every
 * fantasy scorer by position with the two teams mirrored; tap a player's points for his stat line in the matchup card's format.
 * Data: ESPN's public scoreboard and summary, Sleeper's week stats and league scoring, the Hub's player list. Nothing is stored. */
(function () {
  if (window.DTFGame) return;
  var ESPN = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/', SL = 'https://api.sleeper.app/v1', STATS = 'https://api.sleeper.app/stats/nfl';
  var POSQ = '&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K&position[]=DEF', POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  var PC = { QB: '#f87171', RB: '#34d399', WR: '#60a5fa', TE: '#fbbf24', K: '#c084fc', DEF: '#c08457' }, TIER_SUM_KEYS = { fgmiss: true }, memo = {}, LG = { sc: null };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n0(v) { return typeof v === 'number' ? v : 0; }
  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function once(k, fn, ttl) { var m = memo[k]; if (m && Date.now() - m.t < (ttl || 60000)) return m.p; var p = fn(); memo[k] = { t: Date.now(), p: p }; p.catch(function () { delete memo[k]; }); return p; }
  function fix(c) { return c === 'WSH' ? 'WAS' : c; }   // ESPN writes WSH, Sleeper WAS
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function season() { return once('season', function () { return get(SL + '/state/nfl').then(function (s) { return String(s.season); }); }, 3600000); }
  function leagueId(lid) {
    if (lid) return Promise.resolve(String(lid)); var s = ls('dtf.league'); if (s) return Promise.resolve(String(s));
    return once('lid', function () { return get('/SleeperLiveRumbles/rumbles_history.json').then(function (h) { return String(h.league_id); }); }, 86400000);
  }
  function scoring(lid) { return leagueId(lid).then(function (id) { return once('lg' + id, function () { return get(SL + '/league/' + id); }, 600000).then(function (l) { return l.scoring_settings || {}; }); }); }
  function board(week, yr) { return once('bd' + yr + week, function () { return get(ESPN + 'scoreboard?seasontype=2&week=' + week + '&dates=' + yr); }, 20000); }
  function eventOf(team, week, yr) { return board(week, yr).then(function (b) { return ((b && b.events) || []).filter(function (e) { var c = e.competitions && e.competitions[0]; return c && c.competitors.some(function (t) { return fix(t.team.abbreviation) === team; }); })[0] || null; }); }
  function result(team, week, yr) {
    return (yr ? Promise.resolve(String(yr)) : season()).then(function (y) { return eventOf(team, week, y); }).then(function (e) {
      if (!e) return null; var c = e.competitions[0], me = c.competitors.filter(function (t) { return fix(t.team.abbreviation) === team; })[0], th = c.competitors.filter(function (t) { return t !== me; })[0];
      var m = +me.score || 0, o = +th.score || 0; return { id: e.id, state: e.status.type.state, mine: m, theirs: o, home: me.homeAway === 'home', opp: fix(th.team.abbreviation), win: m > o ? 'W' : m < o ? 'L' : 'T', detail: e.status.type.shortDetail };
    }).catch(function () { return null; });
  }
  function weekStats(week, yr) {
    return once('st' + yr + week, function () {
      return get(STATS + '/' + yr + '/' + week + '?season_type=regular' + POSQ).then(function (arr) { var m = {}, tm = {}; (arr || []).forEach(function (e) { if (e && e.player_id) { m[e.player_id] = e.stats || {}; if (e.team) tm[e.player_id] = e.team; } }); m.__teams = tm; return m; });
    }, 30000);
  }
  function metaP() { return once('meta', function () { return get('/data/players_slim.json'); }, 3600000); }
  function barsP(lid) {
    var go = function () { return window.DTFLog && DTFLog.bars ? DTFLog.bars(lid).catch(function () { return null; }) : Promise.resolve(null); };
    if (window.DTFLog) return go();
    return new Promise(function (res) { var s = document.createElement('script'); s.src = '/shell/player-log.js?v=123'; s.onload = function () { res(go()); }; s.onerror = function () { res(null); }; document.head.appendChild(s); });
  }
  function lum(h) { var m = /^#([0-9a-f]{6})$/i.exec(h || ''); if (!m) return 0; var n = parseInt(m[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }
  function tcol(t) { var c1 = t.color ? '#' + t.color : '', c2 = t.alternateColor ? '#' + t.alternateColor : ''; return lum(c1) >= 0.3 ? c1 : lum(c2) >= 0.3 ? c2 : '#9fb4ff'; }

  // ---- stat line in the matchup card's format: each group with the points it earned (the same grouping the Matchups cards use)
  function muGroups(pos, s) {
    var n = function (k) { return n0(s[k]); }, re = function (r) { return function (k) { return r.test(k); }; }, g = [];
    var add = function (t, test) { g.push({ t: t, test: test }); };
    if (pos === "DEF") {
      var np = function (c, l) { return c ? c + " " + l : ""; };
      add(np(n("sack"), "SCK"), re(/^(sack|sack_yd)$/)); add(np(n("int"), "INT"), re(/^int$/)); add(np(n("fum_rec") + n("def_st_fum_rec") + n("st_fum_rec"), "FR"), re(/^(fum_rec|def_st_fum_rec|st_fum_rec)$/)); add(np(n("ff") + n("def_st_ff") + n("st_ff"), "FF"), re(/^(ff|def_st_ff|st_ff)$/));
      add(np(n("def_td") + n("def_st_td") + n("st_td"), "TD"), re(/^(def_td|def_st_td|st_td|int_td|fum_rec_td)$/)); add(np(n("safe"), "STY"), re(/^safe$/)); add(np(n("blk_kick"), "BLK"), re(/^blk_kick$/));
      add(np(n("def_3_and_out"), "3nO"), re(/^def_3_and_out$/)); add(np(n("def_4_and_stop"), "4stop"), re(/^def_4_and_stop$/));
      var dr = n("int_ret_yd") + n("fum_ret_yd") + n("fg_ret_yd") + n("blk_kick_ret_yd"); add(dr ? dr + "y DefRet" : "", re(/^(int|fum|fg|blk_kick)_ret_yd$/));
      add(np(n("tkl_loss"), "TFL"), re(/^tkl_loss$/));
      add(s.pts_allow != null ? n("pts_allow") + " PA" : "", re(/^pts_allow/)); add(s.yds_allow != null ? n("yds_allow") + " YA" : "", re(/^yds_allow/));
      return g;
    }
    if (pos === "K") {
      add("", re(/^fg/)); add(n("xpa") || n("xpm") ? n("xpm") + "/" + n("xpa") + " XP" : "", re(/^xp/));
      return g;
    }
    add(n("pass_att") ? n("pass_cmp") + "/" + n("pass_att") + " " + n("pass_yd") + "y" : "", re(/^(pass_(cmp|att|inc|yd|\d)|bonus_pass)/));
    add(n("pass_td") ? n("pass_td") + "TD" : "", re(/^pass_(td|2pt)$/)); add(n("pass_int") ? n("pass_int") + "INT" : "", re(/^pass_int/)); add(n("pass_sack") ? n("pass_sack") + "SK" : "", re(/^pass_sack$/));
    add(n("rush_att") ? n("rush_att") + "c " + n("rush_yd") + "y" : "", re(/^rush_(att|yd|\d)|^rush_40p/));
    add(n("rec_tgt") || n("rec") ? n("rec") + "/" + n("rec_tgt") + "rec " + n("rec_yd") + "y" : "", re(/^rec$|^rec_(tgt|yd)$|^rec_\d|^rec_40p$/));
    var td = n("rush_td") + n("rec_td"); add(td ? td + "TD" : "", re(/^(rush|rec)_(td|2pt)|^fum_rec_td/));
    var fd = n("pass_fd") + n("rush_fd") + n("rec_fd"); add(fd ? fd + "FD" : "", re(/_fd$|^bonus_fd/));
    add(n("fum_lost") ? n("fum_lost") + "FL" : "", re(/^fum(_lost)?$/));
    return g;
  }
  var MU_OTHER = { fum: "FUM", fum_lost: "FL", fum_rec: "FR", fum_rec_td: "FR TD", fum_ret_yd: "FR yd", pass_2pt: "2PT", rush_2pt: "2PT", rec_2pt: "2PT", st_td: "ST TD", def_st_fum_rec: "ST FR", def_st_ff: "ST FF", st_ff: "ST FF", st_fum_rec: "ST FR", st_tkl_solo: "ST TKL", def_st_td: "ST TD", def_pr_yd: "PR yd", def_kr_yd: "KR yd", kr_yd: "KR yd", pr_yd: "PR yd", pr_td: "PR TD", kr_td: "KR TD", idp_tkl: "TKL", idp_tkl_solo: "TKL", idp_tkl_ast: "AST", idp_sack: "SCK", idp_int: "INT", idp_pass_def: "PD", idp_ff: "FF", idp_fum_rec: "FR", idp_def_td: "TD", idp_tkl_loss: "TFL", idp_qb_hit: "QBH", qb_hit: "QBH", pass_def: "PD", tkl: "TKL", tkl_solo: "TKL", tkl_ast: "AST", bonus_pass_yd_300: "300+", bonus_pass_yd_400: "400+", bonus_rush_yd_100: "100+", bonus_rec_yd_100: "100+", pass_cmp: "CMP", pass_inc: "INC", pass_att: "ATT", rec_tgt: "TGT", sack: "SCK", ff: "FF", int: "INT", blk_kick: "BLK", safe: "SAF" };
  function muOtherLabel(k, v) {
    var ab = MU_OTHER[k] || k.replace(/^(bonus|idp|def|st)_/, "").replace(/_/g, " ").toUpperCase().replace(/FUM REC/, "FR").replace(/TACKLE/, "TKL");
    var r = Math.round(v * 100) / 100; return r === 1 ? "1 " + ab : r + " " + ab;
  }
  // [{t: "13c 100y", p: 10}, ...] for one player; p is null when the league's scoring isn't known.
  // Sleeper only totals a kicker's field goals (makes per range, total and longest distance, total yards over 30), not each kick.
  // Find every set of distances that fits those numbers; where all agree a kick's distance is exact, otherwise it keeps its range.
  function muFgKicks(s) {
    var B = [["0_19", "0-19", 17, 19], ["20_29", "20-29", 20, 29], ["30_39", "30-39", 30, 39], ["40_49", "40-49", 40, 49], ["50p", "50+", 50, 66]], slots = [];
    B.forEach(function (b) { for (var c = n0(s["fgm_" + b[0]]); c > 0; c--) slots.push(b); });
    var made = n0(s.fgm); if (!made) return [];
    if (slots.length !== made || made > 7) return null;
    var tot = typeof s.fgm_yds === "number" ? s.fgm_yds : null, lng = typeof s.fgm_lng === "number" ? s.fgm_lng : null, ov = typeof s.fgm_yds_over_30 === "number" ? s.fgm_yds_over_30 : null;
    var sols = [], cur = [];
    (function rec(i) {
      if (sols.length > 4000) return;
      if (i === slots.length) {
        var sum = 0, mx = 0, o = 0; cur.forEach(function (d) { sum += d; mx = Math.max(mx, d); o += Math.max(0, d - 30); });
        if ((tot == null || sum === tot) && (lng == null || mx === lng) && (ov == null || o === ov)) sols.push(cur.slice());
        return;
      }
      var lo = slots[i][2], same = i > 0 && slots[i - 1] === slots[i];
      if (same) lo = Math.max(lo, cur[i - 1]);
      for (var d = lo; d <= slots[i][3]; d++) { cur[i] = d; rec(i + 1); }
    })(0);
    if (!sols.length || sols.length > 4000) return null;
    var res = slots.map(function (b, i) { var d = sols[0][i], ok = sols.every(function (x) { return x[i] === d; }); return { d: ok ? d : null, b: b[1], key: b[0], share: 0 }; });
    var known = 0, unk = 0; res.forEach(function (k) { if (k.d != null) known += Math.max(0, k.d - 30); else unk++; });
    if (unk && ov != null) res.forEach(function (k) { if (k.d == null) k.share = (ov - known) / unk; });
    return res;
  }
  // A fumble recovery implies a forced fumble: show them as one "FFR" (worth both), and "FF" alone only for forced fumbles with no recovery.
  function muMergeFr(out) {
    var fi = -1, ffi = -1;
    out.forEach(function (x, i) { if (/ FR$/.test(x.t)) fi = i; else if (/ FF$/.test(x.t)) ffi = i; });
    if (fi < 0) return out;
    var fr = parseInt(out[fi].t, 10) || 0, ff = ffi >= 0 ? parseInt(out[ffi].t, 10) || 0 : 0, hp = out[fi].p != null && (ffi < 0 || out[ffi].p != null);
    var unit = hp && ff ? out[ffi].p / ff : 0, pairs = Math.min(fr, ff);
    out[fi] = { t: fr + ' FFR', p: hp ? out[fi].p + pairs * unit : null };
    if (ffi >= 0) { var left = ff - pairs; if (left > 0) out[ffi] = { t: left + ' FF', p: hp ? left * unit : null }; else out.splice(ffi, 1); }
    return out;
  }
  function muStatTokens(p, s) {
    if (!s) return [];
    var sc = LG.sc, G = muGroups(p.position, s), pts = G.map(function () { return 0; }), other = {}, awarded = G.map(function () { return false; });
    if (sc) {
      for (var k in sc) {
        var w = sc[k]; if (typeof w !== "number" || !Object.prototype.hasOwnProperty.call(sc, k)) continue;
        if (w !== 0) for (var gj = 0; gj < G.length; gj++) if (G[gj].test(k)) { awarded[gj] = true; break; }   // the league scores this group
        var v = s[k];
        if (typeof v !== "number" && TIER_SUM_KEYS[k]) { var tt = 0, saw = false; for (var sk in s) if (sk.indexOf(k + "_") === 0 && typeof s[sk] === "number") { tt += s[sk]; saw = true; } if (saw) v = tt; }
        if (typeof v !== "number") continue;
        var amt = w * v, gi = -1;
        for (var i = 0; i < G.length; i++) if (G[i].test(k)) { gi = i; break; }
        if (gi >= 0) pts[gi] += amt; else { var ok = k.replace(/_\d.*$/, ""); (other[ok] = other[ok] || { v: 0, p: 0 }); other[ok].p += amt; other[ok].v += (typeof s[k] === "number" ? s[k] : v); }
      }
    }
    var out = [];
    G.forEach(function (g, i) { if (g.t && (!sc || awarded[i])) out.push({ t: g.t, p: sc ? pts[i] : null }); });   // stats the league gives no points for are not shown
    if (p.position === "K") {
      var W = function (k) { return sc && typeof sc[k] === "number" ? sc[k] : 0; };
      var kk = muFgKicks(s);
      if (kk) kk.forEach(function (k) { out.push({ t: k.d != null ? k.d + "yd" : k.b + "yd", p: sc ? W("fgm") + W("fgm_" + k.key) + W("fgm_yds_over_30") * (k.d != null ? Math.max(0, k.d - 30) : k.share) : null }); });
      else {   // the distances can't be pinned down: group the makes by range
        [["0_19", "0-19"], ["20_29", "20-29"], ["30_39", "30-39"], ["40_49", "40-49"], ["50p", "50+"]].forEach(function (b) {
          var m = n0(s["fgm_" + b[0]]); if (m) out.push({ t: m + " " + b[1] + " FG", p: sc ? m * (W("fgm") + W("fgm_" + b[0])) : null });
        });
        var yb = n0(s.fgm_yds_over_30); if (yb && W("fgm_yds_over_30")) out.push({ t: yb + " yards", p: yb * W("fgm_yds_over_30") });
      }
      var miss = n0(s.fgmiss); if (miss) out.push({ t: miss + " miss", p: sc ? miss * W("fgmiss") : null });
    }
    if (p.position === "DEF") out = muMergeFr(out);
    if (p.position === "DEF" && sc) out = out.filter(function (x) { return x.p == null || Math.abs(x.p) >= 0.005; });
    if (sc) for (var ok in other) if (Math.abs(other[ok].p) >= 0.005) out.push({ t: muOtherLabel(ok, other[ok].v), p: other[ok].p });
    return out;
  }
  function muPtsText(x) { var r = Math.round(x * 100) / 100; return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toString(); }
  function statHtml(p, s) {
    var tk = muStatTokens(p, s).map(function (x, i) { x.i = i; return x; }); if (!tk.length) return "";
    tk.sort(function (a, b) { return (b.p || 0) - (a.p || 0) || a.i - b.i; });
    return '<div class="mu-st">' + tk.map(function (x) {
      return '<span class="mu-sg" data-p="' + (x.p == null ? 0 : Math.abs(x.p)) + '"><span class="mu-sgt">' + esc(x.t) + "</span>" + (x.p == null ? "" : '<span class="mu-sgp ' + (x.p > 0.004 ? "pos" : x.p < -0.004 ? "neg" : "zero") + '">' + muPtsText(x.p) + "</span>") + "</span>";
    }).join("") + "</div>";
  }

  // ---- the sheet
  var CSS = '.mu-st{display:flex;flex-wrap:wrap;gap:3px 9px;margin-top:0;font-size:.62rem;line-height:1.25;color:var(--text-dim);font-variant-numeric:tabular-nums}.mu-sg{display:inline-flex;flex-direction:column;align-items:center;white-space:nowrap;flex:none}.mu-sgp{font-size:.92em;font-weight:700}.mu-sgp.pos,.mu-sgp.neg{color:var(--text-dim)}.mu-sgp.zero{opacity:.6}' +
    '[data-gs]{cursor:pointer}#dtf-gs{position:fixed;inset:0;z-index:2147483300;display:flex;align-items:flex-end;background:rgba(0,0,0,.55)}#dtf-gs[hidden]{display:none}' +
    '#dtf-gs .gs-sheet{width:100%;max-width:760px;margin:0 auto;height:90vh;display:flex;flex-direction:column;background:var(--panel,#14161c);color:var(--text,#e8eaf0);border-radius:16px 16px 0 0;border-top:1px solid var(--panel-border,#2a2f3a);box-shadow:0 -10px 40px rgba(0,0,0,.5)}' +
    '#dtf-gs .gs-hd{position:relative;padding:14px 52px 10px;border-bottom:1px solid var(--panel-border,#2a2f3a);text-align:center}#dtf-gs .gs-st{font-size:.56rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--text-dim,#9aa1b0)}#dtf-gs .gs-st.live{color:var(--bad,#e5484d)}' +
    '#dtf-gs .gs-sc{display:grid;grid-template-columns:1fr auto 1fr;align-items:baseline;gap:10px;margin-top:2px}#dtf-gs .gs-sc .a{text-align:left}#dtf-gs .gs-sc .h{text-align:right}#dtf-gs .gs-sc b{font-size:1.9rem;font-weight:800;font-variant-numeric:tabular-nums;line-height:1}#dtf-gs .gs-sc .lo b{color:var(--text-dim,#9aa1b0);font-weight:700}#dtf-gs .gs-sc .w b{text-shadow:0 0 12px color-mix(in srgb,currentColor 45%,transparent)}#dtf-gs .gs-sc em{font-style:normal;font-size:.8rem;font-weight:800;letter-spacing:.04em}' +
    '#dtf-gs .gs-x{position:absolute;top:10px;right:12px;width:34px;height:34px;border-radius:50%;border:1px solid var(--panel-border,#2a2f3a);background:transparent;color:inherit;font-size:1.1rem;cursor:pointer}' +
    '#dtf-gs .gs-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 14px 28px;overscroll-behavior:contain}#dtf-gs .gs-h{position:sticky;top:0;z-index:2;background:var(--panel,#14161c);padding:12px 0 5px;font-size:.62rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--text-dim,#9aa1b0)}' +
    '#dtf-gs .gs-p{display:grid;grid-template-columns:3.3rem minmax(0,1fr) auto;gap:0 8px;padding:7px 0;border-top:1px solid color-mix(in srgb,var(--panel-border,#2a2f3a) 55%,transparent);align-items:start}#dtf-gs .gs-t{font-size:.62rem;font-weight:700;color:var(--text-dim,#9aa1b0);font-variant-numeric:tabular-nums;padding-top:2px}#dtf-gs .gs-tx{font-size:.78rem;line-height:1.25}#dtf-gs .gs-tx b{font-weight:800;margin-right:5px}#dtf-gs .gs-sit{font-size:.6rem;color:var(--text-dim,#9aa1b0);margin-top:2px}#dtf-gs .gs-rs{font-size:.72rem;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;padding-top:1px}#dtf-gs .gs-rs span{color:var(--text-dim,#9aa1b0);font-weight:600}#dtf-gs .gs-rs .up{color:var(--text,#e8eaf0)}' +
    '#dtf-gs .gs-tm,#dtf-gs .gs-r,#dtf-gs .gs-ex{display:grid;grid-template-columns:minmax(0,1fr) 2.4rem minmax(0,1fr);gap:0 6px}#dtf-gs .gs-tm{align-items:center;padding:3px 0 4px;font-size:.74rem;font-weight:800}#dtf-gs .gs-tm .h{text-align:right}#dtf-gs .gs-r{align-items:baseline;padding:4px 0;border-top:1px solid color-mix(in srgb,var(--panel-border,#2a2f3a) 45%,transparent)}#dtf-gs .gs-ex{padding:0 0 6px}#dtf-gs .gs-ex.h .mu-st{justify-content:flex-end}' +
    '#dtf-gs .gs-pos{text-align:center;font-size:.54rem;font-weight:800;color:var(--text-dim,#9aa1b0);letter-spacing:.04em}#dtf-gs .gs-c{display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;font-size:.74rem}#dtf-gs .gs-c.h{flex-direction:row-reverse}#dtf-gs .gs-c .n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}' +
    '#dtf-gs .gs-c .o{flex:none;font-size:.5rem;font-weight:800;letter-spacing:.04em;color:var(--bad,#e5484d);border:1px solid currentColor;border-radius:3px;padding:0 3px;line-height:1.35;align-self:center;margin:0 auto 0 0}#dtf-gs .gs-c.h .o{margin:0 0 0 auto}' +
    '#dtf-gs .gs-c .v{flex:none;font-weight:800;font-variant-numeric:tabular-nums;cursor:pointer}#dtf-gs .gs-c .v.on{text-decoration:underline;text-underline-offset:3px}#dtf-gs .gs-c .v.g{color:var(--good,#3fbf78)}#dtf-gs .gs-c .v.y{color:#f0b429}#dtf-gs .gs-c .v.r{color:var(--bad,#e5484d)}#dtf-gs .gs-none{padding:18px 0;color:var(--text-dim,#9aa1b0);font-size:.78rem;text-align:center}';
  var sh = null, tk = 0, STS = null;
  function sheet() {
    if (sh) return sh;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    sh = document.createElement('div'); sh.id = 'dtf-gs'; sh.hidden = true;
    sh.innerHTML = '<div class="gs-sheet" role="dialog" aria-label="Game summary"><div class="gs-hd"><div class="gs-st"></div><div class="gs-sc"></div><button class="gs-x" aria-label="Close">\u2715</button></div><div class="gs-body"></div></div>';
    document.body.appendChild(sh);
    var close = function () { sh.hidden = true; tk++; document.body.style.removeProperty('overflow'); };
    sh.addEventListener('click', function (e) { if (e.target === sh || e.target.closest('.gs-x')) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sh.hidden) close(); });
    return sh;
  }
  function open(o) {
    var s = sheet(), my = ++tk, body = s.querySelector('.gs-body'); s.hidden = false; document.body.style.overflow = 'hidden';
    var st = s.querySelector('.gs-st'); st.className = 'gs-st'; st.textContent = ''; s.querySelector('.gs-sc').innerHTML = ''; body.innerHTML = '<div class="gs-none">Loading the game\u2026</div>';
    var team = fix(o.team), week = o.week;
    (o.season ? Promise.resolve(String(o.season)) : season()).then(function (yr) {
      return Promise.all([eventOf(team, week, yr), weekStats(week, yr).catch(function () { return null; }), metaP().catch(function () { return {}; }), scoring(o.lid).catch(function () { return null; }), barsP(o.lid)]).then(function (a) {
        if (my !== tk) return; var ev = a[0]; LG.sc = a[3];
        if (!ev) { body.innerHTML = '<div class="gs-none">Couldn\u2019t find this game.</div>'; return; }
        return get(ESPN + 'summary?event=' + ev.id).then(function (d) { if (my === tk) paint(s, ev, d, a[1], a[2] || {}, a[4], o.mine || {}); });
      });
    }).catch(function () { if (my === tk) body.innerHTML = '<div class="gs-none">Couldn\u2019t load this game.</div>'; });
  }
  function paint(s, ev, d, stats, meta, bars, mine) {
    var c = ev.competitions[0], comp = {}; c.competitors.forEach(function (t) { comp[t.homeAway] = { ab: fix(t.team.abbreviation), sc: +t.score || 0, col: tcol(t.team) }; });
    var A = comp.away, H = comp.home, state = ev.status.type.state, fin = state === 'post', aw = fin && A.sc > H.sc, hw = fin && H.sc > A.sc;
    var dt = ev.date ? new Date(ev.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '', stEl = s.querySelector('.gs-st');
    stEl.textContent = (state === 'in' ? '\u25cf ' + ev.status.type.shortDetail : state === 'pre' ? 'Kickoff' : (/final/i.test(ev.status.type.detail || '') ? ev.status.type.detail : 'Final')) + (dt ? ' \u00b7 ' + dt : ''); if (state === 'in') stEl.className = 'gs-st live';
    s.querySelector('.gs-sc').innerHTML = '<span class="a' + (hw ? ' lo' : aw ? ' w' : '') + '" style="color:' + A.col + '"><em>' + esc(A.ab) + '</em> <b>' + A.sc + '</b></span><span style="color:var(--text-dim)">\u2013</span><span class="h' + (aw ? ' lo' : hw ? ' w' : '') + '" style="color:' + H.col + '"><b>' + H.sc + '</b> <em>' + esc(H.ab) + '</em></span>';
    var col = {}; col[A.ab] = A.col; col[H.ab] = H.col;
    // scoring plays, newest first; the running score highlights the side that just scored
    var byId = {}; ((d.drives && d.drives.previous) || []).concat(d.drives && d.drives.current ? [d.drives.current] : []).forEach(function (dr) { (dr.plays || []).forEach(function (p) { byId[p.id] = { p: p, dr: dr }; }); });
    var pa = 0, ph = 0, rows = (d.scoringPlays || []).map(function (sp) {
      var ab = fix(sp.team && sp.team.abbreviation || ''), m = byId[sp.id], sit = [], ty = sp.scoringType && sp.scoringType.abbreviation || '', as = sp.awayScore, hs = sp.homeScore;
      if (m && m.p.start && m.p.start.downDistanceText) sit.push(m.p.start.downDistanceText); if (m && m.dr && m.dr.description) sit.push(String(m.dr.description).replace(/ yards?/, ' yds'));
      var h = '<div class="gs-p"><span class="gs-t">' + esc('Q' + (sp.period && sp.period.number || '') + ' ' + (sp.clock && sp.clock.displayValue || '')) + '</span><span><div class="gs-tx"><b style="color:' + (col[ab] || 'var(--text)') + '">' + esc(ab) + (ty ? ' ' + esc(ty) : '') + '</b>' + esc(sp.text || '') + '</div>' + (sit.length ? '<div class="gs-sit">' + esc(sit.join(' \u00b7 ')) + '</div>' : '') + '</span><span class="gs-rs"><span class="' + (as !== pa ? 'up' : '') + '">' + as + '</span><span> \u2013 </span><span class="' + (hs !== ph ? 'up' : '') + '">' + hs + '</span></span></div>';
      pa = as; ph = hs; return h;
    });
    var html = '<div class="gs-h">Scoring</div>' + (rows.length ? rows.reverse().join('') : '<div class="gs-none">' + (state === 'pre' ? 'Not started yet.' : 'No scoring.') + '</div>');
    // fantasy points by team and position: every player with any, the league's own scoring, coloured by the player card's bars
    STS = stats; var by = {}; by[A.ab] = {}; by[H.ab] = {};
    if (stats && LG.sc) Object.keys(stats).forEach(function (pid) {
      if (pid === '__teams') return; var m = meta[pid] || {}, pos = m.position || (/^[A-Z]{2,4}$/.test(pid) ? 'DEF' : ''), tm = fix((stats.__teams && stats.__teams[pid]) || m.team || (pos === 'DEF' ? pid : ''));
      if (POS.indexOf(pos) < 0 || !by[tm]) return; var pts = 0, sc = LG.sc; for (var k in sc) { var w = sc[k]; if (typeof w !== 'number' || !w) continue; var v = stats[pid][k]; if (typeof v !== 'number' && TIER_SUM_KEYS[k]) { v = 0; for (var x in stats[pid]) if (x.indexOf(k + '_') === 0 && typeof stats[pid][x] === 'number') v += stats[pid][x]; } if (typeof v === 'number') pts += w * v; }
      if (Math.abs(pts) < 0.005) return;
      var nm = pos === 'DEF' ? (m.last_name || pid) + ' D' : (m.first_name ? m.first_name.charAt(0) + '. ' : '') + (m.last_name || m.full_name || pid);
      (by[tm][pos] = by[tm][pos] || []).push({ id: pid, nm: nm, full: m.full_name || ((m.first_name || '') + ' ' + (m.last_name || '')).trim(), pos: pos, tm: tm, pts: pts, out: /^(out|ir|pup)$/i.test(m.injury_status || '') });
    });
    html += '<div class="gs-h">Fantasy points</div><div class="gs-tm"><span style="color:' + A.col + '">' + esc(A.ab) + '</span><span></span><span class="h" style="color:' + H.col + '">' + esc(H.ab) + '</span></div>';
    var cell = function (p, side) {
      if (!p) return '<div class="gs-c ' + side + '"></div>';
      var b = bars && bars[p.pos], k = p.pos === 'K' || p.pos === 'DEF' ? 0.55 : 1, g = b ? b.g : 12 * k, y = b ? b.y : 6 * k, cl = p.pts >= g ? 'g' : p.pts >= y ? 'y' : 'r';
      return '<div class="gs-c ' + side + '"><span class="n"' + (p.pos !== 'DEF' ? ' data-news="' + esc(p.id) + '" data-n="' + esc(p.full) + '" data-pos="' + p.pos + '" data-team="' + esc(p.tm) + '"' : '') + ' style="color:' + PC[p.pos] + (mine[p.id] ? ';font-weight:800' : '') + '">' + esc(p.nm) + '</span>' + (p.out ? '<span class="o">OUT</span>' : '') + '<span class="v ' + cl + '" data-id="' + esc(p.id) + '" data-pos="' + p.pos + '" role="button" tabindex="0">' + p.pts.toFixed(2) + '</span></div>';
    };
    var any = false;
    POS.forEach(function (pos) {
      var la = (by[A.ab][pos] || []).sort(function (x, y) { return y.pts - x.pts; }), lh = (by[H.ab][pos] || []).sort(function (x, y) { return y.pts - x.pts; }), n = Math.max(la.length, lh.length);
      for (var i = 0; i < n; i++) { any = true; html += '<div class="gs-r">' + cell(la[i], 'a') + '<span class="gs-pos">' + (i === 0 ? pos : '') + '</span>' + cell(lh[i], 'h') + '</div>'; }
    });
    if (!any) html += '<div class="gs-none">No fantasy points on record for this game yet.</div>';
    var body = s.querySelector('.gs-body'); body.innerHTML = html; body.scrollTop = 0;
  }
  // tap a player's points: his row opens to his stat line
  document.addEventListener('click', function (e) {
    var v = e.target.closest && e.target.closest('#dtf-gs .gs-c .v[data-id]'); if (!v) return;
    var cell = v.parentNode, row = cell.parentNode, nx = row.nextElementSibling;
    if (nx && nx.classList.contains('gs-ex') && nx._for === v) { nx.remove(); v.classList.remove('on'); return; }
    if (nx && nx.classList.contains('gs-ex')) { nx._for.classList.remove('on'); nx.remove(); }
    var st = STS && STS[v.getAttribute('data-id')]; if (!st) return;
    var right = cell.classList.contains('h'), ex = document.createElement('div'); ex.className = 'gs-ex' + (right ? ' h' : ''); ex._for = v; v.classList.add('on');
    ex.innerHTML = '<span></span><span></span><span></span>'; ex.children[right ? 2 : 0].innerHTML = statHtml({ position: v.getAttribute('data-pos') }, st) || '<div class="mu-st">No stats</div>'; row.after(ex);
  }, true);
  // anything marked data-gs opens a game
  document.addEventListener('click', function (e) {
    if (e.__gs) return; var n = e.target.closest && e.target.closest('[data-gs]'); if (!n || n.closest('#dtf-gs')) return; e.__gs = 1;
    var team = n.getAttribute('data-gs'), week = n.getAttribute('data-gw'); if (!team || !week) return;
    e.stopPropagation(); e.preventDefault();
    var m = null; try { var fn = window.DTFGameMine || window.DTFGame.mine; m = fn ? fn(n) : null; } catch (x) { }
    open({ team: team, week: week, season: n.getAttribute('data-gy') || null, lid: n.getAttribute('data-gl') || null, mine: m || {} });
  }, true);
  window.DTFGame = { open: open, result: result, mine: null, board: board };
})();
