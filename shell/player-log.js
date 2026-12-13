/* Sleeper-style game log + season-to-date ranks for a player, scored with a league's own scoring settings.
 * DTFLog.render({ id, pos, team, lid }) -> Promise<html string>   (used by the player sheet in player-news.js)
 * Data (all Sleeper, nothing stored by us):
 *   - /league/{lid}                         the league's scoring_settings + season
 *   - /stats/nfl/player/{id}?grouping=week  that player's weekly stat lines (about 10 KB, fetched when a name is tapped)
 *   - /stats/nfl/{season}?position[]=...    every player's season totals (about 300 KB gzipped, fetched once, cached 10 min), for the ranks
 * Points are always the stat line run through the league's scoring_settings (never Sleeper's generic PPR number). */
(function () {
  if (window.DTFLog) return;
  var G = 'https://api.sleeper.app/v1', S = 'https://api.sleeper.app/stats/nfl', TTL = 10 * 60 * 1000, memo = {};
  function once(key, fn, ttl) { var m = memo[key]; if (m && Date.now() - m.t < (ttl || TTL)) return m.p; var p = fn(); memo[key] = { t: Date.now(), p: p }; p.catch(function () { delete memo[key]; }); return p; }
  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  // which league: the one the caller names, else the saved secondary league picked in the Hub, else the DTF Club league
  function leagueId(lid) {
    if (lid) return Promise.resolve(String(lid));
    var s = ls('dtf.league'); if (s) return Promise.resolve(String(s));
    return once('dtfid', function () { return get('/SleeperLiveRumbles/rumbles_history.json').then(function (h) { return String(h.league_id); }); }, 24 * 3600 * 1000);
  }
  function league(lid) { return once('lg' + lid, function () { return get(G + '/league/' + lid); }); }

  // ---- scoring: a stat line through the league's scoring_settings (the same rule Rumble Central uses for its matchup cards)
  var TIER = { fgmiss: true };
  function val(s, k) {
    var v = s[k]; if (typeof v === 'number') return v;
    if (TIER[k]) { var t = 0, saw = false; for (var x in s) if (x.indexOf(k + '_') === 0 && typeof s[x] === 'number') { t += s[x]; saw = true; } if (saw) return t; }
    return 0;
  }
  function score(s, sc) { var t = 0; for (var k in sc) { var w = sc[k]; if (typeof w !== 'number' || !w) continue; var v = val(s, k); if (v) t += w * v; } return t; }

  // ---- the columns: only stats this league pays for (a column shows when any of its scoring keys is non-zero)
  // [label, tip, stat keys summed for the cell, scoring keys that make it "tracked", positions]
  var ALL = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'], SK = ['RB', 'WR', 'TE'], BON = function (s) { var t = 0; for (var k in s) if (/^bonus_/.test(k) && !/^bonus_fd_/.test(k) && typeof s[k] === 'number') t += s[k]; return t; };
  var COLS = [
    // quarterbacks (passing, rushing, turnovers: no first-down or return columns)
    ['ATT', 'Pass attempts', ['pass_att'], ['pass_att'], ['QB']], ['CMP', 'Completions', ['pass_cmp'], ['pass_cmp'], ['QB']], ['INC', 'Incompletions', ['pass_inc'], ['pass_inc'], ['QB']],
    ['PYD', 'Passing yards', ['pass_yd'], ['pass_yd'], ['QB']], ['PTD', 'Passing TDs', ['pass_td'], ['pass_td', 'pass_td_40p', 'pass_td_50p'], ['QB']], ['INT', 'Interceptions thrown', ['pass_int'], ['pass_int'], ['QB']],
    ['SCK', 'Times sacked', ['pass_sack'], ['pass_sack'], ['QB']], ['PFD', 'Passing first downs', ['pass_fd'], ['pass_fd'], ['QB']], ['P2', 'Passing 2-pt', ['pass_2pt'], ['pass_2pt'], ['QB']],
    // runners and receivers
    ['CAR', 'Carries', ['rush_att'], ['rush_att'], SK.concat('QB')], ['RYD', 'Rushing yards', ['rush_yd'], ['rush_yd'], SK.concat('QB')], ['RTD', 'Rushing TDs', ['rush_td'], ['rush_td', 'rush_td_40p'], SK.concat('QB')],
    ['TAR', 'Targets', ['rec_tgt'], ['rec_tgt'], SK], ['REC', 'Receptions', ['rec'], ['rec', 'rec_0_4', 'rec_5_9', 'rec_10_19', 'rec_20_29', 'rec_30_39', 'rec_40p'], SK],
    ['YD', 'Receiving yards', ['rec_yd'], ['rec_yd'], SK], ['TD', 'Receiving TDs', ['rec_td'], ['rec_td', 'rec_td_40p', 'rec_td_50p'], SK],
    ['1st D', 'First downs (rushing + receiving)', ['rush_fd', 'rec_fd'], ['rush_fd', 'rec_fd', 'bonus_fd_rb', 'bonus_fd_wr', 'bonus_fd_te'], SK],
    ['KR', 'Kick return yards', ['kr_yd'], ['kr_yd', 'kr_td'], SK], ['PR', 'Punt return yards', ['pr_yd'], ['pr_yd', 'pr_td'], SK], ['STTD', 'Special teams TDs', ['st_td', 'kr_td', 'pr_td'], ['st_td', 'kr_td', 'pr_td'], SK],
    ['2PT', 'Two-point conversions', ['rush_2pt', 'rec_2pt'], ['rush_2pt', 'rec_2pt'], SK.concat('QB')],
    ['FUM', 'Fumbles', ['fum'], ['fum'], SK.concat('QB')], ['FL', 'Fumbles lost', ['fum_lost'], ['fum_lost'], SK.concat('QB')], ['FR', 'Fumble recoveries', ['fum_rec'], ['fum_rec', 'fum_rec_td'], SK],
    ['BON', 'Yardage / TD bonuses earned', BON, ['bonus_rec_yd_100', 'bonus_rush_yd_100', 'bonus_pass_yd_300', 'bonus_pass_yd_400', 'bonus_rec_yd_200', 'bonus_rush_yd_200', 'bonus_rush_td_qb'], SK.concat('QB')],
    // kickers
    ['FGM', 'Field goals made', ['fgm'], ['fgm', 'fgm_0_19', 'fgm_20_29', 'fgm_30_39', 'fgm_40_49', 'fgm_50p'], ['K']], ['FG>30', 'Made-FG yards beyond 30', ['fgm_yds_over_30'], ['fgm_yds_over_30'], ['K']],
    ['FGX', 'Missed field goals', ['fgmiss'], ['fgmiss'], ['K']], ['XP', 'Extra points made', ['xpm'], ['xpm'], ['K']], ['XPX', 'Missed extra points', ['xpmiss'], ['xpmiss'], ['K']],
    // team defenses
    ['SCK', 'Sacks', ['sack'], ['sack'], ['DEF']], ['INT', 'Interceptions', ['int'], ['int', 'int_td'], ['DEF']], ['IRY', 'Interception return yards', ['int_ret_yd'], ['int_ret_yd'], ['DEF']],
    ['FR', 'Fumble recoveries', ['fum_rec'], ['fum_rec'], ['DEF']], ['FF', 'Forced fumbles', ['ff'], ['ff'], ['DEF']], ['FRY', 'Fumble return yards', ['fum_ret_yd'], ['fum_ret_yd'], ['DEF']],
    ['TD', 'Defensive TDs', ['def_td'], ['def_td'], ['DEF']], ['SAF', 'Safeties', ['safe'], ['safe'], ['DEF']], ['BLK', 'Blocked kicks', ['blk_kick'], ['blk_kick', 'blk_kick_ret_yd'], ['DEF']],
    ['TFL', 'Tackles for loss', ['tkl_loss'], ['tkl_loss'], ['DEF']], ['3&O', 'Three-and-outs', ['def_3_and_out'], ['def_3_and_out'], ['DEF']], ['4&S', 'Fourth-down stops', ['def_4_and_stop'], ['def_4_and_stop'], ['DEF']],
    ['PA', 'Points allowed', ['pts_allow'], ['pts_allow', 'pts_allow_0', 'pts_allow_1_6', 'pts_allow_7_13', 'pts_allow_14_20', 'pts_allow_21_27', 'pts_allow_28_34', 'pts_allow_35p'], ['DEF']],
    ['YA', 'Yards allowed', ['yds_allow'], ['yds_allow', 'yds_allow_0_100', 'yds_allow_100_199', 'yds_allow_200_299', 'yds_allow_300_349', 'yds_allow_350_399', 'yds_allow_400_449', 'yds_allow_450_499', 'yds_allow_500_549', 'yds_allow_550p'], ['DEF']],
    ['2PT', 'Two-point returns', ['def_2pt'], ['def_2pt'], ['DEF']], ['STTD', 'Special teams TDs', ['def_st_td', 'st_td'], ['def_st_td', 'st_td'], ['DEF']], ['STFR', 'Special teams fumble recoveries', ['def_st_fum_rec', 'st_fum_rec'], ['def_st_fum_rec', 'st_fum_rec'], ['DEF']], ['STFF', 'Special teams forced fumbles', ['def_st_ff', 'st_ff'], ['def_st_ff', 'st_ff'], ['DEF']]
  ];
  // the grouped header over the columns, like Sleeper's FANTASY / RECEIVING bands
  function groupOf(c, pos) {
    var l = c[0];
    if (pos === 'DEF') return ['PA', 'YA'].indexOf(l) >= 0 ? 'ALLOWED' : ['STTD', 'STFR', 'STFF', '2PT'].indexOf(l) >= 0 ? 'SPECIAL TEAMS' : 'DEFENSE';
    if (pos === 'K') return 'KICKING';
    if (['ATT', 'CMP', 'INC', 'PYD', 'PTD', 'INT', 'SCK', 'PFD', 'P2'].indexOf(l) >= 0) return 'PASSING';
    if (['CAR', 'RYD', 'RTD'].indexOf(l) >= 0) return 'RUSHING';
    if (['TAR', 'REC', 'YD', 'TD'].indexOf(l) >= 0) return 'RECEIVING';
    if (l === '1st D') return 'FIRST DOWNS';
    if (['KR', 'PR', 'STTD'].indexOf(l) >= 0) return 'RETURNS';
    return 'OTHER';
  }
  function cell(c, s) { if (typeof c[2] === 'function') return c[2](s); var t = 0; c[2].forEach(function (k) { t += typeof s[k] === 'number' ? s[k] : 0; }); return t; }
  function columns(pos, sc) {
    var P = pos === 'FB' ? 'RB' : pos;
    // groups run in the order that matters for the position: receivers read receiving then rushing, backs rushing then receiving, QBs passing then rushing
    var ORD = { QB: ['PASSING', 'RUSHING'], RB: ['RUSHING', 'RECEIVING'], WR: ['RECEIVING', 'RUSHING'], TE: ['RECEIVING', 'RUSHING'] }[P] || [], rest = ['FIRST DOWNS', 'RETURNS', 'OTHER'];
    function rank(c) { var g = groupOf(c, P), i = ORD.indexOf(g); return i >= 0 ? i : ORD.length + Math.max(0, rest.indexOf(g)); }
    return COLS.map(function (c, i) { return { c: c, i: i }; }).filter(function (x) { var c = x.c; return c[4].indexOf(P) >= 0 && c[3].some(function (k) { return typeof sc[k] === 'number' && sc[k] !== 0; }); })
      .sort(function (a, b) { return rank(a.c) - rank(b.c) || a.i - b.i; }).map(function (x) { return x.c; });
  }
  function colSign(c, sc) { var t = 0; c[3].forEach(function (k) { if (typeof sc[k] === 'number') t += sc[k]; }); return t < 0 ? -1 : 1; }
  function fmt(v) { if (v == null) return '-'; var r = Math.round(v * 100) / 100; return String(r % 1 ? r.toFixed(Math.abs(r * 10 - Math.round(r * 10)) < 1e-9 ? 1 : 2) : r); }

  // ---- ranks, from every player's season totals under this league's scoring
  function seasonAll(season) {
    return once('all' + season, function () {
      return get(S + '/' + season + '?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K&position[]=DEF').then(function (a) {
        return (a || []).map(function (x) { var p = x.player || {}; return { id: String(x.player_id), pos: p.position, s: x.stats || {} }; }).filter(function (x) { return x.pos && (x.s.gp || x.s.gms_active); });
      });
    });
  }
  function ranks(all, sc, id, pos) {
    var rows = all.map(function (x) { return { id: x.id, pos: x.pos, pts: score(x.s, sc) }; }).sort(function (a, b) { return b.pts - a.pts; });
    var me = null, pr = 0, ov = 0, tot = 0, ptot = 0;
    rows.forEach(function (r) { ov++; if (r.pos === pos) pr++; if (r.id === String(id)) me = { pts: r.pts, ov: ov, pr: pr }; });
    rows.forEach(function (r) { tot++; if (r.pos === pos) ptot++; });
    return me ? { pts: me.pts, pos: me.pr, ov: me.ov, ptot: ptot, tot: tot, gp: (all.filter(function (x) { return x.id === String(id); })[0] || { s: {} }).s.gp } : null;
  }

  // ---- table
  function shade(vals, i, sign) {   // thirds of this player's own season: best green, middle yellow, worst red
    var v = vals[i]; if (v == null) return '';
    var xs = vals.filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); if (xs.length < 2 || xs[0] === xs[xs.length - 1]) return '';
    var lo = xs[Math.floor((xs.length - 1) / 3)], hi = xs[Math.ceil((xs.length - 1) * 2 / 3)]; if (lo === hi) return '';   // mostly-equal column (e.g. zeros): no shading
    var good = sign > 0 ? v >= hi : v <= lo, bad = sign > 0 ? v <= lo : v >= hi;
    return good ? ' g' : bad ? ' r' : ' y';
  }
  function table(weeks, byeWk, last, pos, team, sc, season) {
    var cols = columns(pos, sc), rows = [];
    var nw = last > 0 ? 18 : 18;
    var wk = []; for (var w = 1; w <= nw; w++) wk.push(w);
    var lines = wk.map(function (w) { return weeks[w] || null; });
    var fp = lines.map(function (e) { return e ? score(e.stats || {}, sc) : null; });
    var snp = lines.map(function (e) { var s = e && e.stats || {}; return e && s.off_snp && s.tm_off_snp ? Math.round(100 * s.off_snp / s.tm_off_snp) : null; });
    var cv = cols.map(function (c) { return lines.map(function (e) { return e ? cell(c, e.stats || {}) : null; }); });
    var showSnp = pos !== 'K' && pos !== 'DEF' && snp.some(function (x) { return x != null; });
    var groups = [], base = 1 + (showSnp ? 1 : 0);
    cols.forEach(function (c) { var g = groupOf(c, pos === 'FB' ? 'RB' : pos), L = groups[groups.length - 1]; if (L && L.g === g) L.n++; else groups.push({ g: g, n: 1 }); });
    var h = '<div class="gl"><table><thead><tr class="gg"><th class="s1"></th><th class="s2"></th><th colspan="' + (1 + (showSnp ? 1 : 0)) + '">FANTASY</th>' + groups.map(function (g) { return '<th colspan="' + g.n + '">' + esc(g.g) + '</th>'; }).join('') + '</tr>' +
      '<tr><th class="s1">WK</th><th class="s2">OPP</th><th>FPTS</th>' + (showSnp ? '<th>SNP%</th>' : '') + cols.map(function (c) { return '<th title="' + esc(c[1]) + '">' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>';
    wk.forEach(function (w, i) {
      var e = lines[i], bye = byeWk === w && !e, opp = e && e.opponent ? (e.is_away_team ? '@' : '') + e.opponent : bye ? 'BYE' : '\u2013';
      var oc = e ? shade(fp, i, 1).trim() : '';
      h += '<tr><td class="s1">' + w + '</td><td class="s2' + (bye ? ' bye' : '') + (oc ? ' o' + oc : '') + '">' + esc(opp) + '</td>';
      if (bye) { h += '<td class="n d" colspan="' + (1 + (showSnp ? 1 : 0) + cols.length) + '"></td></tr>'; return; }
      h += '<td class="n ' + (e ? 'f' : 'd') + '">' + (fp[i] == null ? '-' : fmt(fp[i])) + '</td>' + (showSnp ? '<td class="n' + (e ? shade(snp, i, 1) : ' d') + '">' + (snp[i] == null ? '-' : snp[i]) + '</td>' : '');
      cols.forEach(function (c, j) { h += '<td class="n' + (e ? shade(cv[j], i, colSign(c, sc)) : ' d') + '">' + (e ? fmt(cv[j][i]) : '-') + '</td>'; });
      h += '</tr>';
    });
    // season subtotal under the last week
    var played = lines.filter(Boolean).length;
    if (played) {
      var tsum = function (arr) { var t = 0; arr.forEach(function (x) { if (x != null) t += x; }); return t; }, so = 0, st = 0;
      lines.forEach(function (e) { var q = e && e.stats || {}; if (q.off_snp && q.tm_off_snp) { so += q.off_snp; st += q.tm_off_snp; } });
      h += '<tr class="tot"><td class="s1">TOT</td><td class="s2"></td><td class="n">' + fmt(tsum(fp)) + '</td>' + (showSnp ? '<td class="n">' + (st ? Math.round(100 * so / st) : '-') + '</td>' : '') + cols.map(function (c, j) { return '<td class="n">' + fmt(tsum(cv[j])) + '</td>'; }).join('') + '</tr>';
    }
    return h + '</tbody></table></div>';
  }

  function info(id) {
    return once('in' + id, function () {
      return fetch('https://api.sleeper.app/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query { get_player(sport:"nfl",player_id:' + JSON.stringify(String(id)) + '){first_name last_name position team age height weight years_exp number birth_date} }' }) })
        .then(function (r) { return r.json(); }).then(function (j) { return (j && j.data && j.data.get_player) || {}; });
    }, 24 * 3600 * 1000);
  }
  function weeksOf(id, season) {
    return once('wk' + season + id, function () { return get(S + '/player/' + encodeURIComponent(id) + '?season_type=regular&season=' + season + '&grouping=week'); }).then(function (raw) {
      var weeks = {}, last = 0; Object.keys(raw || {}).forEach(function (k) { var w = Number(k); if (w >= 1 && raw[k] && raw[k].stats) { weeks[w] = raw[k]; last = Math.max(last, w); } });
      return { weeks: weeks, last: last };
    });
  }
  function byes() { return once('byes', function () { return get('/data/cache/pl_byes.json').catch(function () { return {}; }); }, 24 * 3600 * 1000); }
  // -> { ranks: html, log: html, ctx } ; ctx is handed back to prior() for the collapsed earlier seasons
  function render(p) {
    var id = String(p.id);
    return leagueId(p.lid).then(function (lid) {
      return league(lid).then(function (lg) {
        var sc = lg.scoring_settings || {}, season = String(lg.season || new Date().getFullYear());
        return Promise.all([weeksOf(id, season), byes(), seasonAll(season).catch(function () { return null; })]).then(function (a) {
          var W = a[0], all = a[2], pos = p.pos || ((all || []).filter(function (x) { return x.id === id; })[0] || {}).pos || '', team = p.team || '';
          var rk = all && pos ? ranks(all, sc, id, pos) : null, ctx = { id: id, sc: sc, pos: pos, team: team, season: season };
          var chips = '';
          if (rk) {
            var gp = Number(rk.gp) || Object.keys(W.weeks).length;
            chips = '<div class="rk" title="Ranked among all ' + rk.tot + ' players with a stat line this season, scored with this league&rsquo;s settings (' + rk.ptot + ' at ' + esc(pos) + ')"><div><b>#' + rk.pos + '</b>' + esc(pos) + '</div><div><b>#' + rk.ov + '</b>OVR</div><div><b>' + fmt(rk.pts) + '</b>PTS</div><div><b>' + (gp ? fmt(rk.pts / gp) : '-') + '</b>PPG</div></div>';
          }
          var log = Object.keys(W.weeks).length || rk ? '<div class="gh">' + esc(season) + '</div>' + table(W.weeks, ((a[1] || {})[season] || {})[team], W.last, pos, team, sc, season) : '<div class="em">No stats for this player this season yet.</div>';
          return { ranks: chips, log: log, ctx: ctx };
        });
      });
    });
  }
  // an earlier season's table, scored with the same (current) league settings
  function prior(ctx, season) {
    return Promise.all([weeksOf(ctx.id, season), byes()]).then(function (a) {
      if (!a[0].last) return '<div class="em">No games this season.</div>';
      return table(a[0].weeks, ((a[1] || {})[season] || {})[ctx.team], a[0].last, ctx.pos, ctx.team, ctx.sc, season);
    });
  }
  function seasons(ctx) { var out = [], y = Number(ctx.season) - 1; for (; y >= 2021; y--) out.push(String(y)); return out; }
  var CSS = '.gl{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -12px;padding:0 12px 2px;overscroll-behavior-x:contain}.gl table{border-collapse:separate;border-spacing:2px;font-size:.7rem;font-weight:700;font-variant-numeric:tabular-nums;min-width:100%}' +
    '.gl th{font-size:.58rem;font-weight:800;letter-spacing:.03em;color:#e8eaf6;text-align:center;padding:2px 3px;white-space:nowrap;background:#11152b}.gl tr.gg th{font-size:.58rem;color:#9aa1bd;padding-top:2px}' +
    '.gl td{padding:0 4px;min-width:30px;height:19px;line-height:19px;text-align:center;border-radius:4px;background:#2b3046;color:#9aa1bd;white-space:nowrap}.gl td.n{color:#1a1d2e}.gl td.n.f{background:#cfd2da}' +
    '.gl td.s1,.gl td.s2{background:#11152b;color:#e8eaf6;min-width:0}.gl td.s2{font-weight:800;color:#ffa24a}.gl td.s2.og{color:#8be08e}.gl td.s2.oy{color:#ffa24a}.gl td.s2.or{color:#ff8a6b}.gl td.s2.bye{color:#e8eaf6}' +
    '.gl th.s1,.gl td.s1{position:sticky;left:0;z-index:2;min-width:22px}.gl th.s2,.gl td.s2{position:sticky;left:26px;z-index:2;min-width:38px}' +
    '.gl td.g{background:#c9e5b5}.gl td.y{background:#f6e29b}.gl td.r{background:#eba9a9}.gl tr td.n[colspan]{background:#2b3046}.gl td.n:not(.g):not(.y):not(.r):not(.f):not(.d){background:#cfd2da}.gl td.n.d{background:#2b3046;color:#9aa1bd}' +
    '.gl tr.tot td.n,.gl tr.tot td.n:not(.g):not(.y):not(.r):not(.f):not(.d){background:#e8eaf6;color:#11152b;font-weight:800}.gl tr.tot td.s1{font-size:.58rem;font-weight:800;color:#9aa1bd}.gh{margin:8px 0 2px;font-size:.8rem;font-weight:800;color:#e8eaf6;letter-spacing:.04em}' +
    '.rk{display:flex;gap:6px;margin:6px 0 0}.rk div{flex:1;border:1px solid #2b3046;border-radius:8px;padding:3px 4px;text-align:center;background:#171c36;font-size:.56rem;font-weight:800;letter-spacing:.05em;color:#9aa1bd;white-space:nowrap}.rk b{display:block;font-size:.85rem;color:#fff;letter-spacing:0;line-height:1.15}' +
    '.pv{margin-top:8px}.pv details{border-top:1px solid #262b46}.pv summary{cursor:pointer;list-style:none;padding:8px 2px;font-size:.8rem;font-weight:800;color:#e8eaf6;letter-spacing:.04em;display:flex;justify-content:space-between}.pv summary::-webkit-details-marker{display:none}.pv summary:after{content:"VIEW";font-size:.62rem;color:#5f9bff}.pv details[open] summary:after{content:"HIDE"}';
  window.DTFLog = { render: render, prior: prior, seasons: seasons, info: info, css: CSS };
})();
