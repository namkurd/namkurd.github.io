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
    ['FD', 'First downs (rushing + receiving)', ['rush_fd', 'rec_fd'], ['rush_fd', 'rec_fd', 'bonus_fd_rb', 'bonus_fd_wr', 'bonus_fd_te'], SK],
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
  function cell(c, s) { if (typeof c[2] === 'function') return c[2](s); var t = 0; c[2].forEach(function (k) { t += typeof s[k] === 'number' ? s[k] : 0; }); return t; }
  function columns(pos, sc) {
    var P = pos === 'FB' ? 'RB' : pos;
    return COLS.filter(function (c) { return c[4].indexOf(P) >= 0 && c[3].some(function (k) { return typeof sc[k] === 'number' && sc[k] !== 0; }); });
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
    var h = '<div class="gl"><table><thead><tr><th class="s1">WK</th><th class="s2">OPP</th><th>FPTS</th>' + (showSnp ? '<th>SNP%</th>' : '') + cols.map(function (c) { return '<th title="' + esc(c[1]) + '">' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>';
    wk.forEach(function (w, i) {
      var e = lines[i], bye = byeWk === w && !e, opp = e && e.opponent ? (e.is_away_team ? '@' : '') + e.opponent : bye ? 'BYE' : '\u2013';
      h += '<tr><td class="s1">' + w + '</td><td class="s2' + (bye ? ' bye' : '') + '">' + esc(opp) + '</td>';
      if (bye) { h += '<td class="n" colspan="' + (1 + (showSnp ? 1 : 0) + cols.length) + '"></td></tr>'; return; }
      h += '<td class="n' + shade(fp, i, 1) + '">' + (fp[i] == null ? '-' : fmt(fp[i])) + '</td>' + (showSnp ? '<td class="n' + shade(snp, i, 1) + '">' + (snp[i] == null ? '-' : snp[i]) + '</td>' : '');
      cols.forEach(function (c, j) { h += '<td class="n' + (e ? shade(cv[j], i, colSign(c, sc)) : '') + '">' + (e ? fmt(cv[j][i]) : '-') + '</td>'; });
      h += '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  function render(p) {
    var id = String(p.id);
    return leagueId(p.lid).then(function (lid) {
      return league(lid).then(function (lg) {
        var sc = lg.scoring_settings || {}, season = String(lg.season || new Date().getFullYear());
        var wkP = once('wk' + season + id, function () { return get(S + '/player/' + encodeURIComponent(id) + '?season_type=regular&season=' + season + '&grouping=week'); });
        var byeP = once('byes', function () { return get('/data/cache/pl_byes.json').catch(function () { return {}; }); }, 24 * 3600 * 1000);
        return Promise.all([wkP, byeP, seasonAll(season).catch(function () { return null; })]).then(function (a) {
          var weeks = {}, last = 0; Object.keys(a[0] || {}).forEach(function (k) { var w = Number(k); if (w >= 1 && a[0][k] && a[0][k].stats) { weeks[w] = a[0][k]; last = Math.max(last, w); } });
          var all = a[2], pos = p.pos || ((all || []).filter(function (x) { return x.id === id; })[0] || {}).pos || '';
          var team = p.team || '', bye = ((a[1] || {})[season] || {})[team];
          var rk = all && pos ? ranks(all, sc, id, pos) : null;
          var chips = '';
          if (rk) {
            var gp = Number(rk.gp) || Object.keys(weeks).length;
            chips = '<div class="rk"><div><b>#' + rk.pos + '</b><span>' + esc(pos) + ' rank</span></div><div><b>#' + rk.ov + '</b><span>Overall</span></div><div><b>' + fmt(rk.pts) + '</b><span>Season pts</span></div><div><b>' + (gp ? fmt(rk.pts / gp) : '-') + '</b><span>Per game</span></div></div>' +
              '<div class="rn">Ranks among all ' + rk.tot + ' players with a stat line this season, scored with this league&rsquo;s settings (' + rk.ptot + ' ' + esc(pos) + 's).</div>';
          } else if (!Object.keys(weeks).length) chips = '';
          if (!Object.keys(weeks).length && !rk) return '<div class="em">No stats for this player this season yet.</div>';
          return chips + '<div class="gh">' + esc(season) + ' game log</div>' + table(weeks, bye, last, pos, team, sc, season);
        });
      });
    });
  }
  var CSS = '.gl{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -14px;padding:0 14px;overscroll-behavior-x:contain}.gl table{border-collapse:separate;border-spacing:2px;font-size:.78rem;font-variant-numeric:tabular-nums;min-width:100%}' +
    '.gl th{font-size:.64rem;font-weight:800;letter-spacing:.05em;color:var(--text-dim,var(--dtf-dim,#9aa1b0));text-align:center;padding:4px 6px;white-space:nowrap;position:sticky;top:0;background:var(--panel,var(--dtf-panel,#171a21))}' +
    '.gl td{padding:5px 6px;text-align:center;border-radius:5px;background:rgba(255,255,255,.06);white-space:nowrap}.gl td.s1,.gl td.s2{background:none;font-weight:800}.gl td.s2{color:var(--accent,var(--dtf-accent,#ff8a3d))}.gl td.s2.bye{color:var(--text-dim,var(--dtf-dim,#9aa1b0))}' +
    '.gl th.s1,.gl td.s1{position:sticky;left:0;z-index:2;background:var(--panel,var(--dtf-panel,#171a21));text-align:center}.gl th.s2,.gl td.s2{position:sticky;left:30px;z-index:2;background:var(--panel,var(--dtf-panel,#171a21))}' +
    '.gl td.g{background:rgba(94,200,120,.30)}.gl td.y{background:rgba(236,196,74,.28)}.gl td.r{background:rgba(232,92,92,.30)}.gl tr td.n[colspan]{background:rgba(255,255,255,.05)}' +
    '.gh{margin:14px 0 6px;font-size:.72rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--text-dim,var(--dtf-dim,#9aa1b0))}' +
    '.rk{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px}.rk div{border:1px solid var(--panel-border,var(--dtf-border,#262b36));border-radius:12px;padding:8px 6px;text-align:center;background:rgba(255,255,255,.04)}.rk b{display:block;font-size:1.15rem;font-weight:800}.rk span{font-size:.62rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--text-dim,var(--dtf-dim,#9aa1b0))}' +
    '.rn{margin-top:6px;font-size:.68rem;color:var(--text-dim,var(--dtf-dim,#9aa1b0))}';
  window.DTFLog = { render: render, css: CSS };
})();
