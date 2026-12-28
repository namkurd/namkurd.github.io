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
  var SK = ['RB', 'WR', 'TE'], BON = function (s) { var t = 0; for (var k in s) if (/^bonus_/.test(k) && !/^bonus_fd_/.test(k) && typeof s[k] === 'number') t += s[k]; return t; };
  var COLS = [
    // quarterbacks (passing, rushing, turnovers: no first-down or return columns)
    ['ATT', 'Pass attempts', ['pass_att'], ['pass_att'], ['QB']], ['CMP', 'Completions', ['pass_cmp'], ['pass_cmp'], ['QB']], ['INC', 'Incompletions', ['pass_inc'], ['pass_inc'], ['QB']],
    ['PYD', 'Passing yards', ['pass_yd'], ['pass_yd'], ['QB']], ['PTD', 'Passing TDs', ['pass_td'], ['pass_td', 'pass_td_40p', 'pass_td_50p'], ['QB']], ['INT', 'Interceptions thrown', ['pass_int'], ['pass_int'], ['QB']],
    ['SCK', 'Times sacked', ['pass_sack'], ['pass_sack'], ['QB']],
    // runners and receivers
    ['CAR', 'Carries', ['rush_att'], ['*'], SK.concat('QB')], ['RYD', 'Rushing yards', ['rush_yd'], ['rush_yd'], SK.concat('QB')], ['RTD', 'Rushing TDs', ['rush_td'], ['rush_td', 'rush_td_40p'], SK.concat('QB')],
    ['TAR', 'Targets', ['rec_tgt'], ['*'], SK], ['REC', 'Receptions', ['rec'], ['rec', 'rec_0_4', 'rec_5_9', 'rec_10_19', 'rec_20_29', 'rec_30_39', 'rec_40p'], SK],
    ['YD', 'Receiving yards', ['rec_yd'], ['rec_yd'], SK], ['TD', 'Receiving TDs', ['rec_td'], ['rec_td', 'rec_td_40p', 'rec_td_50p'], SK],
    ['1st D', 'First downs (passing + rushing + receiving)', ['pass_fd', 'rush_fd', 'rec_fd'], ['pass_fd', 'rush_fd', 'rec_fd', 'bonus_fd_qb', 'bonus_fd_rb', 'bonus_fd_wr', 'bonus_fd_te'], SK.concat('QB')],
    ['KR', 'Kick return yards', ['kr_yd'], ['kr_yd', 'kr_td'], SK], ['PR', 'Punt return yards', ['pr_yd'], ['pr_yd', 'pr_td'], SK], ['STTD', 'Special teams TDs', ['st_td', 'kr_td', 'pr_td'], ['st_td', 'kr_td', 'pr_td'], SK],
    ['2PT', 'Two-point conversions', ['pass_2pt', 'rush_2pt', 'rec_2pt'], ['pass_2pt', 'rush_2pt', 'rec_2pt'], SK.concat('QB')],
    ['FUM', 'Fumbles', ['fum'], ['fum'], SK.concat('QB')], ['FL', 'Fumbles lost', ['fum_lost'], ['fum_lost'], SK.concat('QB')], ['FR', 'Fumble recoveries', ['fum_rec'], ['fum_rec', 'fum_rec_td'], SK],
    ['BON', 'Yardage / TD bonuses earned', BON, ['bonus_rec_yd_100', 'bonus_rush_yd_100', 'bonus_pass_yd_300', 'bonus_pass_yd_400', 'bonus_rec_yd_200', 'bonus_rush_yd_200', 'bonus_rush_td_qb'], SK.concat('QB')],
    // kickers
    ['FGM', 'Field goals made', ['fgm'], ['fgm', 'fgm_0_19', 'fgm_20_29', 'fgm_30_39', 'fgm_40_49', 'fgm_50p'], ['K']], ['FG>30', 'Made-FG yards beyond 30', ['fgm_yds_over_30'], ['fgm_yds_over_30'], ['K']],
    ['FGX', 'Missed field goals', ['fgmiss'], ['fgmiss'], ['K']], ['XP', 'Extra points made', ['xpm'], ['xpm'], ['K']], ['XPX', 'Missed extra points', ['xpmiss'], ['xpmiss'], ['K']],
    // team defenses
    ['SCK', 'Sacks', ['sack'], ['sack'], ['DEF']], ['INT', 'Interceptions', ['int'], ['int', 'int_td'], ['DEF']], ['D Ret Y', 'Return yards (interceptions, fumbles, blocked kicks)', ['int_ret_yd', 'fum_ret_yd', 'blk_kick_ret_yd'], ['int_ret_yd', 'fum_ret_yd', 'blk_kick_ret_yd'], ['DEF']],
    ['FR', 'Fumble recoveries (defense and special teams)', ['fum_rec', 'def_st_fum_rec', 'st_fum_rec'], ['fum_rec', 'def_st_fum_rec', 'st_fum_rec'], ['DEF']], ['FF', 'Forced fumbles (defense and special teams)', ['ff', 'def_st_ff', 'st_ff'], ['ff', 'def_st_ff', 'st_ff'], ['DEF']],
    ['TD', 'Defensive TDs', ['def_td'], ['def_td'], ['DEF']], ['STY', 'Safeties', ['safe'], ['safe'], ['DEF']], ['BLK', 'Blocked kicks', ['blk_kick'], ['blk_kick', 'blk_kick_ret_yd'], ['DEF']],
    ['TFL', 'Tackles for loss', ['tkl_loss'], ['tkl_loss'], ['DEF']], ['3&O', 'Three-and-outs', ['def_3_and_out'], ['def_3_and_out'], ['DEF']], ['4DS', 'Fourth-down stops', ['def_4_and_stop'], ['def_4_and_stop'], ['DEF']],
    ['PA', 'Points allowed', ['pts_allow'], ['pts_allow', 'pts_allow_0', 'pts_allow_1_6', 'pts_allow_7_13', 'pts_allow_14_20', 'pts_allow_21_27', 'pts_allow_28_34', 'pts_allow_35p'], ['DEF']],
    ['YA', 'Yards allowed', ['yds_allow'], ['yds_allow', 'yds_allow_0_100', 'yds_allow_100_199', 'yds_allow_200_299', 'yds_allow_300_349', 'yds_allow_350_399', 'yds_allow_400_449', 'yds_allow_450_499', 'yds_allow_500_549', 'yds_allow_550p'], ['DEF']],
    ['2PT', 'Two-point returns', ['def_2pt'], ['def_2pt'], ['DEF']], ['STTD', 'Special teams TDs', ['def_st_td', 'st_td'], ['def_st_td', 'st_td'], ['DEF']]
  ];
  // the grouped header over the columns, like Sleeper's FANTASY / RECEIVING bands
  function groupOf(c, pos) {
    if (c[5]) return c[5];
    var l = c[0]; if (pos === 'ALL') pos = c[4].length === 1 ? c[4][0] : (c[4].indexOf('QB') >= 0 && c[4].length === 1 ? 'QB' : 'RB');
    if (pos === 'DEF') return l === 'EPA' ? 'MISC' : ['PA', 'YA'].indexOf(l) >= 0 ? 'ALLOWED' : ['STTD', '2PT'].indexOf(l) >= 0 ? 'SPECIAL TEAMS' : 'DEFENSE';
    if (pos === 'K') return 'KICKING';
    if (['ATT', 'CMP', 'INC', 'PYD', 'PTD', 'INT', 'SCK', 'PFD', 'P2', 'CMP%', 'Y/A'].indexOf(l) >= 0) return 'PASSING';
    if (['CAR', 'RYD', 'RTD', 'YPC'].indexOf(l) >= 0) return 'RUSHING';
    if (['TAR', 'REC', 'YD', 'TD', 'Y/T', 'Y/R'].indexOf(l) >= 0) return 'RECEIVING';
    if (l === '1st D') return '';
    if (['KR', 'PR', 'STTD'].indexOf(l) >= 0) return 'RETURNS';
    return 'MISC';
  }
  function hl(L) { return L.length > 6 && L.indexOf(' ') > 0 ? esc(L).replace(' ', '<br>') : esc(L); }   // a long two-word header (Succ Play) wraps so its column stays as narrow as the rest
  function cell(c, s) { if (typeof c[2] === 'function') return c[2](s); var t = 0; c[2].forEach(function (k) { t += typeof s[k] === 'number' ? s[k] : 0; }); return t; }
  function columns(pos, sc) {
    var P = pos === 'FB' ? 'RB' : pos;
    // groups run in the order that matters for the position: receivers read receiving then rushing, backs rushing then receiving, QBs passing then rushing
    var ORD = { QB: ['', 'PASSING', 'RUSHING'], RB: ['', 'RUSHING', 'RECEIVING'], WR: ['', 'RECEIVING', 'RUSHING'], TE: ['', 'RECEIVING', 'RUSHING'] }[P] || [], rest = ['RETURNS', 'MISC'];
    function rank(c) { var g = groupOf(c, P), i = ORD.indexOf(g); return i >= 0 ? i : ORD.length + Math.max(0, rest.indexOf(g)); }
    return COLS.map(function (c, i) { return { c: c, i: i }; }).filter(function (x) { var c = x.c; if (c[0] === 'CAR' && (P === 'WR' || P === 'TE') && !(typeof sc.rush_att === 'number' && sc.rush_att !== 0)) return false; return c[4].indexOf(P) >= 0 && (c[3].indexOf('*') >= 0 || c[3].some(function (k) { return typeof sc[k] === 'number' && sc[k] !== 0; })); })
      .sort(function (a, b) { return rank(a.c) - rank(b.c) || a.i - b.i; }).map(function (x) { return x.c; });
  }
  var LOWER = { 'SK%': 1, TTT: 1, AGG: 1, '8+%': 1, EFF: 1 };
  var DLOW = { 'EPA/D': 1, CPOE: 1, RTG: 1, 'EPA/R': 1, 'MTK%': 1, 'Succ %': 1, 'XPL%': 1, '3D%': 1, SEP: 1, 'YAC+': 1, 'RYOE/A': 1 };
  function colSign(c, sc) { if (c[0] === 'FL' || (c[4].indexOf('DEF') >= 0 ? DLOW[c[0]] : LOWER[c[0]])) return -1;  var t = 0; c[3].forEach(function (k) { if (typeof sc[k] === 'number') t += sc[k]; }); return t < 0 ? -1 : 1; }   // (TAR has no weight: counts as a plain more-is-better stat)
  function fmtP(v) { return v == null ? '-' : Number(v).toFixed(2); }
  function fmt(v) { if (v == null) return '-'; var r = Math.round(v * 100) / 100; return String(r % 1 ? r.toFixed(Math.abs(r * 10 - Math.round(r * 10)) < 1e-9 ? 1 : 2) : r); }

  // ---- ranks, from every player's season totals under this league's scoring
  function offPos(p) {   // a defender who is also eligible at an offensive spot (Travis Hunter: DB/WR) plays offense in this league
    var pos = p && p.position, fp = (p && p.fantasy_positions) || [], o = ['QB', 'RB', 'WR', 'TE'];
    if (!pos || o.indexOf(pos) >= 0 || pos === 'K' || pos === 'DEF' || pos === 'FB') return pos;
    for (var i = 0; i < fp.length; i++) if (o.indexOf(fp[i]) >= 0) return fp[i];
    return pos;
  }
  function seasonAll(season) {
    return once('all' + season, function () {
      return get(S + '/' + season + '?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K&position[]=DEF').then(function (a) {
        return (a || []).map(function (x) { var p = x.player || {}; return { id: String(x.player_id), pos: offPos(p), name: ((p.first_name || '') + ' ' + (p.last_name || '')).trim(), team: x.team || p.team || '', s: x.stats || {} }; }).filter(function (x) { return x.pos && (x.s.gp || x.s.gms_active); });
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


  // ---- color scale: red / yellow / green by what the number means for that position, grey where it is rare or not impactful.
  // [a, b]: below a red, a..b yellow, b+ green. ['rev', a, b]: lower is better (<= a green, >= b red). ['G', y, g]: grey below y, yellow y+, green g+ (never red).
  // ['N', y, r]: grey normally, yellow at y, red at r (a cost stat: turnovers, misses). Missing = always grey. Weekly bars for a starter, not season totals.
  var ONE = ['G', 1, 1], COST = ['N', 1, 1];
  var RULES = {
    QB: { 'SNP%': [50, 90], ATT: [26, 34], CMP: [16, 23], INC: ['rev', 7, 13], PYD: [200, 275], PTD: [1, 2], INT: ['N', 1, 2], SCK: ['N', 3, 4], CAR: ['G', 4, 7], RYD: ['G', 15, 40], RTD: ONE, '1st D': [8, 14], FUM: COST, FL: COST, '2PT': ONE, BON: ONE },
    RB: { 'SNP%': [40, 65], CAR: [8, 15], RYD: [30, 65], RTD: ONE, TAR: [2, 4], REC: [2, 4], YD: [10, 30], TD: ONE, '1st D': [2, 4], STTD: ONE, '2PT': ONE, FUM: COST, FL: COST, BON: ONE },
    WR: { 'SNP%': [55, 80], TAR: [4, 8], REC: [3, 6], YD: [35, 70], TD: ONE, RTD: ONE, '1st D': [2, 4], STTD: ONE, '2PT': ONE, FUM: COST, FL: COST, BON: ONE },
    TE: { 'SNP%': [50, 75], TAR: [3, 6], REC: [2, 5], YD: [25, 55], TD: ONE, RTD: ONE, '1st D': [1, 3], STTD: ONE, '2PT': ONE, FUM: COST, FL: COST, BON: ONE },
    K: { FGM: [1, 2], 'FG>30': ['G', 10, 25], XP: [2, 4], FGX: COST, XPX: COST },
    DEF: { SCK: [1, 3], INT: ONE, 'D Ret Y': ['G', 25, 60], FR: ONE, FF: ONE, TD: ONE, STY: ONE, BLK: ONE, TFL: [4, 8], '3&O': ['G', 2, 4], '4DS': ['G', 1, 2], '2PT': ONE, STTD: ONE, PA: ['rev', 10, 27], YA: ['rev', 300, 400] }
  };
  // the same green / yellow / red bars for the advanced columns (per game: below the first number red, at the second green)
  RULES.QB['xFP'] = [12, 19]; RULES.QB['+/-'] = [-3, 3]; RULES.QB['AY/A'] = [6, 8]; RULES.QB['EPA/A'] = [0, .2]; RULES.QB['CPOE'] = [-3, 3]; RULES.QB['PACR'] = [.8, 1.05]; RULES.QB['SK%'] = ['rev', 6, 10]; RULES.QB['TTT'] = ['rev', 2.5, 2.9]; RULES.QB['IAY'] = [7, 9]; RULES.QB['AGG'] = ['rev', 14, 20]; RULES.QB['CAY'] = [5, 7]; RULES.QB['xCMP%'] = [60, 67];
  RULES.RB['xFP'] = [5, 11]; RULES.RB['+/-'] = [-2, 2]; RULES.RB['CAR%'] = [40, 65]; RULES.RB['TGT%'] = [8, 15]; RULES.RB['EPA/C'] = [-.05, .1]; RULES.RB['EPA/T'] = [0, .3]; RULES.RB['YAC/R'] = [5, 8]; RULES.RB['RYOE'] = [-5, 15]; RULES.RB['RYOE/A'] = [-.2, .6]; RULES.RB['EFF'] = ['rev', 3.6, 4.3]; RULES.RB['8+%'] = ['rev', 15, 28]; RULES.RB['SEP'] = [2.5, 3.5]; RULES.RB['YAC+'] = [-.3, .5];
  RULES.WR['xFP'] = [7, 13]; RULES.WR['+/-'] = [-3, 3]; RULES.WR['TGT%'] = [18, 26]; RULES.WR['AY%'] = [20, 35]; RULES.WR['WOPR'] = [.5, .75]; RULES.WR['RACR'] = [.7, 1.1]; RULES.WR['EPA/T'] = [0, .35]; RULES.WR['YAC/R'] = [3.5, 6]; RULES.WR['SEP'] = [2.6, 3.4]; RULES.WR['CUSH'] = [5, 7]; RULES.WR['IAY'] = [8, 11]; RULES.WR['YAC+'] = [-.3, .6];
  RULES.TE['xFP'] = [4, 9]; RULES.TE['+/-'] = [-2.5, 2.5]; RULES.TE['TGT%'] = [12, 20]; RULES.TE['AY%'] = [10, 22]; RULES.TE['WOPR'] = [.35, .6]; RULES.TE['RACR'] = [.6, 1]; RULES.TE['EPA/T'] = [-.05, .3]; RULES.TE['YAC/R'] = [3, 5.5]; RULES.TE['SEP'] = [2.2, 3]; RULES.TE['CUSH'] = [5.5, 7]; RULES.TE['IAY'] = [6, 8.5]; RULES.TE['YAC+'] = [-.3, .5];
  RULES.QB['EPA'] = [-2.5, 4.5]; RULES.RB['EPA'] = [-1.5, .9]; RULES.WR['EPA'] = [-.1, 3]; RULES.TE['EPA'] = [-.1, 2.5]; RULES.QB['Succ Play'] = [14, 19]; RULES.RB['Succ Play'] = [4, 7]; RULES.WR['Succ Play'] = [3, 5]; RULES.TE['Succ Play'] = [3, 4];   // terciles of every 2021-25 player-game with 5+ plays
  RULES.QB['Succ %'] = [40, 50]; RULES.RB['Succ %'] = [35, 47]; RULES.WR['Succ %'] = [40, 55]; RULES.TE['Succ %'] = [40, 55];
  RULES.DEF['EPA/D'] = ['rev', -.05, .1]; RULES.DEF['CPOE'] = ['rev', -2, 2]; RULES.DEF['RTG'] = ['rev', 80, 100]; RULES.DEF['SK%'] = [5, 8]; RULES.DEF['QBH%'] = [8, 14]; RULES.DEF['PRS%'] = [18, 27]; RULES.DEF['EPA/R'] = ['rev', -.12, 0]; RULES.DEF['MTK%'] = ['rev', 8, 12]; RULES.DEF['Succ %'] = ['rev', 38, 46]; RULES.DEF['XPL%'] = ['rev', 6, 10]; RULES.DEF['3D%'] = ['rev', 33, 45]; RULES.DEF['TTT'] = [2.6, 2.8]; RULES.DEF['SEP'] = ['rev', 2.8, 3.2]; RULES.DEF['YAC+'] = ['rev', -.2, .2]; RULES.DEF['RYOE/A'] = ['rev', -.15, .15]; RULES.DEF['EFF'] = [3.8, 4.2];
  // yards per target / per catch, and returns: kick and punt return yards are graded only among players who had any (zero stays grey): thirds of every player-game (RW) and player-season (RS) with return yards, 2021-25
  var RW = { KR: [27, 55], PR: [11, 22] }, RS = { KR: [46, 207], PR: [41, 149] };
  ['RB', 'WR', 'TE'].forEach(function (P) { RULES[P].KR = ['R']; RULES[P].PR = ['R']; });
  // pass interference drawn, tackles and rushing for the skill positions, graded among that position (per game; a zero stays grey)
  ['QB', 'RB', 'WR', 'TE'].forEach(function (P) { RULES[P].TKL = ['G', 1, 2]; });
  ['RB', 'WR', 'TE'].forEach(function (P) { RULES[P].DPI = ONE; RULES[P].DPIY = ['G', 8, 20]; });
  RULES.WR.CAR = ['G', 1, 2]; RULES.WR.RYD = ['G', 5, 15]; RULES.TE.CAR = ['G', 1, 2]; RULES.TE.RYD = ['G', 3, 10];
  RULES.RB['Y/T'] = [4.5, 7.5]; RULES.RB['Y/R'] = [6, 9]; RULES.WR['Y/T'] = [6.5, 9.5]; RULES.WR['Y/R'] = [10.5, 14]; RULES.TE['Y/T'] = [5.5, 8.5]; RULES.TE['Y/R'] = [9, 12.5];
  var rtier = function (T, label, v) { var t = T[label]; return v > 0 ? (v >= t[1] ? ' g' : v >= t[0] ? ' y' : ' r') : ''; };
  function tier(label, pos, v) {
    var r = (RULES[pos === 'FB' ? 'RB' : pos] || {})[label]; if (!r || v == null) return '';
    if (r[0] === 'R') return rtier(RW, label, v);
    if (r[0] === 'rev') return v <= r[1] ? ' g' : v >= r[2] ? ' r' : ' y';
    if (r[0] === 'G') return v >= r[2] ? ' g' : v >= r[1] ? ' y' : '';
    if (r[0] === 'N') return v >= r[2] ? ' r' : v >= r[1] ? ' y' : '';
    return v < r[0] ? ' r' : v >= r[1] ? ' g' : ' y';
  }
  // fantasy-points bars come from this league: PPG of the player ranked at half / all of the position's starter slots
  function fptsBars(lg, all, sc) {
    if (!all || !all.length) return null;
    var teams = Number(lg.total_rosters) || 12, rp = lg.roster_positions || [], n = function (x) { return rp.filter(function (p) { return p === x; }).length; };
    // green: top-half of the position's own starter slots; yellow: a partial count of flex spots on top (most of a FLEX for RB/WR, less for TE; SUPER_FLEX mostly for QB), which widens the usable range without letting everyone in
    var flex = n('FLEX') + n('REC_FLEX'), sflex = n('SUPER_FLEX');
    var base = { QB: Math.max(1, n('QB')), RB: Math.max(1, n('RB')), WR: Math.max(1, n('WR')), TE: Math.max(1, n('TE')), K: 1, DEF: 1 };
    var slots = { QB: base.QB + sflex * 0.85, RB: base.RB + flex * 0.7 + sflex * 0.25, WR: base.WR + flex * 0.7 + sflex * 0.25, TE: base.TE + flex * 0.3 + sflex * 0.12, K: 1, DEF: 1 };
    var maxgp = 0; all.forEach(function (x) { maxgp = Math.max(maxgp, Number(x.s.gp) || 0); });
    var out = {};
    Object.keys(slots).forEach(function (p) {
      var ppg = all.filter(function (x) { return x.pos === p && (Number(x.s.gp) || 0) >= Math.max(1, maxgp * 0.5); }).map(function (x) { return score(x.s, sc) / (Number(x.s.gp) || 1); }).sort(function (a, b) { return b - a; });
      var S = Math.max(1, Math.round(teams * slots[p])), B = Math.max(1, Math.round(teams * base[p])); if (ppg.length < 4) return;
      out[p] = { g: ppg[Math.min(ppg.length - 1, Math.ceil(B / 2) - 1)], y: ppg[Math.min(ppg.length - 1, S - 1)], S: S, B: B, teams: teams };
    });
    return out;
  }
  function fnote(pos, th) {
    var b = th && th[pos === 'FB' ? 'RB' : pos], P = pos === 'FB' ? 'RB' : pos;
    return '<div class="gnote">Colors are weekly bars for a ' + esc(P) + ' starter: <span class="gg2">green</span> strong, <span class="yy2">yellow</span> usable, <span class="rr2">red</span> weak, grey rare or low-impact. ' +
      (b ? 'FPTS: green &ge; ' + fmt(b.g) + ' (' + esc(P) + Math.ceil(b.B / 2) + ' pace, a top-half starter), yellow &ge; ' + fmt(b.y) + ' (' + esc(P) + b.S + ' pace, the last ' + esc(P) + ' who starts counting flex spots) in this ' + b.teams + '-team league&rsquo;s scoring.' : '') + '</div>';
  }

  // ---- table
  function shade(vals, i, sign, cost) {   // thirds of this player's own season: best green, middle yellow, worst red
    var v = vals[i]; if (v == null) return '';
    if (cost) return v <= 0 ? ' g' : v <= 1 ? ' y' : ' r';   // a cost stat: none is green, each one lost moves it toward red
    var xs = vals.filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); if (xs.length < 2 || xs[0] === xs[xs.length - 1]) return '';
    var lo = xs[Math.floor((xs.length - 1) / 3)], hi = xs[Math.ceil((xs.length - 1) * 2 / 3)]; if (lo === hi) return '';   // mostly-equal column (e.g. zeros): no shading
    var good = sign > 0 ? v >= hi : v <= lo, bad = sign > 0 ? v <= lo : v >= hi;
    return good ? ' g' : bad ? ' r' : ' y';
  }
  function shadeR(c, vals, i, sign, cost) { if (c[0] === 'KR' || c[0] === 'PR') return vals[i] > 0 ? shade(vals.map(function (x) { return x > 0 ? x : null; }), i, 1, false) : ''; return shade(vals, i, sign, cost); }
  var ADVTOK = 0, ADVREG = {};
  // a player card's game log, with an Advanced toggle (workload + Next Gen per game) when the season has that data
  function table(weeks, byeWk, last, pos, team, sc, season, yr, sch, posRk, th, dv, __id) {
    var args = [].slice.call(arguments); while (args.length < 13) args.push(undefined);
    var html = tableCore.apply(null, args), P = pos === 'FB' ? 'RB' : pos;
    if (!P || P === 'K' || Number(season) < 2021 || !__id) return html;
    var tok = ++ADVTOK; ADVREG[tok] = { args: args, id: String(__id), season: String(season) };
    return '<div class="sxw" data-tok="' + tok + '"><div class="sxt"><button type="button" data-adv="0" aria-pressed="true">Standard</button><button type="button" data-adv="1" aria-pressed="false" title="Workload and Next Gen Stats for each game">Advanced</button></div><div class="sxb">' + html + '</div></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.sxt button'); if (!b) return;
    var w = b.closest('.sxw'), reg = w && ADVREG[w.getAttribute('data-tok')]; if (!reg) return;
    var on = b.getAttribute('data-adv') === '1', body = w.querySelector('.sxb');
    [].forEach.call(w.querySelectorAll('.sxt button'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    if (!on) { body.innerHTML = tableCore.apply(null, reg.args); return; }
    body.style.opacity = '.5';
    advWeeks(reg.season).then(function (d) { body.style.opacity = ''; if (w.querySelector('.sxt button[aria-pressed="true"]') !== b) return; body.innerHTML = tableCore.apply(null, reg.args.concat([(d && d.p && d.p[reg.id]) || {}])); });
  });
  function tableCore(weeks, byeWk, last, pos, team, sc, season, yr, sch, posRk, th, dv, __id, advW) {
    var cols = advW ? advCols(pos) : columns(pos, sc), rows = [];
    // Sleeper's receiving block ends with yards per target and per catch (shown as YPT / YPC; the leaderboard calls them Y/T, Y/R)
    var ri = -1; cols.forEach(function (c, j) { if (c[0] === 'YD' && groupOf(c, pos === 'FB' ? 'RB' : pos) === 'RECEIVING') ri = j; });
    var rt2 = -1; cols.forEach(function (c, j) { if (c[0] === 'TD' && groupOf(c, pos === 'FB' ? 'RB' : pos) === 'RECEIVING') rt2 = j; }); if (rt2 >= 0) ri = rt2;   // receiving TD stays right after yards; YPT / YPC follow it
    if (!advW && ri >= 0) { var ex = EXTRA.filter(function (c) { return c[0] === 'Y/T' || c[0] === 'Y/R'; }); cols = cols.slice(0, ri + 1).concat(ex, cols.slice(ri + 1)); }
    // flex-eligible players also get DPI drawn, its yards and tackles at the end of the misc stats
    if (!advW && (pos === 'RB' || pos === 'WR' || pos === 'TE' || pos === 'FB')) cols = cols.concat(EXTRA.filter(function (c) { return c[0] === 'DPI' || c[0] === 'DPIY' || c[0] === 'TKL'; }).filter(function (c) { return !cols.some(function (x) { return x[0] === c[0]; }); }));
    var nw = Number(season) < 2021 ? 17 : 18;   // 17-game seasons before 2021
    var wk = []; for (var w = 1; w <= nw; w++) wk.push(w);
    var lines = wk.map(function (w) { return weeks[w] || null; });
    var fp = lines.map(function (e) { return e ? score(e.stats || {}, sc) : null; });
    var snp = lines.map(function (e) { var s = e && e.stats || {}; return e && s.off_snp && s.tm_off_snp ? Math.round(100 * s.off_snp / s.tm_off_snp) : null; });
    var aug = function (e, w) { var o = {}, q = advW && advW[w] || {}; for (var k in (e.stats || {})) o[k] = e.stats[k]; for (var k2 in q) o['a_' + k2] = q[k2]; o._xr = XR[season]; o._xp = pos === 'FB' ? 'RB' : pos; return o; };
    var pw = (PSW[season] || {})[String(__id)] || {};
    var lst = advW ? lines.map(function (e, i) { return e ? aug(e, wk[i]) : null; }) : lines.map(function (e, i) { if (!e) return null; var o = {}, q = e.stats || {}; for (var k in q) o[k] = q[k]; var d = pw[wk[i]]; if (d) { o.x_dpi = d[0]; o.x_dpiy = d[1]; } return o; });
    var cv = cols.map(function (c) { return lst.map(function (q) { return q ? cell(c, q) : null; }); });
    var showSnp = pos !== 'K' && pos !== 'DEF' && snp.some(function (x) { return x != null; });
    var isPlayed = function (e) { if (!e) return false; var q = e.stats || {}; if (q.gp > 0 || q.off_snp > 0) return true; return Object.keys(q).some(function (k) { return typeof q[k] === 'number' && q[k] !== 0 && !/^(gp|gms_active|gs|tm_.*)$/.test(k); }); }, showGp = !yr && !advW;   // earlier seasons get a games-played column
    var dvPos = (dv && dv.d && dv.d[pos === 'FB' ? 'RB' : pos]) || null, wkRk = dv && dv.r && dv.r[__id] ? String(dv.r[__id]).split(',').map(Number) : null, showRk = false;   // weekly position-finish column removed by request (data still in data/dvp)
    var oppCol = function (o) {   // opponent text: green = soft matchup for this position, deeper red = tougher (rank 1 = fewest points allowed to the position)
      var r = dvPos && dvPos[String(o).replace('@', '')]; if (!r) return '';
      var t = (r[0] - 1) / Math.max(1, Object.keys(dvPos).length - 1);
      var st = [[207, 54, 54], [232, 112, 58], [233, 160, 60], [140, 190, 70], [79, 174, 67]], x = t * 4, i = Math.min(3, Math.floor(x)), f = x - i, a = st[i], b = st[i + 1];
      return 'color:rgb(' + [0, 1, 2].map(function (k) { return Math.round(a[k] + (b[k] - a[k]) * f); }).join(',') + ')';
    };
    var rkTier = function (v) { if (!v || !bars) return ''; return v <= Math.ceil(bars.B / 2) ? ' g' : v <= bars.S ? ' y' : ' r'; };
    var groups = [], base = 1 + (showSnp ? 1 : 0), P0 = pos === 'FB' ? 'RB' : pos, bars = th && th[P0];
    var gOf = cols.map(function (c) { return groupOf(c, P0); }), gb = gOf.map(function (g, j) { return g !== '' && (j === 0 || gOf[j - 1] !== g); }), nfd = 0;
    gOf.forEach(function (g) { if (g === '') nfd++; });
    var fpTier = function (v) { if (v == null) return ''; if (!bars) return ''; return v >= bars.g ? ' g' : v >= bars.y ? ' y' : ' r'; };
    cols.forEach(function (c, j) { var g = gOf[j]; if (g === '') return; var L = groups[groups.length - 1]; if (L && L.g === g) L.n++; else groups.push({ g: g, n: 1 }); });
    var h = '<div class="gl"><table><thead><tr class="gg">' + (yr ? '<th class="s1 yr" colspan="2">' + esc(season) + '</th>' : '<th class="s1"></th><th class="s2"></th>') + '<th colspan="' + (1 + (showSnp ? 1 : 0) + (showGp ? 1 : 0) + (showRk ? 1 : 0) + nfd) + '">FANTASY</th>' + groups.map(function (g, k) { return '<th class="gb" colspan="' + g.n + '">' + esc(g.g) + '</th>'; }).join('') + '</tr>' +
      '<tr><th class="s1">WK</th><th class="s2">OPP</th><th class="s3">FPTS</th>' + (showSnp ? '<th>SNP%</th>' : '') + (showGp ? '<th title="Games played">GP</th>' : '') + (showRk ? '<th title="Finish among all players at the position that week">RANK</th>' : '') + cols.map(function (c, j) { var L = c[0], g = gOf[j]; if (L === 'Y/T') L = 'YPT'; else if (L === 'Y/R') L = 'YPC'; if ((g === 'RUSHING' && (L === 'RYD' || L === 'RTD')) || (g === 'RETURNS' && L === 'STTD')) L = L === 'RYD' ? 'YD' : 'TD'; return '<th' + (gb[j] ? ' class="gb"' : '') + ' title="' + esc(c[1]) + '">' + hl(L) + '</th>'; }).join('') + '</tr></thead><tbody>';
    wk.forEach(function (w, i) {
      var e = lines[i], bye = (byeWk === w || (sch && !sch[w])) && !e, up = !e && !bye && sch && sch[w], opp = e && e.opponent ? (e.is_away_team ? '@' : '') + e.opponent : bye ? 'BYE' : up ? sch[w] : '\u2013';
      var oc = e ? (bars ? fpTier(fp[i]) : shade(fp, i, 1)).trim() : '';
      var gm = '';   // a played game of the current season opens its full pixel replay (/recap/game/): the player, every rostered player, the big plays or every snap
      if (e && e.opponent && (e.team || team) && Number(season) >= new Date().getFullYear() - (new Date().getMonth() < 8 ? 1 : 0)) gm = ' data-gm="' + esc(w + '|' + (e.is_away_team ? (e.team || team) + '@' + e.opponent : e.opponent + '@' + (e.team || team)) + '|' + __id) + '" title="Watch this game in the pixel replay"';
      h += '<tr><td class="s1">' + w + '</td><td class="s2' + (bye ? ' bye' : '') + (up ? ' up' : '') + (gm ? ' gmk' : '') + (oc && !dvPos ? ' o' + oc : '') + '"' + gm + (dvPos && oppCol(opp) ? ' style="' + oppCol(opp) + '"' : '') + '>' + esc(opp) + '</td>';
      if (bye) { h += '<td class="n s3 bye"></td>' + (showSnp ? '<td class="n bye"></td>' : '') + (showGp ? '<td class="n bye"></td>' : '') + (showRk ? '<td class="n bye"></td>' : '') + cols.map(function (c, j) { return '<td class="n bye' + (gb[j] ? ' gb' : '') + '"></td>'; }).join('') + '</tr>'; return; }
      h += '<td class="n s3 ' + (e ? 'fp' + (bars ? fpTier(fp[i]) : shade(fp, i, 1)) : 'd') + '"' + (e && isPlayed(e) && (e.team || team) ? ' data-gs="' + esc(e.team || team) + '" data-gw="' + w + '" data-gy="' + esc(season) + '"' : '') + '>' + (fp[i] == null ? '-' : fp[i].toFixed(2)) + '</td>' + (showSnp ? '<td class="n' + (e ? (th ? tier('SNP%', P0, snp[i]) : shade(snp, i, 1)) : ' d') + '">' + (snp[i] == null ? '-' : snp[i]) + '</td>' : '') + (showGp ? '<td class="n' + (e ? '' : ' d') + '">' + (isPlayed(e) ? 1 : e ? 0 : '-') + '</td>' : '') + (showRk ? (function () { var rv = e && wkRk ? wkRk[w - 1] : 0; return '<td class="n' + (rv ? rkTier(rv) : ' d') + '">' + (rv ? rv : '-') + '</td>'; })() : '');
      cols.forEach(function (c, j) { h += '<td class="n' + (gb[j] ? ' gb' : '') + (e ? (th ? tier(c[0], P0, cv[j][i]) : shadeR(c, cv[j], i, colSign(c, sc), !!c[6] && !LOWER[c[0]])) : ' d') + '">' + (e ? fmt(cv[j][i]) : '-') + '</td>'; });
      h += '</tr>';
    });
    // season subtotal under the last week
    // games actually played: a week with a stat line that is all zeros (an inactive or protocol week) is not a game, so it does not dilute the per-game colors
    var played = lines.filter(isPlayed).length;
    if (played) {
      var tcell = function (c) { var o = { _xr: XR[season], _xp: P0 }; lst.forEach(function (q) { if (q) for (var k in q) if (typeof q[k] === 'number') o[k] = (o[k] || 0) + q[k]; }); return cell(c, o); };
      var tsum = function (arr) { var t = 0; arr.forEach(function (x) { if (x != null) t += x; }); return t; }, so = 0, st = 0;
      lines.forEach(function (e) { var q = e && e.stats || {}; if (q.off_snp && q.tm_off_snp) { so += q.off_snp; st += q.tm_off_snp; } });
      // every season total gets the same colors, judged per game played (a season's totals against the weekly bars); once-a-game stats (TD, fumbles) stay plain
      var pg = th, avgT = function (arr) { return tsum(arr) / played; }, tc = function (label, v) {
        if (!pg) return ''; var r = (RULES[P0] || {})[label]; if (!r) return '';
        if (r[0] === 'R') return rtier(RS, label, v * played);   // v is per game played here; returns are graded on the season total
        // once-a-game stats judged by how often they happen: scoring (TD) green at a TD every other game, yellow every third or fourth; rare plays yellow on any; fumbles and giveaways red when frequent
        if (r[0] === 'G' && r[2] > 1) return tier(label, P0, /^(DPIY|TKL)$/.test(label) || ((P0 === 'WR' || P0 === 'TE') && /^(CAR|RYD)$/.test(label)) ? v * 4 : v);   // yardage / volume stats keep their weekly bars; occasional ones (a draw, a tackle, a WR carry) are judged as one such game in four
        if (r[0] === 'G') return /^(2PT|STTD|BON)$/.test(label) ? (v > 0 ? ' y' : '') : (/^R?TD$/.test(label) ? (v >= 0.4 ? ' g' : v >= 0.2 ? ' y' : label === 'TD' && P0 !== 'DEF' ? ' r' : '') : (v >= 0.6 ? ' g' : v >= 0.3 ? ' y' : ''));   // touchdowns: green at about one every 2.5 games, yellow one in five
        if (r[0] === 'N') return v >= 0.4 ? ' r' : v >= 0.2 ? ' y' : '';
        return tier(label, P0, v);
      };
      var yq = function (c) { var n = c[0] === 'Y/T' ? 'rec_tgt' : 'rec', a = 0, b = 0; lines.forEach(function (e) { var q = e && e.stats || {}; a += q.rec_yd || 0; b += q[n] || 0; }); return b ? a / b : null; };   // season yards per target / per catch, graded on the position's bars
      h += '<tr class="tot"><td class="s1">TOT</td><td class="s2' + (posRk && bars ? ' rk' + (posRk <= Math.ceil(bars.B / 2) ? ' g' : posRk <= bars.S ? ' y' : ' r') : '') + '" title="Finish among ' + esc(pos) + 's in fantasy points">' + (posRk ? esc(pos) + posRk : '') + '</td><td class="n s3' + (pg ? fpTier(avgT(fp)) : '') + '">' + tsum(fp).toFixed(2) + '</td>' + (showSnp ? '<td class="n' + (pg ? tier('SNP%', P0, st ? Math.round(100 * so / st) : null) : '') + '">' + (st ? Math.round(100 * so / st) : '-') + '</td>' : '') + (showRk ? (function () { var rs = (wkRk || []).filter(function (x, k) { return x && lines[k]; }); if (!rs.length) return '<td class="n"></td>'; var av = Math.round(rs.reduce(function (t, x) { return t + x; }, 0) / rs.length); return '<td class="n' + (pg ? rkTier(av) : '') + '" title="Average weekly finish">' + av + '</td>'; })() : '') + (showGp ? '<td class="n' + (played >= (nw - 1) * .88 ? ' g' : played >= (nw - 1) * .65 ? ' y' : ' r') + '" title="Games played">' + played + '</td>' : '') + cols.map(function (c, j) { return '<td class="n' + (gb[j] ? ' gb' : '') + (c[5] ? (th ? tier(c[0], P0, c[5] === 'EXPECTED' && c[0] !== 'Succ %' ? tcell(c) / played : tcell(c)) : '') : c[0] === 'Y/T' || c[0] === 'Y/R' ? (th ? tier(c[0], P0, yq(c)) : '') : tc(c[0], avgT(cv[j]))) + '">' + (c[0] === 'Y/T' || c[0] === 'Y/R' ? (function () { var v = yq(c); return v != null ? (Math.round(10 * v) / 10).toString() : '-'; })() : (c[5] ? fmt(tcell(c)) : fmt(tsum(cv[j])))) + '</td>'; }).join('') + '</tr>';
    }
    return h + '</tbody></table></div>' + (yr && th ? fnote(pos, th) : '');
  }

  function info(id) {
    // bio from Sleeper (incl. college); a failed or empty answer is retried once and never kept, so the card can't get stuck without it
    var q = function () { return fetch('https://api.sleeper.app/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query { get_player(sport:"nfl",player_id:' + JSON.stringify(String(id)) + '){first_name last_name position team age height weight years_exp number birth_date college} }' }) })
      .then(function (r) { return r.json(); }).then(function (j) { var g = j && j.data && j.data.get_player; if (!g || !g.first_name) throw new Error('no bio'); return g; }); };
    // Sleeper's live answer can fail or come back with holes (a rookie, a new signing), so what our own nightly copy knows (data/player_bios.json) fills in behind it
    var live = once('in' + id, function () { return q().catch(function () { return new Promise(function (r) { setTimeout(r, 700); }).then(q); }); }, 24 * 3600 * 1000).catch(function () { return {}; });
    var bios = once('bios', function () { return get('/data/player_bios.json'); }, 6 * 3600 * 1000).catch(function () { return {}; });
    var slow = new Promise(function (r) { setTimeout(function () { r({}); }, 4000); });   // a Sleeper answer that never comes (a tablet on a weak connection) must not hold the bio back
    return Promise.all([Promise.race([live, slow]), bios]).then(function (a) {
      var g = a[0] || {}, b = a[1] && a[1][String(id)], o = {};
      if (b) o = { birth_date: b[0] || null, height: b[1] || null, weight: b[2] || null, college: b[3] || null, years_exp: b[4], number: b[5], draft: b[6] || null };
      Object.keys(g).forEach(function (k) { if (g[k] != null && g[k] !== '' && g[k] !== '0') o[k] = g[k]; });
      return o;
    });
  }
  var PSW = {};   // weekly DPI drawn per player (data/pstatsw): season -> { id: { week: [DPI, DPI yards] } }
  function weeksOf(id, season) {
    var pw = PSW[season] ? Promise.resolve() : once('psw' + season, function () { return get('/data/pstatsw/' + season + '.json').then(function (d) { PSW[season] = (d && d.p) || {}; }).catch(function () { PSW[season] = {}; }); }, 6 * 3600 * 1000);
    return pw.then(function () { return once('wk' + season + id, function () { return get(S + '/player/' + encodeURIComponent(id) + '?season_type=regular&season=' + season + '&grouping=week'); }); }).then(function (raw) {
      var weeks = {}, last = 0; Object.keys(raw || {}).forEach(function (k) { var w = Number(k); if (w >= 1 && raw[k] && raw[k].stats) { weeks[w] = raw[k]; last = Math.max(last, w); } });
      return { weeks: weeks, last: last };
    });
  }
  // the season's schedule: { week: 'OPP' | '@OPP' } for one team (Sleeper's schedule feed, ~27 KB, cached for the session)
  function sched(season, team) {
    if (!team) return Promise.resolve(null);
    return once('sch' + season, function () { return get('https://api.sleeper.app/schedule/nfl/regular/' + season); }, 6 * 3600 * 1000).then(function (g) {
      var m = {}; (g || []).forEach(function (x) { if (x.home === team) m[x.week] = x.away; else if (x.away === team) m[x.week] = '@' + x.home; }); return Object.keys(m).length ? m : null;
    }).catch(function () { return null; });
  }
  function dvpOf(season) { return once('dvp' + season, function () { return get('/data/dvp/' + season + '.json').catch(function () { return null; }); }, 6 * 3600 * 1000); }
  function byes() { return once('byes', function () { return get('/data/cache/pl_byes.json').catch(function () { return {}; }); }, 24 * 3600 * 1000); }
  // -> { ranks: html, log: html, ctx } ; ctx is handed back to prior() for the collapsed earlier seasons
  function render(p) {
    var id = String(p.id);
    return leagueId(p.lid).then(function (lid) {
      return league(lid).then(function (lg) {
        var sc = lg.scoring_settings || {}, season = String(lg.season || new Date().getFullYear());
        return Promise.all([weeksOf(id, season), byes(), seasonAll(season).catch(function () { return null; }), info(id).catch(function () { return {}; }), info(id).catch(function () { return {}; }).then(function (i) { return sched(season, (i && i.team) || p.team || null); }), dvpOf(season)]).then(function (a) {
          var W = a[0], all = a[2], pos = p.pos || ((all || []).filter(function (x) { return x.id === id; })[0] || {}).pos || '', team = p.team || '';
          var rk = all && pos ? ranks(all, sc, id, pos) : null, ctx = { lg: lg, id: id, sc: sc, pos: pos, team: team, season: season, first: pos !== 'DEF' && a[3] && a[3].years_exp != null ? Number(season) - Number(a[3].years_exp) : 2021 };
          var chips = '';
          if (rk) {
            var gp = Number(rk.gp) || Object.keys(W.weeks).length;
            chips = '<div class="rk" title="Ranked among all ' + rk.tot + ' players with a stat line this season, scored with this league&rsquo;s settings (' + rk.ptot + ' at ' + esc(pos) + ')"><div class="lk" role="link" tabindex="0" data-lb="' + esc(pos) + '" data-s="' + esc(season) + '" title="Open the ' + esc(pos) + ' leaderboard"><b>#' + rk.pos + '</b>' + esc(pos) + '</div><div class="lk" role="link" tabindex="0" data-lb="" data-s="' + esc(season) + '" title="Open the overall leaderboard"><b>#' + rk.ov + '</b>OVR</div><div><b>' + fmt(rk.pts) + '</b>PTS</div><div><b>' + (gp ? fmt(rk.pts / gp) : '-') + '</b>PPG</div></div>';
          }
          if (all) XR[season] = xrates(all, sc);
          var th = fptsBars(lg, all, sc), log = Object.keys(W.weeks).length || rk ? table(W.weeks, ((a[1] || {})[season] || {})[team], W.last, pos, team, sc, season, true, a[4], rk ? rk.pos : 0, th, a[5], id) : '<div class="em">No stats for this player this season yet.</div>';
          return { ranks: chips, log: log, ctx: ctx };
        });
      });
    });
  }
  // an earlier season's table, scored with the same (current) league settings
  function prior(ctx, season) {
    return Promise.all([weeksOf(ctx.id, season), byes(), seasonAll(season).catch(function () { return null; }), dvpOf(season)]).then(function (a) {
      if (!a[0].last) return '<div class="em">No games this season.</div>';
      if (a[2]) XR[season] = xrates(a[2], ctx.sc);
      var rk = a[2] && ctx.pos ? ranks(a[2], ctx.sc, ctx.id, ctx.pos) : null;
      return table(a[0].weeks, ((a[1] || {})[season] || {})[ctx.team], a[0].last, ctx.pos, ctx.team, ctx.sc, season, undefined, undefined, rk ? rk.pos : 0, fptsBars(ctx.lg, a[2], ctx.sc), a[3], ctx.id);
    });
  }

  // ---- league history for a non-DTF league: ownership, draft and moves for one player from Sleeper's own league records
  function isDtf(lid) {
    return leagueId(lid).then(function (id) {
      return once('dtfid', function () { return get('/SleeperLiveRumbles/rumbles_history.json').then(function (h) { return String(h.league_id); }); }, 24 * 3600 * 1000).then(function (d) { return String(d) === String(id); }, function () { return false; });
    });
  }
  // everything one league's history views need, per season (this league and its previous_league_id chain): rosters, users, drafts, transactions, matchups
  function leagueData(lid) {
    return leagueId(lid).then(function (id) {
      return once('lhd' + id, function () {
        var chain = [];
        function walk(i, n) { if (!i || n > 6) return Promise.resolve(); return league(i).then(function (lg) { chain.push(lg); var prev = lg.previous_league_id; return prev && prev !== '0' ? walk(String(prev), n + 1) : null; }, function () {}); }
        return walk(id, 0).then(function () {
          return Promise.all(chain.map(function (lg) {
            var wk = []; for (var w = 1; w <= 18; w++) wk.push(w);
            return Promise.all([
              get(G + '/league/' + lg.league_id + '/rosters').catch(function () { return []; }),
              get(G + '/league/' + lg.league_id + '/users').catch(function () { return []; }),
              get(G + '/league/' + lg.league_id + '/drafts').catch(function () { return []; }).then(function (ds) { return Promise.all((ds || []).map(function (d) { return get(G + '/draft/' + d.draft_id + '/picks').catch(function () { return []; }); })); }),
              Promise.all(wk.map(function (w) { return get(G + '/league/' + lg.league_id + '/transactions/' + w).catch(function () { return []; }); })),
              Promise.all(wk.map(function (w) { return get(G + '/league/' + lg.league_id + '/matchups/' + w).catch(function () { return []; }); }))
            ]).then(function (a) {
              var un = {}, nm = {}; (a[1] || []).forEach(function (u) { un[u.user_id] = u; });
              (a[0] || []).forEach(function (r) { var u = un[r.owner_id] || {}; nm[r.roster_id] = u.display_name || (u.metadata && u.metadata.team_name) || ('Team ' + r.roster_id); });
              return { lg: lg, season: String(lg.season), rosters: a[0] || [], nm: nm, picks: a[2] || [], txs: a[3], mus: a[4] };
            });
          }));
        });
      }, 10 * 60 * 1000);
    });
  }
  function lhModel(data, pid, weeksBySeason) {
    pid = String(pid);
    return data.map(function (S) {
      var ev = [], owner = null, wkr = {};
      S.rosters.forEach(function (r) { if ((r.players || []).concat(r.reserve || [], r.taxi || []).indexOf(pid) >= 0) owner = S.nm[r.roster_id]; });
      S.picks.forEach(function (picks) { (picks || []).forEach(function (p) { if (String(p.player_id) === pid) ev.push({ w: 0, t: 'Drafted ' + (p.metadata && p.metadata.amount ? 'for $' + p.metadata.amount : 'round ' + p.round + ', pick ' + p.pick_no) + ' by ' + (S.nm[p.roster_id] || 'a team') }); }); });
      S.txs.forEach(function (txs, i) {
        (txs || []).forEach(function (t) {
          if (t.status !== 'complete') return; var ad = t.adds && t.adds[pid], dr = t.drops && t.drops[pid], w = i + 1;
          if (ad != null && dr != null) ev.push({ w: w, t: 'Traded ' + (S.nm[dr] || 'a team') + ' → ' + (S.nm[ad] || 'a team') });
          else if (ad != null) ev.push({ w: w, t: (t.type === 'trade' ? 'Acquired by ' : 'Added by ') + (S.nm[ad] || 'a team') + (t.type === 'waiver' && t.settings && t.settings.waiver_bid ? ' (FAAB $' + t.settings.waiver_bid + ')' : t.type === 'waiver' ? ' (waivers)' : '') });
          else if (dr != null) ev.push({ w: w, t: (t.type === 'trade' ? 'Traded away by ' : 'Dropped by ') + (S.nm[dr] || 'a team') });
        });
      });
      ev.sort(function (x, y) { return x.w - y.w; });
      var lastWk = 0;
      S.mus.forEach(function (m, i) {
        var w = i + 1, fin = Number(S.season) >= 2021 ? 18 : 17; if (w >= fin) return;   // the NFL's final week is not a live week in most leagues
        var any = (m || []).some(function (x) { return x.points > 0; }); if (any) lastWk = w;
        var me = (m || []).filter(function (x) { return (x.players || []).indexOf(pid) >= 0; })[0]; if (!me) return;
        var opp = (m || []).filter(function (x) { return x.matchup_id != null && x.matchup_id === me.matchup_id && x.roster_id !== me.roster_id; })[0];
        wkr[w] = { m: S.nm[me.roster_id] || ('Team ' + me.roster_id), s: (me.starters || []).indexOf(pid) >= 0, pts: me.players_points ? me.players_points[pid] : null, res: opp ? (me.points > opp.points ? 'W' : me.points < opp.points ? 'L' : 'T') : '' };
      });
      return { season: S.season, ev: ev, owner: owner, wk: wkr, lastWk: lastWk, nm: S.nm };
    });
  }
  function leagueHistory(lid, pid) {
    return leagueData(lid).then(function (data) {
      var M = lhModel(data, pid), cols = ['#5eb8ff', '#4ade80', '#ffc94d', '#ff6b6b', '#b9a3ff', '#ff9a3c', '#2dd4bf', '#f472b6', '#a3e635', '#94a3b8', '#fb7185', '#38bdf8', '#c084fc', '#facc15'], cmap = {};
      var col = function (m) { if (!(m in cmap)) cmap[m] = cols[Object.keys(cmap).length % cols.length]; return cmap[m]; };
      var rows = M.filter(function (r) { return r.ev.length || r.owner || Object.keys(r.wk).length; });
      var none = '<div class="em">No history for this player in this league.</div>';
      if (!rows.length) return { mov: none, own: none, inj: none, M: M };
      // moves
      var mov = '<div class="lh">' + rows.filter(function (r) { return r.ev.length || r.owner; }).map(function (r) {
        return '<div class="lhs"><div class="lhy">' + esc(r.season) + (r.owner ? '<span>' + esc(r.owner) + '</span>' : '') + '</div>' +
          r.ev.map(function (e) { return '<div class="lhe"><b>' + (e.w ? 'W' + e.w : 'Draft') + '</b><span>' + esc(e.t) + '</span></div>'; }).join('') + '</div>';
      }).join('') + '</div><div class="gnote">From this league&rsquo;s Sleeper draft, waiver and trade records. The team shown beside each year is who rostered him when it ended.</div>';
      // ownership: a week-by-week strip per season (color = manager, solid = started) and a manager table
      var hd = '<div class="tlh"><span></span>' + Array.apply(null, Array(17)).map(function (_, i) { return '<span>' + ((i + 1) % 2 ? i + 1 : '') + '</span>'; }).join('') + '</div>', agg = {};
      var strips = rows.filter(function (r) { return Object.keys(r.wk).length; }).sort(function (a, b) { return a.season < b.season ? -1 : 1; }).map(function (r) {
        var cells = ''; for (var w = 1; w <= 17; w++) { var c = r.wk[w];
          if (c) { var g = agg[c.m] = agg[c.m] || { R: 0, S: 0, W: 0, L: 0, P: 0 }; g.R++; if (c.s) { g.S++; g.P += Number(c.pts) || 0; if (c.res === 'W') g.W++; else if (c.res === 'L') g.L++; }
            cells += '<i class="' + (c.s ? 's' : 'b') + '" style="--c:' + col(c.m) + '" title="' + esc(r.season + ' wk ' + w + ' · ' + c.m + ' · ' + (c.s ? 'started' : 'bench') + (c.pts != null ? ' · ' + c.pts + ' pts' : '')) + '"></i>'; }
          else cells += '<i class="o' + (w > r.lastWk ? ' off' : '') + '"></i>'; }
        return '<div class="tlr"><b>' + esc(String(r.season).slice(2)) + '</b>' + cells + '</div>';
      }).join('');
      var tb = Object.keys(agg).sort(function (a, b) { return agg[b].S - agg[a].S || agg[b].R - agg[a].R; }).map(function (m) { var g = agg[m];
        return '<tr><td class="l"><i class="dot" style="background:' + col(m) + '"></i>' + esc(m) + '</td><td>' + g.R + '</td><td>' + g.S + '</td><td>' + (g.R - g.S) + '</td><td>' + g.W + '</td><td>' + g.L + '</td><td>' + fmt(g.P) + '</td><td>' + (g.S ? fmt(g.P / g.S) : '-') + '</td></tr>'; }).join('');
      var own = Object.keys(agg).length ? '<h3 class="lh3">Week by week <span>color = manager</span></h3>' + hd + strips + '<div class="key"><span><i class="s"></i>Started</span><span><i class="b"></i>Rostered, not started</span></div><h3 class="lh3">Manager comparison</h3><div class="lhw"><table class="lht"><thead><tr><th class="l">Manager</th><th>Rost</th><th>Start</th><th>Bench</th><th>W</th><th>L</th><th>Pts</th><th>PPG</th></tr></thead><tbody>' + tb + '</tbody></table></div>' : '<div class="em">No roster weeks recorded for this player in this league.</div>';
      return { mov: mov, own: own, M: M, col: col };
    });
  }
  // injuries view (shared by the DTF history card and other-league cards): a top-line summary, then one stacked block per season.
  // data/inj/<season>.json: nflverse roster status + injury reports, per player [run-length week chars, [body parts], run-length body index per week]
  var INJL = { R: ['Injured reserve', '#ff6b6b'], P: ['PUP / NFI', '#ff9a3c'], S: ['Suspended', '#b9a3ff'], O: ['Ruled out', '#ff6b6b'], I: ['Inactive', '#8f98bb'], D: ['Doubtful', '#ff9a3c'], Q: ['Questionable', '#ffc94d'] };
  function unrle(z) { return String(z || '').replace(/(\d+)(\D)/g, function (m, n, c) { return new Array(Number(n) + 1).join(c); }); }
  // emoji for the injured body part (the first one listed when a report names several; a concussion anywhere wins).
  // The reports name a body part, not a diagnosis, so the bone is used for bony parts and for text that says fracture/broken; the lungs only for lung-specific entries.
  function injEmoji(b) {
    b = String(b || '').toLowerCase(); if (!b) return '';
    if (/concussion|\bhead\b/.test(b)) return '🧠';
    var p = b.split(/[,\/&]|\band\b/).map(function (x) { return x.trim(); }).filter(Boolean)[0] || b;
    return /thumb/.test(p) ? '👍' : /lung|pneumo|embol/.test(p) ? '🫁' : /fractur|broken|fibula|tibia|collarbone|clavicle|pelvis|skull|scapula|sternum/.test(p) ? '🦴' : /\bhips?\b/.test(p) ? '🩼' :
      /back|neck|spine|spinal|lumbar|stinger|spasm|rib|chest|thorac/.test(p) ? '🩻' : /ankle|foot|toe|heel|achilles|arch/.test(p) ? '🦶' : /knee|hamstring|quad|calf|thigh|groin|leg|shin|glute/.test(p) ? '🦵' :
      /shoulder|arm|bicep|tricep|elbow|pectoral|\bpec\b/.test(p) ? '💪' : /hand|wrist|finger|thumb/.test(p) ? '✋' : /abdom|oblique|core|stomach|side|appendic/.test(p) ? '🩹' : /\beye\b/.test(p) ? '👁' :
      /ill|covid|flu|virus|personal|non-football/.test(p) ? '🤒' : '🤕';
  }
  function injSide(b) { var m = /\b(left|right)\b/i.exec(b || ''); return m ? m[1][0].toUpperCase() : ''; }
  function injBase(b) { var t = String(b || '').replace(/\b(left|right)\b/ig, '').replace(/\s+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : 'No injury listed'; }
  // opts: { seasons: [{ season, e: [weeks, bodies, bodyIdx], hold: function (w) -> { m, s } | null }], col: function (manager) -> color, cur: slim player entry }
  function bs1(b, i) { return typeof b === 'string' ? b.charAt(i) : b[i]; }
  var INJT = { R: 'IR', P: 'PUP', S: 'Susp', O: 'Out', I: 'Inactive', D: 'Doubtful', Q: 'Questionable' };
  function injView(opts) {
    var last = function (y) { return Number(y) >= 2021 ? 18 : 17; };
    // every season he has a record or was on one of these rosters, healthy ones included
    var held = function (x) { for (var w = 1; w < 19; w++) if (x.hold && x.hold(w)) return true; return false; };
    var S = (opts.seasons || []).filter(function (x) { return x.e || held(x); }).map(function (x) {
      var e = x.e || ['', [], ''], n = last(x.season) - 1, wk = unrle(e[0]).slice(0, n), bs = unrle(e[2]); while (wk.length < n) wk += '.'; return { season: x.season, wk: wk, bodies: e[1] || [], bs: bs, hold: x.hold, bye: x.bye };
    });
    // Inactive with an injury named reads as ruled out; a bye week sitting inside one injury stretch extends it (shown red, not counted as a missed game)
    S.forEach(function (x) {
      var a = x.wk.split(''); x.bx = {};
      var bd = function (i) { var b = x.bs[i]; return b && b !== '.' ? b : ''; };
      var nmAt = function (i) { var b = bd(i); return b ? x.bodies[b.charCodeAt(0) - 97] || '' : ''; };
      for (var i = 0; i < a.length; i++) { var nm = nmAt(i);   // Inactive for an injury is a missed game; a healthy scratch or non-injury reason (~Rest, ~Personal, ...) is not
        if (a[i] === 'I' && nm && nm.charAt(0) !== '~') a[i] = 'O'; else if (a[i] === 'O' && nm.charAt(0) === '~') a[i] = 'I';
        else if ('RP'.indexOf(a[i]) >= 0 && nm.charAt(0) === '~') a[i] = /^~suspension/i.test(nm) ? 'S' : 'I'; }   // a suspension is a missed game; a personal absence is not an injury
      if (x.bye) { var j = x.bye - 1; if (j > 0 && j < a.length - 1 && a[j] === '.' && 'RPSO'.indexOf(a[j - 1]) >= 0 && 'RPSO'.indexOf(a[j + 1]) >= 0 && bd(j - 1) === bd(j + 1)) { a[j] = a[j - 1]; x.bs = x.bs.slice(0, j) + bs1(x.bs, j - 1) + x.bs.slice(j + 1); x.bx[x.bye] = 1; } }
      x.wk = a.join('');
    });
    var h = '', cur = opts.cur || {};
    if (!S.length && !cur.injury_status) { var emp = '<div class="em">No injuries, IR stints or inactive weeks on record for him.</div>'; return opts.split ? { sum: emp, grid: '' } : emp; }
    // episodes: consecutive flagged weeks that name the same injury (or none)
    var eps = [], agg = {}, missedAll = 0, seasonsOut = 0, firstYr = null;
    S.forEach(function (x) {
      var ep = null, miss = 0;
      for (var w = 1; w <= x.wk.length; w++) {
        var ch = x.wk[w - 1], bi = x.bs[w - 1], body = bi && bi !== '.' ? x.bodies[bi.charCodeAt(0) - 97] : '';
        if (ch === '.') { ep = null; continue; }
        if ('RPSO'.indexOf(ch) >= 0 && !x.bx[w]) miss++;
        if (!ep || ep.body !== body) { ep = { season: x.season, body: body, from: w, to: w, miss: 0, worst: ch }; eps.push(ep); }
        ep.to = w; if ('RPSO'.indexOf(ch) >= 0 && !x.bx[w]) ep.miss++; if ('RPSOIDQ'.indexOf(ch) < 'RPSOIDQ'.indexOf(ep.worst)) ep.worst = ch;
      }
      missedAll += miss; if (miss) { seasonsOut++; if (!firstYr || x.season < firstYr) firstYr = x.season; }
    });
    eps.forEach(function (ep) { if (!ep.miss || /^~/.test(ep.body || '')) return; var k = injBase(ep.body), g = agg[k] = agg[k] || { k: k, n: 0, miss: 0, sides: {}, last: ep, ids: [] }; g.n++; g.miss += ep.miss; var sd = injSide(ep.body); if (sd) g.sides[sd] = 1; if (ep.season >= g.last.season) g.last = ep; });
    var list = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.miss - a.miss || b.n - a.n; });
    var yr = function (y) { return '’' + String(y).slice(2); };
    var rangeOf = function (e) { return yr(e.season) + ' W' + (e.from === e.to ? e.from : e.from + '–' + e.to); };
    var conc = list.filter(function (g) { return /concussion|head/i.test(g.k); })[0];
    h += '<div class="ivs">';
    if (cur.injury_status) h += '<div class="ivn"><b>Right now: ' + esc(cur.injury_status) + '</b>' + (cur.injury_body_part ? ' · ' + esc(cur.injury_body_part) : '') + '</div>';
    h += '<div class="ivt"><b>' + missedAll + '</b> game' + (missedAll === 1 ? '' : 's') + ' missed' + (seasonsOut ? ' over <b>' + seasonsOut + '</b> season' + (seasonsOut === 1 ? '' : 's') : '') + (firstYr ? ' since ' + firstYr : '') + '</div>';
    var lastOut = eps.filter(function (e) { return e.miss && !/^~/.test(e.body || ''); }).sort(function (a, b) { return a.season === b.season ? b.from - a.from : (a.season < b.season ? 1 : -1); })[0];
    if (lastOut) h += '<div class="ivl">Last: <b>' + (lastOut.body && injEmoji(lastOut.body) ? injEmoji(lastOut.body) + ' ' : '') + esc(lastOut.body || 'no injury listed') + '</b> · ' + rangeOf(lastOut) + ' · ' + lastOut.miss + ' wk' + (lastOut.miss === 1 ? '' : 's') + ' out</div>';
    if (list.length) h += '<table class="ivg"><thead><tr><th class="l">Injury</th><th>Times</th><th>Wks out</th><th>Last</th></tr></thead><tbody>' + list.map(function (g) {
      var sides = Object.keys(g.sides).sort().join('/'), isC = /concussion|head/i.test(g.k);
      return '<tr' + (isC ? ' class="c"' : '') + '><td class="l">' + (g.k !== 'No injury listed' && injEmoji(g.k) ? '<span class="ive2">' + injEmoji(g.k) + '</span>' : '') + esc(g.k) + (sides ? ' <i>' + sides + '</i>' : '') + '</td><td>' + g.n + '</td><td>' + (g.miss || '–') + '</td><td>' + rangeOf(g.last) + '</td></tr>';
    }).join('') + '</tbody></table>';
    var pp = opts.ppg;
    // points per game by status: started while Questionable/Doubtful vs. started otherwise vs. benched while healthy
    if (pp && (pp.nQ || pp.nB || pp.nBQ)) {
      var tile = function (n, v, lab, c, tip) { return '<div title="' + esc(tip) + '"><b' + (n ? ' style="color:' + c + '"' : '') + '>' + (n ? Number(v).toFixed(2) : '\u2013') + '</b><span>' + lab + '</span><small>' + (n ? n + (n === 1 ? ' game' : ' games') : 'none') + '</small></div>'; };
      h += '<div class="ivh">Points per game</div><div class="ivc ivc2">' + tile(pp.nOk, pp.ppgOk, 'Started<br>healthy', '#4fd18b', 'Points per start in weeks he was not listed') +
        tile(pp.nQ, pp.ppgQ, 'Started<br>Questionable', '#ffc94d', 'Points per start in weeks he was listed Questionable or Doubtful') +
        tile(pp.nB, pp.ppgB, 'Benched<br>healthy', '#9aa4d6', 'Points per week on a bench while healthy (not listed, not ruled out, not on IR, not a bye week)') +
        tile(pp.nBQ, pp.ppgBQ, 'Benched<br>Questionable', '#d6a4b8', 'Points per week on a bench while listed Questionable or Doubtful') + '</div>';
    }
    h += '</div>';
    var sumH = h; h = '';   // the summary and body-part table; the week grid follows (opts.split hands them back separately)
    // stacked seasons, newest first
    var hdr = ''; for (var hw = 1; hw <= 17; hw++) hdr += '<i>' + (hw % 2 ? hw : '') + '</i>';
    h += '<div class="ivr ivhd"><b></b><div class="ivst ivw">' + hdr + '</div><span></span></div>';
    h += S.map(function (x) {
      var out = x.wk.split('').filter(function (c, k) { return 'RPSO'.indexOf(c) >= 0 && !x.bx[k + 1]; }).length;
      var strip = ''; for (var w = 1; w <= x.wk.length; w++) { var c = x.wk[w - 1], bi = x.bs[w - 1], bd = bi && bi !== '.' ? x.bodies[bi.charCodeAt(0) - 97] : '';
        var isBye = x.bye === w && (c === '.' || x.bx[w]);
        strip += '<i' + (isBye ? ' class="bye' + (x.bx[w] ? ' r' : '') + '"' : c !== '.' ? ' style="background:' + INJL[c][1] + '"' : '') + ' data-iv="' + esc(isBye ? 'Bye' + (x.bx[w] ? ' \u00B7 injury continues' : '') : c === '.' ? 'Healthy' : c === 'I' ? 'Inactive' + (bd ? ' - ' + (bd.charAt(0) === '~' ? bd.slice(1) : bd) : ' - healthy scratch') : INJT[c] + (bd && !(c === 'S' && bd.charAt(0) === '~') ? ' - ' + bd : ''))+ '"'
        + '">' + ((c === 'R' || c === 'O') && !isBye ? injEmoji(bd) : c === 'S' && bd.charAt(0) === '~' && !isBye ? '\u26D4' : '') + '</i>'; }
      for (var pw = x.wk.length; pw < 17; pw++) strip += '<i class="e"></i>';
      return '<div class="ivr"><b>' + esc(x.season) + '</b><div class="ivst">' + strip + '</div><span' + (out ? '' : ' class="z"') + '>' + (out ? out + ' wk' + (out === 1 ? '' : 's') : '\u2013') + '</span></div>';
    }).join('') + '<div class="gnote">NFL injury reports and weekly roster status (nflverse). The NFL&rsquo;s final week is left out. Injury names come from the team report, so older weeks can be unspecified.</div>';
    var outBy = {}; S.forEach(function (x) { outBy[x.season] = x.wk.split('').filter(function (c, k) { return 'RPSO'.indexOf(c) >= 0 && !x.bx[k + 1]; }).length; });
    var rowsOut = S.map(function (x) { return { season: x.season, wk: x.wk, bx: x.bx, bye: x.bye, nm: x.wk.split('').map(function (c, i) { var b = x.bs[i]; return b && b !== '.' ? x.bodies[b.charCodeAt(0) - 97] || '' : ''; }) }; });
    return opts.split ? { sum: sumH, grid: h, out: outBy, rows: rowsOut } : sumH + h;
  }
  function injCss() {
    if (document.getElementById('dtf-ivcss')) return;
    var st = document.createElement('style'); st.id = 'dtf-ivcss';
    st.textContent = '.ivs{padding:6px 0 8px}.ivn{font-size:.8rem;color:#ff9a3c;margin-bottom:4px}.ivt{font-size:.95rem;color:#e8eaf6}.ivt b{font-size:1.15rem}.ivl{font-size:.74rem;color:#8f98bb;margin:2px 0 8px}.ivl b{color:#c9cee6}' +
      '.ivg{width:100%;border-collapse:separate;border-spacing:0;font-size:.74rem;background:#171c38;border:1px solid #262b44;border-radius:10px;overflow:hidden}.ivg th{font-size:.58rem;text-transform:uppercase;letter-spacing:.06em;color:#8f98bb;padding:6px 8px;text-align:right;background:#141935;font-weight:700}.ivg td{padding:6px 8px;border-top:1px solid #1d2240;text-align:right;color:#c9cee6;white-space:nowrap;font-variant-numeric:tabular-nums}.ivg .l{text-align:left;color:#fff;font-weight:700}.ivg .l i{font-style:normal;color:#8f98bb;font-weight:700;margin-left:2px}.ivg tr.c td{background:rgba(255,107,107,.12)}.ive2{display:inline-block;width:20px}' +
      '.ivh{margin:10px 0 4px;font-size:.6rem;text-transform:uppercase;letter-spacing:.08em;color:#8f98bb;font-weight:700}.ivc{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.ivc2{grid-template-columns:repeat(2,minmax(0,1fr))}.ivc>div{background:#171c38;border:1px solid #262b44;border-radius:10px;padding:7px 6px;text-align:center}.ivc b{display:block;font-size:1.15rem;color:#fff;font-variant-numeric:tabular-nums}.ivc span{display:block;font-size:.58rem;text-transform:uppercase;letter-spacing:.05em;color:#c9cee6;margin-top:2px;line-height:1.25}.ivc small{display:block;font-size:.58rem;color:#6f79a0;margin-top:2px}' +
      '.ivp{margin:8px 0 0;font-size:.78rem;color:#c9cee6;line-height:1.4}.ivp b{color:#fff}' +
      '.ivr{display:grid;grid-template-columns:38px minmax(0,1fr) 44px;gap:8px;align-items:center;padding:4px 0}.ivr>b{font-size:.8rem;color:#e8eaf6}.ivr>span{font-size:.68rem;font-weight:700;color:#ff9a3c;text-align:right;white-space:nowrap}.ivr>span.z{color:#6f79a0}.ivst{display:grid;grid-template-columns:repeat(17,minmax(0,1fr));gap:2px}.ivst i{height:17px;line-height:17px;font-size:.62rem;text-align:center;border-radius:3px;background:#1d2240;font-style:normal;overflow:hidden}.ivst i.bye{background:repeating-linear-gradient(135deg,rgba(143,152,187,.55) 0 2px,transparent 2px 4px)}.ivst i.bye.r{background:repeating-linear-gradient(135deg,rgba(255,107,107,.85) 0 2px,transparent 2px 4px)}.ivst i.e{background:none;box-shadow:inset 0 0 0 1px #1d2240}.ivhd{padding-bottom:0}.ivw i{height:auto;line-height:1;background:none;font-size:.55rem;color:#8f98bb}' +
      '.ive{display:flex;gap:10px;font-size:.76rem;padding:3px 0;color:#c9cee6}.ive b{flex:none;width:52px;color:#8f98bb}.ive.q{opacity:.62}.ive em{font-style:normal;font-weight:700}.ive u{text-decoration:none;color:#e8eaf6}.ive small{color:#8f98bb}.ive .ivg2{color:#ff9a3c}.ive .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}.ivr~.gnote{margin:8px 0 0;font-size:.62rem;line-height:1.35;color:#8f98bb}';
    document.head.appendChild(st);
    // hover (or tap) a week for the reason
    var tip = document.createElement('div'); tip.id = 'dtf-ivtip'; tip.style.cssText = 'position:fixed;z-index:2147483600;pointer-events:none;background:#0b0e1f;color:#e8eaf6;border:1px solid #3a4160;border-radius:8px;padding:5px 9px;font:600 12px/1.3 system-ui,-apple-system,sans-serif;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,.5);display:none'; document.body.appendChild(tip);
    var tt = 0, show = function (el) { tip.textContent = el.getAttribute('data-iv'); tip.style.display = 'block'; var r = el.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = Math.max(6, r.top - tip.offsetHeight - 8) + 'px'; };
    document.addEventListener('pointerover', function (e) { var el = e.target.closest && e.target.closest('[data-iv]'); if (el) show(el); });
    document.addEventListener('pointerout', function (e) { if (e.target.closest && e.target.closest('[data-iv]')) tip.style.display = 'none'; });
    document.addEventListener('pointerdown', function (e) { var el = e.target.closest && e.target.closest('[data-iv]'); if (el && e.pointerType === 'touch') { show(el); clearTimeout(tt); tt = setTimeout(function () { tip.style.display = 'none'; }, 2200); } });
  }
  function leagueInjuries(lid, pid, M, col) {
    pid = String(pid); injCss();
    return Promise.all([byes(), once('slimP', function () { return get('/data/players_slim.json').catch(function () { return {}; }); }, 3600 * 1000)].concat(M.map(function (r) { return once('inj' + r.season, function () { return get('/data/inj/' + r.season + '.json').catch(function () { return {}; }); }, 3600 * 1000); }))).then(function (a) {
      var q = [], ok = [], bn = [], bq = [];
      M.forEach(function (r, i) { var e = (((a[2 + i] || {}).p) || {})[pid]; if (!e) return; var wk = unrle(e[0]); Object.keys(r.wk).forEach(function (w) { var c = r.wk[w]; if (c.pts == null || Number(w) >= (Number(r.season) >= 2021 ? 18 : 17)) return; var ch = wk[w - 1] || '.'; if (!c.s) { if (ch === 'Q' || ch === 'D') bq.push(Number(c.pts)); else if (ch === '.') bn.push(Number(c.pts)); return; } if (ch === 'D' || ch === 'Q') q.push(Number(c.pts)); else if (ch === '.') ok.push(Number(c.pts)); }); });
      var avg = function (x) { return x.reduce(function (t, v) { return t + v; }, 0) / (x.length || 1); };
      return injView({ split: true, col: col, cur: (a[1] || {})[pid], ppg: q.length || bn.length || bq.length ? { nQ: q.length, ppgQ: avg(q), nOk: ok.length, ppgOk: avg(ok), nB: bn.length, ppgB: avg(bn), nBQ: bq.length, ppgBQ: avg(bq) } : null, seasons: M.map(function (r, i) { return { season: r.season, bye: ((a[0] || {})[r.season] || {})[((a[1] || {})[pid] || {}).team],  e: (((a[2 + i] || {}).p) || {})[pid], hold: function (w) { var c = r.wk[w]; return c ? { m: c.m, s: c.s } : null; } }; }) });
    });
  }
  function seasons(ctx) { var out = [], y = Number(ctx.season) - 1, lo = Math.max(2009, ctx.first || 2021); for (; y >= lo; y--) out.push(String(y)); return out; }

  // ---- league-wide leaderboard (the Players tool): everyone's season totals under this league's scoring
  function applies(c, pos) { var P = pos === 'FB' ? 'RB' : pos; return c[4].indexOf(P) >= 0; }
  // season: '2025', or a range '2022-2025' whose stats are added together (a player's snaps, games and EPA included)
  function leaderboard(lid, season, withAdv) {
    return leagueId(lid).then(function (id) {
      return league(id).then(function (lg) {
        var sc = lg.scoring_settings || {}, cur = String(lg.season || new Date().getFullYear()), key = String(season || cur), m = key.split('-'), y0 = Number(m[0]), y1 = Number(m[m.length - 1]), ys = [];
        for (var y = y0; y <= y1; y++) ys.push(String(y));
        return Promise.all(ys.map(function (y) { return Promise.all([seasonAll(y), once('ps' + y, function () { return get('/data/pstats/' + y + '.json').catch(function () { return null; }); }, 6 * 3600 * 1000), withAdv ? advSeason(y) : null]); })).then(function (pa) {
          var byId = {}, order = [];
          pa.forEach(function (r) {   // oldest first: the newest season's position and team win
            var ps = (r[1] && r[1].p) || {}, av = (r[2] && r[2].p) || {};
            r[0].forEach(function (x) {
              var t = byId[x.id]; if (!t) { t = byId[x.id] = { id: x.id, s: {} }; order.push(t); }
              t.pos = x.pos; t.team = x.team || t.team; t.name = x.name || t.name;
              Object.keys(x.s).forEach(function (k) { if (typeof x.s[k] === 'number' && !/^(pos_)?rank|^pos_rank/.test(k)) t.s[k] = (t.s[k] || 0) + x.s[k]; });
              var ad = av[x.id]; if (ad) Object.keys(ad).forEach(function (k) { t.s['a_' + k] = (t.s['a_' + k] || 0) + ad[k]; });
              var q = ps[x.id]; if (q) { t.s.x_epa = (t.s.x_epa || 0) + q[0]; t.s.x_dpi = (t.s.x_dpi || 0) + q[1]; t.s.x_dpiy = (t.s.x_dpiy || 0) + q[2]; }
            });
          });
          var rows = order.filter(function (x) { return x.pos !== 'FB'; }).map(function (x) { var gp = Number(x.s.gp) || Number(x.s.gms_active) || 0, pts = score(x.s, sc); return { id: x.id, name: x.name || x.id, pos: x.pos, team: x.team, s: x.s, pts: pts, gp: gp, ppg: gp ? pts / gp : 0 }; });
          rows.sort(function (a, b) { return b.pts - a.pts; });
          if (withAdv) { var xr = xrates(rows, sc); rows.forEach(function (r) { r.s._xr = xr; r.s._xp = r.pos; }); }
          return { sc: sc, season: ys.length > 1 ? ys[0] + '-' + ys[ys.length - 1] : ys[0], current: cur, lid: id, rows: rows, rp: lg.roster_positions || [], n: lg.total_rosters || 0, name: lg.name || '' };
        });
      });
    });
  }
  // current roster owner of every rostered player: { playerId: managerName }  (names from Rumble Central's standings)
  function rosterInfo(lid) {
    return leagueId(lid).then(function (id) {
      return once('ri' + id, function () {
        return Promise.all([get(G + '/league/' + id + '/rosters'), get('/SleeperLiveRumbles/rumbles_history.json').catch(function () { return {}; }), get(G + '/league/' + id + '/users').catch(function () { return []; }), get('/data/avatars/index.json').catch(function () { return []; })]).then(function (a) {
          var nm = {}; ((a[1] && a[1].standings) || []).forEach(function (r) { nm[r.roster_id] = r.manager; });
          var un = {}; (a[2] || []).forEach(function (u) { un[u.user_id] = u; });
          var out = {}; (a[0] || []).forEach(function (r) {
            var u = un[r.owner_id] || {}, um = u.metadata || {}, m = nm[r.roster_id] || u.display_name || ('Team ' + r.roster_id), md = r.metadata || {};
            var av = um.avatar || (u.avatar ? 'https://sleepercdn.com/avatars/thumbs/' + u.avatar : ''), hm = /sleepercdn\.com\/uploads\/([0-9a-f]+)$/.exec(av);
            if (hm && (a[3] || []).indexOf(hm[1]) >= 0) av = '/data/avatars/' + hm[1] + '.webp';
            (r.players || []).forEach(function (pid) { out[String(pid)] = { m: m, av: av, team: um.team_name || '', nick: md['p_nick_' + pid] || '' }; });
          });
          return out;
        });
      });
    });
  }
  // current roster owner of every rostered player: { playerId: managerName }  (names from Rumble Central's standings)
  function ownerInfo(lid) { return rosterInfo(lid); }
  function owners(lid) { return rosterInfo(lid).then(function (o) { var r = {}; for (var k in o) r[k] = o[k].m; return r; }); }
  // who has this player right now: { m, av (team logo url), team, nick (the nickname his manager gave him) } or null
  function teamOf(lid, pid) { return rosterInfo(lid).then(function (o) { return o[String(pid)] || null; }); }
  // leaderboard-only derived columns [label, tip, fn, ['*'], positions]
  var rt = function (n, d) { return function (s) { var a = val(s, n), b = val(s, d); return b ? Math.round(10 * a / b) / 10 : null; }; };
  var EXTRA = [
    ['CMP%', 'Completion percentage', function (s) { return s.pass_att ? Math.round(1000 * (s.pass_cmp || 0) / s.pass_att) / 10 : null; }, ['*'], ['QB']], ['Y/A', 'Passing yards per attempt', rt('pass_yd', 'pass_att'), ['*'], ['QB']],
    ['YPC', 'Rushing yards per carry', rt('rush_yd', 'rush_att'), ['*'], SK.concat('QB')],
    ['Y/T', 'Receiving yards per target', rt('rec_yd', 'rec_tgt'), ['*'], SK], ['Y/R', 'Receiving yards per reception', rt('rec_yd', 'rec'), ['*'], SK],
    ['DPI', 'Defensive pass interference penalties drawn (accepted)', function (s) { return s.x_dpi || 0; }, ['*'], ['WR', 'TE', 'RB']], ['DPIY', 'Yards gained from the pass interference penalties he drew', function (s) { return s.x_dpiy || 0; }, ['*'], ['WR', 'TE', 'RB']],
    ['TKL', 'Tackles (skill players: on turnovers and special teams)', function (s) { return val(s, 'tkl') || val(s, 'idp_tkl') || (val(s, 'idp_tkl_solo') + val(s, 'idp_tkl_ast')) || 0; }, ['*'], SK.concat('QB')]
  ];
  // ---- advanced stats (nflverse workload + Next Gen): data/adv/<season>.json holds season sums, data/advw/<season>.json the same per game.
  // Every column is a ratio of two sums (merged into the stat line as a_<key>), so any range of seasons just adds up. [label, tip, fn, ['*'], positions, group, lower-is-better]
  var rd = function (v, n) { var m = Math.pow(10, n); return Math.round(v * m) / m; }, AV = function (s, k) { return typeof s['a_' + k] === 'number' ? s['a_' + k] : 0; };
  var ratio = function (n, d, mul, dec) { return function (s) { var b = AV(s, d); return b ? rd(AV(s, n) / b * mul, dec) : null; }; };
  // Expected fantasy points from volume: his pass attempts, carries and targets, each at the league-average fantasy value of that opportunity for his position
  // (the rates come from every player in the same seasons, in this league's scoring). +/- is what he actually scored from passing, rushing and receiving, minus that.
  function xrates(all, sc) {
    var g = { P: {}, R: {}, C: {} }; Object.keys(sc).forEach(function (k) { var w = sc[k]; if (typeof w !== 'number' || !w) return; if (/^(pass_|bonus_pass)/.test(k)) g.P[k] = w; else if (/^(rush_|bonus_rush)/.test(k)) g.R[k] = w; else if (k === 'rec' || /^(rec_|bonus_rec)/.test(k)) g.C[k] = w; });
    var t = {}; (all || []).forEach(function (x) { var q = t[x.pos] = t[x.pos] || { pa: 0, ra: 0, tg: 0, ps: 0, rs: 0, cs: 0 }, s = x.s || {}; q.pa += s.pass_att || 0; q.ra += s.rush_att || 0; q.tg += s.rec_tgt || 0; q.ps += score(s, g.P); q.rs += score(s, g.R); q.cs += score(s, g.C); });
    var o = { g: g, att: {}, car: {}, tgt: {} }; ['QB', 'RB', 'WR', 'TE'].forEach(function (p) { var q = t[p]; if (!q) return; o.att[p] = q.pa ? q.ps / q.pa : 0; o.car[p] = q.ra ? q.rs / q.ra : 0; o.tgt[p] = q.tg ? q.cs / q.tg : 0; });
    return o;
  }
  var XR = {};
  function xfp(s) { var x = s._xr, p = s._xp; if (!x || !x.att) return null; return (s.pass_att || 0) * (x.att[p] || 0) + (s.rush_att || 0) * (x.car[p] || 0) + (s.rec_tgt || 0) * (x.tgt[p] || 0); }
  var ADV = [
    ['xFP', 'Expected fantasy points from his volume: attempts, carries and targets at the league-average value of each for his position', function (s) { var v = xfp(s); return v == null ? null : rd(v, 1); }, ['*'], ['QB', 'RB', 'WR', 'TE'], 'EXPECTED'],
    ['+/-', 'Fantasy points from passing, rushing and receiving above (+) or below (-) expected for his volume', function (s) { var v = xfp(s); if (v == null) return null; var x = s._xr; return rd(score(s, x.g.P) + score(s, x.g.R) + score(s, x.g.C) - v, 1); }, ['*'], ['QB', 'RB', 'WR', 'TE'], 'EXPECTED'],
    ['EPA', 'Expected points added on every play he was the passer, runner or target on (nflverse): passing plus rushing for a QB, rushing plus receiving for everyone else', function (s) { var P = AV(s, 'pe'), R = AV(s, 'rep'), T = AV(s, 're'); return AV(s, 'sn') ? rd(P + R + T, 1) : null; }, ['*'], ['QB', 'RB', 'WR', 'TE'], 'EXPECTED'],
    ['Succ Play', 'Successful plays: plays he was the passer, runner or target on that gained enough for the down (nflverse). SR% is this divided by all of his plays', function (s) { return AV(s, 'sn') ? AV(s, 'sc') : null; }, ['*'], ['QB', 'RB', 'WR', 'TE'], 'EXPECTED'],
    ['Succ %', 'Success rate: share of the plays he was the passer, runner or target on that gained enough for the down (nflverse)', function (s) { var d = AV(s, 'sn'); return d ? rd(100 * AV(s, 'sc') / d, 1) : null; }, ['*'], ['QB', 'RB', 'WR', 'TE'], 'EXPECTED'],
    ['AY/A', 'Air yards per pass attempt', ratio('pay', 'pa', 1, 1), ['*'], ['QB'], 'PASSING'], ['EPA/A', 'Passing EPA per attempt', ratio('pe', 'pa', 1, 2), ['*'], ['QB'], 'PASSING'],
    ['CPOE', 'Completion percentage over expected (nflverse)', ratio('pcp', 'pa', 1, 1), ['*'], ['QB'], 'PASSING'], ['PACR', 'Passing air conversion ratio: passing yards per air yard', ratio('pyd', 'pay', 1, 2), ['*'], ['QB'], 'PASSING'],
    ['SK%', 'Sack rate: sacks per dropback (lower is better)', function (s) { var d = AV(s, 'pa') + AV(s, 'sk'); return d ? rd(100 * AV(s, 'sk') / d, 1) : null; }, ['*'], ['QB'], 'PASSING', true],
    // team defense units: what the offense did against this defense (nflverse play by play, PFR, and Next Gen Stats measured on the opposing passers, runners and receivers)
    ['EPA/D', 'EPA per dropback allowed (nflverse): lower is better', ratio('dpe', 'dp', 1, 2), ['*'], ['DEF'], 'PASS D'], ['CPOE', 'Completion percentage over expected allowed to opposing passers (nflverse): lower is better', ratio('dcp', 'dcn', 1, 1), ['*'], ['DEF'], 'PASS D'],
    ['RTG', 'Passer rating allowed on throws at its defenders (Pro Football Reference): lower is better', function (s) { var a = AV(s, 'pft'); if (!a) return null; var c = AV(s, 'pfc'), cl = function (x) { return Math.max(0, Math.min(2.375, x)); }; return rd((cl((c / a - .3) * 5) + cl((AV(s, 'pfy') / a - 3) * .25) + cl(AV(s, 'pftd') / a * 20) + cl(2.375 - AV(s, 'pfi') / a * 25)) / 6 * 100, 1); }, ['*'], ['DEF'], 'PASS D'],
    ['SK%', 'Sacks per opposing dropback: higher is better', function (s) { var d = AV(s, 'dp'); return d ? rd(100 * AV(s, 'dsk') / d, 1) : null; }, ['*'], ['DEF'], 'PASS RUSH'], ['QBH%', 'QB hits per opposing dropback: higher is better', function (s) { var d = AV(s, 'dp'); return d ? rd(100 * AV(s, 'dqh') / d, 1) : null; }, ['*'], ['DEF'], 'PASS RUSH'],
    ['PRS%', 'Pressures per opposing dropback (Pro Football Reference credits): higher is better', function (s) { var d = AV(s, 'dp'); return d ? rd(100 * AV(s, 'ppr') / d, 1) : null; }, ['*'], ['DEF'], 'PASS RUSH'],
    ['EPA/R', 'EPA per rush allowed (nflverse): lower is better', ratio('dre', 'dr', 1, 2), ['*'], ['DEF'], 'RUN D'], ['MTK%', 'Missed tackles per tackle attempt (Pro Football Reference): lower is better', function (s) { var d = AV(s, 'dtk') + AV(s, 'dmt'); return d ? rd(100 * AV(s, 'dmt') / d, 1) : null; }, ['*'], ['DEF'], 'RUN D'],
    ['Succ %', 'Success rate allowed on all plays (nflverse): lower is better', function (s) { var d = AV(s, 'dn'); return d ? rd(100 * AV(s, 'dsu') / d, 1) : null; }, ['*'], ['DEF'], 'ALL PLAYS'], ['XPL%', 'Explosive plays allowed (20+ yard passes, 10+ yard runs) per play: lower is better', function (s) { var d = AV(s, 'dn'); return d ? rd(100 * (AV(s, 'dxp') + AV(s, 'dxr')) / d, 1) : null; }, ['*'], ['DEF'], 'ALL PLAYS'],
    ['3D%', 'Third-down conversion rate allowed: lower is better', function (s) { var d = AV(s, 'd3a'); return d ? rd(100 * AV(s, 'd3c') / d, 1) : null; }, ['*'], ['DEF'], 'ALL PLAYS'],
    ['TTT', 'Average time to throw of the passers it faced, seconds (Next Gen Stats): higher is better', ratio('uttt', 'uq', 1, 2), ['*'], ['DEF'], 'NEXT GEN'], ['SEP', 'Average separation its coverage allowed at the catch, yards (Next Gen Stats): lower is better', ratio('usep', 'ut', 1, 1), ['*'], ['DEF'], 'NEXT GEN'],
    ['YAC+', 'Yards after the catch above expected allowed per reception (Next Gen Stats): lower is better', ratio('uyoe', 'urc', 1, 2), ['*'], ['DEF'], 'NEXT GEN'], ['RYOE/A', 'Rush yards over expected allowed per carry (Next Gen Stats): lower is better', ratio('uryoe', 'ur', 1, 2), ['*'], ['DEF'], 'NEXT GEN'],
    ['EFF', 'Opposing rushing efficiency, yards traveled per yard gained (Next Gen Stats): higher is better for the defense', ratio('ueff', 'ur', 1, 2), ['*'], ['DEF'], 'NEXT GEN'], ['8+%', 'Share of opposing carries run against a stacked box of eight or more (Next Gen Stats)', ratio('ustk', 'ur', 1, 1), ['*'], ['DEF'], 'NEXT GEN'],
    ['TTT', 'Average time to throw, seconds (Next Gen Stats)', ratio('nttt', 'nq', 1, 2), ['*'], ['QB'], 'NEXT GEN'], ['CAY', 'Average completed air yards (Next Gen Stats)', ratio('ncay', 'nq', 1, 1), ['*'], ['QB'], 'NEXT GEN'],
    ['IAY', 'Average intended air yards (Next Gen Stats)', ratio('niay', 'nq', 1, 1), ['*'], ['QB'], 'NEXT GEN'], ['AGG', 'Aggressiveness: share of throws into tight coverage (Next Gen Stats)', ratio('nagg', 'nq', 1, 1), ['*'], ['QB'], 'NEXT GEN'],
    ['xCMP%', 'Expected completion percentage (Next Gen Stats)', ratio('nxc', 'nq', 1, 1), ['*'], ['QB'], 'NEXT GEN'],
    ['CAR%', 'Share of his team\u2019s carries', ratio('ca', 'tca', 100, 1), ['*'], ['RB'], 'WORKLOAD'], ['TGT%', 'Share of his team\u2019s targets', ratio('tg', 'ttg', 100, 1), ['*'], SK, 'WORKLOAD'],
    ['AY%', 'Share of his team\u2019s air yards', ratio('ay', 'tay', 100, 1), ['*'], ['WR', 'TE'], 'WORKLOAD'],
    ['WOPR', 'Weighted opportunity rating: 1.5 x target share + 0.7 x air-yards share', function (s) { var t = AV(s, 'ttg'), y = AV(s, 'tay'); return t && y ? rd(1.5 * AV(s, 'tg') / t + 0.7 * AV(s, 'ay') / y, 2) : null; }, ['*'], ['WR', 'TE'], 'WORKLOAD'],
    ['EPA/C', 'Rushing EPA per carry', ratio('rep', 'ca', 1, 2), ['*'], ['RB'], 'EFFICIENCY'], ['RACR', 'Receiver air conversion ratio: receiving yards per air yard', ratio('ryd', 'ay', 1, 2), ['*'], ['WR', 'TE'], 'EFFICIENCY'],
    ['EPA/T', 'Receiving EPA per target', ratio('re', 'tg', 1, 2), ['*'], SK, 'EFFICIENCY'], ['YAC/R', 'Yards after the catch per reception', function (s) { var r = val(s, 'rec'); return r ? rd(AV(s, 'yac') / r, 1) : null; }, ['*'], SK, 'EFFICIENCY'],
    ['RYOE', 'Rush yards over expected (Next Gen Stats)', function (s) { return AV(s, 'nr') ? rd(AV(s, 'nryoe'), 1) : null; }, ['*'], ['RB'], 'NEXT GEN'], ['RYOE/A', 'Rush yards over expected per carry (Next Gen Stats)', ratio('nryoe', 'nr', 1, 2), ['*'], ['RB'], 'NEXT GEN'],
    ['EFF', 'Rushing efficiency (Next Gen Stats): yards traveled per yard gained, lower is better', ratio('neff', 'nr', 1, 2), ['*'], ['RB'], 'NEXT GEN', true], ['8+%', 'Share of carries into a stacked box of eight or more defenders (Next Gen Stats)', ratio('nstk', 'nr', 1, 1), ['*'], ['RB'], 'NEXT GEN'],
    ['SEP', 'Average separation from the nearest defender at the catch, yards (Next Gen Stats)', ratio('nsep', 'nt', 1, 1), ['*'], SK, 'NEXT GEN'], ['CUSH', 'Average cushion at the snap, yards (Next Gen Stats)', ratio('ncush', 'nt', 1, 1), ['*'], ['WR', 'TE'], 'NEXT GEN'],
    ['IAY', 'Average intended air yards per target (Next Gen Stats)', ratio('niayr', 'nt', 1, 1), ['*'], ['WR', 'TE'], 'NEXT GEN'], ['YAC+', 'Yards after the catch above expected, per reception (Next Gen Stats)', ratio('nyoe', 'nrc', 1, 2), ['*'], SK, 'NEXT GEN']
  ];
  var ADVORD = {
    QB: ['xFP', '+/-', 'EPA', 'Succ Play', 'Succ %', 'AY/A', 'EPA/A', 'CPOE', 'PACR', 'SK%', 'TTT', 'CAY', 'IAY', 'AGG', 'xCMP%'], RB: ['xFP', '+/-', 'EPA', 'Succ Play', 'Succ %', 'CAR%', 'TGT%', 'EPA/C', 'EPA/T', 'YAC/R', 'RYOE', 'RYOE/A', 'EFF', '8+%', 'SEP', 'YAC+'],
    WR: ['xFP', '+/-', 'EPA', 'Succ Play', 'Succ %', 'TGT%', 'AY%', 'WOPR', 'RACR', 'EPA/T', 'YAC/R', 'SEP', 'CUSH', 'IAY', 'YAC+'], TE: ['xFP', '+/-', 'EPA', 'Succ Play', 'Succ %', 'TGT%', 'AY%', 'WOPR', 'RACR', 'EPA/T', 'YAC/R', 'SEP', 'CUSH', 'IAY', 'YAC+'],
    DEF: ['EPA/D', 'CPOE', 'RTG', 'SK%', 'QBH%', 'PRS%', 'EPA/R', 'MTK%', 'Succ %', 'XPL%', '3D%', 'TTT', 'SEP', 'YAC+', 'RYOE/A', 'EFF', '8+%'],
    '': ['xFP', '+/-', 'EPA', 'Succ Play', 'Succ %', 'CAR%', 'TGT%', 'WOPR', 'EPA/A', 'CPOE', 'RYOE', 'SEP']
  };
  function advCols(pos) {
    var P = pos === 'FB' ? 'RB' : pos, o = ADVORD[P || ''] || [];
    return o.map(function (l) { return ADV.filter(function (c) { return c[0] === l && (!P || c[4].indexOf(P) >= 0); })[0]; }).filter(Boolean);
  }
  function advSeason(y) { return once('adv' + y, function () { return get('/data/adv/' + y + '.json').catch(function () { return null; }); }, 6 * 3600 * 1000); }
  function advWeeks(y) { return once('advw' + y, function () { return get('/data/advw/' + y + '.json').catch(function () { return null; }); }, 6 * 3600 * 1000); }
  // names that get cut off: the common nickname (same list Rumble Central's cards use) or just the last name
  var NICK = { 'amon-ra st brown': 'ARSB', 'jaxson smith-njigba': 'JSN', 'jaxon smith-njigba': 'JSN', 'marvin harrison': 'MHJ', 'christian mccaffrey': 'CMC', 'brian thomas': 'BTJ' };
  function shortName(name) {
    var k = String(name || '').toLowerCase().replace(/\./g, '').replace(/\s+(jr|sr|ii|iii|iv)$/, '').trim();
    if (NICK[k]) return NICK[k];
    var t = String(name || '').replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(' '); return t[t.length - 1] || name;
  }
  var ALLSET = ['PYD', 'PTD', 'RYD', 'RTD', 'REC', 'YD', 'TD', '1st D'];
  // ALL view: just the headline passing / rushing / receiving numbers. A position view: every stat that position has, scored or not, plus per-play rates
  function lbColumns(pos, sc) {
    var fdOk = function (c) { if (c[0] === 'FR' && c[4].indexOf('DEF') < 0) return false; return (c[0] !== '1st D' && c[0] !== 'BON') || c[3].some(function (k) { return typeof sc[k] === 'number' && sc[k] !== 0; }); };
    if (!pos) return COLS.filter(function (c) { return ALLSET.indexOf(c[0]) >= 0 && c[4].indexOf('DEF') < 0 && c[4].indexOf('K') < 0 && fdOk(c); }).sort(function (a, b) { return (b[0] === '1st D') - (a[0] === '1st D'); });
    var P = pos === 'FB' ? 'RB' : pos, ORD = { QB: ['', 'PASSING', 'RUSHING'], RB: ['', 'RUSHING', 'RECEIVING'], WR: ['', 'RECEIVING', 'RUSHING'], TE: ['', 'RECEIVING', 'RUSHING'] }[P] || [], rest = ['RETURNS', 'MISC'];
    function rank(c) { var g = groupOf(c, P), i = ORD.indexOf(g); return i >= 0 ? i : ORD.length + Math.max(0, rest.indexOf(g)); }
    return COLS.concat(EXTRA).map(function (c, i) { return { c: c, i: i }; }).filter(function (x) { return x.c[4].indexOf(P) >= 0 && fdOk(x.c); }).sort(function (a, b) { return rank(a.c) - rank(b.c) || a.i - b.i; }).map(function (x) { return x.c; });
  }
  // the table: rank, name (+ manager), games, FPTS, PPG, (snap share), then the stat columns. pos '' = all positions.
  // sort = { k: 'pts' | 'ppg' | 'gp' | 'snp' | 'name' | a column label, d: 1 | -1 }
  function lbTable(lbd, pos, own, q, limit, sort, adv, minGp) {
    var flex = pos === 'FLEX', sflex = pos === 'SFLEX', inPos = function (r) { return !pos || (sflex ? r.pos === 'QB' || r.pos === 'RB' || r.pos === 'WR' || r.pos === 'TE' : flex ? r.pos === 'RB' || r.pos === 'WR' || r.pos === 'TE' : r.pos === pos); }, rkPts = {}, rkN = 0;
    var maxGp = 0; lbd.rows.forEach(function (r) { if (inPos(r)) maxGp = Math.max(maxGp, r.gp || 0); });
    lbd.rows.forEach(function (r) { if (inPos(r) && (r.gp || 0) >= (minGp || 0)) rkPts[r.id] = ++rkN; });   // ranks count only the players who pass the games filter   // the # column is the finish in fantasy points (lbd.rows is already in that order), whatever the table is sorted by or searched for
    var rows = lbd.rows.filter(function (r) { return inPos(r) && (r.gp || 0) >= (minGp || 0) && (!q || r.name.toLowerCase().indexOf(q) >= 0); });
    adv = adv && pos !== 'K';
    var total = rows.length, cols = adv ? advCols(flex ? 'WR' : sflex ? '' : pos) : lbColumns(flex ? 'WR' : sflex ? '' : pos, lbd.sc).filter(function (c) { return !(flex && c[0] === 'EPA'); }), P = flex ? 'WR' : (sflex ? 'ALL' : (pos || 'ALL')), snp = pos === 'RB' || pos === 'WR' || pos === 'TE' || flex, xc = null;
    if (adv) cols = cols.filter(function (c) { if (c[0] === 'xFP') { xc = c; return false; } return true; });   // xFP sits in the FANTASY block, between FPTS and PPG
    rows.forEach(function (r) { r._snp = r.s.off_snp && r.s.tm_off_snp ? Math.round(100 * r.s.off_snp / r.s.tm_off_snp) : null; });
    var k = sort && sort.k || 'pts', d = sort && sort.d || -1, ci = -1;
    cols.forEach(function (c, j) { if (c[0] === k) ci = j; });
    if (k === 'snp' && !snp) k = 'pts';
    if (k === 'xFP' && xc) ci = -2;
    if (ci < 0 && ci !== -2 && ['pts', 'ppg', 'gp', 'snp', 'name'].indexOf(k) < 0) { k = 'pts'; d = -1; }
    var key = function (r) { return k === 'pts' ? r.pts : k === 'ppg' ? r.ppg : k === 'gp' ? r.gp : k === 'snp' ? r._snp : k === 'name' ? r.name.toLowerCase() : ci === -2 ? (applies(xc, r.pos) ? cell(xc, r.s) : null) : (applies(cols[ci], r.pos) ? cell(cols[ci], r.s) : null); };
    rows.sort(function (a, b) { var x = key(a), y = key(b); if (x == null && y == null) return b.pts - a.pts; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * d || b.pts - a.pts; });
    rows = rows.slice(0, limit || 80);
    var groups = [];
    cols.forEach(function (c) { var g = groupOf(c, P), L = groups[groups.length - 1]; if (L && L.g === g) L.n++; else groups.push({ g: g, n: 1 }); });
    var gbf = cols.map(function (c, j) { return j === 0 || groupOf(c, P) !== groupOf(cols[j - 1], P); });
    var cv = cols.map(function (c) { return rows.map(function (r) { return applies(c, r.pos) ? cell(c, r.s) : null; }); });
    var xv = xc ? rows.map(function (r) { return applies(xc, r.pos) ? cell(xc, r.s) : null; }) : null, ppgv = rows.map(function (r) { return r.ppg; }), ptv = rows.map(function (r) { return r.pts; }), sv = rows.map(function (r) { return r._snp; });
    var th = function (key2, label, tip, cls) { var on = key2 === k; return '<th data-k="' + esc(key2) + '"' + (cls ? ' class="' + cls + (on ? ' on' : '') + '"' : on ? ' class="on"' : '') + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + label + (on ? (d > 0 ? ' &#9650;' : ' &#9660;') : '') + '</th>'; };
    var h = '<div class="gl lb"><table><thead><tr class="gg"><th class="s1"></th><th class="s2"></th><th colspan="' + (3 + (snp ? 1 : 0) + (xc ? 1 : 0)) + '">FANTASY</th>' + groups.map(function (g) { return '<th class="gb" colspan="' + g.n + '">' + esc(g.g) + '</th>'; }).join('') + '</tr>' +
      '<tr><th class="s1">#</th>' + th('name', 'PLAYER', '', 's2') + th('gp', 'GP', '', 'gp') + th('pts', 'FPTS') + (xc ? th('xFP', 'xFP', xc[1]) : '') + th('ppg', 'PPG') + (snp ? th('snp', 'SNP%', 'Share of his team&rsquo;s offensive snaps while active') : '') + cols.map(function (c, j) { return th(c[0], hl(c[0]), c[1], gbf[j] ? 'gb' : ''); }).join('') + '</tr></thead><tbody>';
    var PCOL = { QB: '#ff6b6b', RB: '#4ade80', WR: '#60a5fa', TE: '#facc15', K: '#c084fc', DEF: '#d6a06b' };
    rows.forEach(function (r, i) {
      var mo = own && own[r.id], mg = mo && (mo.m || mo), mav = mo && mo.av;
      h += '<tr data-id="' + esc(r.id) + '" data-n="' + esc(r.name) + '" data-pos="' + esc(r.pos) + '" data-team="' + esc(r.team) + '"><td class="s1">' + (rkPts[r.id] || i + 1) + '</td><td class="s2 pl' + (mav ? ' lg' : '') + '"' + (mav ? ' style="--lg:url(\'' + esc(mav) + '\')" title="' + esc(mg) + '"' : '') + '><span class="pn" data-s="' + esc(rip(r.id) + shortName(r.name)) + '" style="color:' + (PCOL[r.pos] || '#e8eaf6') + '">' + esc(rip(r.id) + r.name) + '</span>' + (mg && !mav ? '<small>' + esc(mg) + '</small>' : '') + '</td>' +
        '<td class="n f gp">' + r.gp + '</td><td class="n' + shade(ptv, i, 1) + '">' + fmtP(r.pts) + '</td>' + (xc ? (xv[i] == null ? '<td class="n d"></td>' : '<td class="n' + shadeR(xc, xv, i, 1, false) + '">' + fmt(xv[i]) + '</td>') : '') + '<td class="n' + shade(ppgv, i, 1) + '">' + fmtP(r.ppg) + '</td>' + (snp ? (sv[i] == null ? '<td class="n d"></td>' : '<td class="n' + shade(sv, i, 1) + '">' + sv[i] + '</td>') : '');
      cols.forEach(function (c, j) { var v = cv[j][i]; h += v == null ? '<td class="n d' + (gbf[j] ? ' gb' : '') + '"></td>' : '<td class="n' + (gbf[j] ? ' gb' : '') + shadeR(c, cv[j], i, colSign(c, lbd.sc), c[0] === 'FL' || (!!c[6] && !LOWER[c[0]])) + '">' + fmt(v) + '</td>'; });
      h += '</tr>';
    });
    return { maxGp: maxGp, html: h + '</tbody></table></div>', total: total, shown: rows.length, sort: { k: k, d: d } };
  }
  // after the table is in the page: swap any name that doesn't fit for its short form
  function rip(id) { return window.DTFRip ? window.DTFRip.pre(id) : ''; }
  function fitNames(root) { [].forEach.call(root.querySelectorAll('.gl.lb .pn[data-s]'), function (n) { if (n.scrollWidth > n.clientWidth + 1) n.textContent = n.getAttribute('data-s'); }); }
  function seasonList(cur) { var out = [], y = Number(cur); for (; y >= 2021; y--) out.push(String(y)); return out; }
  (function () { try { if (!document.getElementById('dtf-mont')) { var l = document.createElement('link'); l.id = 'dtf-mont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800&family=Outfit:wght@500;600;700&display=swap'; document.head.appendChild(l); } } catch (e) {} })();
  var CSS = '.sxt{display:flex;justify-content:flex-end;margin:0 0 5px}.sxt button{font:inherit;font-size:.66rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;padding:3px 9px;border:1px solid #333b50;background:#11152b;color:#95a2c6;cursor:pointer}.sxt button:first-child{border-radius:7px 0 0 7px}.sxt button:last-child{border-radius:0 7px 7px 0;border-left:0}.sxt button[aria-pressed=true]{background:#ea8a3b;border-color:#ea8a3b;color:#11152b}' +
    '.gl{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -12px;padding:0 6px 2px 4px;overscroll-behavior-x:contain}.gl table{border-collapse:separate;border-spacing:2px 2px;font-size:.7rem;font-weight:600;font-variant-numeric:tabular-nums;min-width:100%;font-family:Outfit,Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}' +
    '.gl th{font-size:.72rem;font-weight:700;letter-spacing:.02em;color:#fff;text-align:center;padding:4px 2px;white-space:nowrap;background:#11152b;text-transform:uppercase}' +
    '.gl tr.gg th{font-size:.82rem;font-weight:700;letter-spacing:.02em;color:#fff;padding:6px 2px 4px;border-bottom:0}' +
    '.gl td{padding:0 1px;box-sizing:border-box;width:38px;min-width:38px;height:20px;line-height:20px;text-align:center;border-radius:3px;font-weight:600;font-size:.7rem;letter-spacing:0;background:#333b50;color:#8a93aa;white-space:nowrap}.gl td.n{color:#454850}.gl td.n.f{background:#cdd0d8}' +
    '.gl td.s1,.gl td.s2{background:#11152b;color:#95a2c6;width:auto;min-width:0;border-radius:0;font-weight:600}.gl td.s2{font-weight:600;color:#ea8a3b;font-size:.7rem}.gl td.s2.gmk{cursor:pointer;text-decoration:underline dotted;text-underline-offset:2px}.gl td.s2.gmk:hover{text-decoration:underline}.gl td.s2.og{color:#6fd07a}.gl td.s2.oy{color:#ffa24a}.gl td.s2.or{color:#ff7d6e}.gl td.s2.rk{display:table-cell}.gl td.s2.rk.g{background:#a6d68a;color:#11152b}.gl td.s2.rk.y{background:#f6e29a;color:#11152b}.gl td.s2.rk.r{background:#ecaaa8;color:#11152b}.gl td.s2.bye{color:#c9cee6}.gl td.s2.up{color:#8f98bb}' +
    '.gl th.s1,.gl td.s1{position:sticky;left:0;z-index:2;width:20px;min-width:20px;padding:0 2px;box-shadow:-4px 0 0 #11152b,3px 0 0 #11152b}.gl th.s2,.gl td.s2{position:sticky;left:23px;z-index:2;width:36px;min-width:36px;padding:0 2px}' +
    '.gl:not(.lb) th.s3,.gl:not(.lb) td.s3{position:sticky;left:65px;z-index:2;box-shadow:3px 0 0 #11152b,-2px 0 0 #11152b}.gl:not(.lb) th.s3{background:#11152b}' +
    '.gl td.g{background:#a6d68a}.gl td.y{background:#f6e29a}.gl td.r{background:#ecaaa8}.gl td.n:not(.g):not(.y):not(.r):not(.f):not(.d){background:#cdd0d8}.gl td.n.d{background:#333b50;color:#8a93aa}.gl td.n.bye{background:#a4a6ab}.gl td.n[colspan]{background:#333b50}' +
    '.gl td.n.f,.gl td.n.fp{width:38px;min-width:38px}.gl td.gb,.gl th.gb{border-left:8px solid #11152b;background-clip:padding-box}.gl th.gb{border-left-color:#11152b}.lh{margin-top:6px}.lhs{border-top:1px solid #262b44;padding:8px 2px}.lhy{display:flex;justify-content:space-between;align-items:baseline;font-weight:800;font-size:.9rem;color:#e8eaf6;margin-bottom:4px}.lhy span{font-size:.7rem;font-weight:700;color:#ffa24a}.lhe{display:flex;gap:10px;font-size:.78rem;padding:3px 0;color:#c9cee6}.lhe b{flex:none;width:52px;color:#8f98bb;font-weight:700}.lhe .dot,.lht .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}.lhstrip{display:flex;gap:2px;margin:2px 0 6px}.lhstrip i{flex:1;height:10px;border-radius:2px;background:#1d2240}.lhk{flex-wrap:nowrap;gap:0 7px;font-size:.58rem;white-space:nowrap;overflow-x:auto}.lhk i{width:8px;height:8px;margin-right:3px}.lhe.q{opacity:.65}.lhc{font-style:normal;font-weight:700}.lhb2{color:#8f98bb}.lhx{font-style:normal;color:#ff9a3c;font-weight:700}.lhi{padding:8px 2px;font-size:.8rem;color:#c9cee6}.lhi b{color:#ff9a3c}.lh3{margin:12px 0 6px;font-size:.66rem;letter-spacing:.07em;text-transform:uppercase;color:#8f98bb}.lh3 span{text-transform:none;letter-spacing:0}.tlh,.tlr{display:flex;gap:2px;align-items:center}.tlh span{flex:1;font-size:.55rem;text-align:center;color:#8f98bb}.tlh span:first-child,.tlr b{flex:none;width:22px;font-size:.62rem;color:#8f98bb;text-align:left}.tlr{margin-top:3px}.tlr i{flex:1;height:16px;border-radius:3px;background:#1d2240}.tlr i.s{background:var(--c)}.tlr i.b{background:color-mix(in srgb,var(--c) 30%,transparent)}.tlr i.off{opacity:.3}.key{display:flex;gap:12px;margin:8px 0;font-size:.62rem;color:#8f98bb}.key i{display:inline-block;width:10px;height:10px;border-radius:2px;background:#8f98bb;margin-right:4px}.key i.b{background:#3a4160}.lhw{overflow-x:auto}.lht{width:100%;border-collapse:collapse;font-size:.72rem}.lht th{font-size:.58rem;text-transform:uppercase;letter-spacing:.05em;color:#8f98bb;padding:4px 5px;text-align:right}.lht td{padding:5px;border-top:1px solid #1d2240;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.lht .l{text-align:left}.gnote{margin:6px 2px 0;font-size:.62rem;line-height:1.35;color:#8f98bb}.gnote .gg2{color:#9fd88a}.gnote .yy2{color:#f0d27a}.gnote .rr2{color:#f09a98}' +
    '.gl tr.tot td.n.g{background:#a6d68a}.gl tr.tot td.n.y{background:#f6e29a}.gl tr.tot td.n.r{background:#ecaaa8}' +
    '.gl tr.tot td.n,.gl tr.tot td.n:not(.g):not(.y):not(.r):not(.f):not(.d){background:#e6e8f4;color:#11152b;font-weight:800}.gl tr.tot td.s1{font-size:.58rem;font-weight:800;color:#8f98bb}' +
    '.gl th.yr{width:auto;min-width:59px;text-align:left;padding:4px 2px 3px 4px;font-size:.82rem;letter-spacing:.04em;color:#e8eaf6;border-bottom:0}.gh{margin:8px 0 2px;font-size:.8rem;font-weight:800;color:#e8eaf6;letter-spacing:.04em}' +
    '.rk .lk{cursor:pointer;-webkit-tap-highlight-color:transparent}.rk .lk:active{background:#232a4d}.rk .lk:focus-visible{outline:2px solid #f0914a}.rk{display:flex;gap:6px;margin:6px 0 0}.rk div{flex:1;border:1px solid #262b44;border-radius:8px;padding:3px 4px;text-align:center;background:#171c36;font-size:.56rem;font-weight:800;letter-spacing:.05em;color:#8f98bb;white-space:nowrap}.rk b{display:block;font-size:.85rem;color:#fff;letter-spacing:0;line-height:1.15}' +
    '.pv{margin-top:8px}.pv details{border-top:1px solid #262b46}.pv summary{cursor:pointer;list-style:none;padding:8px 2px;font-size:.8rem;font-weight:800;color:#e8eaf6;letter-spacing:.04em;display:flex;justify-content:space-between}.pv summary::-webkit-details-marker{display:none}.pv summary:after{content:"VIEW";font-size:.62rem;color:#5f9bff}.pv details[open] summary:after{content:"HIDE"}' +
    '.gl.lb{margin:0;padding:0 4px 8px}.gl.lb td.s2.pl{display:table-cell;text-align:left;width:auto;min-width:92px;max-width:104px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e8eaf6;padding:0 6px 0 2px;cursor:pointer}.gl.lb td.pl i{display:inline-block;font-style:normal;min-width:26px;margin-right:5px;padding:0 3px;border-radius:3px;text-align:center;font-size:.56rem;line-height:15px;color:#fff;vertical-align:1px}' +
    '.gl.lb th.s1,.gl.lb td.s1{width:17px;min-width:17px;max-width:17px;padding:0;font-size:.56rem;text-align:center;overflow:hidden;white-space:nowrap;letter-spacing:-.02em;box-shadow:-3px 0 0 #11152b,2px 0 0 #11152b}.gl.lb th.s2,.gl.lb td.s2{left:19px}' +
    '.gl.lb td.pl.lg::before{content:"";position:absolute;inset:0;background:var(--lg) center/100% 100% no-repeat;opacity:.3;pointer-events:none}.gl.lb td.pl.lg .pn{position:relative;text-shadow:0 1px 5px #000,0 0 3px #000}@media(min-width:900px){.gl.lb td.s2.pl{min-width:0!important;max-width:none!important;width:1%!important;padding-right:14px!important}.gl.lb th.s2{min-width:0!important;width:1%!important}}' +
    '.gl.lb td.pl .pn{display:block;overflow:hidden;white-space:nowrap;font-weight:600}.gl.lb td.pl small{display:block;margin:-2px 0 0 1px;line-height:1;font-size:.58rem;font-weight:700;color:#8f98bb}.gl.lb th.s2{text-align:left;padding-left:4px;min-width:92px}.gl.lb td{width:38px;min-width:38px;padding:0 1px}.gl.lb td.n.f{width:38px;min-width:38px}.gl.lb td.n.f.gp,.gl.lb th.gp{width:26px;min-width:26px;max-width:26px;padding:0 1px;font-size:.66rem}.gl.lb th{padding:2px 1px}.gl.lb th[data-k]{cursor:pointer;user-select:none}.gl.lb th.on{color:#ffa24a}.gl.lb tr[data-id]:hover td.s2{background:#1a1f3a}';
  // week-by-week fantasy points for one player in one season, under the league's scoring: { week: points }
  function weekPts(id, season, lid) {
    return leagueId(lid).then(function (l) { return league(l); }).then(function (lg) {
      var sc = lg.scoring_settings || {};
      return weeksOf(String(id), String(season)).then(function (W) { var o = {}; Object.keys(W.weeks).forEach(function (w) { o[w] = score(W.weeks[w].stats || {}, sc); }); return o; });
    });
  }
  document.addEventListener('click', function (ev) {   // an opponent cell in a game log opens that game's pixel replay
    var c = ev.target && ev.target.closest && ev.target.closest('td[data-gm]'); if (!c) return;
    var p = String(c.getAttribute('data-gm')).split('|'); if (p.length < 3) return;
    location.href = '/recap/game/?w=' + encodeURIComponent(p[0]) + '&g=' + encodeURIComponent(p[1]) + '&p=' + encodeURIComponent(p[2]);
  });
  // A projection coloured by where it ranks among the projections of the rostered players at his position: the top third green, the middle third yellow, the bottom third red,
  // and the green and the red deepen the further out the projection is (pool: the position's projections, any order)
  function projColor(v, pool) {
    if (v == null || isNaN(v) || !pool || pool.length < 3) return '';
    var lo = 0, eq = 0; for (var i = 0; i < pool.length; i++) { if (pool[i] < v - 1e-9) lo++; else if (Math.abs(pool[i] - v) <= 1e-9) eq++; }
    var p = (lo + eq / 2) / pool.length, mix = function (a, b, t) { return 'rgb(' + [0, 1, 2].map(function (k) { return Math.round(a[k] + (b[k] - a[k]) * t); }).join(',') + ')'; };
    if (p >= 2 / 3) return mix([150, 178, 112], [34, 214, 112], Math.min(1, (p - 2 / 3) * 3));
    if (p <= 1 / 3) return mix([214, 140, 104], [240, 58, 66], Math.min(1, (1 / 3 - p) * 3));
    return '#e9a03c';
  }
  window.DTFLog = { projColor: projColor, bars: function (lid) { return leagueId(lid).then(function (id) { return league(id).then(function (lg) { return seasonAll(String(lg.season || new Date().getFullYear())).then(function (all) { return fptsBars(lg, all, lg.scoring_settings || {}); }); }); }); }, score: score, weekPts: weekPts, injEmoji: injEmoji, injView: injView, injCss: injCss, isDtf: isDtf, leagueHistory: leagueHistory, leagueInjuries: leagueInjuries, render: render, prior: prior, seasons: seasons, info: info, leaderboard: leaderboard, owners: owners, ownerInfo: ownerInfo, teamOf: teamOf, fitNames: fitNames, lbTable: lbTable, seasonList: seasonList, css: CSS };
})();
