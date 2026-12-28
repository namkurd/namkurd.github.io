// Pixel replay: a big play with no clip gets a short 16-bit style re-enactment, drawn on a small canvas (no images): a tilted field, both
// full lineups in the teams' colours, the ball in the air. It is an illustration from the play's label (kind and yards), not footage:
// the formation, routes and defenders are made up.
// DTFRetro.scene(label, offTeam, defTeam, ourIsDef, hud) -> a scene or null; DTFRetro.play(canvas, scene, isPaused) -> stop function.
(function () {
  var W = 528, H = 297, SX = 8, SY = 4.5;   // zoomed out (was 432 x 243) so the whole width of the field, sideline to sideline, is always in view   // canvas pixels; pixels per yard along and across the field (squashed: a tilted look)
  var TEAMC = { ARI: ['#97233F', '#FFB612'], ATL: ['#A71930', '#111111'], BAL: ['#241773', '#9E7C0C'], BUF: ['#00338D', '#C60C30'], CAR: ['#0085CA', '#101820'],
    CHI: ['#0B162A', '#C83803'], CIN: ['#FB4F14', '#111111'], CLE: ['#311D00', '#FF3C00'], DAL: ['#003594', '#869397'], DEN: ['#FB4F14', '#002244'],
    DET: ['#0076B6', '#B0B7BC'], GB: ['#203731', '#FFB612'], HOU: ['#03202F', '#A71930'], IND: ['#002C5F', '#A2AAAD'], JAX: ['#006778', '#D7A22A'],
    KC: ['#E31837', '#FFB81C'], LV: ['#111111', '#A5ACAF'], LAC: ['#0080C6', '#FFC20E'], LAR: ['#003594', '#FFA300'], MIA: ['#008E97', '#FC4C02'],
    MIN: ['#4F2683', '#FFC62F'], NE: ['#002244', '#C60C30'], NO: ['#101820', '#D3BC8D'], NYG: ['#0B2265', '#A71930'], NYJ: ['#125740', '#FFFFFF'],
    PHI: ['#004C54', '#A5ACAF'], PIT: ['#101820', '#FFB612'], SF: ['#AA0000', '#B3995D'], SEA: ['#002244', '#69BE28'], TB: ['#D50A0A', '#34302B'],
    TEN: ['#0C2340', '#4B92DB'], WAS: ['#5A1414', '#FFB612'] };
  // the v2 body: a ground-up redraw on the same skeleton
  var V2 = true; try { V2 = !(/[?&]sprites=1\b/.test(location.search) || localStorage.getItem('dtf.sprites') === '1'); } catch (e) { }   // v2 is the default; ?sprites=1 (or dtf.sprites = '1') shows the old body
  function colors(t) { return TEAMC[t] || ['#dddddd', '#444444']; }
  var HELM = { GB: '#FFB612', NO: '#D3BC8D', DAL: '#869397', LV: '#A5ACAF', SF: '#B3995D', IND: '#ECECEC', PIT: '#101820', PHI: '#004C54', TB: '#8f8a85', DEN: '#002244', LAC: '#FFC20E', JAX: '#101820', ATL: '#111111', CAR: '#101820', CIN: '#111111', NE: '#C0C4C8', NYJ: '#125740', WAS: '#5A1414', DET: '#B0B7BC', CHI: '#0B162A', HOU: '#03202F', MIA: '#FC4C02', ARI: '#111111', SEA: '#002244' };
  function lum(h) { var n = parseInt(h.slice(1, 7), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; }
  // team logos from Sleeper's CDN, loaded once: a 5-pixel one for the helmets, chunky bigger ones painted on the field
  var LOGOS = {};
  function logo(t, cb) {
    var L = LOGOS[t];
    if (!L) {
      L = LOGOS[t] = { ok: false, cbs: [], img: new Image(), big: {} };
      L.img.onload = function () { L.ok = true; var c = document.createElement('canvas'); c.width = 5; c.height = 5; var g = c.getContext('2d'); g.drawImage(L.img, 0, 0, 5, 5); L.small = c; L.cbs.forEach(function (f) { f(); }); L.cbs = []; };
      L.img.src = 'https://sleepercdn.com/images/team_logos/nfl/' + t.toLowerCase() + '.png';
    }
    if (!L.ok && cb) L.cbs.push(cb);
    return L;
  }
  var TROPHY = null;   // the DTF club trophy (the same art as the Hall of Champions), painted on the field in the playoffs
  function trophy(cb) {
    if (!TROPHY) { TROPHY = { ok: false, cbs: [], img: new Image(), big: null }; TROPHY.img.onload = function () { TROPHY.ok = true; TROPHY.cbs.forEach(function (f) { try { f(); } catch (e) { /* fine */ } }); TROPHY.cbs = []; }; TROPHY.img.src = '/shell/icons/trophy.png'; }
    if (!TROPHY.ok && cb) TROPHY.cbs.push(cb);
    return TROPHY;
  }
  var COOKIE = null;   // the chocolate chip cookie: the logo of the NIT, the consolation bracket for the managers who are out (the trophy's stand-in)
  function cookie() {
    if (COOKIE) return COOKIE; var c = document.createElement('canvas'); c.width = c.height = 16; var q = c.getContext('2d'), x, y;
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) { var d = Math.hypot(x + .5 - 8, y + .5 - 8) + ((x * 7 + y * 3) % 5 === 0 ? .35 : 0); if (d > 7.8) continue; q.fillStyle = d > 6.6 ? '#9c5f27' : (x + y < 14 && d < 5.2) ? '#e2a95a' : '#cf9143'; q.fillRect(x, y, 1, 1); }
    q.fillStyle = '#3a1f10'; [[4, 4, 2, 2], [9, 3, 2, 2], [11, 7, 2, 2], [5, 8, 2, 2], [8, 11, 2, 2], [3, 11, 1, 2], [12, 11, 1, 1], [7, 6, 1, 1]].forEach(function (k) { q.fillRect(k[0], k[1], k[2], k[3]); });
    q.fillStyle = '#6a3c1c'; [[4, 6, 2, 1], [9, 5, 2, 1], [11, 9, 2, 1], [5, 10, 2, 1], [8, 13, 2, 1]].forEach(function (k) { q.fillRect(k[0], k[1], k[2], k[3]); });   // the chips' shadows
    return COOKIE = { ok: true, cbs: [], img: c, big: null, cookie: 1 };
  }
  function ptro(S, cb) { return S && S.hud && S.hud.poT && S.hud.poT.nit ? cookie() : trophy(cb); }   // the field's emblem: the trophy, or the cookie in the NIT
  function chunky(L, px, up) {   // the logo squeezed to px pixels and blown back up with hard edges
    var key = px + 'x' + up; if (L.big[key]) return L.big[key];
    var c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d').drawImage(L.img, 0, 0, px, px);
    var o = document.createElement('canvas'); o.width = o.height = px * up; var g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, px * up, px * up);
    return L.big[key] = o;
  }


  // ---- team helmets, side on, in the manner of the old Tecmo team-select screen: a domed shell with a lit upper rim, a dark ink outline, the face carved out at the front
  // behind a white mask, a stripe, and a hand-drawn decal standing in for the team logo. The same helmet is the player's head. Decals, masks and stripes are from memory, so approximate.
  var MOT = {
    bird: ['.aaa...', 'aaaa...', 'aabaaa.', 'aaaaabb', '.aaaa..', '..aa...'], wing: ['a......', 'aa.....', '.aaa...', '..aaaa.', '...aaaa', '....aa.'],
    cat: ['a.....a', 'aa...aa', 'aaaaaaa', 'abaaaba', 'aaabaaa', '.aaaaa.'], horns: ['a.....a', 'aa...aa', '.aa.aa.', '..aaa..', '...a...'],
    star: ['...a...', '...a...', 'aaaaaaa', '.aaaaa.', '..aaa..', '.aa.aa.', 'aa...aa'], shoe: ['aaaaa..', 'a...aa.', 'a....a.', 'a...aa.', 'aaaaa..'],
    arrow: ['...a...', '..aaa..', '.aaaaa.', 'aaaaaaa', '.aaaaa.', '..aaa..', '...a...'], fleur: ['...a...', '..aaa..', 'a.aaa.a', 'aaaaaaa', '.a.a.a.', '..aaa..'],
    skull: ['.aaaaa.', 'aaaaaaa', 'abaaaba', 'aaaaaaa', '.aaaaa.', '..a.a..'], bolt: ['..aaa..', '..aa...', '.aaaaa.', '...aa..', '..aa...', '.a.....'],
    ram: ['.aaaa..', 'a....a.', 'a.aa.a.', 'a.a..a.', 'aaa..a.'], fin: ['.aaaa..', 'aaaaaa.', 'a..aaaa', '.....a.'],
    ring: ['.aaaaa.', 'a.....a', 'a.bbb.a', 'a.....a', '.aaaaa.'], C: ['.aaaa.', 'aa....', 'a.....', 'aa....', '.aaaa.'], J: ['..aaaaa', '....a..', '....a..', 'a...a..', '.aaa...'],
    W: ['a.....a', 'a..a..a', 'a.a.a.a', 'aa...aa'], ny: ['a.a.a.a', 'aaa..a.', 'a.a..a.'], tri: ['.a...b.', 'aaa.bbb', '.a...b.', '...c...', '..ccc..', '...c...'],
    bull: ['a.....a', 'aa...aa', '.aaaaa.', '..aaa..', '..a.a..'], buff: ['..a..a.', '.aaaaaa', 'aaaaaaa', 'aaaa.aa', '.a...a.'], sail: ['.aaa...', 'aaaaa..', 'aaaaaa.', 'aaaaaaa', '..aaa..'],
    horse: ['.aa....', 'aaaa...', '.aaaaa.', '..aaaaa', '...a.a.'], G: ['.aaaa.', 'aa..aa', 'a.....', 'a..aaa', 'aa..aa', '.aaaa.'], shield: ['aaaaaaa', 'aaaaaaa', 'aaaaaaa', '.aaaaa.', '..aaa..', '...a...'], none: [] };
  var TEAMD = { ARI: ['#97233f', MOT.bird, '#ffffff', '#111111'], ATL: ['#111111', MOT.wing, '#c8102e'], BAL: ['#241773', MOT.bird, '#c9a227', '#ffffff'], BUF: ['#f4f4ee', MOT.buff, '#c60c30', 0, '#00338d'],
    CAR: ['#101820', MOT.cat, '#0085ca', '#ffffff'], CHI: ['#0b162a', MOT.C, '#e8590c'], CIN: ['#fb4f14', MOT.none, 0, 0, '#111111', 'tiger'], CLE: ['#ff3c00', MOT.none, 0, 0, '#f4f4ee'], DAL: ['#869397', MOT.star, '#003594', '#ffffff'],
    DEN: ['#fb4f14', MOT.horse, '#002244', '#ffffff'], DET: ['#b0b7bc', MOT.cat, '#0076b6', '#ffffff'], GB: ['#ffb612', MOT.G, '#203731'], HOU: ['#03202f', MOT.bull, '#a71930', '#ffffff'],
    IND: ['#f4f4ee', MOT.shoe, '#002c5f', 0, '#002c5f'], JAX: ['#101820', MOT.cat, '#d7a22a', '#006778'], KC: ['#e31837', MOT.arrow, '#ffffff', '#111111'], LV: ['#a5acaf', MOT.shield, '#111111'],
    LAC: ['#0080c6', MOT.bolt, '#ffc20e'], LAR: ['#003594', MOT.ram, '#ffa300'], MIA: ['#008e97', MOT.fin, '#fc4c02', '#ffffff'], MIN: ['#4f2683', MOT.horns, '#f4f4ee', 0, '#ffc62f'],
    NE: ['#b0b7bc', MOT.sail, '#002244', '#c60c30', '#002244'], NO: ['#d3bc8d', MOT.fleur, '#101820'], NYG: ['#0b2265', MOT.ny, '#ffffff', '#a71930', '#a71930'], NYJ: ['#125740', MOT.J, '#ffffff', 0, '#ffffff'],
    PHI: ['#004c54', MOT.wing, '#c0c6c9'], PIT: ['#101820', MOT.tri, '#e31837', '#ffb612', 0, 0, '#00a0e0'], SF: ['#b3995d', MOT.ring, '#aa0000', '#aa0000'], SEA: ['#002244', MOT.bird, '#69be28', '#a5acaf'],
    TB: ['#6c6e70', MOT.skull, '#d50a0a', '#111111'], TEN: ['#0c2340', MOT.ring, '#4b92db', '#c8102e'], WAS: ['#5a1414', MOT.W, '#ffb612', 0, '#ffb612'] };
  var TEAMH = { PIT: '#2a2a30', CIN: '#111111', BAL: '#111111', JAX: '#111111', LV: '#111111', NO: '#111111', TB: '#2a2a30', CAR: '#111111', ATL: '#111111', DEN: '#1c2f66', CLE: '#5a3a1a', SEA: '#7f8794', HOU: '#c9ced8' };
  var FBTS = {}, TINI = {}, FBKIT = {}, EZ = {};   // Fantasy Bowl teams: a manager's colours and (when his logo is a clean one) its decal, under a code of their own
  var TS = null, HELMC = {};   // TS: data/teamstyle.json (official colours + decals shrunk from the real logos)
  if (typeof fetch === 'function') fetch('/data/teamstyle.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) { TS = j; HELMC = {}; } }).catch(function () {});
  // the player's head: a hand-drawn side-on helmet, 17 x 12 with its outline, facing right. o ink, L lit shell, w shine, s shell, d shaded shell,
  // k centre stripe (shell where a team has none), m face mask (n: its shaded underside), f the face (left clear: the skin is drawn behind it)
  var HSM = [
    '....ooooooo......',
    '..ooLLkkkssoo....',
    '.oLLLsssssssso...',
    '.oLwsssssssssso..',
    'oLsssssssssssso..',
    'oLssssssssssdso..',
    'osssssssssssommm.',
    'osssssssssssoffm.',
    'odsssssssssommmm.',
    'oddssssssddoffn..',
    '.odddddddddonn...',
    '..oooooooo.o.....'];
  function helmetSmall(tm, bare) {
    var D = TEAMD[tm] || [HELM[tm] || colors(tm)[0], MOT.none, colors(tm)[1]], sh = D[0], st = D[4] && D[5] !== 'tiger' ? D[4] : null, mk = TEAMH[tm] || '#c9ced8';
    var c = document.createElement('canvas'); c.width = 17; c.height = 12; var g = c.getContext('2d'), x, y;
    var mc = c.mask = document.createElement('canvas'); mc.width = 17; mc.height = 12; var mg = mc.getContext('2d');   // the face mask on a layer of its own: it is laid on after the ink outline, so the bars have no outline
    var col = { o: '#0d1018', L: shade(sh, 1.38), w: shade(sh, 1.85), s: sh, d: shade(sh, .7), k: st || shade(sh, 1.38), m: mk, n: shade(mk, .72) };
    if (st) col.k = st;
    for (y = 0; y < 12; y++) for (x = 0; x < 17; x++) { var ch = HSM[y].charAt(x); if (col[ch]) { var gq = ch === 'm' || ch === 'n' ? mg : g; gq.fillStyle = (ch === 'k' && !st && x > 8) ? sh : col[ch]; gq.fillRect(x, y, 1, 1); } }
    var shell = function (px, py) { return 'sLwdk'.indexOf((HSM[py] || '').charAt(px)) >= 0 && px > 0; };
    if (D[5] === 'tiger') { g.fillStyle = D[4]; [[3, 2], [4, 3], [5, 4], [6, 2], [7, 3], [8, 4], [9, 2], [10, 3], [3, 6], [4, 7], [6, 6], [7, 7]].forEach(function (q) { if (shell(q[0], q[1])) g.fillRect(q[0], q[1], 1, 1); }); }
    // the decal: the team's real logo shrunk to 6 x 5 and snapped to its palette (a hand-drawn motif until that data has loaded)
    var td = FBTS[tm] || TS && TS[tm], bm = !bare && td && td.decal.small, pal2 = td && td.pal, ox = 3, oy = 3, yy, xx;
    if (bare) {}
    else if (bm) { for (yy = 0; yy < bm.length; yy++) for (xx = 0; xx < bm[yy].length; xx++) { var cc = bm[yy].charAt(xx); if (cc !== '.' && shell(xx + ox, yy + oy)) { g.fillStyle = pal2['abcdefgh'.indexOf(cc)]; g.fillRect(xx + ox, yy + oy, 1, 1); } } }
    else { var rows = D[1] || []; if (rows.length) for (yy = 0; yy < 4; yy++) for (xx = 0; xx < 5; xx++) { var sr = rows[Math.min(rows.length - 1, Math.floor(yy * rows.length / 4))] || '', c2 = sr.charAt(Math.min(sr.length - 1, Math.floor(xx * 7 / 5))), cl = c2 === 'a' ? D[2] : c2 === 'b' ? D[3] || '#ffffff' : c2 === 'c' ? D[6] || '#00a0e0' : null; if (cl && shell(xx + ox, yy + oy)) { g.fillStyle = cl; g.fillRect(xx + ox, yy + oy, 1, 1); } } }
    g.fillStyle = shade(sh, .42); g.fillRect(9, 7, 1, 2); g.fillRect(10, 8, 1, 1);   // the ear hole
    return c;
  }
  function helmetBig(tm) {   // the same helmet at twice the size for the banners, with the bigger decal at full detail
    var sm = helmetSmall(tm, true), c = document.createElement('canvas'); c.width = 34; c.height = 24; var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(sm, 0, 0, 34, 24); g.drawImage(sm.mask, 0, 0, 34, 24);
    var td = FBTS[tm] || TS && TS[tm], bm = td && td.decal.big, pal2 = td && td.pal, D = TEAMD[tm] || [HELM[tm] || colors(tm)[0]], inkc = lum(D[0]) > .55 ? '#0d1018' : '#f4f4ee';
    var shell = function (px, py) { return px > 1 && 'sLwdk'.indexOf((HSM[py >> 1] || '').charAt(px >> 1)) >= 0; };
    if (bm) {
      var set = {}, ox = 5, oy = 4, yy, xx; for (yy = 0; yy < bm.length; yy++) for (xx = 0; xx < bm[yy].length; xx++) if (bm[yy].charAt(xx) !== '.') set[(xx + ox) + ',' + (yy + oy)] = pal2['abcdefgh'.indexOf(bm[yy].charAt(xx))];
      Object.keys(set).forEach(function (kk) { var q = kk.split(',').map(Number); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var x2 = q[0] + d[0], y2 = q[1] + d[1]; if (!set[x2 + ',' + y2] && shell(x2, y2)) { g.fillStyle = inkc; g.fillRect(x2, y2, 1, 1); } }); });
      Object.keys(set).forEach(function (kk) { var q = kk.split(',').map(Number); if (shell(q[0], q[1])) { g.fillStyle = set[kk]; g.fillRect(q[0], q[1], 1, 1); } });
    } else { var s2 = helmetSmall(tm); g.drawImage(s2, 0, 0, 34, 24); g.drawImage(s2.mask, 0, 0, 34, 24); }
    g.fillStyle = shade(D[0], .42); g.fillRect(18, 14, 2, 4); g.fillRect(20, 16, 2, 2);   // the ear hole
    return c;
  }
  // the helmets themselves: the art from the owner's helmet sheets (helmets.png: each team 46 x 31 for the banners, and the same shrunk to 19 x 13
  // for a player's head, the dark behind the mask cleared so his face shows); the hand-drawn helmet above stands in until it loads
  var HORD = ['ARI',  'ATL',  'BAL',  'BUF',  'CAR',  'CHI',  'CIN',  'CLE',  'DAL',  'DEN',  'DET',  'GB',  'HOU',  'IND',  'JAX',  'KC',  'LAC',  'LAR',  'LV',  'MIA',  'MIN',  'NE',  'NO',  'NYG',  'NYJ',  'PHI',  'PIT',  'SEA',  'SF',  'TB',  'TEN',  'WAS'], HATL = null;
  if (typeof Image !== 'undefined') { HATL = new Image(); HATL.onload = function () { HATL.ok = true; HELMC = {}; }; var classic = false; try { classic = !/[?&]helmets=modern/.test(location.search) && localStorage.getItem('dtf.helmets') !== 'modern'; } catch (e) { classic = true; }   // the previous helmet sheet is kept as an alternate: ?helmets=classic, or localStorage dtf.helmets = 'classic'
    HATL.src = classic ? '/recap/matchup/helmets_classic.png?v=2' : '/recap/matchup/helmets.png?v=2'; }
  // the hand-drawn front of a player's helmet (see helmetArt) and the face behind it (see the head in player0): one grid, two layers. Face letters: D dark inside the
  // helmet, K skin, k skin in shade, E the eye
  var FACEMASK = ['BBBBO...', 'bbbbbO..', 'bDkEDDMO', 'bkKKkDHO', 'bMMMMMHO', 'bkKkDDMO', 'bbkDDDMO', 'ObbmMMMO', '.OOOOOO.'];   // cols 11-18: the jaw pad (shell) closes the left, so the face sits inset in the helmet with the mask only out front
  function helmetArt(tm, big) {
    var i = HORD.indexOf(tm); if (i < 0 || !HATL || !HATL.ok) return null;
    var w = big ? 46 : 19, h = big ? 31 : 13, c = document.createElement('canvas'); c.width = w; c.height = h; var cg = c.getContext('2d'); cg.drawImage(HATL, i * 46, big ? 0 : 31, w, h, 0, 0, w, h); c.art = true;
    if (!big) {   // a head: the sheet's mask shrunk to 19 x 13 is a smear of dim blue-grey, so the shell is kept and the face guard is drawn again by hand, a crisp cage of bars the face shows through
      // the front of the helmet, drawn by hand pixel by pixel (cols 12-18, rows 4-12 of the 19 x 13 head): the shell's brim over the brow, then a facemask that
      // stands off the face, two bars (under the eyes, the chin) and the front upright, with the dark space between bars and face left open for the face layer
      // drawn behind (one bright eye, a cheek and jaw in skin, all in the helmet's shadow). B shell, b shell in shade, M mask, H mask catching the light, m mask in shade, O ink
      var shd = cg.getImageData(0, 0, 12, 9).data, cnt = {}, shc = null, best = 0; for (var si = 0; si < shd.length; si += 4) if (shd[si + 3] > 200) { var ck = shd[si] + ',' + shd[si + 1] + ',' + shd[si + 2]; cnt[ck] = (cnt[ck] || 0) + 1; if (cnt[ck] > best) { best = cnt[ck]; shc = ck; } }   // the shell's own colour: the commonest one on it (not the logo's)
      var shx = shc ? '#' + shc.split(',').map(function (v) { v = +v; return (v < 16 ? '0' : '') + v.toString(16); }).join('') : '#888888';
      var mk = TEAMH[tm] || '#d4d9e2'; if (lum(mk) < .2) mk = '#7a8294';   // a black cage on a black helmet is lost: dark teams get a steel one
      if (Math.abs(lum(mk) - lum(shx)) < .18) mk = shade(mk, lum(shx) > .45 ? .58 : 1.7);   // a cage the shell's own shade melts into it: darker on a light shell, lighter on a dark one
      var PAL = { B: shx, b: shade(shx, .68), M: mk, H: shade(mk, lum(mk) > .55 ? 1.15 : 1.6), m: shade(mk, .62), O: '#0d0f14' };
      cg.clearRect(11, 4, 8, 9);
      FACEMASK.forEach(function (row, ry) { for (var rx = 0; rx < row.length; rx++) { var ch = row.charAt(rx); if (PAL[ch]) { cg.fillStyle = PAL[ch]; cg.fillRect(11 + rx, 4 + ry, 1, 1); } } });
      var im2 = cg.getImageData(0, 0, 19, 13), d2 = im2.data, X = function (x, y) { return x < 0 || y < 0 || x > 18 || y > 12 ? 0 : d2[(y * 19 + x) * 4 + 3]; }, ed = [];
      for (var yy = 0; yy < 13; yy++) for (var xx = 0; xx < 19; xx++) { var o = (yy * 19 + xx) * 4; if (d2[o + 3] > 0 && (d2[o] * .3 + d2[o + 1] * .59 + d2[o + 2] * .11) < 38 && xx < 12 && (!X(xx, yy - 1) || !X(xx - 1, yy))) ed.push([xx, yy]); }
      cg.fillStyle = '#4a5368'; ed.forEach(function (q) { cg.fillRect(q[0], q[1], 1, 1); });
      var top = -1, P2 = function (x, y) { var o = (y * 19 + x) * 4; return [d2[o], d2[o + 1], d2[o + 2], d2[o + 3]]; }, same = function (a, b) { return a[3] > 200 && b[3] > 200 && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 30; };
      for (var yy2 = 0; yy2 < 6 && top < 0; yy2++) for (var xx2 = 0; xx2 < 12; xx2++) if (d2[(yy2 * 19 + xx2) * 4 + 3] > 200) { top = yy2; break; }
      if (top >= 0) { var gy = top + 1, gx = 0; while (gx < 18 && d2[(gy * 19 + gx) * 4 + 3] <= 200) gx++; gx += 2; var a0 = P2(gx, gy), a1 = P2(gx + 1, gy); if (gx < 10 && same(a0, a1) && a0[0] * .3 + a0[1] * .59 + a0[2] * .11 < 140) { cg.fillStyle = 'rgba(255,246,214,.5)'; cg.fillRect(gx, gy, 2, 1); } }   // a warm specular glint just inside the dome's crown, only on a plain, darker shell (never on the logo; a light shell is its own highlight): the helmet reads as hard, round and glossy
    }
    return c;
  }
  // ---- alternate uniforms: the real ones, as reported for the 2026 season (NBC Sports' and ESPN/ABC's weekly uniform guides, the teams' and Nike's Rivalries reveals).
  // h helmet shell, j jersey, p pants, n numbers / trim; a piece the reports do not describe is left as the team's usual one. ALTWK: the weeks each was worn.
  var ALTS = {
    'IND:anvil': { nm: 'Anvil Strike', h: '#2c4f8f', j: '#3b3e45', p: '#3b3e45', n: '#ffffff' }, 'CLE:alpha': { nm: 'Alpha Dawg', h: '#4e3629', j: '#4e3629', p: '#4e3629', n: '#ff3c00' },
    'NYG:legacy': { nm: 'Legacy', h: '#0b2265', j: '#0b2265', p: '#ffffff', n: '#a71930' }, 'JAX:riv': { nm: 'Rivalries', h: '#006778', j: '#efe6d2', p: '#101820', n: '#006778' },
    'JAX:throw': { nm: 'Throwback', h: '#101820', j: '#006778', p: '#ffffff', n: '#d7a22a' }, 'DET:riv': { nm: 'Rivalries', h: '#0076b6' },
    'TEN:riv': { nm: 'Rivalries', h: '#4b92db', j: '#0c2340', n: '#4b92db' }, 'HOU:riv': { nm: 'Rivalries', h: '#f4f4f4', j: '#f4f4f4', p: '#f4f4f4', n: '#7fb2e5' },
    'LAC:navy': { nm: 'Super Chargers', j: '#0b1e3a', p: '#0b1e3a', n: '#ffc20e' }, 'LAC:gold': { nm: 'Charger Power', h: '#f4f4f4', j: '#ffc20e', p: '#ffc20e', n: '#0b1e3a' },
    'PIT:black': { nm: 'Color Rush', j: '#101820', p: '#101820', n: '#ffb612' }, 'PIT:1933': { nm: '1933 throwback', h: '#ffb612', j: '#ffb612', p: '#c8ad7f', n: '#101820' },
    'NO:white': { nm: 'All white', j: '#f4f4f4', p: '#f4f4f4' }, 'NE:throw': { nm: 'Pat Patriot', h: '#f4f4f4', j: '#c8102e', p: '#f4f4f4', n: '#002244' },
    'GB:1923': { nm: '1923 Classic', h: '#7a5230', j: '#1b2a4a', p: '#c8ad7f', n: '#c8ad7f' }, 'GB:riv': { nm: 'Rivalries', h: '#f4f4f4', j: '#3c5b45', p: '#efe8d8', n: '#ffb612' },
    'CAR:blue': { nm: 'Light blue', j: '#0085ca', n: '#101820' }, 'CIN:orange': { nm: 'All orange', j: '#fb4f14', p: '#101820', n: '#101820' },
    'SF:riv': { nm: 'Rivalries', j: '#151515', p: '#151515', n: '#b3995d' }, 'SF:1994': { nm: '1994 classic', j: '#f4f4f4', n: '#aa0000' },
    'MIN:riv': { nm: 'Rivalries', h: '#2e1650', j: '#2e1650', p: '#2e1650', n: '#f3ead3' }, 'BUF:red': { nm: 'Classic red helmet', h: '#c60c30' },
    'TB:pewter': { nm: 'All pewter', h: '#5b5650', j: '#5b5650', p: '#5b5650', n: '#d50a0a' }, 'CHI:riv': { nm: 'Rivalries', h: '#c83803', j: '#0b162a', p: '#c83803', n: '#c83803' },
    'BUF:cold': { nm: 'Cold Front', h: '#f4f4f4', j: '#f4f4f4', p: '#f4f4f4', n: '#8fc3e8' }, 'MIA:dark': { nm: 'Dark Waters', j: '#0b2a4a', n: '#008e97' },
    'NYJ:gotham': { nm: 'Gotham City', h: '#101010', j: '#0d3b2a', n: '#9aa0a6' }, 'NE:noreaster': { nm: "Nor'easter", j: '#4a6a8a', p: '#b0b7bc' },
    'LAR:midnight': { nm: 'Midnight Mode', h: '#141a2e', j: '#141a2e', n: '#f4f4f4' }, 'ARI:riv': { nm: 'Built to Last', h: '#f4f4f4', j: '#f4f4f4', p: '#f4f4f4', n: '#97233f' },
    'SEA:riv': { nm: 'High-Decibel Zone', h: '#4fb53a', p: '#002244', n: '#69be28' }, 'SEA:action': { nm: 'Action Green', j: '#69be28', n: '#002244' },
    'PHI:kelly': { nm: 'Kelly Green', h: '#2e7d32', j: '#2e7d32', p: '#a5acaf', n: '#f4f4f4' }
  };
  var ALTWK = { 2026: { 3: { IND: 'anvil' }, 4: { CLE: 'alpha', NYG: 'legacy' }, 5: { GB: 'riv' }, 8: { JAX: 'riv', DET: 'riv' }, 10: { TEN: 'riv' }, 11: { HOU: 'riv' },
    12: { CLE: 'alpha', LAC: 'navy', PIT: 'black', NO: 'white' }, 13: { PIT: '1933' }, 14: { NE: 'throw', GB: '1923', JAX: 'throw', CAR: 'blue', CIN: 'orange', SF: 'riv' },
    15: { MIN: 'riv', BUF: 'red', SF: '1994', TB: 'pewter' }, 16: { CHI: 'riv' } } };
  var HELMREF = { BUF: '#f4f4f4', IND: '#f4f4f4', LAC: '#f4f4f4', MIA: '#f4f4f4', ARI: '#f4f4f4', NE: '#c0c4c8', DET: '#b0b7bc', DAL: '#b0b7bc', CAR: '#b0b7bc', TEN: '#f4f4f4', HOU: '#03202f', SEA: '#1a0a80', NYG: '#0b2265', MIN: '#4f2683', CHI: '#0b162a', NYJ: '#125740', PHI: '#004c54', TB: '#5b5650', CLE: '#ff3c00', CIN: '#fb4f14', SF: '#b3995d', GB: '#ffb612', KC: '#e31837', LAR: '#003594', JAX: '#101820', PIT: '#101820' };   // the colour of each team's usual shell, to find it on the art
  function altFor(tm, hud) {   // the alternate this team wore in this week's game, if one is on record (or one forced with ?alt=TEAM:key to look at it)
    try { var fq = /[?&]alt=([A-Z]{2,3}):(\w+)/.exec(location.search); if (fq && fq[1] === tm && ALTS[tm + ':' + fq[2]]) return tm + ':' + fq[2]; } catch (e) { }
    if (!hud || !hud.wk) return null; var d = new Date(), yr = hud.yr || (d.getMonth() < 6 ? d.getFullYear() - 1 : d.getFullYear()), w = ALTWK[yr] && ALTWK[yr][hud.wk], key = w && w[tm];
    return key && ALTS[tm + ':' + key] ? tm + ':' + key : null;
  }
  function helmetCanvas(tm, big, alt) {   // big: 34 x 24 for the banners; small: 17 x 12, a player's head. Both face right. alt: an alternate's key, the shell repainted in its colour (logo kept)
    if (/^FX/.test(tm) && HATL && HATL.ok) {   // a Fantasy Bowl team: the same helmet art as everyone else (the Browns' shell, which carries no logo), repainted in the manager's colours, shade for shade
      var fkey = tm + (big ? 'L' : 'S') + 'fx'; if (HELMC[fkey]) return HELMC[fkey];
      var fb0 = helmetArt('CLE', big), fc = TEAMC[tm] || ['#888888', '#ffffff']; if (!fb0) return HELMC[fkey] = big ? helmetBig(tm) : helmetSmall(tm);
      var hx2 = function (h) { return [1, 3, 5].map(function (o) { return parseInt(h.slice(o, o + 2), 16); }); }, P1 = hx2(HELM[tm] || fc[0]), P2 = hx2(lum(fc[1]) > .8 && lum(fc[0]) > .55 ? shade(fc[0], .45) : fc[1]);
      var fg2 = fb0.getContext('2d'), fim = fg2.getImageData(0, 0, fb0.width, fb0.height), fd = fim.data, SH0 = (245 * .3 + 99 * .59) / 255, BR0 = (93 * .3 + 58 * .59 + 37 * .11) / 255;
      for (var fi = 0; fi < fd.length; fi += 4) {
        if (fd[fi + 3] < 100) continue; var r0 = fd[fi], g0 = fd[fi + 1], b0 = fd[fi + 2]; if (r0 - b0 < 40 || r0 < g0) continue;   // only the orange shell and the brown trim: ink, cage, white and the face are left alone
        var L0 = (r0 * .3 + g0 * .59 + b0 * .11) / 255, tgt = L0 > .33 ? P1 : P2, f0 = L0 > .33 ? L0 / SH0 : L0 / BR0;
        for (var ch = 0; ch < 3; ch++) fd[fi + ch] = clamp(f0 <= 1 ? tgt[ch] * f0 : tgt[ch] + (255 - tgt[ch]) * Math.min(1, (f0 - 1) * 1.6), 0, 255);
      }
      fg2.putImageData(fim, 0, 0);
      var EM = FBTS[tm] && FBTS[tm].emblem && FBTS[tm].decal && FBTS[tm].decal[big ? 'big' : 'small'], emp = FBTS[tm] && FBTS[tm].pal;
      if (EM && emp) {   // a themed team's own emblem on the shell instead of an initial (the Eye of Sauron for Lore of the Rings), drawn facing right and again for the left-facing copy
        var lf2 = document.createElement('canvas'); lf2.width = fb0.width; lf2.height = fb0.height; var lg3 = lf2.getContext('2d'); lg3.translate(lf2.width, 0); lg3.scale(-1, 1); lg3.drawImage(fb0, 0, 0); lg3.setTransform(1, 0, 0, 1, 0, 0);
        var ew = EM[0].length, ex = big ? 14 : 5, ey = big ? 8 : 3;
        EM.forEach(function (row, yy) { for (var xx = 0; xx < row.length; xx++) { var ch2 = row.charAt(xx); if (ch2 === '.') continue; var col2 = emp['abcdefgh'.indexOf(ch2)]; if (!col2) continue; fg2.fillStyle = col2; fg2.fillRect(ex + xx, ey + yy, 1, 1); lg3.fillStyle = col2; lg3.fillRect(lf2.width - ex - ew + xx, ey + yy, 1, 1); } });
        lf2.art = true; fb0.lf = lf2;
      } else
      var ini = String(TINI[tm] || '').toUpperCase(); if (ini) {   // the manager's initial on the side of the shell, the college way (one letter on a player's head, where two would not fit)
        if (!big) ini = ini.charAt(0); var ic = '#' + P2.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join(''); if (Math.abs(lum(ic) - lum(HELM[tm] || fc[0])) < .25) ic = lum(HELM[tm] || fc[0]) > .5 ? '#101018' : '#f4f4f4';
        // two copies: facing right, and already turned to face left, each with the letter written the right way round (a mirrored helmet would read backwards)
        var lf = document.createElement('canvas'); lf.width = fb0.width; lf.height = fb0.height; var lg2 = lf.getContext('2d'); lg2.translate(lf.width, 0); lg2.scale(-1, 1); lg2.drawImage(fb0, 0, 0); lg2.setTransform(1, 0, 0, 1, 0, 0);
        var ix = big ? (ini.length > 1 ? 15 : 16) : 6, iy = big ? 8 : 3, ik = big && ini.length < 2 ? 2 : 1;
        text(fg2, ini, ix, iy, ik, ic, true, true); text(lg2, ini, fb0.width - ix, iy, ik, ic, true, true);
        lf.art = true; fb0.lf = lf;
      }
      fb0.art = true; return HELMC[fkey] = fb0;
    }
    var key = tm + (big ? 'L' : 'S') + (TS ? '+' : '') + (HATL && HATL.ok ? 'A' : '') + (alt && ALTS[alt] && ALTS[alt].h ? alt : ''); if (HELMC[key]) return HELMC[key];
    var base = helmetArt(tm, big) || (big ? helmetBig(tm) : helmetSmall(tm)), ah = alt && ALTS[alt] && ALTS[alt].h;
    if (!ah || !base.getContext) return HELMC[key] = base;
    var cv = document.createElement('canvas'); cv.width = base.width; cv.height = base.height; var cg = cv.getContext('2d'); cg.drawImage(base, 0, 0); cv.art = base.art; cv.mask = base.mask;
    var im = cg.getImageData(0, 0, cv.width, cv.height), d = im.data, cnt = {}, best = 0, sc = null, sx = big ? Math.round(cv.width * .58) : 11, sy = Math.round(cv.height * .7);   // behind the hand-drawn front (cols 11+), which is mask and face
    var qb = {}; for (var y0 = 0; y0 < sy; y0++) for (var x0 = 0; x0 < sx; x0++) { var i0 = (y0 * cv.width + x0) * 4; if (d[i0 + 3] > 200 && !(d[i0] === 13 && d[i0 + 1] === 15 && d[i0 + 2] === 20)) { var qk = (d[i0] >> 5) + ',' + (d[i0 + 1] >> 5) + ',' + (d[i0 + 2] >> 5), qq = qb[qk] || (qb[qk] = [0, 0, 0, 0]); qq[0] += d[i0]; qq[1] += d[i0 + 1]; qq[2] += d[i0 + 2]; qq[3]++; } }
    // the shell: of the families of near-identical colours on the back of the helmet, the one nearest the team's own helmet colour (a big logo can outnumber the shell)
    var ref = HELMREF[tm] || HELM[tm] || (TEAMC[tm] || ['#888888'])[0], rr = [1, 3, 5].map(function (o2) { return parseInt(ref.slice(o2, o2 + 2), 16); }), bd = 1e9;
    Object.keys(qb).forEach(function (qk) { var qq = qb[qk]; if (qq[3] < 4) return; var c3 = [qq[0] / qq[3], qq[1] / qq[3], qq[2] / qq[3]], dd = Math.abs(c3[0] - rr[0]) + Math.abs(c3[1] - rr[1]) + Math.abs(c3[2] - rr[2]) - qq[3] * 1.5; if (dd < bd) { bd = dd; sc = c3; } });
    if (!sc) return HELMC[key] = base;
    var tt = [parseInt(ah.slice(1, 3), 16), parseInt(ah.slice(3, 5), 16), parseInt(ah.slice(5, 7), 16)], mx0 = big ? cv.width : 11;
    for (var i = 0; i < d.length; i += 4) {   // every pixel that is the shell at some shade takes the new colour at that same shade (its difference from the shell kept): the logo, stripe and mask keep theirs
      if (d[i + 3] < 100 || (d[i] === 13 && d[i + 1] === 15 && d[i + 2] === 20)) continue;
      var px0 = (i / 4) % cv.width, py0 = (i / 4) / cv.width | 0; if (px0 >= mx0 && py0 >= 6) continue;   // the facemask keeps its colour (only the brim over it is shell)
      var dr = d[i] - sc[0], dg = d[i + 1] - sc[1], db = d[i + 2] - sc[2], dl = (dr + dg + db) / 3;
      if (Math.abs(dr - dl) + Math.abs(dg - dl) + Math.abs(db - dl) > 42 || Math.abs(dl) > 70) continue;   // the same hue as the shell, lighter or darker by a shade
      d[i] = clamp(tt[0] + dl, 0, 255); d[i + 1] = clamp(tt[1] + dl, 0, 255); d[i + 2] = clamp(tt[2] + dl, 0, 255);
    }
    cg.putImageData(im, 0, 0); return HELMC[key] = cv;
  }
  var helmetIcon = function (tm) { return helmetCanvas(tm, true); };
  // the Fantasy Bowl's ON THE FIELD boards, side by side at the bottom left: who each manager has playing in this quarter's window and his points, ticking up when this play scores.
  // At a change of quarter the men whose games are over drop away (FINAL) and the next window's rise in.
  function otfPanels(g, S, t) {
    var o = S.hud.otf; if (S._otfT0 == null || t < S._otfT0) S._otfT0 = t;
    var el = t - S._otfT0, sw = o.pq && o.pq !== o.q && ((o.a && o.a.out.length) || (o.b && o.b.out.length)), k = sw ? clamp((el - 0.3) / 1.4, 0, 1) : 1, done = t >= (S.scoreT != null ? S.scoreT : S.end * 0.6);
    var gaO = g.globalAlpha, BX = S._barX || {};   // in the middle, sitting on the score bar: each manager's board right over his name and score
    var PW = 96, phaseOut = sw && k < .5, nMax = Math.max(1, ['a', 'b'].reduce(function (m0, sd) { var T0 = o[sd]; return T0 ? Math.max(m0, (phaseOut ? T0.out : T0.on).length) : m0; }, 0)), h = 10 + nMax * 8 + 2, yb = H - 12 - h;   // side by side, in the bottom-left corner: each manager's score on top, his men on the field and their subtotal below, where the booth's line was
    var ba = BX.a, bb = BX.b, lft = ba && bb && bb[0] < ba[0] ? 'b' : 'a', L0 = BX[lft], R0 = BX[lft === 'a' ? 'b' : 'a'], mid = L0 && R0 ? Math.round((L0[0] + L0[1] + R0[0]) / 2) : Math.round(W / 2);
    [[lft, mid - 1 - PW], [lft === 'a' ? 'b' : 'a', mid + 1]].forEach(function (P) {
      var T = o[P[0]]; if (!T) return; var y0 = yb, x0 = P[1], FBS = S.hud.fb, tot = FBS ? (done ? FBS.s1 : FBS.s0)[P[0] === 'a' ? 0 : 1] : null;
      var list = phaseOut ? T.out : T.on, slide = sw ? (phaseOut ? k * 2 : 1 - (k - .5) * 2) : 0, dx = 0, dy = Math.round(slide * (h + 4));   // at the change the finished men drop away and the next window's rise in
      g.fillStyle = '#0a0a12cc'; g.fillRect(x0, y0, PW, 10); g.fillStyle = T.col || '#ffd23f'; g.fillRect(x0, y0, 2, h);
      text(g, phaseOut ? 'Q' + o.pq + ' FINAL' : 'ON FIELD', x0 + 5, y0 + 2, 1, phaseOut ? '#9aa3b5' : '#ffd23f', false, true);
      var MU = S.hud.mu, wp = MU ? (P[0] === 'a' ? (done ? MU.pa2 : MU.pa) : (done ? MU.pb2 : MU.pb)) : null; if (wp != null) { var wps = wp + '%'; text(g, wps, x0 + PW - 3 - wps.length * 6, y0 + 2, 1, '#9aa3b5', false, true); }   // his chance to win, beside the label
      g.save(); g.beginPath(); g.rect(x0, y0 + 10, PW, h - 10); g.clip();
      g.fillStyle = '#0a0a12b8'; g.fillRect(x0, y0 + 10, PW, h - 10);
      if (!list.length) text(g, phaseOut ? 'NOBODY' : 'NOBODY ON', x0 + 5, y0 + 12 + dy, 1, '#9aa3b5', false, true);
      list.forEach(function (r, i) {
        var yy = y0 + 12 + i * 8 + dy, v = done ? r.p1 : r.p0, sc = (Math.round(v * 10) / 10).toFixed(1), gain = done && r.p1 - r.p0 > .04, fl = gain && Math.floor(t * 8) % 2;
        text(g, String(r.n || '').slice(0, Math.floor((PW - 12 - sc.length * 6) / 6)), x0 + 5 + dx, yy, 1, phaseOut ? '#9aa3b5' : r.hot ? '#ffffff' : '#d9dee8', false, true);
        if (fl) { g.fillStyle = '#ffd23f'; g.fillRect(x0 + PW - 4 - sc.length * 6 + dx, yy - 1, sc.length * 6 + 1, 7); }
        text(g, sc, x0 + PW - 3 - sc.length * 6 + dx, yy, 1, fl ? '#0a0a12' : phaseOut ? '#9aa3b5' : '#ffd23f', false, true);
      });
      g.restore();
    });
    g.globalAlpha = gaO;
  }
  // the Fantasy Bowl's 25-yard-line paint: the Rumble Hub's own tiles, a promotion for the rest of the hub, a different four for every game
  var TILES = ['rumbles', 'recordbook', 'lifetime', 'trades', 'fab', 'auction', 'rulebook', 'h2h', 'managers', 'mine', 'myteam', 'players', 'playoffhunt', 'recap', 'replays', 'scoring'], TILEIMG = {};
  function tileImg(n, cb) { var L = TILEIMG[n]; if (!L) { L = TILEIMG[n] = { ok: false, cbs: [], img: new Image(), big: {} }; L.img.onload = function () { L.ok = true; L.cbs.forEach(function (f) { try { f(); } catch (e) { /* gone */ } }); L.cbs = []; }; L.img.src = n === 'cbc' ? '/shell/icons/cbc-coin.webp' : '/shell/icons/tools/' + n + '.svg'; } if (!L.ok && cb) L.cbs.push(cb); return L; }
  function fbTiles(S, q, X, Y, g) {
    if (!S._tiles) { var rr = rng(hash(S.fkz.join('|') + (S.hud && S.hud.wk || ''))), pool = TILES.slice(), pk = []; while (pk.length < 4 && pool.length) pk.push(pool.splice(Math.floor(rr() * pool.length), 1)[0]); if (rr() < .6) pk[Math.floor(rr() * 4)] = 'cbc'; S._tiles = pk; }   // the Content Boy Coin turns up at a 25 more often than not
    [15.5, 37.8].forEach(function (yy, j) { var L = tileImg(S._tiles[(q > 60 ? 2 : 0) + j], function () { S.fieldImg = null; }); if (!L.ok) return; var cb = S._tiles[(q > 60 ? 2 : 0) + j] === 'cbc', im = chunky(L, cb ? 22 : 16, 2); g.globalAlpha = cb ? .5 : .38; g.drawImage(im, X(q) - im.width / 2, Y(yy) - im.height / 2); g.globalAlpha = 1; });
  }
  function hT(S, o) { return S.fkz ? S.fkz[o ? 0 : 1] : o ? S.offT : S.defT; }   // whose helmet goes on the banners: the managers' in the Fantasy Bowl

  // ---- a 5x5 pixel font (rows of 5 bits, 16 = left)
  var FONT = { A: [14, 17, 31, 17, 17], B: [30, 17, 30, 17, 30], C: [15, 16, 16, 16, 15], D: [30, 17, 17, 17, 30], E: [31, 16, 30, 16, 31], F: [31, 16, 30, 16, 16], G: [15, 16, 19, 17, 15], H: [17, 17, 31, 17, 17], I: [31, 4, 4, 4, 31], J: [7, 2, 2, 18, 12], K: [18, 20, 24, 20, 18], L: [16, 16, 16, 16, 31], M: [17, 27, 21, 17, 17], N: [17, 25, 21, 19, 17], O: [14, 17, 17, 17, 14], P: [30, 17, 30, 16, 16], Q: [14, 17, 21, 18, 13], R: [30, 17, 30, 18, 17], S: [15, 16, 14, 1, 30], T: [31, 4, 4, 4, 4], U: [17, 17, 17, 17, 14], V: [17, 17, 17, 10, 4], W: [17, 17, 21, 27, 17], X: [17, 10, 4, 10, 17], Y: [17, 10, 4, 4, 4], Z: [31, 2, 4, 8, 31], 0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 6, 1, 30], 4: [18, 18, 31, 2, 2], 5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4], 8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14], '!': [4, 4, 4, 0, 4], "'": [4, 4, 0, 0, 0], '-': [0, 0, 14, 0, 0], '+': [0, 4, 14, 4, 0], '.': [0, 0, 0, 0, 4], ' ': [0, 0, 0, 0, 0], ':': [0, 4, 0, 4, 0], '@': [14, 17, 23, 22, 15], '&': [12, 18, 13, 18, 13], '%': [25, 26, 4, 11, 19], '/': [1, 2, 4, 8, 16], ',': [0, 0, 0, 4, 8], '?': [14, 17, 2, 0, 4], '(': [2, 4, 4, 4, 2], ')': [8, 4, 4, 4, 8], '\u00b7': [0, 0, 4, 0, 0], '#': [10, 31, 10, 31, 10] };
  function textOutlined(g, s, x, y, k, col) {   // a hard one-pixel outline all round, then the letters: crisp on any background
    if (typeof document !== 'undefined' && k === Math.round(k) && String(s).length) {   // drawn once per string, size and colour, then copied (it is on screen most frames)
      var S0 = String(s).toUpperCase(), w0 = S0.length * 6 * k - k, key = 'o|' + S0 + '|' + k + '|' + col, c0 = TXC[key];
      if (!c0) { if (++TXN > 800) { TXC = {}; TXN = 0; } c0 = TXC[key] = document.createElement('canvas'); c0.width = w0 + 3; c0.height = 5 * k + 3; textOutlined0(c0.getContext('2d'), S0, 1 + w0 / 2, 1, k, col); }
      g.drawImage(c0, Math.round(x - w0 / 2) - 1, y - 1); return;
    }
    textOutlined0(g, s, x, y, k, col);
  }
  function textOutlined0(g, s, x, y, k, col) {
    [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]].forEach(function (d) { textAt(g, s, x + d[0], y + d[1], k, '#0a0a12', true); });
    textAt(g, s, x, y, k, col, true); textAt(g, s, x, y, k, 'rgba(255,255,255,0.35)', true, true);
  }
  function initName(n) { var w = String(n || '').replace(/[^A-Za-z'\-. ]+/g, ' ').trim().replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, '').split(/\s+/).filter(Boolean); if (!w.length) return ''; if (w.length === 1) { var m1 = /^([A-Za-z])\.(.{2,})$/.exec(w[0]); return m1 ? m1[1] + '. ' + m1[2] : w[0]; } var f = w[0].replace(/\./g, ''); return f.charAt(0) + '. ' + w[w.length - 1]; }   // 'Tyler Allgeier' or 'T.Allgeier' → 'T. Allgeier'
  function textAt(g, s, x, y, k, col, center, topRow) {
    s = String(s).toUpperCase(); var w = s.length * 6 * k - k; if (center) x = Math.round(x - w / 2); g.fillStyle = col;
    for (var i = 0; i < s.length; i++) { var gl = FONT[s[i]] || FONT[' ']; for (var r = 0; r < (topRow ? 1 : 5); r++) for (var c = 0; c < 5; c++) if (gl[r] & (16 >> c)) g.fillRect(x + i * 6 * k + c * k, y + r * k, k, topRow ? Math.max(1, k >> 1) : k); }
  }
  var TXC = {}, TXN = 0;   // each string, size and colour is drawn dot by dot once, then copied: the scorebug and the banners redraw every frame
  function text(g, s, x, y, k, col, center, flat) {
    s = String(s).toUpperCase(); var w = s.length * 6 * k - k; if (center) x = Math.round(x - w / 2);
    if (typeof document === 'undefined' || !s.length || k !== Math.round(k)) return text0(g, s, x, y, k, col, flat);
    var key = s + '|' + k + '|' + col + '|' + (flat ? 1 : 0), c = TXC[key];
    if (!c) { if (++TXN > 800) { TXC = {}; TXN = 0; } c = TXC[key] = document.createElement('canvas'); c.width = w + k + 1; c.height = 6 * k + 1; text0(c.getContext('2d'), s, 0, 0, k, col, flat); }
    g.drawImage(c, Math.round(x), Math.round(y));
  }
  function text0(g, s, x, y, k, col, flat) {
    (flat ? [[col, 0]] : [['#000000', k], [col, 0]]).forEach(function (pass) {
      g.fillStyle = pass[0];
      for (var i = 0; i < s.length; i++) { var gl = FONT[s[i]] || FONT[' ']; for (var r = 0; r < 5; r++) for (var c = 0; c < 5; c++) if (gl[r] & (16 >> c)) g.fillRect(x + i * 6 * k + c * k + pass[1], y + r * k + pass[1], k, k); }
    });
  }

  // the controls speak the game's own language: labels in its 5x5 pixel font and small pixel icons, drawn once into a canvas and scaled up crisp
  var PXI = { gear: ['0010100', '0111110', '1100011', '0100010', '1100011', '0111110', '0010100'], replay: ['0011101', '0100011', '1000111', '1000000', '1000001', '0100010', '0011100'], play: ['1100000', '1111000', '1111110', '1111111', '1111110', '1111000', '1100000'],
    pause: ['1100110', '1100110', '1100110', '1100110', '1100110', '1100110', '1100110'], prev: ['1100011', '1100111', '1101111', '1111111', '1101111', '1100111', '1100011'],
    next: ['1100011', '1110011', '1111011', '1111111', '1111011', '1110011', '1100011'], ff: ['1000100', '1100110', '1110111', '1111111', '1110111', '1100110', '1000100'], snd: ['0001000', '0011010', '1111001', '1111001', '1111001', '0011010', '0001000'],
    mute: ['0001000', '0011000', '1111101', '1111010', '1111101', '0011000', '0001000'], note: ['0001110', '0001010', '0001000', '0001000', '0111000', '1111000', '0110000'], back: ['0001000', '0011000', '0111111', '1111111', '0111111', '0011000', '0001000'] };
  function pxLab(str, col, k, icon, flat) {
    k = k || 2; str = String(str || '').toUpperCase(); var iw = icon ? 8 : 0, w = Math.max(1, str.length * 6 - 1 + (str ? 1 : 0)) + iw, c = document.createElement('canvas'); c.className = 'pxl'; c.width = w; c.height = icon ? 8 : 6; var g = c.getContext('2d');
    if (icon) { var bm = PXI[icon] || []; g.fillStyle = flat ? 'rgba(0,0,0,0)' : '#000'; bm.forEach(function (row, y) { for (var x = 0; x < 7; x++) if (row[x] === '1') g.fillRect(x + 1, y + 1, 1, 1); }); g.fillStyle = col; bm.forEach(function (row, y) { for (var x = 0; x < 7; x++) if (row[x] === '1') g.fillRect(x, y, 1, 1); }); }
    if (str) text(g, str, iw + (icon ? 1 : 0), icon ? 1 : 0, 1, col, false, flat);
    c.style.cssText = 'display:block;width:' + w * k + 'px;height:' + c.height * k + 'px;image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none'; return c;
  }
  var PXBTN = 'all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:5px 7px;background:#0b0f2a;border:2px solid #000;box-shadow:inset 2px 2px 0 #ffffff1f,inset -2px -2px 0 #00000066,2px 2px 0 #000;-webkit-tap-highlight-color:transparent';

  // ---- paths: [[t, x, y], ...] in yards; position at time t, clamped at both ends. Between the waypoints a man is not a constant-speed glider: he
  // accelerates out of a standstill, gears down into a hard cut (the sharper the cut the slower he plants) and bursts out of it, and pulls up into a stop.
  // Only the timing inside a leg changes, so every waypoint is still hit at its time (catches, handoffs and tackles stay in sync). lin: straight-line timing (the linemen)
  // returns x, y, mv (moving), d (yards run so far: the stride clock) and v (speed now)
  function segV(path, i) { var a = path[i - 1], b = path[i]; return Math.sqrt((b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2])) / Math.max(1e-6, b[0] - a[0]); }
  function joint(path, i, j) {   // the speed he carries through the waypoint between legs i and j (i before j), as a share of each leg's own speed
    var vi = segV(path, i), vj = segV(path, j); if (vi < 0.5 || vj < 0.5) return 0;
    var a = path[i - 1], b = path[i], c = path[j], ux = b[1] - a[1], uy = b[2] - a[2], wx = c[1] - b[1], wy = c[2] - b[2], cs = (ux * wx + uy * wy) / (Math.sqrt((ux * ux + uy * uy) * (wx * wx + wy * wy)) || 1);
    var th = Math.acos(clamp(cs, -1, 1)); return Math.min(vi, vj) * (1 - 0.72 * clamp(th / 1.75, 0, 1));
  }
  function ease(path, i, k) {   // k: share of leg i's time gone -> [share of its length covered, speed as a multiple of the leg's average]
    var v = segV(path, i); if (v < 0.5) return [k, 1];
    var n = path.length, s0, s1, a, b;
    if (i === 1) { s0 = 0; a = .26; } else { s0 = joint(path, i - 1, i) / v; a = s0 === 0 ? .26 : .3 * (1 - s0); }   // from a standstill / out of a cut
    if (i === n - 1) { s1 = 0; b = .14; } else { s1 = joint(path, i, i + 1) / v; b = s1 === 0 ? .16 : .3 * (1 - s1); }   // into a stop / into a cut
    if (a + b > .8) { var sc = .8 / (a + b); a *= sc; b *= sc; }
    var cap = clamp(11.5 / v, 1.06, 1.35), P2 = (s0 * a + s1 * b) / 2, Q2 = (a + b) / 2, lam = cap * Q2 - P2 > 1e-6 ? (cap - 1) / (cap * Q2 - P2) : 1;   // a leg that is already a sprint has little room to burst: ease it less rather than go faster than a man can run
    if (lam < 1) { a *= lam; b *= lam; }
    var vc = (1 - s0 * a / 2 - s1 * b / 2) / (1 - a / 2 - b / 2);
    if (k < a) return [s0 * k + (vc - s0) * k * k / (2 * a), s0 + (vc - s0) * k / a];
    var m = a * (s0 + vc) / 2;
    if (k <= 1 - b) return [m + vc * (k - a), vc];
    var kk = k - (1 - b); return [m + vc * (1 - a - b) + vc * kk - (vc - s1) * kk * kk / (2 * b), vc - (vc - s1) * kk / b];
  }
  function at(path, t, lin) {   // where a man is at time t: his waypoints eased (at0), with each cut rounded off so his direction turns over a few frames instead of snapping at the corner
    var n = path.length; if (lin || NOROUND || n < 3 || t <= path[0][0] || t >= path[n - 1][0]) return at0(path, t, lin);
    var w = 1; while (w < n - 1 && path[w][0] < t) w++;   // path[w] is the waypoint just ahead; the one just behind is w - 1
    var cand = [w - 1, w];
    for (var ci = 0; ci < 2; ci++) { var j = cand[ci]; if (j < 1 || j > n - 2) continue;
      var tj = path[j][0], dA = tj - path[j - 1][0], dB = path[j + 1][0] - tj, r = Math.min(0.13, dA * 0.35, dB * 0.35); if (r < 0.03 || Math.abs(t - tj) >= r) continue;
      if (segV(path, j) < 0.8 || segV(path, j + 1) < 0.8) continue;   // (into or out of a standstill: the easing already handles it)
      var ax = path[j][1] - path[j - 1][1], ay = path[j][2] - path[j - 1][2], bx = path[j + 1][1] - path[j][1], by = path[j + 1][2] - path[j][2], cs = (ax * bx + ay * by) / (Math.sqrt((ax * ax + ay * ay) * (bx * bx + by * by)) || 1);
      if (cs > 0.985) continue;   // (barely a turn)
      var p0 = at0(path, tj - r), p1 = at0(path, tj + r), u = (t - (tj - r)) / (2 * r), cx = path[j][1], cy = path[j][2], m0 = (1 - u) * (1 - u), m1 = 2 * u * (1 - u), m2 = u * u;
      var vx = 2 * (1 - u) * (cx - p0.x) + 2 * u * (p1.x - cx), vy = 2 * (1 - u) * (cy - p0.y) + 2 * u * (p1.y - cy);
      return { x: m0 * p0.x + m1 * cx + m2 * p1.x, y: m0 * p0.y + m1 * cy + m2 * p1.y, mv: p0.mv || p1.mv, d: p0.d + (p1.d - p0.d) * u, v: Math.sqrt(vx * vx + vy * vy) / (2 * r) };
    }
    return at0(path, t, lin);
  }
  var NOROUND = false;
  function at0(path, t, lin) {
    if (t <= path[0][0]) return { x: path[0][1], y: path[0][2], mv: false, d: 0, v: 0 };
    var dist = 0;
    for (var i = 1; i < path.length; i++) {
      var a = path[i - 1], b = path[i], L = Math.sqrt((b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2])), dt = Math.max(1e-6, b[0] - a[0]);
      if (t <= b[0]) { var k = (t - a[0]) / dt, e = lin ? [k, 1] : ease(path, i, k); return { x: a[1] + (b[1] - a[1]) * e[0], y: a[2] + (b[2] - a[2]) * e[0], mv: L / dt > 1.6, d: dist + L * e[0], v: L / dt * e[1] }; }
      dist += L;
    }
    var z = path[path.length - 1]; return { x: z[1], y: z[2], mv: false, d: dist, v: 0 };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---- what kind of play the label is (Sleeper-style labels: "34 yd TD catch", "48 yd field goal", "interception (Name)", ...)
  function kind(lab) {
    lab = lab || ''; var m = /(-?\d+)\s*yd/.exec(lab), y = m ? +m[1] : 0, td = /\bTD\b/.test(lab);
    if (/scoring adjustment|stat correction|allowed/i.test(lab)) return null;
    if (/safety/i.test(lab)) return { k: 'sack', safe: true };
    if (/incomplete/i.test(lab)) return { k: 'pass', y: clamp(y || 8, 2, 60), inc: true, qb: false };   // the ball does not get caught: a broken-up pass, an overthrow or a drop
    if (td && !/-pt/i.test(lab)) {   // every touchdown gets a scene, whatever its wording: a fumble on the way in doesn't hide the score
      if (/interception|pick-six/i.test(lab)) return { k: 'int', y: clamp(y || 40, 5, 99), td: true };
      if (/yd TD (pass|catch)/i.test(lab) && y > 0) return { k: 'pass', y: clamp(y, 1, 99), td: true, qb: /pass/i.test(lab) };
      if (/yd TD run/i.test(lab) && y > 0) return { k: 'run', y: clamp(y, 1, 99), td: true };
      if (/fumble|recover/i.test(lab) && !/punt|kick|blocked/i.test(lab)) return { k: 'fum', td: true, ry: clamp(y || 45, 0, 99) };   // a scoop and score: the snap, the ball on the ground, the return
      if (/punt|kick|fumble|blocked|return|defens|recover/i.test(lab)) return { k: 'ret', y: clamp(y || 45, 10, 99), td: true, punt: /punt/i.test(lab), loose: /fumble|blocked|recover|defens/i.test(lab) };
      if (/pass|throw/i.test(lab)) return { k: 'pass', y: clamp(y || 15, 1, 99), td: true, qb: true };
      if (/run|rush|scramble/i.test(lab)) return { k: 'run', y: clamp(y || 6, 1, 99), td: true };
      return { k: 'pass', y: clamp(y || 15, 1, 99), td: true, qb: false };
    }
    if (/blocked/i.test(lab)) return null;
    if (/field goal/i.test(lab)) return { k: 'fg', y: clamp(y || 35, 18, 66), miss: /missed/i.test(lab) };
    if (/pick-six|interception return TD/i.test(lab)) return { k: 'int', y: clamp(y || 40, 5, 99), td: true };
    if (/interception/i.test(lab)) return { k: 'int', y: 0 };
    if (/-pt (pass|catch)/i.test(lab)) return { k: 'pass', y: 2, td: true, two: true, qb: /pass/i.test(lab) };
    if (/-pt run/i.test(lab)) return { k: 'run', y: 2, td: true, two: true };
    if (/fumble (recovery )?TD|fumble return/i.test(lab) && !/punt|kick/i.test(lab) && (td || y > 0)) return { k: 'fum', td: td, ry: clamp(y, 0, 99) };
    if (/(punt|kick(off)?) return|return TD|fumble (recovery )?TD|fumble return/i.test(lab) && (td || y > 0)) return { k: 'ret', y: clamp(y || 60, 10, 99), td: td, punt: /punt/i.test(lab), loose: /fumble/i.test(lab) };
    if (/fumble/i.test(lab) && /yd (catch|run)/i.test(lab)) return { k: 'fum', off: true, loss: y <= -3 ? Math.min(-y, 30) : 0 };   // a big loss with a fumble is a sack (or a scramble run down behind the line), never a run forward   // our ball carrier lost it
    if (/fumble/i.test(lab)) return { k: 'fum' };
    if (/sack/i.test(lab)) return { k: 'sack' };
    if (/yd (TD )?(pass|catch)/i.test(lab) && y > 0) return { k: 'pass', y: clamp(y, 1, 99), td: td, qb: /pass/i.test(lab) };
    if (/yd (TD )?run/i.test(lab) && y > 0) return { k: 'run', y: clamp(y, 1, 99), td: td };
    return null;
  }

  // ---- how teams and players really play (data/tendencies.json: shotgun, play action, route mix, run gaps, blitz, man/zone ...)
  var DATA = null, TRAT = null, DEFP = null;   // DEFP: data/def_players.json, every defense's real players (number, build, speed, pursuit, tackling) from EA's ratings
    // TRAT: data/team_ratings.json, each team's units from EA's Madden ratings (rush, cov, pblk, qbawr)
  var DEPTH = { screen: [-3, 3], flat: [0, 6], angle: [1, 8], slant: [2, 10], cross: [3, 13], out: [4, 20], curl: [6, 16], dig: [9, 24], post: [14, 50], corner: [14, 45], go: [18, 80], wheel: [10, 45] };
  function wpick(R, w) {   // a key picked by weight
    var tot = 0, k; for (k in w) tot += w[k]; var r = R() * tot; for (k in w) { r -= w[k]; if (r <= 0) return k; } return k;
  }
  // ---- scenes. Offense always moves right (+x); goal line at x = 110, end zone 110-120. Actors: { o: offense?, p: path, hl: our player }
  // Every scene is seeded from the label and teams, so the same play always looks the same but different plays get different routes,
  // formations and moves.
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function rng(seed) { var a = seed; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // team playbooks: how each offence leans when the play is not charted, from their schemes (the Shanahan and McVay trees' condensed bunches, stacks and fullback I-formations,
  // Baltimore's pistol, the spread empty sets of Kansas City, Buffalo and Cincinnati), as the Madden team playbooks have them. mo: how often a man goes in motion before the snap
  var TEAMBOOK = {
    SF: { iform: 3, splitb: 1.6, weak: 1.4, bunch: 1.6, mo: .75 }, LAR: { bunch: 2.4, stack: 2, trips: 1.4, iform: .4, mo: .7 }, MIA: { bunch: 1.6, stack: 1.6, spread: 1.4, mo: .8 },
    ATL: { bunch: 2, stack: 1.5, mo: .6 }, GB: { bunch: 1.8, iform: 1.6, splitb: 1.5, mo: .6 }, DET: { strong: 1.6, iform: 1.8, bunch: 1.4, mo: .6 }, WAS: { pistol: 2, spread: 1.4, mo: .45 },
    BAL: { pistol: 4, iform: 1.8, strong: 1.4, empty: .6, mo: .45 }, KC: { bunch: 1.8, trips: 1.6, empty: 1.5, mo: .55 }, BUF: { spread: 1.6, empty: 1.6, trips: 1.3, mo: .45 },
    CIN: { spread: 1.8, empty: 1.6, trips: 1.4, iform: .4, mo: .35 }, PHI: { spread: 1.4, twins: 1.4, strong: 1.3, mo: .35 }, HOU: { bunch: 1.5, iform: 1.3, mo: .55 }, TB: { trips: 1.4, spread: 1.4, mo: .4 },
    MIN: { bunch: 1.6, stack: 1.5, iform: 1.3, mo: .55 }, SEA: { bunch: 1.4, iform: 1.4, mo: .55 }, NYJ: { strong: 1.3, bunch: 1.2, mo: .45 }, CHI: { bunch: 1.5, trips: 1.4, mo: .55 }
  };
  // the Madden NFL 26 team playbooks (data/playbooks.json): each offence's own formations and plays, picked to fit what the charting knows of the real play
  // the ratings every replay uses, whichever page it is on: the players' cards (data/ratings.json), each defense's men and each team's units. Loaded here once;
  // READY settles when they are in (or after a few seconds without them), so a page can wait for it before it builds plays and every play is built the same way
  var RATS = null, PRESS = null, READY = typeof fetch === 'function' ? Promise.race([Promise.all([
      fetch('/data/ratings.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { RATS = j || {}; }).catch(function () { RATS = {}; }),
      fetch('/data/def_players.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) DEFP = j; }).catch(function () {}),
      fetch('/data/team_ratings.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) TRAT = j; }).catch(function () {}),
      fetch('/data/pressure.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) PRESS = j; }).catch(function () {})]),
    new Promise(function (res) { setTimeout(res, 5000); })]) : Promise.resolve();
  var MB = null; if (typeof fetch === 'function') fetch('/data/playbooks.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.teams && j.plays) MB = j; }).catch(function () {});
  var PAGESALT = Math.floor(Math.random() * 1e9);   // every reload re-rolls the formations, packages and concepts
  // the pass concepts: the route each spot runs (wide, slot, far side, tight end, second slot, second tight end)
  var CONC = {
        smash: { wide: 'curl', slot: 'corner', far: 'go', te: 'flat', slot2: 'out', te2: 'flat' }, mesh: { wide: 'go', slot: 'mesh1', far: 'mesh2', te: 'spot', slot2: 'flat', te2: 'flat' },
        verticals: { wide: 'go', slot: 'seam', far: 'go', te: 'seam', slot2: 'go', te2: 'seam' }, levels: { wide: 'dig', slot: 'cross', far: 'go', te: 'out', slot2: 'cross', te2: 'flat' },
        flood: { wide: 'corner', slot: 'out', far: 'dig', te: 'flat', slot2: 'out', te2: 'flat' }, stick: { te: 'stick', slot: 'flat', wide: 'go', far: 'curl', slot2: 'flat', te2: 'flat' },
        spacing: { wide: 'curl', slot: 'stick', far: 'curl', te: 'stick', slot2: 'stick', te2: 'stick' }, dagger: { slot: 'dig', wide: 'go', far: 'post', te: 'flat', slot2: 'seam', te2: 'flat' },
        postwheel: { slot: 'post', wide: 'wheel', far: 'go', te: 'stick', slot2: 'wheel', te2: 'stick' },
        yankee: { wide: 'post', far: 'dig', slot: 'seam', te: 'flat', slot2: 'drag', te2: 'flat' }, curlflat: { wide: 'curl', far: 'curl', slot: 'flat', slot2: 'flat', te: 'stick', te2: 'flat' },
        drive: { wide: 'dig', far: 'go', slot: 'drag', slot2: 'stick', te: 'flat', te2: 'flat' }, sail: { wide: 'go', slot: 'corner', far: 'out', te: 'flat', slot2: 'out', te2: 'flat' },
        snag: { wide: 'corner', slot: 'stick', far: 'flat', te: 'flat', slot2: 'curl', te2: 'stick' }, scissors: { wide: 'scpost', slot: 'sccorner', far: 'dig', te: 'flat', slot2: 'curl', te2: 'flat' }, bench: { wide: 'go', slot: 'out', far: 'curl', te: 'stick', slot2: 'out', te2: 'flat' },
        slants: { wide: 'slant', slot: 'slant', far: 'slant', slot2: 'slant', te: 'flat', te2: 'flat' },
        whipc: { wide: 'whip', slot: 'drag', far: 'comeback', te: 'stick', slot2: 'whip', te2: 'flat' }, screen: { wide: 'block', far: 'block', slot: 'block', te: 'block', slot2: 'block', te2: 'block' }
  };
  // how a quarterback reads each concept: the order his eyes go, route by route (the man he throws to is read number FTN charted, so the ones
  // before him on this list are the reads he came off). Routes not listed come after, furthest from the throw first.
  var PROG = {
    smash: ['corner', 'curl', 'hitch', 'flat'], mesh: ['spot', 'corner', 'mesh1', 'mesh2', 'flat'], verticals: ['seam', 'go', 'flat'], levels: ['dig', 'cross', 'out', 'flat'],
    flood: ['corner', 'out', 'flat'], stick: ['stick', 'flat', 'go'], spacing: ['stick', 'curl', 'flat'], dagger: ['seam', 'dig', 'post', 'flat'], postwheel: ['post', 'wheel', 'stick'],
    yankee: ['post', 'dig', 'drag', 'flat'], curlflat: ['curl', 'flat', 'stick'], drive: ['drag', 'dig', 'stick', 'flat'], sail: ['go', 'corner', 'out', 'flat'], snag: ['corner', 'stick', 'flat'],
    scissors: ['scpost', 'sccorner', 'dig', 'flat'], bench: ['out', 'curl', 'go'], slants: ['slant', 'flat'], whipc: ['whip', 'drag', 'stick', 'comeback']
  };
  var CONCSAY = { smash: 'Smash look: corner over the hitch, a high-low on the cornerback.', mesh: 'Mesh concept: two crossers rubbing underneath. Man coverage hates this.', verticals: 'Four verticals. They want to stretch you deep.',
    levels: 'Levels: the dig sitting right over the crosser.', flood: 'Flood: corner, out, flat. Three levels to one side.', stick: 'Stick concept, quick game. Stick or the flat, take what they give you.',
    spacing: 'Spacing: everybody sits down in the holes of the zone.', dagger: 'Dagger: the seam clears it out for the dig behind it.', postwheel: 'Post-wheel: the post takes the safety, the wheel runs up the sideline.',
    yankee: 'Yankee: the deep post with the dig underneath.', curlflat: 'Curl-flat. Put the flat defender in a bind.', drive: 'Drive concept: the shallow drag under the dig.', sail: 'Sail: go, corner, out, three levels on the boundary.',
    snag: 'Snag: corner, snag and flat. A triangle read.', scissors: 'Scissors: the post and the corner crossing.', bench: 'Out and up the sideline, bench concept.', slants: 'Slants. Get it out quick.', whipc: 'Whip underneath, drag behind it.' };
  var RTSAY = { corner: 'the corner', sccorner: 'the corner', curl: 'the curl', hitch: 'the hitch', flat: 'the flat', go: 'the go', seam: 'the seam', fade: 'the fade', dig: 'the dig', post: 'the post', scpost: 'the post', out: 'the out',
    cross: 'the crosser', mesh1: 'the crosser', mesh2: 'the crosser', drag: 'the drag', stick: 'the stick', spot: 'the spot', wheel: 'the wheel', slant: 'the slant', whip: 'the whip', comeback: 'the comeback', stutter: 'the double move', angle: 'the angle', screen: 'the screen' };
  // plays whose name says exactly what the receivers run, by spot (wide, slot, far, te, slot2, te2): the route the name promises, not the family it is filed under
  var PLAYRT = {
    'Double Slants': { wide: 'slant', slot: 'slant', far: 'slant', slot2: 'slant', te: 'flat', te2: 'flat' }, 'Quick Slants': { wide: 'slant', far: 'slant', slot: 'hitch', slot2: 'hitch', te: 'flat', te2: 'flat' },
    'Slants': { wide: 'slant', far: 'slant', slot: 'slant', slot2: 'hitch', te: 'flat', te2: 'flat' },
    'Mesh': { wide: 'go', slot: 'mesh1', far: 'mesh2', te: 'spot', slot2: 'flat', te2: 'flat' }, 'Mesh Spot': { wide: 'go', slot: 'mesh1', far: 'mesh2', te: 'spot', slot2: 'corner', te2: 'flat' },
    'Y-Drag': { te: 'drag', slot: 'dig', wide: 'go', far: 'go', slot2: 'flat', te2: 'flat' }, 'Double Cross': { wide: 'xdeep', far: 'xdeep2', slot: 'go', slot2: 'go', te: 'flat', te2: 'flat' },
    'Triple Out': { wide: 'out', slot: 'out', slot2: 'out', far: 'out', te: 'flat', te2: 'flat' }, 'Double Post': { wide: 'post', far: 'post', slot: 'go', slot2: 'go', te: 'flat', te2: 'flat' },
    'Y Corner': { te: 'corner', slot: 'flat', wide: 'go', far: 'curl', slot2: 'go', te2: 'flat' }, 'WR Corner': { wide: 'corner', slot: 'stick', far: 'dig', slot2: 'flat', te: 'stick', te2: 'flat' },
    'Curls': { wide: 'curl', slot: 'curl', far: 'curl', slot2: 'curl', te: 'curl', te2: 'curl' }
  };
  // where each run is designed to go: the gaps it attacks (the charted gap: middle, guard, tackle, end), and a fixed side when the number says so (26 is the halfback, the 6 hole: off tackle to the right)
  var LANE = {
    'HB Dive': { g: ['middle', 'guard'] }, 'FB Dive': { g: ['middle', 'guard'] }, 'HB Lead Dive': { g: ['middle', 'guard'] }, 'Mtn HB Dive': { g: ['middle', 'guard'] }, 'HB Gut': { g: ['middle', 'guard'] }, 'QB Draw': { g: ['middle', 'guard'] },
    'HB Wham': { g: ['middle', 'guard'] }, 'HB Slam': { g: ['middle', 'guard'] }, 'Inside Zone': { g: ['middle', 'guard', 'tackle'] }, 'HB Inside Zone': { g: ['middle', 'guard', 'tackle'] }, 'Inside Zone Split': { g: ['middle', 'guard', 'tackle'] },
    'Mtn Zone': { g: ['middle', 'guard', 'tackle'] }, 'Zone Fake Jet Wk': { g: ['guard', 'tackle'] }, '26 Duo': { g: ['tackle'], s: 'R' },
    'HB Power O': { g: ['guard', 'tackle'] }, 'Power O': { g: ['guard', 'tackle'] }, 'HB Power G': { g: ['middle', 'guard'] }, 'HB Off Tackle': { g: ['tackle'] },
    'Counter Y': { g: ['guard', 'tackle'] }, 'HB Counter': { g: ['guard', 'tackle'] }, 'Counter Str': { g: ['guard', 'tackle'] }, 'HB Counter Wk': { g: ['guard', 'tackle'] },
    'Read Option': { g: ['guard', 'tackle', 'end'] }, 'Lead Read Option': { g: ['guard', 'tackle', 'end'] }, 'HB Option': { g: ['tackle', 'end'] }, 'Triple Option': { g: ['tackle', 'end'] },
    'HB Stretch': { g: ['tackle', 'end'] }, 'Outside Zone': { g: ['tackle', 'end'] }, 'Wide Zone Wk': { g: ['tackle', 'end'] }, 'HB Toss': { g: ['end'] }, 'HB Toss Crack': { g: ['end'] }, 'Crack Toss': { g: ['end'] }, 'HB Zone Toss': { g: ['end'] },
    'Jet Sweep': { g: ['end'] }, 'Jet Sweep Wk': { g: ['end'] }, 'End Around': { g: ['end'] }, 'End Around Lead': { g: ['end'] }
  };
  var RTAL = { scpost: 'post', sccorner: 'corner', fl1: 'cross', fl2: 'dig', fl3: 'dig', seam: 'go', comeback: 'curl', drag: 'cross', whip: 'out', stick: 'curl', cross2: 'cross', stutter: 'go', fade: 'go', mesh1: 'cross', mesh2: 'cross', xdeep: 'dig', xdeep2: 'dig', spot: 'curl', hitch: 'curl' };   // a concept's route as one of the target's catch routes
  function fitD(r, air) { var f = { go: air >= 14, post: air >= 12, corner: air >= 10, flat: air <= 5, out: air <= 18, curl: air >= 4 && air <= 18, dig: air >= 7 && air <= 22, cross: air <= 12, wheel: air >= 8, slant: air >= 2 && air <= 14, angle: air <= 8, spot: air <= 10 }[r]; return f == null ? null : f; }   // could a throw this deep be that route
  function concHas(c, rt, nm) { var C = nm && PLAYRT[nm] || CONC[c]; if (!C) return false; for (var k in C) if (C[k] === rt || RTAL[C[k]] === rt) return true; return false; }
  function scene(lab, offT, defT, ourIsDef, hud, salt) {
    var K = kind(lab);
    if (!K && hud && hud.force && !/scoring adjustment|stat correction|allowed/i.test(lab || '')) {   // a league top-10 play with an odd label: a pass or a run by who made it
      var ym = /(-?\d+)\s*yd/.exec(lab || ''), yy = ym ? clamp(+ym[1], -20, 99) : 12, ps = hud.pos || '';   // the sign matters: a 4-yard loss is not a 4-yard gain
      K = ps === 'RB' || /run|rush/i.test(lab || '') ? { k: 'run', y: yy, td: /\bTD\b/.test(lab || '') } : { k: 'pass', y: yy, td: /\bTD\b/.test(lab || ''), qb: ps === 'QB' };
    }
    if (!K) return null;
    if (hud && hud.ppl && hud.ids && RATS) Object.keys(hud.ids).forEach(function (k) { var pp = hud.ppl[k], c0 = RATS[hud.ids[k]]; if (pp && c0 && (!pp.rt || pp.rt.thp == null && c0.thp != null || pp.rt.cth == null && c0.cth != null)) pp.rt = c0; });   // any page: a man the page names by id gets his full card
    var PPL = hud && hud.ppl || {}, carrierC = K.k === 'pass' && hud && hud.pos === 'QB' && PPL.mate ? PPL.mate : PPL.main, RTG = carrierC && carrierC.rt || null;   // his Madden-style rating card
    var QBR = (function () { var r0 = hud && hud.real, R0 = RATS; if (r0 && r0.qb && R0 && R0[r0.qb]) return R0[r0.qb]; if (hud && hud.pos === 'QB' && PPL.main && PPL.main.rt) return PPL.main.rt; if (PPL.mate && PPL.mate.rt && PPL.mate.rt.thp) return PPL.mate.rt; return null; })();   // the passer's card: arm, touch at each depth, on the run, with a man in his face (speed, acceleration, agility, break tackle ...)
    var QBC = PPL.qb || (hud && hud.pos === 'QB' ? PPL.main : hud && hud.matePos === 'QB' ? PPL.mate : null), QRT = QBC && QBC.rt || null;   // the passer's card
    var QAW = QRT && QRT.awr != null ? QRT.awr : QRT && QRT.ovr != null ? QRT.ovr : null, QQ = QAW != null ? clamp((QAW - 58) / 36, 0, 1) : 0.5;   // how much of the field he sees: Madden awareness (his overall until the cards carry it)
    var RRV = RTG ? (RTG.srr != null ? (RTG.srr + (RTG.mrr || RTG.srr) + (RTG.drr || RTG.srr)) / 3 : RTG.cod != null ? RTG.cod * .55 + RTG.agi * .25 + (RTG.ovr || RTG.agi) * .2 : RTG.agi) : null, RRQ = RRV != null ? clamp((RRV - 62) / 32, 0, 1) : 0.4;   // route running (the short, medium and deep ratings; change of direction and agility until the cards carry them)
    var ABL = function (names) { return !!(RTG && RTG.ab && RTG.ab.some(function (x) { return names.indexOf(x) >= 0; })); };
    var abJuke = ABL(['Ankle Breaker', 'Juke Box', 'Evasive', 'Human Joystick']), abPower = ABL(['Freight Train', 'Steamroller', 'Tank', 'Bruiser', 'Brick Wall', 'Backlash', 'Arm Bar', 'Truzz']), abBurst = ABL(['Fastbreak', "YAC 'Em Up", 'Phenom', 'Energizer']);   // Madden's abilities and X-Factors
    var carryF = RTG ? clamp(1 - 0.0085 * (RTG.spd - 80), .85, 1.15) * (abBurst ? .96 : 1) : 1;   // a 99-speed back covers the ground in 15% less time, a 60 in 15% more
    var R = rng((hash(lab + '|' + offT + defT) + (salt != null ? salt : PAGESALT)) >>> 0), pick = function (a) { return a[Math.floor(R() * a.length)]; };
    // everything decided BEFORE the snap (formation, personnel, coverage look) comes from R: the same every time for a given play.
    // everything decided AFTER the snap comes from RB, which is re-rolled for every viewing, so the plays share a start and then branch.
    var RB = rng((hash(lab + '|' + offT + defT + 'b') + (salt != null ? salt : Math.floor(Math.random() * 1e9))) >>> 0), pickb = function (a) { return a[Math.floor(RB() * a.length)]; };
    var DEC = {}, br = function (name, opts) { var tot = 0, i; for (i = 0; i < opts.length; i++) tot += opts[i][1]; var r = RB() * tot, v = opts[0][0]; for (i = 0; i < opts.length; i++) { r -= opts[i][1]; if (r <= 0) { v = opts[i][0]; break; } } DEC[name] = v; return v; };   // a branch point: later ones are weighted by earlier ones
    var FORMLAB = { splitb: 'SPLIT BACKS', twins: 'SHOTGUN TWINS', stack: 'STACKS', quads: 'QUADS', spread: 'SHOTGUN SPREAD', trips: 'SHOTGUN TRIPS', bunch: 'BUNCH', empty: 'EMPTY', pistol: 'PISTOL', iform: 'I-FORM', strong: 'SINGLEBACK STRONG', weak: 'SINGLEBACK WEAK' };
    var pickForm = function (shot, twoTE, canEmpty) {   // the formation subtype, set before the snap (the same every time for a given play)
      if (twoTE) return shot ? 'base' : 'strong';
      if (RL && RL.ql === 'P') return 'pistol';   // FTN charted it from the pistol
      var w = shot ? { spread: 2.4, twins: 1.8, stack: 1, quads: .8, trips: 2, bunch: 1.2, pistol: RL && RL.ql ? 0 : 1.3, base: 1.2, empty: canEmpty ? .8 : 0 } : { strong: 3, weak: 1.5, iform: 1.4, splitb: 1.3, bunch: .5 }, tb = TEAMBOOK[offT] || {};
      Object.keys(tb).forEach(function (k) { if (w[k] != null) w[k] *= tb[k]; });   // the team's own playbook leans
      return wpick(R, w);
    };
    // a play from the offence's Madden playbook that fits every known fact. q: gun S/U/P (G: shotgun or pistol), te (2: two tight ends), back (the target starts in the backfield),
    // run, cs (run concepts allowed), pa, mo (charted motion 1/0), air + scr (depth of the throw, screen), side (L/R). Plays seen in the team's own book weigh double
    // who a play is drawn up for, read from its Madden name: HB/RB/FB plays go to a back, TE or Y plays to the tight end, WR/X/Z/Flanker/Slot/Bubble to a receiver
    var bookRole = function (n) { n = n.replace(/\bFake \w+/g, '');   // a fake (Zone Fake Jet) names a decoy, not who gets it
      return /\b(HB|RB|FB|F)\b/.test(n) ? 'RB' : /\bTE\b|\bY\b|(^|\s)Y-/.test(n) ? 'TE' : /\b(WR|X|Z|Flanker|Slot|Bubble|Jet)\b/.test(n) ? 'WR' : /\bQB\b/.test(n) ? 'QB' : null; };
    // the play is picked from the team's whole book. A call that names a player (a TE screen, an HB angle, a Y corner) is only ever used when that is who really got the
    // ball (q.tp); and when nothing fits every fact, the softer ones give way one at a time (the motion, the side, a few yards of depth; never a charted route) before
    // the call falls back to a plain description: the formation, the number of tight ends and the throw's kind are never bent
    var bookPick = function (q) {
      var steps = [{}, { mo: null }, { mo: null, side: null }, { mo: null, side: null, slack: 5 }];   // a charted route is never given up: the call must have him running it
      for (var i = 0; i < steps.length; i++) { var q2 = {}, k2; for (k2 in q) q2[k2] = q[k2]; for (k2 in steps[i]) q2[k2] = steps[i][k2]; var r = bookPick0(q2); if (r) return r; }
      return null;
    };
    var bookPick0 = function (q) {
      var tb = MB && MB.teams[offT], c = [], tot = 0, wq = 1; if (!tb) return null;
      tb.forms.forEach(function (f) {
        if (q.gun === 'G' ? f.gun === 'U' : f.gun !== q.gun) return; if (q.te != null && (f.te >= 2) !== (q.te >= 2)) return; if (q.back && !f.backs) return;
        f.plays.forEach(function (n) {
          var p = MB.plays[n]; if (!p || (p.type === 'run') !== !!q.run || q.cs && q.cs.indexOf(p.concept) < 0 || q.mo === 0 && p.motion) return;
          var rl0 = bookRole(n); if (rl0 && q.tp && rl0 !== q.tp && !(rl0 === 'RB' && q.tp === 'FB')) return;   // a play drawn up for someone else is not the call
          if (q.run) { var ln = LANE[n]; if (ln && (q.gk && ln.g.indexOf(q.gk) < 0 || ln.s && q.dir !== ln.s)) return; }   // a run's name has to agree with where the real run went
          else if (q.strict && q.rt && q.spot && q.rt !== 'screen' && p.depth !== 'screen') { var rts = PLAYRT[n] || CONC[p.concept], rr = rts && rts[q.spot]; if (rr && (RTAL[rr] || rr) !== q.rt && rr !== q.rt) return; }   // a charted route has to be what the call says that spot runs
          if (!q.run) { var dr = { short: [0, 8], mid: [6, 17], deep: [14, 99] }[p.depth] || [0, 99], sl = q.slack || 0; dr = [dr[0] - sl, dr[1] + sl]; if (!!p.pa !== !!q.pa || (q.scr ? p.depth !== 'screen' : p.depth === 'screen' || q.air < dr[0] || q.air > dr[1]) || q.side && p.side !== 'any' && p.side !== q.side) return; }
          if (!q.run && !q.strict && q.spot && p.depth !== 'screen' && q.air != null) { var sr = (PLAYRT[n] || CONC[p.concept] || {})[q.spot], fz = sr && fitD(RTAL[sr] || sr, q.air); if (fz === false) wq = .15; else if (fz) wq = 6; else wq = 1; } else wq = 1;   // no charted route: the play whose design has him running a route that fits the throw
          var w = wq * (f.own && f.own.indexOf(n) >= 0 ? 2 : 1) * (q.mo === 1 && p.motion ? 2 : 1) * (q.rt && !q.run ? (concHas(p.concept, q.rt, n) ? 6 : 1) : 1); tot += w; c.push({ f: f, n: n, p: p, w: w });   // a charted route: the play whose design has that route
        });
      });
      if (!c.length) return null; var r = R() * tot; for (var i = 0; i < c.length; i++) { r -= c[i].w; if (r <= 0) return c[i]; } return c[c.length - 1];
    };
    var bookForm = function (g, shot, two, back) {   // the Madden set as one of the engine's alignments (two tight ends only fit the base/strong/weak looks)
      if (two) return /^(base|strong|weak)$/.test(g) ? g : shot ? 'base' : 'strong';
      return g === 'base' ? 'spread' : g === 'empty' && back ? 'spread' : g;
    };
    var bookLab = function (b) { S.book = { coach: MB.teams[offT].coach, form: b.f.name, play: b.n, mo: !!b.p.motion }; return (b.f.name + ' - ' + b.n).toUpperCase(); };
    var TO = DATA && DATA.teams[offT] || {}, TDF = DATA && DATA.teams[defT] || {}, RSHQ = clamp(((DATA && DATA.teams[defT] || {}).press != null ? (DATA.teams[defT].press - .2) / .15 : .5) * (TRAT && TRAT[defT] && TRAT[offT] ? .4 : .7) + (TRAT && TRAT[defT] && TRAT[offT] ? clamp(.5 + ((TRAT[defT].rushP != null ? TRAT[defT].rushP : .5) - (TRAT[offT].pblkP != null ? TRAT[offT].pblkP : .5)) * .6, 0, 1) * .35 : 0) + R() * (TRAT && TRAT[defT] && TRAT[offT] ? .25 : .3), 0, 1), PL = DATA && DATA.players || {}, ids = hud && hud.ids || {}, pm = PL[ids.main] || {}, mm = PL[ids.mate] || {};
    var S = { kind: K && K.k, actors: [], ball: [], texts: [], poses: [], fx: [], name: 'PLAY', off: colors(offT), def: colors(defT), end: 3.2, hud: hud || null, td: !!K.td || K.k === 'fg', offT: offT, defT: defT, dec: DEC };
    S.rebuild = function () { return scene(lab, offT, defT, ourIsDef, hud, Math.floor(Math.random() * 1e9)); };
    var RL = hud && hud.real || null; S.real = RL;
    if (RL && RL.pr == null && !RL.hit && K && (K.k === 'pass' || K.k === 'int') && !K.two) (function () {   // the play-level pressure charting is empty this season, so each pass gets the chance its defense really brought pressure that week (PFR pressures per dropback), weighted toward the plays that went wrong
      var d = new Date(), yr = String(hud.yr || (d.getMonth() < 6 ? d.getFullYear() - 1 : d.getFullYear())), dt = RL.o && RL.ho && RL.aw ? (RL.o === RL.ho ? RL.aw : RL.ho) : defT, T = PRESS && PRESS[yr] && PRESS[yr][dt], wk = T && hud.wk && T[String(hud.wk)];
      var rate = wk && wk[1] >= 12 ? wk[0] / wk[1] : T ? (function () { var a = 0, b = 0; Object.keys(T).forEach(function (k) { a += T[k][0]; b += T[k][1]; }); return b ? a / b : .225; })() : .225;
      var f = K.inc ? 1.7 : K.k === 'int' ? 1.6 : 0.75, ay = RL.ay != null ? RL.ay : 8, yd = RL.y != null ? RL.y : K.y || 0;
      if (RL.iw) f *= K.k === 'int' ? 1.2 : 1.6; if (RL.ta) f *= 2.6; if (RL.oop) f *= 1.6; if (RL.scr) f *= 1.8; if (RL.ctb) f *= 1.35; if (RL.bl >= 2) f *= 1.3; else if (RL.bl === 1) f *= 1.12; if (RL.nr >= 5) f *= 1.15;
      if (RL.screen || ay <= 0) f *= 0.3; else if (ay <= 3) f *= 0.65; if (RL.pa) f *= 1.1; if (!K.inc && K.k === 'pass') { if (yd <= 3) f *= 1.4; else if (yd >= 25) f *= 0.8; }
      var p = clamp(rate * f, 0, .7), r = rng(hash(lab + '|pr|' + (RL.c || '') + (RL.q || '') + (RL.ydl || '')))();
      S.prEst = p; if (r < p) { RL = Object.assign({}, RL, { pr: 1 }); S.real = RL; }
    })();
    // what the record says happened, in words: the play-by-play description and any highlight clip's title ("one-handed grab", "pass tipped at line")
    var EV = ((RL && RL.desc) || '') + ' | ' + ((hud && hud.txt) || '') + (RL && RL.tip ? ' | tipped' : '') + (RL && RL.bat ? ' | batted at line' : '');
    var EVf = function (re) { return re.test(EV); }; S.vis = hud && hud.l ? String(hud.l).split('@')[0].trim() : null;
    S.home = hud && hud.l ? String(hud.l).split('@')[1] : null; if (hud && hud.fk) { S.home = null; S.fkz = [hud.fk.o, hud.fk.d]; S.fkn = [hud.fkn && hud.fkn.o || '', hud.fkn && hud.fkn.d || '']; }   // the Fantasy Bowl: the field is the home manager's
    if (S.home) { S.home = S.home.trim(); logo(S.home, function () { S.fieldImg = null; }); }
    if (hud && hud.fk && hud.fkh) { S.home = hud.fkh; S.homeN = hud.fkhn || ''; var LH = LOGOS[S.home]; if (LH && !LH.ok) LH.cbs.push(function () { S.fieldImg = null; }); }   // his colours in both end zones, his name painted there, his logo at midfield, his crowd
    var reField = function () { S.fieldImg = null; }; logo(offT, reField); logo(defT, reField); if (hud && hud.po) trophy(reField);
    var qn = RL && RL.q || (hud && /Q(\d)/.test(hud.r || '') ? +/Q(\d)/.exec(hud.r)[1] : 0), hmT = RL && RL.ho || S.home;
    S.flip = !!(qn && hmT) && ((offT === hmT) !== (qn % 2 === 1));
    if (hud && hud.fbFlip != null) S.flip = !!hud.fbFlip;   // the Fantasy Bowl: each manager attacks the same end all quarter, and they change ends at each quarter   // which way the offense goes: teams change ends every quarter (the home side going right in the 1st and 3rd), so the picture turns round, the camera on the other sideline
    var A = function (o, p, hl, pos) { var a = { o: o, p: p, hl: !!hl, pos: pos }; S.actors.push(a); return a; };
    var C = function (o, x, y, react, spd, pos) { var a = { o: o, p: [[0, x, y]], chase: { x: x, y: y, r: react, v: spd }, pos: pos }; S.actors.push(a); return a; };
    var P = function (a, t0, t1, p, d) { S.poses.push({ a: a, t0: t0, t1: t1, p: p, d: d || 0 }); };   // d: which way he faces (field x), when the pose fixes it
    var jog = function (a, t0, t1, amp) {   // a lateral cut through a window of time that ends exactly where it started, so the endpoints of the play never move
      if (t1 - t0 < 0.15) return;
      var pts = [t0, (t0 + t1) / 2, t1].map(function (t) { var q = at(a.p, t); return [t, q.x, q.y]; });
      a.p = a.p.filter(function (z) { return z[0] < t0 - 0.01 || z[0] > t1 + 0.01; }).concat(pts).sort(function (m, n) { return m[0] - n[0]; });
      a.p.forEach(function (z) { if (z[0] > t0 && z[0] < t1) z[2] += amp * Math.sin(Math.PI * (z[0] - t0) / (t1 - t0)); });
    };
    var line = function (los, t1, rb, fy, blk, opt) {   // the rest of both lineups, 11 v 11: linemen locked up (driving the defense back on a run), receivers running routes, a coverage shell behind
      fy = fy || 44; S.los = los; opt = opt || {};
      var nearY = fy < 26 ? 40 : 13, slotY = nearY < 26 ? 19.5 : 33.5;
      [21.0, 23.75, 26.5, 29.25, 32.0].forEach(function (y, i) {   // (wider splits than real, so the line reads as five men, not one blob)   a run: fire off low and drive the man in front of you back; a pass: set and form the pocket, a cup with the tackles kicking back and out and the interior sitting down
        var e = i - 2, ae = Math.abs(e);
        A(true, blk ? [[0, los - 1, y], [0.25, los - 1, y], [0.55, los + 0.4, y + e * .1], [t1, los + 1.4, y + e * .2], [3.5, los + 3.6, y + e * .3]]
          : [[0, los - 1, y], [0.25, los - 1, y], [0.6, los - 1.6 - ae * .45, y + e * (ae === 2 ? .7 : .25)], [t1, los - 2 - ae * .55, y + e * (ae === 2 ? 1.1 : .35)], [3.5, los - 2.4 - ae * .5, y + e * (ae === 2 ? 1.0 : .3)]], false, 'ol');
      });
      // the defensive package, matched to what the offense shows: nickel against spread looks, dime against empty, goal line near the end zone, base (4-3 or 3-4) against under-center sets
      S.actors.forEach(function (a2) { if (a2.o && a2.pos === 'ol' && !a2.po) { a2.po = 1; P(a2, 0.3, 3.5, blk ? 'rblock' : 'pblock'); } });
      var f0 = opt.form || 'base', pkg = opt.goal ? 'goal' : f0 === 'empty' ? 'dime' : /spread|trips|bunch|twins|stack|quads/.test(f0) || f0 === 'base' && opt.shot ? 'nickel' : R() < (f0 === 'pistol' ? .5 : .3) ? (f0 === 'pistol' ? 'nickel' : '34') : 'base';
      var sdir = (f0 === 'weak' ? -1 : 1) * ((opt.teY || 31.5) > 26.5 ? 1 : -1), shf = (R() < .5 ? 1 : 0) * sdir * 1.1;   // the front shifts toward the strength: an over or an under look
      var dlPose = function (a2, i) { P(a2, 0.3, 3.5, blk || i % 2 ? 'rblock' : ['swim', 'bull', 'rip'][(i + (los | 0)) % 3]); };   // a rusher's move varies: swim, bull rush, rip
      var dlYs = (pkg === '34' ? [20.6, 24.3, 26.5, 28.7, 32.4] : [23.0, 25.2, 27.8, 30.0]).map(function (y) { return 26.5 + (y - 26.5) * 1.13; });   // spread to match the line's splits
      dlYs.forEach(function (y0, i) {
        var y = y0 + shf * (pkg === '34' ? (i === 0 || i === 4 ? .4 : 1) : 1), n = dlYs.length, e = i - (n - 1) / 2, edge = i === 0 || i === n - 1, so = e < 0 ? -1 : 1;
        A(false, blk ? [[0, los + 1, y], [0.25, los + 1, y], [t1, los + 1.9, y + e * .4], [3.5, los + 4, y + e * .6]]
          : edge ? [[0, los + 1, y], [0.25, los + 1, y], [0.7, los - 0.6, y + so * 2.4], [t1, los - 2.6, y + so * 2.6], [3.5, los - 3.6, y + so * 1.2]]   // the edge rusher dips round the tackle and bends back toward the quarterback
          : [[0, los + 1, y], [0.25, los + 1, y], [t1, los - 0.6, y + e * .4], [3.5, los - 1.3, y + e * .5]], false, 'dl');   // inside, the push collapses the pocket a little at a time
        var dA = S.actors[S.actors.length - 1]; if (!blk && edge) { P(dA, 0.3, Math.max(1.0, Math.min(1.35, t1)), 'bend'); P(dA, Math.max(1.0, Math.min(1.35, t1)), 3.5, i % 2 ? 'rip' : 'swim'); }   // the get-off (seen upfield as he widens), the bend round the tackle low with a hand at the turf, then the finish else dlPose(dA, i);
      });
      // route concepts: the target's route is one piece of a design, and the other receivers run what the concept calls for from where they line up
      var Ts = clamp((opt.T || 1.3) / 1.3, 0.85, 1.12), inwR = function (y) { return y < 26.5 ? 1 : -1; };
      var rpath = function (kd, y, d, dx) {
        var so = -inwR(y), iw = inwR(y), x0 = los - 1 - dx, st = [[0, x0, y], [0.14 * Ts, x0, y]], q = function (t, x, yy) { st.push([(t < 1.3 ? t * 0.88 : t - 0.156) * Ts, los + x, yy]); };   // a quick, explosive release: the first steps come at 88% of the old time
        if (kd === 'go') { q(0.5, 2.6, y + iw * 1.1); q(1.0, 6.5, y + so * 0.9); q(1.9, d + 8, y + so * 1.8); q(2.8, d + 19, y + so * 3.2); }   // a release move (a jab step inside, then back out), then up the sideline
        else if (kd === 'seam') { q(1.4, d + 7, y + iw * 1.4); q(2.6, d + 17, y + iw * 2); }
        else if (kd === 'post') { q(1.0, d * .8, y); q(1.8, d + 8, y + iw * 6); q(2.6, d + 16, y + iw * 9); }
        else if (kd === 'corner') { q(1.0, d * .8, y); q(1.8, d + 8, y + so * 7); q(2.6, d + 15, y + so * 10); }
        else if (kd === 'out') { q(0.95, d * .75, y); q(1.7, d * .75 + .5, y + so * 6); }
        else if (kd === 'dig') { q(1.0, d * .85 + 2, y); q(1.8, d * .85 + 3, y + iw * 8); q(2.6, d * .85 + 3.5, y + iw * 14); }
        else if (kd === 'curl') { q(1.0, d * .8, y); q(1.5, d * .8 - 2.2, y + iw * .8); }
        else if (kd === 'hitch') { q(0.8, 5.5, y); q(1.15, 4.4, y + iw * .3); }   // five or six yards, then turns and sits
        else if (kd === 'comeback') { q(1.2, d + 1.5, y + so * 1); q(1.75, d - 3, y + so * 3.5); }
        else if (kd === 'drag') { q(0.7, 3, y + iw * 3); q(1.6, 4, y + iw * 12); q(2.4, 4.4, y + iw * 20); }   // a shallow drag, three or four yards deep, all the way across
        else if (kd === 'slant') { q(0.4, 2, y); q(0.95, 5.5, y + iw * 3.2); q(1.7, 11, y + iw * 6.5); }   // three quick steps, then a hard 45 degrees to the inside
        else if (kd === 'fade') { q(1.4, d + 8, y + so * 2.2); q(2.6, d + 17, y + so * 3.6); }
        else if (kd === 'mesh1') { q(0.5, 3.6, y + iw * 1.5); q(1.2, 4.4, y + iw * 12); q(2.0, 4.8, y + iw * 22); }   // the mesh: two shallow crossers from opposite sides, one a yard under the other, passing right at the middle
        else if (kd === 'mesh2') { q(0.55, 5.6, y + iw * 1.5); q(1.3, 6.3, y + iw * 12); q(2.1, 6.6, y + iw * 22); }
        else if (kd === 'xdeep') { q(0.9, 8, y + iw * 2); q(1.7, 11.5, y + iw * 13); q(2.5, 12.5, y + iw * 24); }   // a deep crosser at twelve
        else if (kd === 'xdeep2') { q(1.0, 12, y + iw * 2); q(1.9, 16, y + iw * 13); q(2.7, 17, y + iw * 24); }   // and one over the top of it at seventeen
        else if (kd === 'spot') { q(0.9, 6, y + iw * 1.5); q(1.3, 6.4, y + iw * 2); }   // sits down in the open spot at six
        else if (kd === 'whip') { q(0.5, 2.5, y + iw * 2.5); q(0.9, 2.8, y + iw * 3); q(1.5, 3, y + so * 5); }
        else if (kd === 'stutter') { q(0.8, d * .35, y + so * .2); q(1.0, d * .35 + .4, y + so * .6); q(2.6, d + 17, y + so * 1.2); }
        else if (kd === 'flat') { q(0.9, 1, y + so * 4); q(1.7, 1.5, y + so * 9); }
        else if (kd === 'cross') { q(0.8, 3.5, y + iw * 5); q(1.8, 4.5, y + iw * 15); q(2.6, 5, y + iw * 22); }
        else if (kd === 'cross2') { q(1.0, 7, y + iw * 5); q(2.0, 8, y + iw * 15); q(2.8, 8.5, y + iw * 20); }
        else if (kd === 'stick') { q(0.8, 5, y + iw * .4); q(1.5, 5.2, y + iw * 1); }
        else if (kd === 'wheel') { q(0.7, 2, y + so * 4); q(1.6, d + 8, y + so * 8); q(2.6, d + 16, y + so * 9); }
        else if (kd === 'scpost') { q(1.1, 9, y); q(1.9, 15, y + iw * 8); q(2.7, 22, y + iw * 14); }   // scissors: the outside man's post and the slot man's corner stem together to nine yards, then swap sides, crossing in front of each other around twelve
        else if (kd === 'sccorner') { q(1.1, 9, y); q(1.9, 15, y + so * 8); q(2.7, 22, y + so * 14); }
        else if (kd === 'fl1') { q(0.7, 4, y); q(1.4, 4.6, y + iw * 8); q(2.2, 5, y + iw * 16); }   // flood: three levels all breaking in, one on top of the next: a crosser at four,
        else if (kd === 'fl2') { q(1.0, 9.5, y); q(1.7, 10, y + iw * 9); q(2.5, 10.5, y + iw * 17); }   // a dig at ten,
        else if (kd === 'fl3') { q(1.5, 14.5, y); q(2.2, 15, y + iw * 9); q(3.0, 15.5, y + iw * 17); }   // and a deep in at fifteen
        else if (kd === 'block') { q(0.4, 1.5, y + iw * .5); }
        else { q(1.6, d, y); }
        if (!/^(hitch|curl|stick|spot|comeback|block|whip)$/.test(kd) && st.length > 2) {   // a route does not just end: the receiver keeps working on the same line until the ball is out
          var l1 = st[st.length - 1], l0 = st[st.length - 2], dtl = Math.max(0.1, l1[0] - l0[0]), ex = 1.6 * Ts;
          st.push([l1[0] + ex, clamp(l1[1] + (l1[1] - l0[1]) / dtl * ex * 0.7, 1, 109), clamp(l1[2] + (l1[2] - l0[2]) / dtl * ex * 0.7, 2, 51)]);
        }
        return st;
      };
      var CR = opt.routes || CONC[opt.concept] || null;
      var route = function (y, d, dy, pos, dx, tag) {   // a receiver who is not the target: the concept's route for his spot, or a random one
        var kd = CR && CR[tag] ? CR[tag] : br('r' + Math.round(y), [['go', 1], ['curl', 1], ['out', 1], ['dig', 1], ['comeback', .6], ['stutter', .5], ['drag', .5]]);
        (S.rk = S.rk || []).push(tag + ':' + kd); var ra = A(true, rpath(kd, y, d, dx || 0), false, pos); if (ra) ra.rt = kd;
      };
      // the formation subtype decides where the skill players line up (the target keeps his own spot and nobody is stacked on him)
      var form = opt.form || 'base', av = opt.avoid, mir = function (y) { return 53 - y; }, inwd = nearY < 26 ? 1 : -1, tey = opt.teY || 31.5, slot2Y = null;
      var fix = function (y) { if (av != null && Math.abs(y - av) < 2.6) y = av + (y >= av ? 1 : -1) * 3.2; return clamp(y, 3, 50); };
      var put = function (tag, y, d, pos, dx, role) { if (opt.skip === tag) return; route(fix(y), d, (26.5 - y) * .2, pos || 'wr', dx, role || tag); };
      if (form === 'spread') { slot2Y = mir(slotY); put('slot', slotY, 8); put('te', slot2Y, 8, 'wr', 0, 'slot2'); }
      else if (form === 'trips') { slot2Y = (nearY + slotY) / 2; put('slot', slotY, 8); put('te', slot2Y, 7, 'wr', 1, 'slot2'); }
      else if (form === 'bunch') { slot2Y = nearY + inwd * 3.2; put('slot', nearY + inwd * 1.6, 8, 'wr', 2); put('te', slot2Y, 7, 'wr', 1, 'slot2'); }
      else if (form === 'twins') { slot2Y = mir(slotY); put('slot', nearY + inwd * 5, 8, 'wr', 1); put('te', slot2Y, 8, 'wr', 0, 'slot2'); }   // two receivers tight to one side, one in the far slot
      else if (form === 'stack') { slot2Y = mir(slotY); put('slot', nearY + inwd * 0.9, 8, 'wr', 2); put('te', slot2Y, 8, 'wr', 0, 'slot2'); }   // the slot stacked right behind the wide man
      else if (form === 'quads') { slot2Y = nearY + inwd * 6; put('slot', nearY + inwd * 3, 8, 'wr', 1); put('te', slot2Y, 7, 'wr', 2, 'slot2'); }   // three bunched on one side
      else if (form === 'empty') { slot2Y = mir(slotY); put('slot', slotY, 8); put('te', slot2Y, 8, 'wr', 0, 'slot2'); route(fix(tey), 9, 3.5, 'te', 1, 'te'); }
      else {
        if (opt.skip !== 'te') { if (form === 'weak') tey = 21.5; route(fix(tey), 9, 3.5, 'te', 0, 'te'); }   // the tight end: strong side, or weak
        if (opt.twoTE) route(21.5, 7, -3, 'te', 0, 'te2');   // 12 personnel: a second tight end
        else if (opt.skip !== 'slot' && form !== 'iform' && form !== 'splitb') route(fix(slotY), 8, (26.5 - slotY) * .5, 'wr', 0, 'slot');   // (two backs: the fullback takes the slot man's place)
      }
      route(fix(fy), 14, (26.5 - fy) * .2, 'wr', 0, 'far');   // the far receiver
      if (opt.skip !== 'wide') route(fix(nearY), 12, (26.5 - nearY) * .15, 'wr', 0, 'wide');   // the near receiver
      if (form === 'iform') A(true, [[0, los - 4.5, 26.5], [0.25, los - 4.5, 26.5], [0.9, los + 0.5, 26.5], [3.5, los + 3, 26.5]], false, 'rb');   // the fullback
      if (form === 'splitb') A(true, [[0, los - 5.5, 29.3], [0.25, los - 5.5, 29.3], [0.9, los - 2.5, 29.8], [3.5, los + 1, 31]], false, 'rb');   // the second back, split wide of the quarterback
      var rbx = form === 'pistol' ? los - 7 : form === 'iform' ? los - 7.5 : form === 'splitb' ? los - 5.5 : opt.shot ? los - 5 : los - 6, rby = form === 'pistol' || form === 'iform' ? 26.5 : form === 'splitb' ? 23.7 : opt.shot ? 26.5 + 2.7 * (nearY < 26 ? 1 : -1) : form === 'weak' ? 25.3 : 28;
      if (!rb && form !== 'empty') A(true, [[0, rbx, rby], [0.25, rbx, rby], [1, los - 3, rby - 5]], false, 'rb');   // the back, staying in to block
      // the coverage: the team's real mix of looks. Zone defenders drop to landmarks, man defenders shadow a receiver, blitzers come after the passer;
      // all of it is visible before the ball is thrown, and then everyone closes on the ball
      var cov = TDF.cov || { COVER_3: .4, COVER_1: .2, COVER_2: .25, COVER_4: .15 }, sh = RL && RL.cov ? RL.cov : wpick(R, cov);
      var shk = /COVER_0/.test(sh) ? 'c0' : /COVER_1|^MAN/.test(sh) ? 'c1' : /COVER_4/.test(sh) ? 'c4' : /COVER_2|2_MAN|COVER_6/.test(sh) ? 'c2' : 'c3', twoHigh = shk === 'c2' || shk === 'c4';
      var recv = S.actors.filter(function (a2) { return a2.o && (a2.pos === 'wr' || a2.pos === 'te' || a2.pos === 'rb') && a2.p[0][1] <= los; }), mans = [], lbs = [], sfs = [], dbs = [];
      var cmp = clamp((109.2 - los) / 16, .22, 1), D = function (x, y, r, v, pos, cv) { if (cmp < 1) { x = los + (x - los) * cmp; if (cv.x != null) cv.x = los + (cv.x - los) * cmp; } var a2 = C(false, x, y, r, v, pos); a2.chase.cov = cv; if (cv.t === 'man') mans.push(a2); if (pos === 'lb') lbs.push(a2); if (pos === 'sf') sfs.push(a2); if (pos === 'db') dbs.push(a2); return a2; };
      var Z = function (x, y) { return { t: 'zone', x: x, y: y }; }, M = { t: 'man' }, side = function (y) { return y < 26.5 ? -1 : 1; }, press = R() < .45;
      var manish = shk === 'c0' || shk === 'c1', lbDepth = pkg === 'goal' ? 3.5 : 4.8;
      var lbYs = { base: [21.5, 26.5, 31.5], nickel: [22, 31], dime: [26.5], goal: [20.5, 24.8, 28.2, 32.5], '34': [24.2, 29] }[pkg].map(function (y) { return y + shf * .6; });
      lbYs.forEach(function (y) { D(los + lbDepth, y, 0.55, 6.5, 'lb', manish && !(shk === 'c1' && lbs.length > 0) ? M : Z(los + 8, y + (26.5 - y) * .15)); });
      [fy, nearY].forEach(function (y) { D(los + (manish && press ? 1.8 : 6), y, 0.8, 7, 'db', manish ? M : shk === 'c3' ? Z(los + 13.5, side(y) < 0 ? 9.5 : 43.8) : shk === 'c4' ? Z(los + 11, y + (26.5 - y) * .15) : Z(los + 5, y + side(y) * 3)); });   // the corners
      if (pkg === 'nickel' || pkg === 'dime') D(los + 5, slotY, 0.7, 7, 'db', manish || shk === 'c4' ? M : Z(los + 6.5, slotY + side(slotY) * (shk === 'c2' ? -2 : 3)));   // the nickel back
      if (pkg === 'dime') { var s2 = slot2Y != null ? slot2Y : 53 - slotY; D(los + 5, s2, 0.7, 7, 'db', manish || shk === 'c4' ? M : Z(los + 7, s2 + (26.5 - s2) * .2)); }
      var nsf = pkg === 'goal' ? 1 : 2;
      if (shk === 'c0') { D(los + 5, 18, 0.5, 7, 'sf', M); if (nsf > 1) D(los + 5, 35, 0.5, 7, 'sf', M); }
      else if (twoHigh) { var sd0 = shk === 'c4' ? 4.6 : 6.4, sdp = shk === 'c4' ? 11.5 : 13; D(los + sdp, 26.5 - sd0, 0.7, 7.5, 'sf', Z(los + 16, shk === 'c4' ? 19.5 : 13)); if (nsf > 1) D(los + sdp, 26.5 + sd0, 0.7, 7.5, 'sf', Z(los + 16, shk === 'c4' ? 33.5 : 40)); }   // two-high: set a yard or two outside the hashes (quarters a touch tighter and shallower, to fit the run), then off to the deep halves
      else { D(los + 15, 26.5, 0.7, 7.5, 'sf', Z(los + 17, 26.5)); if (nsf > 1) D(los + 7, 31, 0.6, 7, 'sf', shk === 'c1' ? M : Z(los + 7, 33)); }
      // man defenders shadow the receiver nearest them
      var free = recv.slice(); mans.forEach(function (d) { var best = null, bd = 1e9; free.forEach(function (r2) { var dd = Math.abs(r2.p[0][2] - d.chase.y) + (d.pos === 'lb' ? (r2.pos === 'rb' || r2.pos === 'te' ? 0 : 12) : 0); if (dd < bd) { bd = dd; best = r2; } }); if (best) { d.chase.cov = { t: 'man', tgt: best, ly: pickb([-.9, .9]) }; free.splice(free.indexOf(best), 1); } else d.chase.cov = Z(los + 8, d.chase.y); });
      // blitzers: a certainty out of zero coverage, sometimes out of man, now and then out of zone
      var nb = RL && RL.bl != null ? RL.bl : RL && RL.rush != null ? Math.max(0, RL.rush - 4) : shk === 'c0' ? 2 : shk === 'c1' ? (R() < .35 ? 1 : 0) : (R() < .1 ? 1 : 0);   // how many were really sent (FTN's blitzer count, or the rushers over four), else the shell's habit
      var inner = dbs.slice().sort(function (u, v) { return Math.abs(u.chase.y - 26.5) - Math.abs(v.chase.y - 26.5); }), bpool = lbs.concat(inner.slice(0, Math.max(0, inner.length - 2)), sfs, inner.slice(Math.max(0, inner.length - 2)));
      var bl = bpool.slice(0, Math.min(nb, 6)); bl.forEach(function (d) { d.chase.cov = { t: 'blitz' }; d.blz = 1; }); S.blitz = bl.length; S.blitzN = nb;
      // the zone call, by the book: the deep zones split the field evenly (thirds, halves, quarters) and nobody shares one; what is left underneath is spread evenly too, the outside ones flats and the
      // inside ones hooks. A man is assigned a zone he may not line up in: he runs to it at the snap
      var zd = S.actors.filter(function (a2) { return !a2.o && a2.chase && a2.chase.cov && a2.chase.cov.t === 'zone'; }), zart = [];
      var deepSf = zd.filter(function (a2) { return a2.pos === 'sf' && (a2.chase.cov.x - los) / cmp >= 12; }).slice(0, shk === 'c2' || shk === 'c4' ? 2 : 1);
      var cbz = zd.filter(function (a2) { return a2.pos === 'db'; }).sort(function (u, v) { return Math.abs(v.chase.y - 26.5) - Math.abs(u.chase.y - 26.5); }).slice(0, 2);
      var deepD = shk === 'c3' || shk === 'c4' ? deepSf.concat(cbz) : shk === 'c2' || shk === 'c1' ? deepSf : [];
      var slot = function (list, mk) { list.sort(function (u, v) { return u.chase.y - v.chase.y; }); list.forEach(function (a2, ii) { var cy = (ii + 0.5) * 53 / list.length, hw = Math.min(9, 53 / list.length / 2 * .94), z = mk(ii, list.length); a2.chase.cov.x = los + z.dx * cmp; a2.chase.cov.y = cy; zart.push({ x: los + z.dx * cmp, y: cy, hx: z.hx * cmp, hy: hw, col: z.col }); }); };
      slot(deepD, function (ii, n) { return { dx: n === 4 ? 16.5 : 17, hx: n === 4 ? 4.5 : 5, col: '#2b6cff' }; });
      var under = zd.filter(function (a2) { return deepD.indexOf(a2) < 0; });
      slot(under, function (ii, n) { var flat = n >= 4 && (ii === 0 || ii === n - 1); return flat ? { dx: 4, hx: 2.2, col: '#3ddc84' } : { dx: 8, hx: 3, col: '#ffd23f' }; });
      // the box: when the play is charted with its real count of defenders in the box (FTN or participation), the front is set to it before the snap. A stacked box (8+) walks a safety down, then a
      // nickel back; a light one (6 or fewer) walks a linebacker out. He keeps the assignment he had (the zone on the art), he just does not line up in it
      var bxN = RL && RL.box != null ? RL.box : null;
      if (bxN != null) {
        var inB = function (a2) { var q = a2.chase || { x: a2.p[0][1], y: a2.p[0][2] }; return !a2.o && /^(dl|lb|sf|db)$/.test(a2.pos || '') && q.x <= los + 5.5 && q.y >= 18 && q.y <= 35; }, gaps = [31.8, 21.2, 29.5, 23.5, 27.8, 25.2], gi = 0;
        for (var gl = 0; gl < 4; gl++) {
          var curB = S.actors.filter(inB).length;
          if (curB < bxN) {
            var up = sfs.concat(inner).filter(function (a2) { return a2.chase && !inB(a2) && !a2.boxed; }).sort(function (u, v) { return (u.pos === 'sf' ? 0 : 1) - (v.pos === 'sf' ? 0 : 1) || Math.abs(u.chase.y - 26.5) - Math.abs(v.chase.y - 26.5); })[0];
            if (!up) break; up.boxed = 1; up.chase.x = los + 4.6; up.chase.y = gaps[gi++ % gaps.length]; up.p[0] = [0, up.chase.x, up.chase.y];
          } else if (curB > bxN) {
            var out = lbs.filter(function (a2) { return a2.chase && inB(a2) && !a2.boxed; }).sort(function (u, v) { return Math.abs(v.chase.y - 26.5) - Math.abs(u.chase.y - 26.5); })[0];
            if (!out) break; out.boxed = 1; out.chase.x = los + 6.8; out.chase.y = clamp(out.chase.y + (out.chase.y < 26.5 ? -1 : 1) * 6.5, 6, 47); out.p[0] = [0, out.chase.x, out.chase.y];
          } else break;
        }
        S.box = bxN;
      }
      S.zart = zart; S.dart = S.actors.filter(function (a2) { return !a2.o && a2.chase && a2.chase.cov; }).map(function (a2) { return { a: a2, cv: a2.chase.cov }; });
      S.shell = { base: 'BASE', '34': '3-4', nickel: 'NICKEL', dime: 'DIME', goal: 'GOAL LINE' }[pkg] + ' ' + { c0: 'COVER 0', c1: 'COVER 1', c2: 'COVER 2', c3: 'COVER 3', c4: 'COVER 4' }[shk] + (bl.length ? ' BLITZ ' + bl.length : '') + (S.box >= 8 ? ' - ' + S.box + ' IN THE BOX' : '');
      S.pkg = pkg; S.shk = shk; S.qbx = opt.qx || los - 5;
    };
    // an existing defender is given a new path (so a play never has more than eleven of them): the one lined up nearest y0 in the given spot
    var takeDef = function (pos, y0, build, asBlitz) {   // asBlitz: the man is coming after the passer, so the man the defense marked as its blitzer is the one who comes
      var best = null, bd = 1e9;
      [true, false].forEach(function (pass1) { if (best) return; S.actors.forEach(function (a) { if (a.o || a.taken || a.pos !== pos || pass1 && !!a.blz !== !!asBlitz) return; var sy = a.chase ? a.chase.y : a.p[0][2], d = Math.abs(sy - y0); if (d < bd) { bd = d; best = a; } }); });
      if (!best) return null;
      if (asBlitz && !best.blz) { best.blz = 1; S.blitz = (S.blitz || 0) + 1; if (S.dart && !S.dart.some(function (e) { return e.a === best; })) S.dart.push({ a: best, cv: { t: 'blitz' } }); }
      else if (!asBlitz && best.blz) { best.blz = 0; S.blitz = Math.max(0, (S.blitz || 1) - 1); }   // a marked blitzer drafted into another job stops being shown as one
      var sx = best.chase ? best.chase.x : best.p[0][1], sy2 = best.chase ? best.chase.y : best.p[0][2];
      best.chase = null; best.p = build(sx, sy2); best.taken = true; return best;
    };
    var takeOff = function (pos, y0, build) {   // the same for the offense: an existing blocker or receiver is given the role
      var best = null, bd = 1e9;
      S.actors.forEach(function (a) { if (!a.o || a.taken || a.role || a.pos !== pos) return; var d = Math.abs(a.p[0][2] - y0); if (d < bd) { bd = d; best = a; } });
      if (!best) return null;
      best.p = build(best.p[0][1], best.p[0][2]); best.taken = true; return best;
    };
    // a tackle: the nearest defender comes across, launches, wraps the carrier and drives him back, and both go to the ground (a second one piles on)
    var wrap = function (carrier, te, gang) {
      var sg = carrier.o ? 1 : -1, cam = S.flip ? -1 : 1, c = at(carrier.p, te), pool = S.actors.filter(function (a) { return a.o !== carrier.o && !a.taken && a.pos !== 'dl' && a.pos !== 'ol' && a.pos !== 'qb'; });   // sg: the way he is running (an interception comes back the other way)
      pool.forEach(function (a) { var sx = a.chase ? a.chase.x : a.p[0][1], sy = a.chase ? a.chase.y : a.p[0][2]; a._d = Math.abs(sx - c.x) + Math.abs(sy - c.y) * 1.4; });
      pool.sort(function (u, v) { return u._d - v._d; });
      var mk = function (a, ex, ey2, t0, t1) {
        var sx = a.chase ? a.chase.x : a.p[0][1], sy = a.chase ? a.chase.y : a.p[0][2]; a.chase = null; a.taken = true;
        var lp = at(a.p, Math.max(0, t0 - 0.7)), bh = (lp.x - c.x) * sg < -1.5 && (sx - c.x) * sg < 0; a._side = bh ? -1 : 1; var es = sg * a._side;   // a chaser who is behind him at the end tackles him from behind (he never runs past and turns round to dive back)
        a.p = [[0, sx, sy], [Math.max(t0 - 0.6, 0.4), sx + (c.x + 3.5 * es - sx) * 0.55, sy + (c.y - sy) * 0.55], [t0, c.x + ex * es, c.y + ey2], [t1, c.x + (ex - 1) * es, c.y + ey2 + 0.3]]; return a;
      };
      var obK = carrier.ob || RL && RL.ob;
      if (obK && !K.td) {   // out of bounds: a defender shoves him over the sideline (or he runs out himself); nobody falls, he stumbles on and slows, the play is dead
        var low = c.y < 26.5, edge = low ? 0 : 53.3, inw = low ? 1 : -1, cq0 = at(carrier.p, te - 0.4), shove = obK === 1, d0 = pool[0];
        // he does not teleport to the sideline: from wherever he is, the run bends toward it over the time the distance takes (about seven yards a second sideways, as he keeps his speed up the field),
        // starting no earlier than he got the ball
        var tgtY = edge - inw * 0.8, dEdge = Math.abs(c.y - tgtY), hs0 = (S.ball && S.ball.hold || []).filter(function (h) { return h[2] === carrier; })[0], tGot = hs0 ? hs0[0] + 0.15 : 0.9;
        var orig = carrier.p, tb = te - 0.6; for (var fi = 0; fi < 4; fi++) tb = Math.max(te - clamp(Math.abs(at(orig, tb).y - tgtY) / 5 + 0.3, 0.6, 2.8), tGot);   // how long it takes depends on how far he still has to go when he starts
        var sm9 = function (k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, tIn = edge + inw * (low ? 0.5 : 0.9);   // he runs to just inside the chalk (the near side, nearer the camera, with a bit more grass so he does not read as out) and crosses it only at the whistle
        var bent = orig.filter(function (z) { return z[0] < tb; });
        for (var ub = tb; ub < te - 0.3; ub += 0.2) { var zb = at(orig, ub), kb = sm9((ub - tb) / (te + 0.05 - tb)); bent.push([ub, zb.x, zb.y + (tIn - zb.y) * kb]); }
        var cEnd = at(orig, te - 0.4), kE = sm9((te - 0.4 - tb) / (te + 0.05 - tb));
        bent.forEach(function (z) { z[2] = inw < 0 ? Math.min(z[2], tIn) : Math.max(z[2], tIn); });   // whatever the run's own line did (a sweep bending wide), he is inbounds until the whistle
        carrier.p = bent; carrier.p.push([te - 0.4, cEnd.x, inw < 0 ? Math.min(cEnd.y + (tIn - cEnd.y) * kE, tIn) : Math.max(cEnd.y + (tIn - cEnd.y) * kE, tIn)], [te + 0.05, c.x + 0.7 * sg, tgtY], [te + 0.8, c.x + 1.9 * sg, edge - inw * 2.1]); c.y = tgtY;

        var tkO = d0 ? (function (a) { var sx = a.chase ? a.chase.x : a.p[0][1], sy = a.chase ? a.chase.y : a.p[0][2]; a.chase = null; a.taken = true;
          a.p = [[0, sx, sy], [Math.max(te - 0.7, 0.4), sx + (c.x + 3 * sg - sx) * 0.55, sy + (c.y + inw * 1.2 - sy) * 0.55], [te - 0.08, c.x + (shove ? 0.2 : -1.6) * sg, c.y + inw * (shove ? 1.0 : 1.4)], [te + 0.5, c.x + (shove ? 1.4 : 0.3) * sg, edge + inw * 0.7]]; return a; })(d0)
          : A(!carrier.o, [[0, c.x + 12 * sg, c.y + 5], [te - 0.08, c.x + 0.2 * sg, c.y + inw * 1.0], [te + 0.5, c.x + 1.4 * sg, edge + inw * 0.7]], false, 'db');
        if (shove) { P(tkO, te - 0.22, te + 0.14, 'stiff', sg); P(carrier, te - 0.02, te + 0.5, 'stagger'); (S.hits = S.hits || []).push({ t: te, x: c.x + 0.5 * sg, y: c.y + inw * 0.4 }); }
        if (RL.tk && RL.tk.length) { tkO.role = 'tk'; S.tkName = RL.tk.map(function (x) { return String(x[1] || '').toUpperCase(); }).filter(Boolean).join(' & '); S.tkT = te + 0.1; }
        tkO.tkl = true; S.down = null; S.obT = te; S.texts.push({ t: te + 0.08, s: 'OUT OF BOUNDS', big: true });
        return tkO;
      }
      if (RL && RL.tk && RL.tk.length) gang = RL.tk.length > 1;   // the real tackle: one man or two
      var tk = pool[0] ? mk(pool[0], 0.9, 0.2, te - 0.06, te + 0.45) : A(!carrier.o, [[0, c.x + 12 * sg, c.y + 5], [te - 0.06, c.x + 0.9 * sg, c.y + 0.2], [te + 0.45, c.x - 0.1 * sg, c.y + 0.5]], false, 'db');
      if (carrier.o && !S.fum && pool[0] && RB() < .12) {   // he goes for the ball as he tackles him (the punch, the rip), and the carrier holds on: a swipe at the ball is no longer the sign of a fumble
        P(tk, te - 0.36, te - 0.08, 'throw'); imp('stiff', te - 0.1, c.x + 0.3 * sg, c.y, [carrier]); if (RB() < .45) S.texts.push({ t: te + 0.15, s: pick(['HOLDS ON!', 'BALL SECURE!', 'TWO HANDS ON IT!']), until: te + 0.9 }); }
      var bhd = tk._side === -1, fd0 = bhd ? sg : -sg;   // from behind: he faces the way the carrier runs, and lands on his back
      var ts = bhd ? br('tackleB', [['dive', 2], ['ankle', 1.4]]) : br('tackle', gang ? [['wrap', 2], ['drive', 2], ['dive', 1]] : [['dive', 1.4], ['wrap', 3], ['drive', 1.3], ['ankle', 1]]);   // how he brings him down (from behind: a dive on his back or a shoestring tackle)
      var tq = te - 0.3, cq = at(carrier.p, tq), ul = Math.hypot(c.x - cq.x, c.y - cq.y), churn = !bhd && ts === 'wrap' && tq > (carrier.p[1] ? carrier.p[1][0] + 0.3 : 1) && ul > 0.8;
      if (churn) {   // the wrap-up: he meets him a step short, the carrier keeps his legs going and drags him another yard, then goes down forward under the pile
        var gl = Math.min(ul, 1.2), qx = c.x - (c.x - cq.x) / ul * gl, qy = c.y - (c.y - cq.y) / ul * gl, ts0 = tk.p[0];
        carrier.p = carrier.p.filter(function (z) { return z[0] < tq - 0.04 || z[0] > te - 0.01; }); carrier.p.push([tq, qx, qy]); carrier.p.sort(function (m, n) { return m[0] - n[0]; });
        tk.p = [ts0, [Math.max(tq - 0.6, 0.4), ts0[1] + (qx + 3.5 * sg - ts0[1]) * 0.55, ts0[2] + (qy - ts0[2]) * 0.55], [tq, qx + 0.8 * sg, qy + 0.15], [te, c.x + 0.75 * sg, c.y - cam * 0.15], [te + 0.45, c.x + 1.1 * sg, c.y - cam * 0.15]];
        P(tk, tq - 0.16, te + 0.04, 'wrap', -sg); P(tk, te + 0.04, 99, 'down', -sg);   // driven over backwards, the carrier on top of him
        if (S.down && S.down.a === carrier) { S.down.t = te + 0.04; S.down.fwd = true; }
        (S.hits = S.hits || []).push({ t: tq, x: qx + 0.4 * sg, y: qy }); (S.shake = S.shake || []).push({ t: tq, a: 1 });
      }
      // every other tackle is decided by momentum, the way the sack is: at contact the two bodies lock, travel together the way their combined momentum
      // (weight x speed) carries them, and go down as one, slowly when it is a big collision. Head on and the tackler bigger or faster: the carrier is
      // stood up and knocked back, the tackler landing on top. Head on and the carrier heavier: he falls forward over him. Side on: they go down sideways
      // across the field. From behind: the carrier stumbles on with a man round his waist and pitches forward; at the ankles: a longer, tumbling trip.
      var TW = { db: 195, sf: 205, lb: 240, dl: 290, ol: 310, wr: 200, te: 250, rb: 215, qb: 225 }, wOf = function (a) { var pp = a.role && hud && hud.ppl && hud.ppl[a.role]; return pp && pp.wt || TW[a.pos] || 215; };
      var vOf = function (a, t1) { var p0 = at(a.p, t1 - 0.25), p1 = at(a.p, t1); return [(p1.x - p0.x) / 0.25, (p1.y - p0.y) / 0.25]; };
      var LOCK = null;
      if (!churn) {
        // the tackler's own ratings, when the play names him: HIT POWER makes the stop-hit (and how hard it lands), TACKLE is technique (a sure tackler wraps and
        // stops him short; a poor one gets dragged on, or ends up lunging at his ankles), his real weight goes into the collision
        var dq = (function () { var nm = RL && RL.tk && RL.tk[0] && RL.tk[0][1], T0 = DEFP && DEFP.t && DEFP.t[S.swap ? S.offT : S.defT]; if (!T0) return null;
          if (!nm) { var gp = { dl: 'dl', lb: 'lb', db: 'db', sf: 'sf' }[tk.pos] || 'lb', r1 = T0.filter(function (z) { return z[1] === gp; })[0]; return r1 ? { tak: r1[8], hit: r1[9], wt: r1[11], str: r1[19] } : null; }   /* nobody charted: the starter at his spot */
          var nk = function (n) { return String(n || '').toLowerCase().replace(/[^a-z.]/g, '').replace(/(jr|sr|ii|iii|iv)$/, ''); }, r = T0.filter(function (z) { return nk(z[0]) === nk(nm) || nk(z[12]) === nk(nm); })[0]; return r ? { tak: r[8], hit: r[9], wt: r[11], str: r[19] } : null; })();
        var TAK = dq && dq.tak || 70, HIT = dq && dq.hit || 70, sure = clamp((TAK - 58) / 37, 0, 1), pow = clamp((HIT - 55) / 40, 0, 1);
        var vc = vOf(carrier, te), vt = vOf(tk, te - 0.06), mc = wOf(carrier), mt = dq && dq.wt || wOf(tk), sc = Math.hypot(vc[0], vc[1]), st = Math.hypot(vt[0], vt[1]);
        var cosA = sc > .5 && st > .5 ? (vc[0] * vt[0] + vc[1] * vt[1]) / (sc * st) : bhd ? 1 : -1, pc = mc * sc, pt = mt * st;
        var V = [(mc * vc[0] + mt * vt[0]) / (mc + mt), (mc * vc[1] + mt * vt[1]) / (mc + mt)], heavy = clamp((pc + pt) / 3400, .25, 1);
        var style = bhd && cosA > .45 ? (ts === 'ankle' && sure < .42 || sure < .25 && RB() < .4 ? 'ankle' : 'behind') : cosA < -.4 ? (pt * (.7 + pow * .6) > pc * .8 ? 'boom' : 'over') : 'side';
        heavy = clamp(heavy * (.8 + pow * .4), .25, 1);
        if (style === 'boom' && Math.abs(V[0]) < 1.2) V[0] = -sg * (1.2 + heavy);   // a stop-hit always puts him on his back, going the wrong way
        if (style === 'over' || style === 'behind' || style === 'ankle') V[0] = sg * Math.max(Math.abs(V[0]), 2.2 + heavy * (style === 'ankle' ? 2.6 : 1.4));
        var sV = Math.hypot(V[0], V[1]) || 1, sl = (style === 'ankle' ? .3 : .14 + .16 * heavy) * (style === 'behind' ? 1.35 - .5 * sure : 1), fdur = (style === 'ankle' ? .5 : .34) + .2 * heavy, dist = clamp(sV * .13 * (.6 + heavy * .6) * (style === 'boom' || style === 'side' ? 1 : 1.3 - .55 * sure) * (style === 'ankle' ? 1.35 : 1), .3, style === 'ankle' ? 2.6 : 2), ux = V[0] / sV, uy = V[1] / sV;
        var cfwd = ux * sg > 0, tkO0 = at(tk.p, te - 0.06), ofy = clamp(tkO0.y - c.y, -.7, .7), ofx = style === 'behind' ? -.7 * sg : style === 'ankle' ? -1.1 * sg : style === 'side' ? .15 * sg : .65 * sg;   // where he makes contact follows from his angle: at the back of the waist, at the heels, at the hip, square in the chest
        if (style === 'side') ofy = (tkO0.y >= c.y ? 1 : -1) * .7;
        var tq0 = tk.p.filter(function (z) { return z[0] < te - 0.4; }), tq1 = at(tk.p, te - 0.4); tk.p = tq0.concat([[te - 0.4, tq1.x, tq1.y], [te - 0.06, c.x + ofx, c.y + ofy]]);   // his last steps go to that spot
        var tL = te + sl, tF = tL + fdur, cpre = carrier.p.filter(function (z) { return z[0] < te - 0.01; });
        carrier.p = cpre.concat([[te, c.x, c.y], [tL, c.x + ux * dist * .45, c.y + uy * dist * .45], [tF, c.x + ux * dist, c.y + uy * dist]]);
        var tpre = tk.p.filter(function (z) { return z[0] < te - 0.07; }), tdv = style === 'ankle' || ts === 'dive' && style !== 'behind';   // he ends up across the carrier: on top of a man knocked back, draped over the legs of one who fell forward
        tk.p = tpre.concat([[te - 0.06, c.x + ofx, c.y + ofy], [tL, c.x + ofx * .7 + ux * dist * .45, c.y + ofy * .6 + uy * dist * .45], [tF, c.x + ux * dist + (cfwd ? -.5 : .55) * sg + ofx * .2, c.y + uy * dist + ofy * .3]]);
        var fdT = style === 'behind' || style === 'ankle' ? sg : -sg;
        P(tk, te - 0.62, te - (tdv ? 0.3 : 0.26), 'ready', fdT); P(tk, te - (tdv ? 0.3 : 0.26), te + 0.02, tdv ? 'dive' : 'lunge', fdT); P(tk, te + 0.02, tL, tdv ? 'dive' : style === 'behind' ? 'drag' : 'drive2', fdT);   // a dive stays down at his heels; a man arriving from behind hangs on round the waist; one meeting him square drives through
        P(tk, tL, tF, style === 'over' ? 'fall' : 'fallf', fdT); P(tk, tF, 99, style === 'over' ? 'laid' : 'laidf', fdT);
        if (!S.poses.some(function (e) { return e.a === carrier && e.t1 > te - 0.4 && e.t0 < te - 0.04; })) P(carrier, te - 0.4, te - 0.04, 'cover');   // the ball tucked in with both arms before contact (nothing else going on)
        P(carrier, te - 0.04, tL, style === 'boom' || style === 'side' && !cfwd ? 'hit' : 'trip');
        if (S.down && S.down.a === carrier) { S.down.t = tL; S.down.dur = fdur; S.down.fwd = cfwd; }
        var hk = style === 'boom' || heavy > .8 ? 'boom' : 'tkl'; imp(hk, te, c.x + ofx * .5, c.y + ofy * .5, [tk, carrier]);
        (S.shake = S.shake || []).push({ t: te, a: hk === 'boom' ? 1.5 : .8 }, { t: tF, a: .5 + heavy * .7 }); imp('land', tF, c.x + ux * dist, c.y + uy * dist, [carrier]);
        LOCK = { tF: tF, x: c.x + ux * dist, y: c.y + uy * dist, fwd: cfwd, style: style }; S.tkStyle = style; S.tkQ = { tak: TAK, hit: HIT, dist: +dist.toFixed(2) };
      } else if (S.down && S.down.a === carrier) S.down.dur = .42;
      if (RL && RL.tk && RL.tk.length) { tk.role = 'tk'; S.tkName = RL.tk.map(function (x) { return String(x[1] || '').toUpperCase(); }).filter(Boolean).join(' & '); S.tkT = te + 0.1; }
      var fwd = LOCK ? LOCK.fwd : churn;
      if (gang && pool[1]) { var g2 = mk(pool[1], fwd ? 3.4 : 0.2, cam * 0.3, te + 0.2, te + 0.5); if (RL && RL.tk && RL.tk[1]) g2.role = 'tk2';
        if (LOCK) { g2.p[g2.p.length - 1] = [LOCK.tF - 0.05, LOCK.x - 0.2 * sg, LOCK.y + cam * 0.35]; P(g2, te + 0.12, LOCK.tF - 0.05, 'dive', -sg); P(g2, LOCK.tF - 0.05, 99, 'pile2', -sg); (S.shake = S.shake || []).push({ t: LOCK.tF, a: .7 }); }   // the second man arrives as they go down and lands on top of the pile
        else P(g2, te + 0.3, 99, 'pile', -sg); }   // the second man lands across him
      tk.tkl = true; if (g2) g2.tkl = true;
      if (!LOCK) carrier.p.push([te + 0.45, c.x + 0.4 * sg, c.y]); S.fx.push({ t: te, x: c.x + 0.4 * sg, y: c.y + 0.3 }); if (gang && !LOCK) (S.shake = S.shake || []).push({ t: te, a: 1 });
      S.pileOn = { a: carrier, sg: sg, te: LOCK ? LOCK.tF - 0.1 : te + 0.04, n: Math.max(0, (RB() < .2 ? 1 : RB() < .55 ? 2 : 3) - (gang && pool[1] ? 1 : 0)), fwd: fwd };   // the rest of the pursuit arrives and piles on (picked once their chase is known)
      return tk;
    };
    var dur = function (yd, base, per) { return base + yd * per; };
    var tdText = function (t, s, two) { S.tdT = t; S.texts.push({ t: t, s: s || (two ? '2-POINT GOOD!' : 'TOUCHDOWN!'), big: true, flash: true, res: true }); };
    var firstDown = function (yd, t) { if (RL && RL.dn && RL.tg != null && !K.td && !K.two) { S.fdMargin = yd - RL.tg; S.fdAt = t; } if (RL && RL.dn && RL.tg != null && yd >= RL.tg && !K.td && !K.two) { S.texts.push({ t: t, s: 'FIRST DOWN!', big: true, flash: true, res: true }); return true; } return false; };   // the same pop as a touchdown
    var posMap = { QB: 'qb', RB: 'rb', WR: 'wr', TE: 'te' }, mp = hud && hud.pos || '';
    // how a scorer celebrates: arms up, a dance, or spiking the ball (the ball leaves his hands and bounces)
    // each position has its own way of showing it: linemen flex and clap, backs dance, receivers dab and griddy, the quarterback points and pumps his fist
    var POSC = { qb: ['point', 'pump', 'heart', 'salute', 'guns', 'cradle'], rb: ['dance', 'flex', 'chest', 'griddy'], wr: ['dab', 'griddy', 'archer', 'pump', 'guns', 'clap'], te: ['flex', 'chest', 'clap', 'archer'], ol: ['flex', 'chest', 'clap', 'pump'], dl: ['chop', 'flex', 'belt', 'wings'], lb: ['chop', 'flex', 'belt', 'nono'], db: ['wings', 'nono', 'chest', 'dance'], sf: ['wings', 'nono', 'chest', 'dance'] };
    var bigCheer = function (a, t0, yds) {   // a big gain that is not a score: the quarterback and a few teammates react, more of them and more of a show the longer it was
      var lvl = yds >= 45 ? 3 : yds >= 30 ? 2 : yds >= 20 ? 1 : 0; if (!lvl) return;
      var react = function (m, tA, poses) { if (!m || m.p.length < 2) return; var c0 = at(m.p, tA); m.p = m.p.filter(function (z) { return z[0] < tA; }).concat([[tA, c0.x, c0.y]]); m.blk = null; S.poses = S.poses.filter(function (e) { return !(e.a === m && e.t1 > tA); }); P(m, tA, 99, pick(poses)); };
      var qbA = S.actors.filter(function (z) { return z.o === a.o && z.pos === 'qb' && z !== a && !z.chase; })[0];
      var QBP = lvl === 1 ? ['pump', 'clap', 'point'] : lvl === 2 ? ['point', 'pump', 'salute', 'heart'] : POSC.qb;
      if (qbA) react(qbA, t0 + 0.2 + RB() * 0.3, QBP);
      var mates = S.actors.filter(function (z) { return z !== a && z.o === a.o && !z.chase && z.p.length > 1 && z.pos !== 'qb'; });
      for (var ci = 0; ci < lvl + 1 && mates.length; ci++) { var mt = mates.splice(Math.floor(RB() * mates.length), 1)[0]; react(mt, t0 + 0.15 + RB() * 0.55, lvl === 1 ? ['clap', 'pump', 'cheer'] : POSC[mt.pos] || ['clap', 'cheer']); }
    };
    // a takeaway turns the play around: from the moment the defense has the ball the offense are the pursuers (each one reacts, then takes his angle at his
    // own speed), and the defense turns blockers for the man with the ball (laid out once the pursuit is simulated, see S.retBlk)
    var turnover = function (car, t0) {
      S.toRet = car; S.retBlk = { a: car, t0: t0 };
      var SPD = { ol: 7.4, qb: 9, te: 9.6, rb: 10.4, wr: 10.8 };
      S.actors.forEach(function (a) {
        if (a.o === car.o || a === car || a.chase || !a.p.length || S.down && S.down.a === a) return;
        if (S.poses.some(function (e) { return e.a === a && e.t1 > 90 && e.t0 < t0 + 1.2; })) return;   // he is on the ground
        var r = t0 + (a.pos === 'ol' ? 0.45 : 0.22) + RB() * 0.3, q = at(a.p, r);   // the big men are slower to see it and slower to turn
        a.chase = { x: q.x, y: q.y, r: r, v: (SPD[a.pos] || 7.6) * (0.94 + RB() * 0.1), pre: a.p.slice() }; a.retCh = 1;
        S.poses.forEach(function (e) { if (e.a === a && e.t1 > r) e.t1 = Math.max(e.t0, r); });
      });
    };
    var jogUp = function (a, tr, yd) { var q = at(a.p, tr); a.p = a.p.filter(function (z) { return z[0] <= tr; }).concat([[tr, q.x, q.y], [tr + 0.55, q.x - yd, q.y]]); a.blk = null; P(a, tr, tr + 0.55, 'run', -1); return tr + 0.55; };   // after the stop he gets up and jogs a few yards upfield (toward the end zone he is attacking) to celebrate there
    var celebrate = function (a, t0, ball) {   // every scorer has a routine of his own: a signature move, then a second one; his teammates run over to join him
      var CEL = { qb: ['point', 'cradle', 'plane', 'pump', 'heart', 'salute', 'guns', 'bowc'], rb: ['dance', 'flex', 'chest', 'griddy', 'flip', 'salute', 'bowc'], wr: ['dab', 'plane', 'griddy', 'archer', 'guns', 'flip', 'heart', 'shush', 'cradle'], te: ['flex', 'chest', 'clap', 'griddy', 'salute', 'archer'], ol: ['flex', 'chest', 'clap', 'pump'], dl: ['chop', 'belt', 'flex', 'wings', 'shush'], lb: ['chop', 'belt', 'nono', 'flex', 'wings', 'shush'], db: ['nono', 'wings', 'griddy', 'shush', 'archer', 'flip', 'dab'], sf: ['nono', 'wings', 'shush', 'guns', 'flip', 'griddy'], k: ['cheer', 'point', 'flex', 'pump', 'guns'], p: ['cheer', 'point'] };
      var JOIN = a.o ? ['chest', 'cheer', 'pump', 'clap', 'point', 'dance', 'griddy'] : ['chest', 'cheer', 'pump', 'wings', 'point', 'nono'];   // a defense mobs its man its own way
      var wh0 = a.role && hud && hud.ppl && hud.ppl[a.role] || {}, small = /^(wr|rb|db|sf)$/.test(a.pos || '') && (wh0.wt ? wh0.wt <= 215 : a.pos !== 'rb');   // only a small, quick skill player throws a backflip
      var cl0 = (CEL[a.pos] || ['cheer', 'dance', 'flex', 'point']).filter(function (z) { return z !== 'flip' || small; }), c = pick(cl0.concat(['kneel', ball ? 'spike' : 'cheer'])), c2 = pick(cl0.filter(function (z) { return z !== c && z !== 'flip'; }).concat(['point', 'pump']));
      var mates = S.actors.filter(function (z) { return z !== a && z.o === a.o && !z.chase && z.p.length > 1; }), sp = at(a.p, t0 + 0.7);
      var qbM = a.o && a.pos !== 'qb' ? mates.filter(function (z) { return z.pos === 'qb'; })[0] : null, nM = a.celN || (K.td && K.y != null ? (K.y >= 40 ? 5 : K.y >= 15 ? 4 : K.y >= 5 ? 3 : 2) : 4);   // the longer the score, the bigger the party; the quarterback is always in it
      var prv5 = null;
      for (var mi = 0; mi < nM && mates.length; mi++) {
        var mt = (mi === 0 && qbM ? mates.splice(mates.indexOf(qbM), 1)[0] : mates.splice(Math.floor(RB() * mates.length), 1)[0]), lin = mt.pos === 'ol' || mt.pos === 'dl', tA = t0 + 0.2 + RB() * 0.45, c0 = at(mt.p, tA, lin);
        var an = RB() * Math.PI * 2, tx = clamp(sp.x - 0.5 + Math.cos(an) * 1.7, 1, 116.4), ty = clamp(sp.y + Math.sin(an) * 1.4, 1, 52.3), dist = Math.hypot(tx - c0.x, ty - c0.y);
        if (mi === 2 && prv5) { tx = clamp(prv5.x + (prv5.x > sp.x ? 2.0 : -2.0), 1, 116.4); ty = prv5.y; dist = Math.hypot(tx - c0.x, ty - c0.y); }   // (the third man in pulls up beside the second: they slap hands)
        if (dist > 24) { P(mt, t0 + 0.5 + RB() * 0.9, 99, pick(JOIN)); continue; }   // too far off: he celebrates where he is
        var tB = tA + Math.max(0.35, dist / (lin ? 5.5 : 7.5));
        mt.p = mt.p.filter(function (z) { return z[0] < tA; }).concat([[tA, c0.x, c0.y], [tB, tx, ty]]); mt.blk = null;
        S.poses = S.poses.filter(function (e) { return !(e.a === mt && e.t1 > tA); });
        P(mt, tB, 99, mi === 0 && mt.pos !== 'qb' ? 'chest' : pick(a.o && POSC[mt.pos] ? POSC[mt.pos] : JOIN), sp.x >= tx ? 1 : -1);
        if (mi === 1) prv5 = { a: mt, x: tx, y: ty, t: tB }; else if (mi === 2 && prv5) { var m5t = Math.max(prv5.t, tB) + 0.05, d5 = tx > prv5.x ? -1 : 1; S.poses = S.poses.filter(function (e) { return !((e.a === prv5.a || e.a === mt) && e.t1 >= 99); }); P(prv5.a, Math.max(prv5.t, m5t - 2), m5t, 'cheer', -d5); P(prv5.a, m5t, m5t + 1.1, 'five', -d5); P(mt, m5t, m5t + 1.1, 'five', d5); P(prv5.a, m5t + 1.1, 99, pick(JOIN), -d5); P(mt, m5t + 1.1, 99, pick(JOIN), d5); }   // the first one there bumps chests with him, the rest jump around him facing in
      }
      if (c === 'spike' && ball) {
        var wp = at(a.p, t0 + 0.14), from = [wp.x + 0.6, wp.y], to = [wp.x + 3.4, wp.y + 1.4];
        ball.hold[ball.hold.length - 1][1] = t0 + 0.14; ball.fly.push([t0 + 0.14, t0 + 0.6, 4, from, to, 3.0, 0]); ball.rest = to;
        P(a, t0, t0 + 0.3, 'throw'); P(a, t0 + 0.3, t0 + 1.2, 'cheer'); P(a, t0 + 1.2, 99, c2);
      } else { P(a, t0, t0 + 1.3, c === 'spike' ? 'cheer' : c); P(a, t0 + 1.3, 99, c2); }
      var cp = at(a.p, t0), sgc = a.o ? 1 : -1, cdd = at(a.p, t0 + 1.9);   // the mark of the score: light and turf where he crosses (and where the ball is spiked), the camera jolts, then he trots off (the recovery)
      imp('td', t0, cp.x, cp.y); (S.shake = S.shake || []).push({ t: t0, a: .7 });
      if (c === 'spike' && ball) imp('land', t0 + 0.6, to[0], to[1]);
      a.p = a.p.filter(function (z) { return z[0] <= t0 + 1.9; }).concat([[t0 + 1.9, cdd.x, cdd.y], [t0 + 3.2, clamp(cdd.x - 2.2 * sgc, 1, 116.4), clamp(cdd.y + (cdd.y < 26.5 ? -1 : 1) * 3.4, 1, 52.3)]]);
      S.tdTail = Math.max(S.tdTail || 0, t0 + 2.7);
    };
    var slow = function (a, b, f) { /* no slow motion: every play runs at one speed */ };
    // an impact: what kind of football moment it is (pick, fumble, truck, stiff arm, juke, spin), where, and who takes the hit (they flash white)
    var imp = function (k, t, x, y, acts) { (S.imp = S.imp || []).push({ k: k, t: t, x: x, y: y, acts: acts || [] }); };
    var act = function (t, x, y, a) { if (!(S.imp || []).some(function (e) { return e.k === 'act'; })) imp('act', t, x, y, a ? [a] : []); };   // the action frame (focus lines, the world all but stops): one per play, on its signature moment
    // a rusher beats his man and gets to the passer as he lets it go: a hit puts both of them on the turf (the throw still gets away); a hurry has him throwing off his back foot with a man in his face
    var rushQB = function (qb, qx0, qy0, tt, hit) {
      var tBt = Math.max(0.42, tt - (0.3 + 0.6 * RSHQ)), sd0 = pick([-1, 1]), rq = takeDef('dl', qy0 + sd0 * 3, function (x, y0) { return hit ? [[0, x, y0], [0.25, x, y0], [tBt, x - 0.7, y0 + sd0 * 0.5], [tt - 0.05, qx0 + 1.2, qy0 + sd0 * 0.8], [tt + 0.22, qx0 + 0.1, qy0 + sd0 * 0.3], [tt + 0.55, qx0 - 0.7, qy0 + sd0 * 0.2], [tt + 1.6, qx0 - 0.7, qy0 + sd0 * 0.2]] : [[0, x, y0], [0.25, x, y0], [tBt, x - 0.7, y0 + sd0 * 0.5], [tt - 0.05, qx0 + 1.3, qy0 + sd0 * 0.9], [tt + 0.4, qx0 - 0.6, qy0 + sd0 * 1.7], [tt + 0.9, qx0 - 1.6, qy0 + sd0 * 2.6]]; });
      if (!rq) return null;
      if (tt - tBt > 0.3) {   // the pocket caves: he feels it and tries to get out, sliding away from the man coming free (a step or two before a hit lands; a real scramble on a hurry)
        var escY = qy0 - sd0 * (hit ? 0.9 : 2.2 + R() * 1.4), escX = qx0 + (hit ? 0.2 : 0.7), lastT = qb.p[qb.p.length - 1][0], kp = qb.p.filter(function (q) { return q[0] <= tBt; });
        kp.push([tBt + 0.06, qx0, qy0]); kp.push([tt, escX, escY]); if (lastT > tt) kp.push([lastT, escX + (hit ? 0 : 0.4), escY]); qb.p = kp;
        if (!hit && tt - tBt > 0.45) { P(qb, tBt + 0.08, tt - 0.16, 'run', 1); S.scram = tBt + 0.08; }
      }
      P(rq, 0.25, tBt - 0.12, 'bull', -1); P(rq, tBt - 0.12, tBt + 0.1, pick(['rip', 'swim']), -1); rq.beat = tBt;   // locked up with his blocker, then he wins with a move
      var bskQ = QBR && QBR.bsk != null ? QBR.bsk + (QBR.ab && QBR.ab.some(function (x) { return /Escape Artist|Extender|Houdini|Bazooka|Dashing Deadeye|Run & Gun/.test(x); }) ? 6 : 0) : 0;
      if (!hit && S.scram && tt - tBt >= 1.0 && bskQ >= 80 && RB() < clamp((bskQ - 70) / 22, .3, .95)) {   // a passer who sheds sacks: the rusher gets a hand on him in the pocket and he spins out of it, then he is off
        var tE = tBt + Math.min(0.8, (tt - tBt) * 0.55), rp0 = at(rq.p, tBt), qE = [qx0 + 0.15, qy0 - sd0 * 0.35], sdE = rp0.y >= qy0 ? 1 : -1;
        qb.p = qb.p.filter(function (q) { return q[0] <= tBt + 0.06; }).concat([[tE, qE[0], qE[1]], [tE + 0.25, qE[0] - 0.4, qE[1] - sdE * 1.0]], qb.p.filter(function (q) { return q[0] >= tt; }));
        if (!qb.p.some(function (q) { return Math.abs(q[0] - tt) < 1e-6; })) { qb.p.push([tt, escX, escY]); qb.p.sort(function (u, v) { return u[0] - v[0]; }); }
        rq.p = rq.p.filter(function (q) { return q[0] <= tBt; }).concat([[tE - 0.06, qE[0] + 0.8, qE[1] + sdE * 0.5], [tE + 0.16, qE[0] + 0.1, qE[1] + sdE * 0.1], [tE + 0.4, qE[0] - 0.5, qE[1] - sdE * 0.1], [tt + 1.6, qE[0] - 0.5, qE[1] - sdE * 0.1]]);
        S.poses = S.poses.filter(function (e) { return !(e.a === qb && e.p === 'run' && e.t0 > tBt && e.t0 < tt); });
        P(qb, tE - 0.06, tE + 0.24, 'spin'); P(qb, tE + 0.24, tt - 0.16, 'run', 1);
        P(rq, tE - 0.3, tE + 0.06, 'lunge', -1); P(rq, tE + 0.06, tE + 0.4, 'fallf', -1); P(rq, tE + 0.4, tE + 1.1, 'laidf', -1); P(rq, tE + 1.1, tE + 1.4, 'rise', -1);
        imp('cut', tE, qE[0], qE[1], [qb, rq]); S.texts.push({ t: tE + 0.05, s: RB() < .5 ? 'SHEDS THE SACK!' : 'SLIPS OUT OF IT!', until: tE + 0.9 }); S.scram = tE + 0.24; S.esc = { t: tE };
        return rq;
      }
      S.poses = S.poses.filter(function (e) { return !(e.a === qb && e.p === 'throw' && e.t0 > tt - 0.4 && e.t0 < tt + 0.1); });
      if (hit) {
        P(qb, tt - 0.15, tt + 0.25, 'throw'); P(qb, tt + 0.25, tt + 0.7, 'fall'); P(qb, tt + 0.7, tt + 1.25, 'laid'); P(qb, tt + 1.25, tt + 1.6, 'riseb');
        P(rq, tt - 0.3, tt + 0.22, 'lunge', -1); P(rq, tt + 0.22, tt + 0.6, 'fallf', -1); P(rq, tt + 0.6, tt + 1.2, 'laidf', -1); P(rq, tt + 1.2, tt + 1.5, 'rise', -1);
        var hq = at(qb.p, tt + 0.22); imp('qbhit', tt + 0.24, hq.x + 0.3, hq.y, [qb, rq]); (S.shake = S.shake || []).push({ t: tt + 0.24, a: 1.1 }); S.texts.push({ t: tt + 0.26, s: 'HIT AS HE THROWS!', until: tt + 1.1 });
      } else {
        var hq2 = at(qb.p, tt - 0.4); imp('press', tt - 0.45, hq2.x, hq2.y, [qb]);
        if (R() < .5) {   // he gets there but does not get him down: a shove in the back of the shoulder that moves the passer off his spot a yard, with a burst where the two meet
          var qs = at(qb.p, tt), lastS = qb.p[qb.p.length - 1][0], rsd3 = rq.p.length ? sd0 : 1;
          qb.p = qb.p.filter(function (z) { return z[0] <= tt; }).concat([[tt + 0.08, qs.x, qs.y], [tt + 0.4, qs.x - 1.2, qs.y - rsd3 * 0.35], [Math.max(lastS, tt + 1.2), qs.x - 1.2, qs.y - rsd3 * 0.35]]);
          rq.p = rq.p.filter(function (z) { return z[0] < tt - 0.1; }).concat([[tt - 0.05, qs.x + 0.95, qs.y + rsd3 * 0.55], [tt + 0.1, qs.x + 0.55, qs.y + rsd3 * 0.3], [tt + 0.45, qs.x - 0.5, qs.y - rsd3 * 0.1], [tt + 1.0, qs.x - 1.7, qs.y - rsd3 * 0.7]]);   // his momentum carries him through the spot where the passer was
          P(qb, tt - 0.15, tt + 0.1, 'fade'); P(qb, tt + 0.1, tt + 0.62, 'stumble'); P(qb, tt + 0.62, tt + 1.0, 'stand');   // knocked off his spot after the ball is out: two quick steps back to keep his feet, arms low for balance (no flinch)
          P(rq, tt - 0.32, tt - 0.05, 'lunge', -1); P(rq, tt - 0.05, tt + 0.4, 'bull', -1);
          imp('shove', tt + 0.06, qs.x + 0.35, qs.y + rsd3 * 0.3, [qb, rq]); S.texts.push({ t: tt + 0.08, s: 'SHOVED!', until: tt + 0.9 });
        } else {   // or he gets a hand up and jumps in the passing lane, the swat a strike burst at his palm
          P(qb, tt - 0.15, tt + 0.4, 'throw'); P(qb, tt + 0.4, tt + 0.75, 'stand'); P(rq, tt - 0.3, tt + 0.1, 'leap', -1);   // he stands in and throws through the hand in his face, the follow-through finished
          var hq3 = at(rq.p, tt - 0.05); imp('stiff', tt - 0.04, hq3.x - 0.5, hq3.y, [rq]); S.texts.push({ t: tt - 0.4, s: 'PRESSURE!', until: tt + 0.45 });
        }
      }
      return rq;
    };
    if (K.k === 'pass') {
      var y = K.y, los = RL ? clamp(110 - RL.ydl, 14, 108) : K.td ? 110 - y : clamp(100 - y - 12, 20, 60);
      var rp = K.qb ? mm : pm, qp = K.qb ? pm : mm, rpos = K.qb ? hud && hud.matePos || 'WR' : mp || 'WR';   // the receiver's and the passer's real tendencies
      // how much of the gain is in the air depends on how much this receiver really gets after the catch
      var air = RL && RL.ay != null ? clamp(RL.ay, 1, Math.max(2, y + 4)) : rp.yac != null && y >= 6 ? clamp(y * (1 - rp.yac), 2, 60) : y >= 12 ? Math.min(y * 0.6, 40) : Math.max(2, y * 0.7);
      if (!K.td && !K.two) air = Math.min(air, Math.max(0.5, 110 - los - 2.2), y > 0 ? y + 2.5 : air);   // no catch in the end zone on a play that did not score (a drive spot can be shorter than the real one), and not far past where it ended
      var lf = rp.loc && rp.loc.left + rp.loc.right > 0 ? rp.loc.left / (rp.loc.left + rp.loc.right) : .5, onLeft = RL && RL.loc && RL.loc !== 'M' ? RL.loc === 'L' : R() < lf;   // he is really targeted more to one side
      // alignment: a back starts in the backfield, a tight end inline, a receiver wide or in the slot by how he is really used
      var slotP = rpos === 'WR' ? clamp(1.12 - (rp.adot != null ? rp.adot : 10) / 11, .08, .9) : rpos === 'TE' ? .3 : 0, algn = rpos === 'RB' ? 'back' : rpos === 'TE' && R() > slotP ? 'inline' : R() < slotP ? 'slot' : 'wide';
      var ws = algn === 'back' ? 26.5 + (onLeft ? -3 : 3) : algn === 'inline' ? (onLeft ? 21.5 : 31.5) : algn === 'slot' ? (onLeft ? 19.5 : 33.5) : (onLeft ? 13 : 40);
      var fy = ws < 26 ? 44 : 9, side = ws < 26 ? -1 : 1, depthOf = { back: los - 5, inline: los - 1, slot: los - 1.6, wide: los - 1 }[algn];
      // the route: weighted by his real route mix, and by whether it fits the depth of this catch
      var wts = {}, rtmix = rp.rt || null; Object.keys(DEPTH).forEach(function (r0) {
        var base = rtmix ? (rtmix[r0] || 0.01) : 0.12, fit = air >= DEPTH[r0][0] - 1 && air <= DEPTH[r0][1] + 4 ? 1 : 0.04;
        if (algn === 'back' && ['screen', 'flat', 'angle', 'wheel', 'slant', 'out', 'curl'].indexOf(r0) < 0) fit *= 0.1; if (algn !== 'back' && r0 === 'flat' && !rtmix) fit *= .4;
        wts[r0] = base * fit;
      });
      var RTM = { 'QUICK OUT': 'out', 'DEEP OUT': 'out', 'HITCH/CURL': 'curl', SCREEN: 'screen', 'IN/DIG': 'dig', GO: 'go', 'SHALLOW CROSS/DRAG': 'cross', SLANT: 'slant', CORNER: 'corner', SWING: 'flat', POST: 'post', WHEEL: 'wheel', 'TEXAS/ANGLE': 'angle' };
      var rt = K.two ? 'slant' : RL && RL.screen ? 'screen' : RL && RL.ay != null && RL.ay <= 0 ? (rpos === 'RB' ? 'flat' : 'screen') : RL && RL.rt && RTM[RL.rt] ? RTM[RL.rt] : wpick(R, wts);
      var sgP = qp.sgp != null ? qp.sgp : TO.sgp != null ? TO.sgp : .6, shot = RL ? (RL.ql ? RL.ql !== 'U' : !!RL.sg) : rt === 'screen' ? R() < .5 : R() < sgP, qx = shot ? los - 5 : los - 2, qd = shot ? los - (air <= 6 ? 7 : air >= 20 ? 8.8 : 7.8) : los - (air <= 6 ? 6.4 : air >= 20 ? 9.4 : 8.4);   /* (a yard and a half deeper than before: he throws from clearly behind the line) */   // under centre his feet are a yard behind the centre's, hands under him. The drop fits the throw: three steps for the quick game, five, seven for a shot
      var paP = qp.pa != null ? qp.pa : TO.pa != null ? TO.pa : .2, playAct = RL ? !!RL.pa : !shot && R() < paP * 1.6 || shot && R() < paP * .5;   // play action fakes the handoff
      if (!RL && (rt === 'screen' || y > 30)) playAct = playAct && y > 14;
      var bk = K.two ? null : bookPick({ tp: rpos || null, gun: RL && RL.ql ? RL.ql : shot ? 'G' : 'U', te: RL && RL.pers ? (/2 TE/.test(RL.pers) ? 2 : 1) : null, back: algn === 'back', pa: playAct && algn !== 'back', mo: RL && RL.ql ? (RL.mo ? 1 : 0) : null, air: air, scr: rt === 'screen', side: RL && RL.loc && RL.loc !== 'M' ? RL.loc : null, rt: rt, spot: { wide: 'wide', slot: 'slot', inline: 'te' }[algn], strict: !!(K.two || RL && (RL.screen || RL.ay != null && RL.ay <= 0 || RL.rt && RTM[RL.rt])) });
      if (bk && /^RPO/.test(bk.n) && algn !== 'back') playAct = true;   // a run-pass option: he reads the defender, keeps it, and the handoff was a fake
      var rtCharted = !!(K.two || RL && (RL.screen || RL.ay != null && RL.ay <= 0 || RL.rt && RTM[RL.rt]));
      if (bk && !rtCharted && rt !== 'screen' && CONC[bk.p.concept]) {   // no charted route: the target runs his own spot in the called play, when it fits the depth of the throw
        var sp0 = (PLAYRT[bk.n] || CONC[bk.p.concept])[{ wide: 'wide', slot: 'slot', inline: 'te' }[algn]], r2 = sp0 && (RTAL[sp0] || sp0), okD = fitD(r2, air);
        if (r2 && r2 !== 'block' && okD) rt = r2;
      }
      S.keyRt = rt; S.keySpot = { wide: 'wide', slot: 'slot', inline: 'te', back: 'back' }[algn];   // for the audits: what the target runs, from which spot
      var twoTE = RL && RL.pers ? /2 TE/.test(RL.pers) && algn !== 'inline' : bk ? bk.f.te >= 2 && algn !== 'inline' : TO.p12 != null && R() < TO.p12 * 0.9 && algn !== 'inline';
      var form = bk ? bookForm(bk.f.group, shot, twoTE, algn === 'back') : pickForm(shot, twoTE, algn !== 'back'); if (form === 'pistol') { qx = los - 4; qd = los - 6.5; }
      if (los >= 100) { qx -= shot ? 0.9 : 0; qd -= 1.7; }   // at the goal line both fronts pack in tight: the passer sets deeper, so he is not lost in the bodies
      var cx = los + air, cy = ws + (26.5 - ws) * .1, dz = RL && RL.mz ? RL.mz === 'zone' : (TDF.man != null ? TDF.man : .35) < .5 && R() > (TDF.man != null ? TDF.man : .35) * 1.2;   // dz: the defense is playing zone
      if (rt === 'screen') { cx = los - 1.5; cy = ws + (26.5 - ws) * .45; }
      else if (rt === 'flat') { cx = los + 1.5; cy = clamp(ws + side * 6, 4, 49); }
      else if (rt === 'angle') { cx = los + 3; cy = ws + (26.5 - ws) * .6; }
      else if (rt === 'slant') cy = ws + (26.5 - ws) * .5;
      else if (rt === 'out') cy = clamp(ws + side * 6, 4, 49);
      else if (rt === 'post') cy = ws + (26.5 - ws) * .7;
      else if (rt === 'dig') cy = ws + (26.5 - ws) * .85;
      else if (rt === 'cross') cy = ws + (26.5 - ws) * 1.5 * (algn === 'wide' ? .9 : 1.1);
      else if (rt === 'corner') cy = clamp(ws + side * 7, 4, 49);
      else if (rt === 'wheel') { cx = los + air; cy = clamp(ws + side * 9, 4, 49); }
      else if (rt === 'curl') cx -= 1;
      cy = clamp(cy, 3, 50);
      if (dz && S.dart && rt !== 'screen') {   // against zone he finds the hole: up to three yards across, to the spot furthest from the zones around that depth
        var zl = S.dart.filter(function (z) { return z.cv && z.cv.t === 'zone' && z.cv.x != null && Math.abs(z.cv.x - cx) < 9; }).map(function (z) { return [z.cv.x, z.cv.y]; }), bestY = cy, bestD = -1;
        if (zl.length) for (var hy = -3; hy <= 3.01; hy += 0.5) { var yy0 = clamp(cy + hy, 3, 50), dmin = 1e9; zl.forEach(function (z) { dmin = Math.min(dmin, Math.hypot((z[0] - cx) * 0.6, z[1] - yy0)); }); dmin -= Math.abs(hy) * 0.35; if (dmin > bestD) { bestD = dmin; bestY = yy0; } }
        cy = bestY;
      }
      // the branch points, each leaning on the one before: how he releases -> how the corner leverages him -> where he works after the catch (away from the leverage)
      var inw = 26.5 > ws ? 1 : -1;   // toward the middle of the field
      var rel = rt === 'screen' ? 'stem' : br('release', ['out', 'corner', 'flat', 'wheel'].indexOf(rt) >= 0 ? [['in', 3], ['out', 1], ['stem', 2]] : rt === 'go' || rt === 'post' ? [['in', 2], ['out', 2], ['stem', 2]] : [['out', 3], ['in', 1], ['stem', 2]]);
      var lev = br('leverage', rel === 'in' ? [['out', 3], ['in', 1]] : rel === 'out' ? [['in', 3], ['out', 1]] : [['in', 2], ['out', 2]]);
      var awayD = lev === 'in' ? -inw : inw, yacm = br('yac', y - air < 3 ? [['up', 6], ['away', 2]] : [['up', 3], ['away', 3], ['back', 1.5]]);
      var ey = clamp(cy + (yacm === 'up' ? awayD * (0.5 + RB() * 2) : yacm === 'away' ? awayD * (4 + RB() * 2) : -awayD * (3 + RB() * 2)), K.td ? 10 : 4, K.td ? 43 : 49);
      if (y - air >= 6 && yacm !== 'back' && br('sl', [['sl', 3], ['mid', 2]]) === 'sl') ey = cy < 26.5 ? clamp(cy * .4, K.td ? 8 : 4.5, 14) : clamp(53 - (53 - cy) * .4, K.td ? 39 : 39, K.td ? 45 : 48.5);   // open field with nobody in front: he bends to the sideline and runs it down
      if (RL && RL.ob && !K.td && !K.inc) ey = cy < 26.5 ? clamp(cy * .5, 2.4, 9) : clamp(53 - (53 - cy) * .5, 44, 50.6);   // he caught it and carried it out: toward the sideline he was already near
      // a sideline catch: an out-breaking route with nothing after the catch is a ball thrown to the boundary; he gets both feet down and goes out
      var yacR = RL && RL.yac != null ? RL.yac : Math.max(0, y - air), nearSL = Math.min(cy, 53.3 - cy) <= 9;
      var evToe = EVf(/\btoe|tap\b|tip-?toe|tightrope|feet in|keeps? (his )?feet|sideline (catch|grab)/i), evDive = EVf(/\bdiv(e|es|ing)\b|\bdove\b|lays? out|layout|full extension/i), evOne = EVf(/one[- ]hand/i);
      var toeTap = !K.inc && !K.two && algn !== 'back' && rt !== 'screen' && evToe && yacR <= 3 || !K.inc && !K.two && algn !== 'back' && rt !== 'screen' && !evDive && yacR <= 1 && (/^(out|corner|wheel)$/.test(rt) || rt === 'flat' && nearSL || rt === 'go' && (RL && RL.ob || nearSL && br('tg', [['y', 1], ['n', 2]]) === 'y')) && (RL && RL.ob || br('tt', [['y', 3], ['n', 2]]) === 'y');
      if (toeTap) { cy = cy < 26.5 ? 1.1 + RB() * 0.5 : 52.2 - RB() * 0.5; ey = cy; }
      var ad = Math.sqrt((cx - qd) * (cx - qd) + (cy - 26.5) * (cy - 26.5));
      var qT = RL && RL.qttt ? clamp(RL.qttt / 2.7, .82, 1.25) : 1, tt = (1.0 + clamp(air, 0, 35) * 0.012) * qT, dlt = 0.3 + ad * 0.012 + Math.max(0, ad - 18) * 0.009;
      if (QBR && QBR.thp && rt !== 'screen') dlt *= clamp(1 + (88 - QBR.thp) / 85, .88, 1.15);   // a big arm gets it there sooner: the ball on a rope
      if (rt !== 'screen') tt = Math.max(tt, 0.55 + 1.5 * dlt, air <= 6 ? 0.95 : air <= 14 ? 1.45 : 1.9);   // time to throw by the depth of the read: a three-step quick game ball, a five-step intermediate, a seven-step deep shot, with the pocket and the routes given time to develop   // the receiver's break comes at 60% of the way to the catch: the ball is not thrown until he has made it (a tenth of a second later)
      var tc = tt + dlt, te = Math.min(5.6, tc + 0.3 + Math.max(0, y - air) * 0.058 * carryF + Math.abs(ey - cy) * (RL && RL.ob ? 0.115 : 0.03));
      if (K.inc) te = tc + 1.2;   // after the catch he runs at a believable speed (about 8 yards a second)
      var endX = K.td ? 112.5 : los + y;
      var caves = RL ? !!(RL.hit && rt !== 'screen') : RB() < (RL && RL.bl != null ? (RL.bl >= 2 ? .6 : RL.bl === 1 ? .35 : .12) : (TDF.press != null ? clamp(TDF.press * 1.6, .12, .65) : .4)) * (playAct ? .8 : 1);   // the pocket caves in
      var pocket = caves ? 'flush' : br('pocket', [['sit', 3], ['climb', 2], ['slide', 2]]), qfwd = pocket === 'climb' ? 1.6 : 0, qlat = pocket === 'slide' ? pickb([-2.2, 2.2]) : pocket === 'flush' ? pickb([-1.8, 1.8]) : 0;
      // a throw-away has to be legal (no intentional grounding): either the passer has rolled out of the tackle box and the ball crosses the line of scrimmage, or a receiver is in the area
      var taOut = !!(RL && RL.ta && K.inc && !K.two && rt !== 'screen' && (RL.oop || RB() < .5));
      var roll = taOut || RL && RL.oop && !K.two && rt !== 'screen' ? (cy < 26.5 ? -1 : 1) * (taOut ? 9.5 : 7) : 0; if (roll) qfwd = taOut ? 1.6 : 0.5;   // FTN charted him out of the pocket (or the throw-away needs it): he rolls out toward the side he throws to
      if (taOut) { caves = false; qlat = 0; }   // FTN charted him out of the pocket: he rolls out toward the side he throws to
      var qdt = Math.min(tt - 0.2, playAct ? 1.1 : air <= 6 ? .5 : air >= 20 ? 1.1 : .8), qb = A(true, [[0, qx, 26.5]].concat(playAct ? [[0.38, shot ? qx - 0.3 : los - 3.7, 26.5]] : []).concat([[qdt, qd, 26.5], [tt, qd + qfwd, 26.5 + qlat + roll], [te, qd + qfwd, 26.5 + qlat + roll]]), K.qb && !ourIsDef, 'qb'); qb.role = K.qb ? 'main' : 'mate';
      if (rt !== 'screen' && !taOut && tt - qdt > 0.5) {   // going through his progression: one read for a quick ball, two in the middle, three on a deep shot, the throw going to the last
        var rdN = RL && RL.rd ? (/^[0-9.]+$/.test(RL.rd) ? Math.min(3, Math.ceil(parseFloat(RL.rd))) : RL.rd === 'SCRAMBLE' ? 3 : 1) : null;   // FTN: which read he threw to (designed and isolated throws are the first)
        var nR = rdN || (air <= 6 ? 1 : air <= 14 ? 2 : 3), rA = qdt + 0.1, rB = tt - 0.05, rW = (rB - rA) / nR;
        for (var rn = 0; rn < nR; rn++) S.texts.push({ t: rA + rW * rn, until: rA + rW * (rn + 1) - 0.03, s: ['1ST', '2ND', '3RD'][rn] + ' READ' });
      }
      S.pvPlan = { a: Math.max(0.3, qdt - 0.1), b: tt, n: rt === 'screen' || taOut ? 1 : (typeof nR !== 'undefined' && nR) || 1, tgt: null };   // Prime Vision: where his eyes go, read by read, until the throw
      var rbFake = playAct && algn === 'back' && tc > 1.25 && rt !== 'screen';   // the back is the receiver: he is the one who fakes the handoff, then slips out of the backfield for the pass
      if (playAct && algn === 'back' && !rbFake) playAct = false;
      var fsd = rbFake ? (ws < 26.5 ? -1 : 1) : pick([-1, 1]);
      if (rbFake) { S.pa = true; P(qb, 0.1, 0.52, 'hand'); P(qb, 0.52, 0.78, 'back'); }
      else if (playAct) { var fk = A(true, shot ? [[0, qx, 26.5 + 2.7 * fsd], [0.3, qx + 0.6, 26.5 + 0.9 * fsd], [0.65, los - 0.5, 26.5 - 0.6 * fsd], [1.5, los + 3, 26.5 - 3 * fsd]] : [[0, los - 6.5, 26.5], [0.3, los - 4.2, 26.5 + 0.9 * fsd], [0.65, los - 0.5, 26.5 + 1.4 * fsd], [1.5, los + 3, 26.5 + 4 * fsd]], false, 'rb'); S.pa = true; P(qb, 0.1, 0.52, 'hand'); P(fk, 0.16, 0.5, 'mesh'); P(qb, 0.52, 0.78, 'back'); var pf = at(fk.p, 0.34); imp('fake', 0.34, pf.x, pf.y, [fk]); }   // play action: the same mesh as a handoff, the ball stays in the quarterback's belly, he rips it out and drops; the back rides past his hip where the mesh would be and carries the fake into the line
      var wbuild = function (jb, rs) {
        var sf = { slant: .3, flat: .1, angle: .3, out: .7, curl: .9, dig: .65, post: .6, cross: .2, corner: .75, wheel: .35, go: .97 }[rt]; if (sf == null) sf = .6;
        var sx0 = Math.max(depthOf + 2, los + 1), sxs = sx0 + (cx - sx0) * sf, ts = 0.25 + (tc - 0.25) * .6, sys = ws + (rel === 'in' ? inw * 1.6 : rel === 'out' ? -inw * 1.6 : 0) * (1 - 0.3 * sf) * rs;
        var pth = [[0, depthOf, ws], [0.25, sx0, ws], [ts, sxs, sys]];
        if (['out', 'corner', 'post', 'dig', 'slant', 'curl'].indexOf(rt) >= 0 && brk === 'sharp') pth.push([ts + 0.07, sxs + (cx - sxs) * .06, sys + (rel === 'in' ? inw : -inw) * .3]);   // plants the outside foot and snaps off the route
        if (['out', 'corner', 'post', 'dig'].indexOf(rt) >= 0 && brk === 'double') pth.push([ts + 0.12, sxs + (cx - sxs) * .12, sys + (rel === 'in' ? -inw : inw) * 2.2]);   // sells the other break first, then goes
        if (rt === 'go' && gost === 'stutter') pth.splice(2, 0, [0.62, sx0 + (sxs - sx0) * .35, ws + side * .3], [0.8, sx0 + (sxs - sx0) * .4, ws + side * .7]);   // a stutter-step at the corner, then burns up the field
        if (jb) pth.push([ts + (tc - ts) * .45, sxs + (cx - sxs) * .3, sys - (rel === 'in' ? inw : -inw) * 1.1]);   // a head-and-shoulders fake before the break
        if (rt === 'curl' && tc - ts > 0.6) pth.push([tc - 0.4, cx + 1.7, cy + (sys - cy) * .15]);   // a curl: past the spot, plant, and back to the ball (facing the passer when it gets there)
        pth.push([tc, cx, cy]); return pth;
      };
      var brk = br('brk', [['round', 2 * (1.3 - RRQ)], ['sharp', 3 * (0.6 + RRQ)], ['double', 0.5 + RRQ]]), gost = rt === 'go' ? br('gost', [['straight', 3], ['stutter', 1.4]]) : 'straight';
      var wjab = rt !== 'go' && rt !== 'flat' && br('jab', [[0, 3], [1, 1.3]]) ? 1 : 0, wpath;
      if (rt === 'screen') wpath = [[0, depthOf, ws], [0.4, los - 3, ws + (cy - ws) * .5], [tc, cx, cy]];
      else {
        var spd = function (pt) { var m = 0; for (var q = 2; q < pt.length; q++) m = Math.max(m, Math.hypot(pt[q][1] - pt[q - 1][1], (pt[q][2] - pt[q - 1][2]) * 1.0) / Math.max(.05, pt[q][0] - pt[q - 1][0])); return m; };
        wpath = wbuild(wjab, 1); if (spd(wpath) > 13) wpath = wbuild(0, 1); if (spd(wpath) > 13) wpath = wbuild(0, 0);
      }
      var yacY = Math.max(0, y - air);
      if (te - tc > 0.4) {   // after the catch: he secures it and turns upfield (a slow first step), then accelerates; with room to run he sets up the corner and cuts away from his leverage
        wpath.push([tc + 0.22, cx + Math.min(1.3, yacY * .25 + .4), cy + awayD * .5]);
        if (te - tc > 0.9 && (yacm !== 'up' || yacY >= 9)) { var tcut = tc + (te - tc) * .5, dyE = ey - cy; wpath.push([tcut, cx + (endX - cx) * .42, cy + dyE * .3], [tcut + (te - tc) * .12, cx + (endX - cx) * .55, cy + dyE * .55]); }   // one smooth drift toward where he finishes, not a zig-zag
      }
      if (K.inc) wpath.push([te, cx + 1.6, cy + awayD * 1.2]); else wpath.push([te, endX, ey]);
      if (rbFake) wpath = [[0, depthOf, ws], [0.34, shot ? qx + 0.5 : los - 4.2, 26.5 + 0.9 * fsd], [0.64, los - 0.8, 26.5 + 1.3 * fsd], [Math.min(1.0, tc - 0.35), los + 1, ws + (ws - 26.5) * .9]].concat(wpath.filter(function (pt) { return pt[0] > Math.min(1.0, tc - 0.35) + 0.05; }));   // rides the mesh into the line, then breaks out
      var wr = A(true, wpath, !K.qb && !ourIsDef, posMap[rpos] || 'wr'); wr.role = K.qb ? 'mate' : 'main'; wr.rt = rt; S.pvPlan.tgt = wr;
      var curlB = rt === 'curl' && wpath.some(function (q) { return Math.abs(q[0] - (tc - 0.4)) < 1e-6; });
      var ts9 = 0.25 + (tc - 0.25) * .6; if (brk === 'sharp' && RRQ > .45 && !curlB && rt !== 'screen' && rt !== 'go') P(wr, ts9 - 0.04, ts9 + 0.08, 'plant', 1);   // a crisp route runner sinks his hips into the break
      S.rrq = RRQ;
      if (curlB) { P(wr, tc - 0.46, tc - 0.3, 'plant', 1); var pcb = at(wpath, tc - 0.4); imp('cutk', tc - 0.42, pcb.x, pcb.y, [wr]); }
      if (toeTap && !K.td) wr.ob = RL && RL.ob ? RL.ob : 2;   // the sideline catch carries him out (shoved, or on his own)
      if (rbFake) { P(wr, 0.16, 0.5, 'mesh'); var pfw = at(wr.p, 0.34); imp('fake', 0.34, pfw.x, pfw.y, [wr]); }
      S.react = tt; var cw = { slant: { mesh: 2, stick: 1.5, smash: 1 }, flat: { stick: 2, flood: 1.5 }, screen: { screen: 1 }, out: { smash: 2, flood: 1.5 }, curl: { smash: 2, spacing: 1.5 }, dig: { levels: 2, dagger: 1.5, mesh: 1 }, post: { dagger: 2, postwheel: 1.5, verticals: 1 }, go: { verticals: 2, flood: 1.2, smash: 1 }, cross: { mesh: 2, levels: 1.5 }, corner: { smash: 2, flood: 1.5 }, wheel: { postwheel: 2, flood: 1.5 }, angle: { stick: 2, spacing: 1.5 } }[rt] || { spacing: 1 };   // the concept leans on the depth of the catch: quick game, intermediate, deep shots
      var tier = air <= 5 ? { stick: 3, mesh: 2, curlflat: 2, snag: 2, spacing: 1.5, screen: rt === 'screen' ? 3 : .2 } : air <= 13 ? { smash: 2, curlflat: 2, snag: 2, levels: 1.5, drive: 2, whipc: 1.2, spacing: 1 } : air <= 24 ? { dagger: 2, levels: 1.5, yankee: 2, drive: 1.5, sail: 2 } : { verticals: 3, postwheel: 2, yankee: 2, sail: 2, flood: 1.5 };
      Object.keys(tier).forEach(function (kc) { cw[kc] = (cw[kc] || .3) * tier[kc]; }); S.concept = wpick(R, cw); if (bk) S.concept = bk.p.concept; S.playName = bk ? bk.n : null;   // the other receivers run the Madden play's own routes
      line(los, Math.max(0.9, tt), algn === 'back' || playAct, fy, false, { concept: S.concept, routes: bk && PLAYRT[bk.n] || null, T: tc, goal: K.td && y <= 3, qx: qx, skip: { back: 'rb', inline: 'te', slot: 'slot', wide: 'wide' }[algn], twoTE: twoTE && algn !== 'slot', form: form, avoid: ws, shot: shot });
      var cp0 = RL && RL.cp != null ? RL.cp : null, sepG = RL && RL.sep != null ? RL.sep : null;   // Next Gen: his average separation, cushion and the quarterback's aggressiveness this game; the model's completion chance for this throw
      var sepP = sepG != null ? clamp(sepG * (cp0 != null ? 0.45 + 1.1 * cp0 : 1) * (RL.agg != null ? clamp(1.15 - RL.agg / 60, .8, 1.05) : 1), 0.3, 6.5) : cp0 != null ? clamp(0.4 + cp0 * 4, 0.3, 5) : null;   // how much room he really had on this throw: tight windows for aggressive quarterbacks and low-probability throws
      var cushP = RL && RL.cush != null ? clamp(RL.cush, 0.8, 9.5) : null, tight = sepP != null && sepP < 1.15 || !!(RL && (RL.cb || RL.ctb));   // FTN charted it as a contested catch
      var cb1 = takeDef(algn === 'wide' ? 'db' : algn === 'slot' ? 'db' : 'lb', ws, function (x, y0) {   // the man on him: backpedals and mirrors him with his cushion shrinking, then (a beat after the throw) plants and drives on the ball, and chases
        if (cushP != null && (algn === 'wide' || algn === 'slot')) x = los + cushP;   // lined up as far off him as he really was at the snap
        var pc = [[0, x, y0]], tb = Math.min(tt + 0.16, tc - 0.22), lv = (lev === 'in' ? inw : -inw) * (dz ? 0.6 : 1.1);
        for (var t9 = 0.3; t9 < tb - 0.1; t9 += 0.3) { var w9 = at(wpath, t9); pc.push([t9, Math.max(w9.x + (dz ? 2.2 : 1.1) * (cushP != null ? clamp(cushP / 5, .5, 1.8) : 1), Math.min(x, w9.x + 6) + t9 * 1.4), w9.y + lv * Math.min(1, t9 / tb)]); }
        if (tb > 0.35) { var wb9 = at(wpath, tb); pc.push([tb, Math.max(wb9.x + (dz ? 2 : 1), Math.min(x, wb9.x + 6) + tb * 1.4), wb9.y + lv]); }
        return pc.concat([[tc, cx + (dz ? (sepP != null ? clamp(sepP * .55, .5, 3) : 1.6) : -(sepP != null ? clamp(sepP * .8, .3, 5) : 1.2)), cy + lv * (sepP != null ? clamp(sepP / 2.4, .25, 1.6) : 1)], [te, endX - (K.td ? 6 : 1), ey - 1.2]]);   // the room he had when it got there
      });
      var sfP = takeDef('sf', ey, function (x, y0) { var tr = Math.min(tt + 0.2, te - 0.4); return [[0, x, y0], [tr, x + 1.4, y0 + (ey - y0) * .08], [te, endX - (K.td ? 4 : 0.6), ey + (K.td ? 5 : -1.5)]]; });
      if (sfP && K.td) { var trS = sfP.p[1][0], q0S = sfP.p[1]; sfP.chase = { x: q0S[1], y: q0S[2], r: trS, v: 8.8, pre: sfP.p.slice(0, 2) }; }   // on a score he is a real pursuer after his break: an angle at his own speed, and the contact resolves   // the safety sits in his backpedal reading the quarterback, then breaks on the throw and closes in
      if (dz && S.dart) S.actors.forEach(function (o2) {   // against zone the others work open too: a route that breaks short of the safeties settles in the nearest hole, away from the zone defenders' landmarks
        if (!o2.o || o2 === wr || o2 === qb || !/^(wr|te)$/.test(o2.pos || '') || o2.p.length < 3 || !/^(curl|hook|dig|in|out|slant|spot|sit|stick|snag|drag|cross|comeback|whip|flat|angle)$/.test(o2.rt || '')) return;
        var L1 = o2.p[o2.p.length - 1], L0 = o2.p[o2.p.length - 2], zl2 = S.dart.filter(function (z) { return z.cv && z.cv.t === 'zone' && z.cv.x != null && Math.abs(z.cv.x - L1[1]) < 8; }).map(function (z) { return [z.cv.x, z.cv.y]; }); if (!zl2.length || L1[1] - los > 16) return;
        var by2 = 0, bd2 = -1; for (var hy2 = -3; hy2 <= 3.01; hy2 += 0.5) { var yq = clamp(L1[2] + hy2, 3, 50), dm = 1e9; zl2.forEach(function (z) { dm = Math.min(dm, Math.hypot((z[0] - L1[1]) * 0.6, z[1] - yq)); }); dm -= Math.abs(hy2) * 0.3; if (dm > bd2) { bd2 = dm; by2 = yq - L1[2]; } }
        if (Math.abs(by2) < 0.4) return; L0 = [L0[0], L0[1], L0[2] + by2 * 0.5]; o2.p[o2.p.length - 2] = L0; o2.p[o2.p.length - 1] = [L1[0], L1[1] - (/^(curl|hook|sit|spot|stick|comeback)$/.test(o2.rt) ? 0.4 : 0), L1[2] + by2];   // (a sitting route throttles down in it)
      });
      if (te - tc > 1.5 && rt !== 'screen' && !K.inc) S.actors.forEach(function (o2) {   // once a teammate has it, the other receivers and the back run their routes a second longer, then turn upfield to block for him
        if (!o2.o || o2 === wr || o2 === qb || o2.chase || !/^(wr|te|rb)$/.test(o2.pos || '') || o2.p.length < 2) return;
        var tb = tc + 1.12, pb = at(o2.p, tb), bt = tb + Math.min(Math.max(te - tb, .3) * .6, 1.5), cp = at(wpath, bt), sd2 = pb.y < cp.y ? -1 : 1, mxv = 8.5 * (bt - tb), tx2 = Math.min(cp.x + 1.4, endX - 1), ty2 = clamp(cp.y + sd2 * 1.8, 3, 50), dd = Math.hypot(tx2 - pb.x, ty2 - pb.y), kk = dd > mxv ? mxv / dd : 1;
        var np = o2.p.filter(function (q) { return q[0] <= tb; }); np.push([tb, pb.x, pb.y], [bt, pb.x + (tx2 - pb.x) * kk, pb.y + (ty2 - pb.y) * kk], [Math.max(te, bt + .3), pb.x + (tx2 - pb.x) * kk + 1.5, pb.y + (ty2 - pb.y) * kk]); o2.p = np;
        S.poses = S.poses.filter(function (e) { return !(e.a === o2 && e.t1 > tb); }); P(o2, bt - .35, Math.max(te, bt + .3), 'rblock');
      });
      if (playAct) S.actors.forEach(function (o2) { if (o2.o && o2.pos === 'ol') { P(o2, 0.3, 0.9, 'rblock'); P(o2, 0.9, 3.5, 'pblock'); } });   // the line fires out as if it is a run, then sets for pass protection
      var thS = rt === 'screen' ? 'flick' : air >= 30 ? 'heave' : air <= 5 ? 'flick' : 'set'; S.thS = thS;   // how he lets it go: a flick of the wrist on the quick game, a full crow-hop wind-up on the deep shot, a set-and-throw otherwise
      if (thS === 'heave') { P(qb, tt - 0.5, tt - 0.22, 'set'); P(qb, tt - 0.22, tt + 0.36, 'throw'); }
      else if (thS === 'flick') P(qb, tt - 0.09, tt + 0.2, 'throw');
      else P(qb, tt - 0.15, tt + 0.3, 'throw');
      var hurry = !caves && !taOut && rt !== 'screen' && (RL ? !!RL.pr : RB() < .2);   // charted pressure that never got home
      if (caves || hurry) rushQB(qb, qd + qfwd, 26.5 + qlat + roll, tt, !!caves);
      if (hurry && !caves && QBR && QBR.tup != null) {   // a man in his face: the calm ones stand in and take the hit, the others fade away from it as they throw
        if (QBR.tup >= 84) { S.poses = S.poses.filter(function (e) { return !(e.a === qb && e.p === 'fade' && e.t0 > tt - 0.3 && e.t0 < tt + 0.1); }); P(qb, tt - 0.15, tt + 0.3, 'throw'); S.texts.push({ t: tt - 0.1, s: 'STANDS IN THERE!', until: tt + 0.6 }); }
        else if (QBR.tup < 72) P(qb, tt - 0.15, tt + 0.3, 'fade');
      }
      var WRR0 = wr.role && hud && hud.ppl && hud.ppl[wr.role] && hud.ppl[wr.role].rt || (wr === S.key ? RTG : null), ctb = !!(RL && RL.ctb), crR = !!(RL && RL.cr);   // his card; FTN: a contested ball, a reception he made on a ball that was not an easy one
      var spcF = WRR0 && WRR0.spc != null ? clamp((WRR0.spc - 55) / 35, .25, 1.2) : .7, jmpF = WRR0 && WRR0.jmp != null ? clamp((WRR0.jmp - 60) / 30, .3, 1.2) : .7;
      var jump = !toeTap && (ctb && air >= 7 ? RB() < .55 + .35 * jmpF : y >= 18 && RB() < .4 + .3 * spcF || tight && RB() < .35 + .3 * jmpF || crR && air >= 10 && RB() < .3 + .4 * spcF);   // a deep ball, a tight window or a charted 50-50: he goes up for it with the defender right there, the better leapers more often
      var hiJ = WRR0 && WRR0.jmp != null ? clamp(0.75 + (WRR0.jmp - 70) / 40, .7, 1.35) : 1, pkB = function (L) { return L[Math.floor(RB() * L.length)]; };   // how high he gets (the man on him: once his name is known, below)
      // how he catches it: high-pointed, toes in on the sideline, laid out across the middle (a ball he catches going to the ground: nothing after it), over the shoulder on a deep vertical, one-handed in a tight window
      var ctyp = toeTap ? 'toe' : K.inc ? (jump ? 'leap' : 'catch') : evOne ? 'one' : evDive && yacR <= 3 && !K.two ? 'dive' : jump ? 'leap' : !K.two && yacR <= 0.5 && air >= 5 && /^(dig|cross|slant|post|curl|angle)$/.test(rt) && br('dv', [['y', RL && RL.cr ? 3 : 1.3], ['n', 2]]) === 'y' ? 'dive' : air >= 15 && /^(go|wheel|corner)$/.test(rt) ? 'osc' : 'catch';   // a one-hander only when the record says so
      S.ctyp = ctyp;
      if (ctyp === 'leap') { P(wr, tc - 0.25, tc + 0.28, 'leap'); S.poses[S.poses.length - 1].hi = hiJ; if (cb1) { P(cb1, tc - 0.25, tc + 0.28, 'leap'); S.poses[S.poses.length - 1].hiCap = hiJ - .05; } }   // he out-jumps the man on him: it is his catch
      else if (ctyp === 'toe') P(wr, tc - 0.22, tc + 0.32, 'toetap');
      else if (ctyp === 'dive') P(wr, tc - 0.24, tc + 0.04, 'dive');
      else if (ctyp === 'osc') P(wr, tc - 0.32, tc + 0.14, 'osc');
      else if (ctyp === 'one') P(wr, tc - 0.2, tc + 0.12, 'one');
      else { var accQ = QBR ? (air >= 20 ? QBR.tad : air >= 10 ? QBR.tam : QBR.tas) : null, behind = !curlB && accQ != null && !K.inc && RB() < clamp((84 - accQ) / 40, 0, .35); if (behind) S.behind = 1;   // a less accurate passer puts it behind him: he has to reach back for it
        if (air >= 8 && !curlB && !behind && !toeTap) P(wr, tc - 0.6, tc - 0.18, 'look');   // he turns to find it as it comes in
        P(wr, tc - 0.18, tc + 0.12, 'catch', curlB || behind ? -1 : 0); var ty0 = at(wr.p, tc).y; if (ty0 < 3.2 || ty0 > 50.1) S.poses[S.poses.length - 1].toe = true; }   // right at the sideline he drags a toe in
      if (cb1 && cb1.pos === 'db' && rt !== 'screen') {   // the man on him reads the route: on a vertical one he opens his hips and runs with him, eyes back for the ball late; on a break he sticks his foot in the ground and drives on it
        var deep = /^(go|post|corner|wheel)$/.test(rt) || air >= 15, tq9 = null, tLk = jump ? tc - 0.25 : tc - 0.02;
        if (deep) {
          for (var t8 = 0.55; t8 < tc - 0.5; t8 += 0.05) { var w8 = at(wpath, t8), c8 = at(cb1.p, t8); if (c8.x - w8.x < 2.6 || at(cb1.p, t8 + 0.05).x - c8.x > 0.45) { tq9 = t8; break; } }   // his cushion is gone, or he can't backpedal any faster
          if (tq9 != null) { P(cb1, 0.3, tq9 - 0.06, 'back', -1); P(cb1, tq9 - 0.06, tq9 + 0.14, 'hips', -1); if (tLk - 0.4 > tq9 + 0.16) { P(cb1, tq9 + 0.14, tLk - 0.4, 'run', 1); P(cb1, tLk - 0.4, tLk, 'trail', 1); } else P(cb1, tq9 + 0.14, tLk, 'run', 1); }
        } else if (wpath[2] && wpath[2][0] + 0.1 < tc - 0.3) { var tp9 = wpath[2][0] + 0.1; P(cb1, 0.3, tp9, 'back', -1); P(cb1, tp9, tp9 + 0.13, 'plant', -1); }
      }
      if (K.inc) {   // an incompletion: broken up at the catch point, thrown past him, or dropped; the ball ends up on the grass
        // why it fell incomplete, from what was charted: a defender's hand on it, a drop (charted, or credited to him for the game), thrown away, a ball nobody could catch, or just out of reach. Nothing known: a ball that misses
        var iv = RL && RL.pd ? 'swat' : RL && RL.dr ? 'drop' : RL && RL.ta ? 'away' : RL && RL.cth === 0 ? (air >= 12 ? 'over' : 'low') : RL && RL.cth === 1 ? 'wide' : air >= 15 ? 'over' : 'wide', isd = awayD >= 0 ? 1 : -1, sdl = cy < 26.5 ? -1 : 1;
        var land = iv === 'over' ? [cx + 5.2, cy + 3 * isd] : iv === 'swat' ? [cx + 1.2, cy + 2.4 * isd] : iv === 'away' ? (taOut ? [Math.max(cx + 2.5, los + 4.5), sdl < 0 ? -1.6 : 54.9] : [cx + 2.2, cy + 3.4 * isd]) : iv === 'low' ? [cx - 0.6, cy + 0.2 * isd] : iv === 'wide' ? [cx + 2.2, cy + 3.2 * isd] : [cx + 0.7, cy + 0.5 * isd];
        var mid = [cx + (land[0] - cx) * .45, cy + (land[1] - cy) * .45];
        S.thr = 1; S.ball = { hold: [[0, tt, qb]], fly: [[tt, tc, arcFor(tc - tt, 1), null, iv === 'away' ? land.slice() : null, RELEASE, iv === 'over' ? 5.5 : iv === 'low' ? 1.4 : 4.6], [tc, tc + 0.5, iv === 'swat' ? 3.2 : iv === 'over' ? 1.4 : 1.1, iv === 'away' ? land.slice() : [cx, cy], land.slice(), iv === 'over' ? 5.5 : iv === 'low' ? 1.4 : 4.6, 0, 0, 'fum'], [tc + 0.5, tc + 0.8, 0.4, land.slice(), [land[0] + 1.1, land[1] + 0.5 * isd], 0, 0, 0, 'fum']], from: [cx, cy], to: [land[0] + 1.1, land[1] + 0.5 * isd] };
        if (iv === 'swat' && cb1) { P(cb1, tc - 0.3, tc + 0.2, 'leap'); imp('stiff', tc, cx + 0.3, cy, [cb1]); } else if (iv === 'drop') imp('fum', tc, cx, cy, [wr]); else if (cb1 && jump) P(cb1, tc - 0.25, tc + 0.28, 'leap');
        if ((iv === 'wide' || iv === 'low') && !jump && br('lay', [['y', 1], ['n', 1]]) === 'y') { S.poses = S.poses.filter(function (e) { return !(e.a === wr && e.p === 'catch'); }); P(wr, tc - 0.24, tc + 0.06, 'dive'); P(wr, tc + 0.06, tc + 0.75, 'pile'); P(wr, tc + 0.75, tc + 1.05, 'rise'); var lw = at(wr.p, tc); wr.p = wr.p.filter(function (q) { return q[0] <= tc; }).concat([[tc + 0.3, lw.x + 0.7, lw.y], [tc + 1.05, lw.x + 0.7, lw.y]]); imp('dive', tc + 0.04, lw.x, lw.y, [wr]); }   // he lays out and comes up empty
        S.texts.push({ t: tc + 0.1, s: { swat: 'BROKEN UP!', over: 'OVERTHROWN!', drop: 'DROPPED!', away: 'THROWN AWAY!', low: 'OFF TARGET!', wide: 'JUST OUT OF REACH!' }[iv], big: true }); S.texts.push({ t: tc + 0.85, s: 'INCOMPLETE', big: true });
        slow(tc - 0.2, tc + 0.3, 0.55); S.down = null; S.end = tc + 2.1; S.key = wr; S.keyEnd = tc + 0.4; S.name = 'INCOMPLETE - ' + { swat: 'BROKEN UP', over: 'OVERTHROWN', drop: 'DROPPED', away: 'THROWN AWAY', low: 'OFF TARGET', wide: 'OUT OF REACH' }[iv];
        S.formation = bk ? bookLab(bk) : (FORMLAB[form] || (shot ? 'SHOTGUN TWINS' : 'UNDER CENTER')) + ' ' + (twoTE ? '12' : '11') + ' - ' + String(S.concept).replace('postwheel', 'post-wheel').toUpperCase();
      } else {
      if (y - air >= 6) S.evade = { a: wr, t0: tc + 0.15, t1: te - 0.3 };
      var pcw = at(wpath, tc); imp('get', tc, pcw.x, pcw.y, [wr]);
      if (cb1 && !/^(toe|dive|one)$/.test(ctyp || '') && rt !== 'screen' && RB() < (tight ? .3 : .12)) {   // the man on him breaks on it and leaps for it as it gets there, and gets nothing: a defender going for the ball is no longer the sign of a pick
        P(cb1, tc - 0.26, tc + 0.14, 'leap'); imp('stiff', tc - 0.02, pcw.x + 0.4, pcw.y, [cb1]); if (RB() < .5) S.texts.push({ t: tc + 0.12, s: pick(['NEARLY PICKED!', 'FIT IT IN THERE!', 'JUST OVER HIS HANDS!']), until: tc + 0.85 }); }
      if (ctyp === 'toe') { imp('toe', tc + 0.03, pcw.x, pcw.y, [wr]); act(tc, pcw.x, pcw.y, wr); S.texts.push({ t: tc + 0.05, s: 'TOES IN!', until: tc + 0.9 }); }
      else if (ctyp === 'dive') { imp('dive', tc + 0.02, pcw.x, pcw.y, [wr]); act(tc, pcw.x, pcw.y, wr); S.texts.push({ t: tc + 0.05, s: 'DIVING CATCH!', until: tc + 0.9 }); var lp0 = wr.p[wr.p.length - 1]; lp0[1] = pcw.x + 0.7; lp0[2] = pcw.y; S.evade = null; }   // he slides a step and stays down
      else if (ctyp === 'one') { act(tc, pcw.x, pcw.y, wr); S.texts.push({ t: tc + 0.05, s: 'ONE-HANDED!', until: tc + 0.9 }); }
      else if (ctyp === 'leap' && tight) act(tc, pcw.x, pcw.y, wr);
      if (ctb && /^(leap|catch|osc)$/.test(ctyp) && cb1) {   // a charted 50-50: the man on him is all over him as it gets there, and he comes down with it anyway
        var cq = at(cb1.p, tc), dc = Math.hypot(cq.x - pcw.x, cq.y - pcw.y); if (dc > 1.4) { var kq = 1.1 / dc; cb1.p = cb1.p.filter(function (q) { return q[0] < tc - 0.3; }).concat([[tc - 0.3, at(cb1.p, tc - 0.3).x, at(cb1.p, tc - 0.3).y], [tc, pcw.x + (cq.x - pcw.x) * kq, pcw.y + (cq.y - pcw.y) * kq]], cb1.p.filter(function (q) { return q[0] > tc + 0.2; })); }
        if (ctyp !== 'leap') { P(cb1, tc - 0.22, tc + 0.12, 'lunge'); }
        S.texts = S.texts.filter(function (x) { return !/^(NEARLY PICKED|FIT IT IN THERE|JUST OVER HIS HANDS)!$/.test(x.s); });   // one call for the catch
        imp('stiff', tc + 0.01, pcw.x + 0.3, pcw.y, [cb1]); act(tc, pcw.x, pcw.y, wr);
        var citW = WRR0 && WRR0.cit != null ? WRR0.cit : 70; S.texts.push({ t: tc + 0.06, s: ctyp === 'leap' ? (hiJ >= 1.1 ? pkB(['MOSSED HIM!', 'HIGH-POINTED!', 'WON THE 50-50!']) : pkB(['WON THE 50-50!', 'CONTESTED, CAUGHT!', 'RIPPED IT AWAY!'])) : citW >= 85 ? pkB(['STRONG HANDS!', 'HANGS ON IN TRAFFIC!']) : pkB(['CAUGHT IN TRAFFIC!', 'TAKES THE SHOT, HANGS ON!']), until: tc + 0.95 });
      } else if (crR && !/^(toe|dive|one)$/.test(ctyp)) S.texts.push({ t: tc + 0.06, s: ctyp === 'leap' ? pkB(['WHAT A GRAB!', 'GOES AND GETS IT!']) : ctyp === 'osc' ? 'OVER THE SHOULDER!' : pkB(['GREAT ADJUSTMENT!', 'MADE A PLAY ON IT!']), until: tc + 0.95 });   // a catch he made happen on a ball that was not on the money
      var bul = air >= 5 && air <= 24 && !/^(screen|flat|angle|wheel|go|corner|post)$/.test(rt) && algn !== 'back';
      S.abI = { air: air, rt: rt, tc: tc, tt: tt, yac: y - air, bul: bul, ctb: ctb, qb: qb, wr: wr, press: !!(caves || hurry), los: los };   // what the catch was, for the ability call-outs   // a bullet: a hard, flat throw to a receiver in the open, not a dump-off, a screen or a deep ball
      S.thr = 1; S.ball = { hold: [[0, tt, qb], [tc, 99, wr]], fly: [[tt, tc, arcFor(tc - tt, rt === 'screen' || air >= 18 && /^(go|corner|wheel|post)$/.test(rt) ? 1.3 : 1), null, null, RELEASE, HELD, 0, 0, bul ? 1 : 0]] };
      }
      var WRR = wr.role && hud && hud.ppl && hud.ppl[wr.role] && hud.ppl[wr.role].rt || (wr === S.key ? RTG : null);
      if (!K.inc && !K.two && ctyp === 'catch' && WRR && WRR.cth && S.ball && S.ball.hold && S.ball.hold[1] && S.ball.hold[1][2] === wr && te - tc > 0.7 && RB() < clamp(.04 + (86 - WRR.cth) / 45 + (tight ? (80 - (WRR.cit || 70)) / 50 : 0), 0, .4)) {   // shaky hands (or a crowd): it pops off his pads, he bats it up and pulls it in
        var j0 = at(wr.p, tc), j1 = at(wr.p, tc + 0.42); S.ball.hold[1][0] = tc + 0.42; S.ball.fly.forEach(function (f) { if (Math.abs(f[1] - tc) < 1e-6 && !f[4]) { f[4] = [j0.x, j0.y]; f[6] = HELD; } }); S.ball.fly.push([tc, tc + 0.42, 1.6, [j0.x, j0.y], [j1.x, j1.y], HELD, HELD, 0, 'jug']);
        P(wr, tc + 0.1, tc + 0.42, 'catch'); S.texts.push({ t: tc + 0.12, s: 'JUGGLES IT...', until: tc + 0.42 }, { t: tc + 0.45, s: 'HANGS ON!', until: tc + 1.0 }); S.jug = 1;
      }
      if (!K.inc) {
      var dvC = S.ctyp === 'dive';
      S.down = K.td ? null : { a: wr, t: te }; if (!K.td && !dvC) wrap(wr, te, y >= 12);
      if (dvC) { P(wr, tc + 0.04, te + 0.55, 'pile'); P(wr, te + 0.55, te + 0.85, 'rise'); if (S.down) S.down.up = te + 0.85; }
      var yacN = Math.max(0, y - Math.round(air)); if (air >= 2 && te - tc > 0.45 && !K.two) S.texts.push({ t: tc + 0.05, s: Math.round(air) + ' YD IN THE AIR', big: true, until: Math.min(te - 0.05, tc + 1.5) });   // where the catch is made: the air yards, then what he adds after it
      S.cue = { yac: tc + (yacN >= 3 ? 0.35 : 0.1) };   // the sound board's call on the run after the catch lands once he is really running
      if (K.td) { tdText(te + 0.05, null, K.two); celebrate(wr, dvC ? te + 0.85 : te, S.ball); if (ctyp === 'toe' || dvC) slow(tc - 0.3, tc + 0.35, 0.4); } else { S.texts.push({ t: te + 0.05, s: yacN >= 2 ? y + ' YD (+' + yacN + ' YAC)' : y + ' YD CATCH', big: true, res: true }); if (ctyp === 'toe' || dvC) slow(tc - 0.3, tc + 0.35, 0.4); else slow(tc - 0.2, tc + 0.2, 0.55); if (!K.inc) bigCheer(wr, te, y); }
      var fd1 = firstDown(y, te + 0.45); if (S.obT && fd1) { var fx0 = S.texts.filter(function (x) { return x.s === 'FIRST DOWN!'; })[0]; if (fx0) fx0.t = te + 0.75; }   // out of bounds is called as he crosses; the first down after it
      S.end = te + (K.td ? 1.5 : S.obT ? (fd1 ? 1.55 : 1.0) : fd1 ? 1.35 : 0.8); S.key = wr; S.keyEnd = te;   // no dead time after he steps out
      S.name = (playAct ? 'PLAY ACTION ' : '') + (tight && !K.inc ? 'CONTESTED ' : '') + { screen: 'SCREEN PASS', flat: 'FLAT ROUTE', angle: 'ANGLE ROUTE', slant: 'SLANT', out: 'OUT ROUTE', curl: 'CURL ROUTE', dig: 'DIG ROUTE', post: 'POST ROUTE', cross: 'CROSSER', corner: 'CORNER ROUTE', wheel: 'WHEEL ROUTE', go: y >= 40 ? 'BOMB' : 'GO ROUTE' }[rt];
      S.formation = bk ? bookLab(bk) : (FORMLAB[form] || (shot ? 'SHOTGUN TWINS' : 'UNDER CENTER')) + ' ' + (twoTE ? '12' : '11') + ' - ' + { back: 'BACK', inline: 'TIGHT END', slot: 'SLOT', wide: 'WIDE' }[algn] + ' / ' + String(S.concept).replace('postwheel', 'post-wheel').toUpperCase();
      }
      S.note = (TO.sg != null ? Math.round(TO.sg * 100) + '% OF ' + offT + ' SNAPS ARE SHOTGUN' : '');
    } else if (K.k === 'run') {
      var y2 = K.y, los2 = RL ? clamp(110 - RL.ydl, 14, 108) : K.td ? 110 - y2 : clamp(100 - y2 - 12, 20, 60), te2 = Math.min(4.6, dur(y2, 1.0, 0.055 * carryF)), endX2 = K.td ? 112.5 : los2 + y2;
      var rtype = y2 <= 3 ? 'dive' : y2 >= 12 ? pick(['sweep', 'cut', 'break']) : pick(['inside', 'cut', 'sweep']);
      if (RL && RL.gap) { var gmap = { end: 'sweep', tackle: 'cut', guard: 'inside', middle: 'inside' }; if (y2 > 3 && y2 < 12) rtype = gmap[RL.gap] || rtype; else if (y2 >= 12 && RL.gap === 'end') rtype = 'sweep'; }
      var gp = RL && RL.gap ? null : pm.gap && Object.keys(pm.gap).length ? pm.gap : TO.gap || null, gk = gp ? wpick(R, gp) : null;   // which gap this runner really attacks
      if (gk && y2 > 3 && y2 < 12) rtype = { end: 'sweep', tackle: 'cut', guard: 'inside', middle: 'inside' }[gk] || rtype; else if (gk && y2 >= 12 && gk === 'end') rtype = 'sweep';
      if (mp === 'QB') rtype = RL ? (RL.scr ? 'scramble' : 'draw') : R() < (pm.sc != null ? clamp((0.45 - pm.sc) * 0.7, .04, .35) : .08) ? 'draw' : 'scramble'; else if (mp === 'WR') rtype = 'wrun'; else if (mp === 'TE' && y2 >= 4) rtype = 'sweep';   // a quarterback's run is never a handoff: a scramble (as charted, or most of the time), or now and then a designed keeper by how much this QB really runs; a receiver's run is never a dive up the middle: decided below, once the formation is known
      var sneak = mp === 'QB' && !ourIsDef && (RL && RL.ql ? !!RL.sneak : y2 <= 2); if (sneak) { rtype = 'sneak'; te2 = K.td ? 1.8 : 1.55; }   // a quarterback on the goal line or a yard to go: the sneak
      if (rtype === 'sweep' || rtype === 'scramble' || rtype === 'draw') te2 = Math.min(4.8, Math.max(te2, 1.7 + y2 * 0.055));
      var rl = pm.rloc && pm.rloc.left + pm.rloc.right > 0 ? pm.rloc.left / (pm.rloc.left + pm.rloc.right) : .5, runLeft = RL && RL.loc && RL.loc !== 'M' ? RL.loc === 'L' : R() < rl;
      var sgun = RL ? (RL.ql ? RL.ql !== 'U' : !!RL.sg) : R() < (pm.sgr != null ? pm.sgr : TO.sgr != null ? TO.sgr : .4), qx2 = sgun ? los2 - 5 : los2 - 2, sy = runLeft ? 8 : 45, dr = runLeft ? -1 : 1;   // he really runs to one side more; under centre the quarterback's feet are a yard behind the centre's
      var free = !(RL && RL.gap) && !gk, rcs = sneak || rtype === 'scramble' || mp === 'TE' ? null : rtype === 'draw' ? ['draw'] : rtype === 'wrun' ? ['jet', 'rev'] : !free ? (rtype === 'dive' || rtype === 'inside' && y2 <= 5 ? ['dive', 'inside'] : rtype === 'inside' ? ['inside'] : [rtype]) : y2 <= 3 ? ['dive', 'inside'] : y2 >= 12 ? ['sweep', 'cut', 'break'] : y2 <= 5 ? ['inside', 'dive', 'cut', 'sweep', 'break'] : ['inside', 'cut', 'sweep', 'break'];   // which Madden runs fit what is known
      var bk = rcs ? bookPick({ run: 1, tp: mp || null, cs: rcs, gun: RL && RL.ql ? RL.ql : sgun ? 'G' : 'U', te: RL && RL.pers ? (/2 TE/.test(RL.pers) ? 2 : 1) : null, mo: RL && RL.ql ? (RL.mo ? 1 : 0) : null, gk: RL && RL.gap || null, dir: RL && RL.loc ? RL.loc : runLeft ? 'L' : 'R' }) : null;
      if (bk && free && /^(inside|cut|sweep|break|dive)$/.test(rtype)) { rtype = bk.p.concept === 'dive' ? (y2 <= 3 ? 'dive' : 'inside') : bk.p.concept; if (rtype === 'sweep') te2 = Math.min(4.8, Math.max(te2, 1.7 + y2 * 0.055)); }   // the play call decides the run's design
      var twoR = RL && RL.pers ? /2 TE/.test(RL.pers) : bk ? bk.f.te >= 2 : TO.p12 != null && R() < TO.p12, form = bk ? bookForm(bk.f.group, sgun, twoR, false) : pickForm(sgun, twoR, false); if (/^(bunch|trips|twins|stack|quads|splitb|empty)$/.test(form)) form = sgun ? 'spread' : 'strong'; if (form === 'pistol') qx2 = los2 - 4;
      if (sneak) { sgun = false; qx2 = los2 - 2.1; form = 'iform'; }
      if (rtype === 'wrun') {   // a receiver's run: a jet sweep across the quarterback's face, an end around behind him, or a toss after motion into the backfield; always to the edge
        rtype = bk ? bk.p.concept : wpick(R, sgun ? { jet: 3, rev: 1.2 } : { jet: 2.4, rev: 1.1, toss: 1.6 });
        te2 = Math.min(4.8, Math.max(te2, (rtype === 'rev' ? 2.4 : 1.8) + y2 * 0.055));
      }
      var obRun = !!(RL && RL.ob && !K.td && !sneak), obY = dr > 0 ? 50.9 : 2.4;   // a run that ends out of bounds has to get there: time for the lateral distance at about nine yards a second
      if (obRun) te2 = Math.min(5.2, Math.max(te2, 0.8 + Math.abs(obY - 26.5) / 9.2));
      if (y2 <= 0 && !K.td) { if (!/^(scramble|draw|sneak)$/.test(rtype)) rtype = rtype === 'sweep' || rtype === 'toss' ? rtype : 'inside'; te2 = Math.max(te2, rtype === 'scramble' || rtype === 'draw' ? 2.4 : 1.6); }   // a run for no gain or a loss: met in the backfield (the clock for the play can't run backwards)
      var wrun = rtype === 'jet' || rtype === 'rev' || rtype === 'toss', wb = null, edge = 26.5 + dr * 13;
      var qm = sgun ? qx2 - 0.3 : los2 - 3.6, q2 = rtype === 'scramble' || rtype === 'draw' || sneak ? null : A(true, rtype === 'jet' ? [[0, qx2, 26.5], [0.3, qx2 - 0.4, 26.5 - dr * 0.4]] : rtype === 'rev' ? [[0, qx2, 26.5], [0.5, qm, 26.5 + dr * 0.6], [1.2, qm - 0.3, 26.5 + dr * 0.8]] : rtype === 'toss' ? [[0, qx2, 26.5], [0.2, qx2 - 0.9, 26.5 + dr * 0.7]] : sgun ? [[0, qx2, 26.5], [0.3, qx2 - 0.5, 26.2]] : [[0, qx2, 26.5], [0.3, los2 - 3.6, 26.5 - dr * 0.9]], false, 'qb');   // under centre he opens and steps back to meet the back
      S.react = 0.45;
      var path, tm = clamp(0.55 + (te2 - 0.55) * 0.4, 0.85, 1.4), ex = K.td ? 20 + RB() * 12 : 26 + (RB() - .5) * 8;
      var hx = sgun ? qx2 + 1.2 : los2 - 3.2, bx0 = form === 'pistol' || form === 'iform' ? los2 - 7.5 : sgun ? qx2 + 0.2 : los2 - 6, by0 = form === 'pistol' || form === 'iform' ? 26.5 : sgun ? 26.5 + 2.7 * dr : 26.5;   // where the handoff happens, and where the back starts (beside the QB in shotgun)
      if (sneak) {   // under centre: he takes the snap, drops his head and drives straight behind the centre and guards
        path = [[0, qx2, 26.5], [0.5, qx2, 26.5], [0.95, los2 - 0.2, 26.5], [1.25, los2 + 0.7, 26.5], [te2, endX2, 26.5]];
      } else if (rtype === 'draw') {
        path = [[0, qx2, 26.5], [0.4, qx2 - 0.2, 26.5], [0.85, los2 - 0.6, 26.5 + dr * 2.2], [1.35, los2 + 1.6, 26.5 + dr * 8], [te2, endX2, clamp(26.5 + dr * 12 + (R() - .5) * 4, 5, 48)]];   // a designed keeper: the mesh with the back, then he pulls it and goes the other way, round the end
      } else if (rtype === 'scramble') {
        te2 = Math.max(te2, 2.9);   // a called pass that breaks down: he drops, looks downfield, the pocket collapses, he tucks it and goes
        path = [[0, qx2, 26.5], [0.45, qx2 - 1.2, 26.5], [1.3, qx2 - 2.0, 26.5 - dr * 0.4], [1.75, los2 - 2.2, 26.5 + dr * 2.2], [2.2, los2 + 0.4, 26.5 + dr * 8], [te2, endX2, clamp(26.5 + 8 * dr + (R() - .5) * 8, 4, 49)]];
        C(false, los2 + 1, 26.5 - 4 * dr, 0.45, 8.5, 'dl');   // a lineman breaks free and gives chase
      } else if (rtype === 'jet') {   // jet sweep: he is already at full speed from the motion, takes it on the run in front of (or just behind) the quarterback, and races for the corner
        var mx = sgun ? qx2 + 1.2 : qx2 - 1.3;
        path = [[0, mx + 0.4, 26.5 - dr * 4.2], [0.3, mx, 26.5 + dr * 0.2], [0.75, los2 - 1, 26.5 + dr * 6.5], [1.2, los2 + 1.5, edge], [te2, endX2, sy + (26.5 - sy) * .4]];
        S.preMo = { from: [los2 - 1.6, 26.5 - dr * 9.5], t0: .3 };
        wb = { hold: [[0, 0.24, q2], [0.3, 99, null]], fly: [[0.24, 0.3, 0.1, null, null, HELD - 0.3, null]], qp: [0.05, 0.35], rp: [0.16, 0.4] };
      } else if (rtype === 'rev') {   // end around: from his spot out wide he comes back behind the quarterback, takes it going the other way and bends round the end
        var wx2 = qm - 1.2;
        path = [[0, los2 - 1, 26.5 - dr * 11], [0.2, los2 - 1.6, 26.5 - dr * 10.2], [0.72, wx2, 26.5 - dr * 2.2], [0.98, wx2 + 0.2, 26.5 + dr * 1.2], [1.45, los2 - 2, 26.5 + dr * 7.5], [1.85, los2 + 1.2, edge], [te2, endX2, sy + (26.5 - sy) * .4]];
        wb = { hold: [[0, 0.86, q2], [0.97, 99, null]], fly: [[0.86, 0.97, 0.15, null, null, HELD - 0.3, null]], qp: [0.62, 1.02], rp: [0.76, 1.06] };
      } else if (rtype === 'toss') {   // motion into the backfield, then the pitch as he runs to the edge behind a pulling guard
        path = [[0, los2 - 6, 26.5 - dr * 1.2], [0.42, los2 - 5.3, 26.5 + dr * 3.4], [0.85, los2 - 2.2, 26.5 + dr * 9], [1.25, los2 + 1.2, edge], [te2, endX2, sy + (26.5 - sy) * .4]];
        S.preMo = { from: [los2 - 1.6, 26.5 - dr * 8], t0: .22, set: .86 };
        wb = { hold: [[0, 0.18, q2], [0.42, 99, null]], fly: [[0.18, 0.42, 1.1, null, null, HELD, null]], qp: [0.04, 0.3], rp: null };
      } else if (rtype === 'sweep') {
        var sy2 = 26.5 + (sy - 26.5) * .7; path = [[0, bx0, by0], [0.4, hx, 26.4], [0.8, los2 - 1.5, 26.4 + (sy2 - 26.4) * .45], [1.25, los2 + 1, sy2], [Math.max(te2, 1.6), endX2, sy + (26.5 - sy) * .45]];   // the stretch: flat to the edge at a back's real speed, then turn it up
        takeOff('te', sy < 26 ? 31 : 22, function (x, y0) { return [[0, x, y0], [0.3, x, y0], [0.9, los2 + 1.5, sy + (sy < 26 ? 4 : -4)], [Math.max(te2, 1.5), endX2 - 4, sy + (26.5 - sy) * .45 + (sy < 26 ? 3 : -3)]]; });   // a lead blocker
      } else if (rtype === 'cut') {
        path = [[0, bx0, by0], [0.4, hx, 26.4], [0.55, los2 + 0.5, 24]]; var n = Math.max(1, Math.floor(y2 / 9));
        for (var i = 1; i <= n; i++) { var k = i / (n + 1); path.push([0.55 + (te2 - 0.55) * k, los2 + 0.5 + (endX2 - los2 - 0.5) * k, 26 + (i % 2 ? 4 * dr : -3 * dr)]); }
        path.push([te2, endX2, ex]);
      } else {   // straight through the middle, or a dive into the pile
        path = [[0, bx0, by0], [0.4, hx, 26.4], [0.55, los2 + 0.5, 25 + dr], [te2, endX2, ex]];
      }
      if (y2 <= 0 && !K.td) {   // a loss: he never gets back to the line, so nothing in his path crosses it; he is hit behind it and driven back to the spot
        var cap0 = Math.min(los2 - 0.4, endX2 - 0.6); path = path.filter(function (z) { return z[0] < te2 - 0.05; }).map(function (z) { return [z[0], Math.min(z[1], cap0), z[2]]; });   // the ball (carried a little ahead of him) never gets past where it ends up
        var lz = path[path.length - 1]; path.push([Math.max(lz[0] + 0.3, te2 - 0.35), cap0, lz[2]], [te2, cap0, lz[2]]);
      }
      if (obRun) path = path.map(function (z) { var k = clamp((z[0] - 0.9) / Math.max(0.5, te2 - 0.9), 0, 1); k = k * k * (3 - 2 * k); return k > 0 ? [z[0], z[1], z[2] + (obY - z[2]) * k] : z; });   // the run drifts to the sideline over the whole carry, so what happens at the end has a reason
      var rb = A(true, path, !ourIsDef, rtype === 'scramble' || rtype === 'draw' || sneak ? 'qb' : posMap[mp] || 'rb'); rb.role = 'main'; if (S.preMo) S.preMo.a = rb; if (wb) wb.hold[1][2] = rb;
      var bsk2 = RTG && RTG.bsk != null ? RTG.bsk + (RTG.ab && RTG.ab.some(function (x) { return /Escape Artist|Extender|Run & Gun|Dashing Deadeye/.test(x); }) ? 6 : 0) : 0;
      if (rtype === 'scramble' && bsk2 >= 78 && RB() < clamp((bsk2 - 68) / 24, .35, .95)) {   // a passer who sheds sacks: as the pocket breaks down a rusher gets a hand on him, and he spins out of it and takes off
        var qE2 = at(rb.p, 1.42), rsd = -dr;
        A(false, [[0, los2 + 1, qE2.y + rsd * 1.6], [0.25, los2 + 1, qE2.y + rsd * 1.6], [1.36, qE2.x + 0.75, qE2.y + rsd * 0.45], [1.58, qE2.x - 0.15, qE2.y + rsd * 0.15], [te2 + 1, qE2.x - 0.15, qE2.y + rsd * 0.15]], false, 'dl');
        var rq2 = S.actors[S.actors.length - 1]; P(rq2, 0.3, 1.0, 'bull', -1); P(rq2, 1.0, 1.2, 'swim', -1); P(rq2, 1.2, 1.46, 'lunge', -1); P(rq2, 1.46, 1.8, 'fallf', -1); P(rq2, 1.8, 2.6, 'laidf', -1); P(rq2, 2.6, 2.9, 'rise', -1);
        P(rb, 1.0, 1.3, 'throw'); P(rb, 1.36, 1.62, 'spin'); imp('cut', 1.44, qE2.x, qE2.y, [rb, rq2]); S.texts.push({ t: 1.47, s: RB() < .5 ? 'SHEDS THE SACK!' : 'SLIPS OUT OF IT!', until: 2.3 }); S.esc = { t: 1.44 };
      } else if (rtype === 'scramble') P(rb, 1.1, 1.5, 'throw');   // eyes downfield, a pump, nothing there
      if (rtype === 'draw' && form !== 'empty') {   // the decoy (an empty set has no back to fake to): the back takes the fake handoff and dives into the line the other way while the quarterback keeps it
        A(true, [[0, bx0, 26.5 - 2.7 * dr], [0.4, hx, 26.4 - dr * 0.4], [0.75, los2 + 0.6, 26.5 - dr * 1.6], [Math.max(te2, 1.6), los2 + 3.5, 26.5 - dr * 2.6]], false, 'rb'); S.poses = S.poses.filter(function (e) { return e.a !== rb; }); P(rb, 0.28, 0.62, 'hand');
      }
      var fb = false;   // an I-formation: a fullback leads through the hole
      if (fb) takeOff('wr', 19.5, function () { return [[0, los2 - 4, 24.5], [0.3, los2 - 4, 24.5], [0.75, los2 + 1, 25 + dr], [Math.max(te2 * 0.8, 1.15), los2 + 5, 25 + dr * 1.5]]; });   // the slot receiver is a fullback here
      if (sneak) twoR = true;   // the push sneak is heavy personnel: a second tight end instead of the slot
      var bkS = rtype === 'scramble' ? bookPick({ gun: sgun ? 'G' : 'U', air: 12, pa: false }) : null;   // the pass that was called: the receivers run its routes while the quarterback runs
      line(los2, rtype === 'scramble' ? 1.8 : rtype === 'draw' ? 0.9 : 0.7, rtype === 'scramble' || rtype === 'draw' || rtype === 'jet' || rtype === 'rev' ? false : true, null, rtype !== 'scramble' && rtype !== 'draw', { twoTE: twoR || rtype === 'toss', form: form, shot: sgun, goal: K.td && y2 <= 3, qx: qx2, skip: wrun ? 'slot' : null, concept: bkS ? bkS.p.concept : null, routes: bkS && PLAYRT[bkS.n] || null });   // a receiver's run: he is the slot man, and the back stays in
      if (sneak) {   // the scrum: the line surges, the front seven collapse on the pile and the quarterback is carried over the top
        S.actors.forEach(function (a2) {
          if (a2 === rb || a2.chase) return; var g1 = a2.p[0];
          if (a2.o && a2.pos === 'ol') { a2.p = [[0, g1[1], g1[2]], [0.3, g1[1], g1[2]], [1.0, los2 + 0.2, g1[2]], [te2 + 0.4, los2 + 1.5, g1[2] + (26.5 - g1[2]) * .15]]; S.poses = S.poses.filter(function (e) { return e.a !== a2; }); P(a2, 0.3, 0.9, 'set'); P(a2, 0.9, te2 + 0.4, 'rblock'); }
          else if (!a2.o && /^(dl|lb)$/.test(a2.pos || '') && Math.abs(g1[2] - 26.5) < 7) { a2.p = [[0, g1[1], g1[2]], [0.3, g1[1], g1[2]], [1.0, los2 + 0.7, g1[2] + (26.5 - g1[2]) * .45], [te2 + 0.4, los2 + 1.2, g1[2] + (26.5 - g1[2]) * .6]]; S.poses = S.poses.filter(function (e) { return e.a !== a2; }); P(a2, 0.3, 1.1, 'rblock'); P(a2, 1.1, te2 + 0.2, 'stagger'); P(a2, te2 + 0.25, 99, 'down'); }
        });
        S.poses = S.poses.filter(function (e) { return e.a !== rb; }); P(rb, 0.3, 0.55, 'ready'); P(rb, te2 - 0.5, te2 + 0.25, 'dive');
      }
      var mid = at(path, tm);
      if (!sneak) takeDef('lb', mid.y + 2, function (x, y0) { return [[0, x, y0], [tm, mid.x + 0.5, mid.y + 0.6], [tm + 0.35, mid.x + 1, mid.y + 2.2]]; });   // the linebacker dives and misses
      var sfR = takeDef('sf', 21, function (x, y0) { return [[0, x, y0], [te2, endX2 - (K.td ? 5 : 0.8), K.td ? 21 : 24]]; });
      if (sfR && K.td) sfR.chase = { x: sfR.p[0][1], y: sfR.p[0][2], r: 0.55, v: 8.8 };   // the last man: he takes his angle at the runner and has to be beaten
      var pull = rtype === 'cut' || rtype === 'sweep' || rtype === 'break' || rtype === 'toss' ? 1 : 0;   // power and counter: the backside guard pulls and leads through the hole
      if (pull) {
        var gd = S.actors.filter(function (a) { return a.o && a.pos === 'ol'; }).sort(function (u, v) { return Math.abs(u.p[0][2] - (26.5 - dr * 1.6)) - Math.abs(v.p[0][2] - (26.5 - dr * 1.6)); })[0];
        if (gd) { S.poses = S.poses.filter(function (e) { return e.a !== gd; }); var g0 = gd.p[0], hp = at(path, Math.max(tm, 0.8));
          gd.p = [[0, g0[1], g0[2]], [0.25, g0[1], g0[2]], [0.6, los2 - 1.4, g0[2] + dr * 1.2], [1.0, los2 + 0.6, hp.y + dr * 0.6], [Math.max(te2, 1.6), los2 + 4 + (endX2 - los2) * 0.35, hp.y + dr * 0.9]]; P(gd, 0.9, 3.5, 'rblock'); S.pulled = 1; gd.pulling = 1; }
      }
      var lbq = S.actors.filter(function (a) { return !a.o && a.pos === 'lb' && a.taken; })[0], lbY = lbq ? lbq.p[0][2] : 26.5, away = (lbY >= mid.y ? -1 : 1);   // he reads the linebacker and goes the other way
      var rd = br('read', rtype === 'dive' || sneak || wrun ? [['press', 1]] : rtype === 'sweep' ? [['press', 2], ['bounce', 2], ['cutback', 1.5]] : [['press', 3], ['bounce', 1.5], ['cutback', 2]]);
      if (te2 > 1.3 && rd !== 'press') jog(rb, 0.7, Math.min(te2 - 0.25, 1.5), away * (rd === 'bounce' ? 3.2 : 2.6));
      if (!sneak) S.evade = { a: rb, t1: te2 - 0.3 };   // the move is picked after the pursuit is simulated, where he actually meets a defender
      S.ball = wb ? { hold: wb.hold, fly: wb.fly } : q2 ? { hold: [[0, 0.26, q2], [0.44, 99, rb]], fly: [[0.26, 0.44, 0.35, null, null, HELD - 0.4, HELD - 0.4]] } : { hold: [[0, 99, rb]], fly: [] };
      if (q2) { var hh = S.ball.hold.filter(function (h) { return h[2] === rb; })[0]; if (hh) { var hp0 = at(rb.p, hh[0]); imp('get', hh[0], hp0.x, hp0.y, [rb]); } }   // the ball is his: a flash and a glow so it is clear who the runner is
      if (wb) { P(q2, wb.qp[0], wb.qp[1], 'hand'); if (wb.rp) P(rb, wb.rp[0], wb.rp[1], 'mesh'); }   // the exchange on the move
      else if (q2) { P(q2, 0.1, 0.52, 'hand'); P(rb, 0.16, 0.5, 'mesh'); }   // the mesh: the quarterback rides the ball into the back's belly, the back closes his arms over it
      S.down = K.td ? null : { a: rb, t: te2 }; if (!K.td) wrap(rb, te2, y2 >= 8);
      S.cue = { yac: te2 * 0.42 };   // the breakaway call lands a little way into the carry
      if (K.td) { tdText(te2 + 0.05, null, K.two); celebrate(rb, te2, S.ball); } else { S.texts.push({ t: te2 + 0.05, s: y2 + ' YD RUN', big: true, res: true }); slow(tm - 0.15, tm + 0.25, 0.55); bigCheer(rb, te2, y2); }
      var fd2 = firstDown(y2, te2 + 0.45); if (S.obT && fd2) { var fx2 = S.texts.filter(function (x) { return x.s === 'FIRST DOWN!'; })[0]; if (fx2) fx2.t = te2 + 0.75; }   // out of bounds is called as he crosses; the first down after it
      S.end = te2 + (K.td ? 1.5 : S.obT ? (fd2 ? 1.55 : 1.0) : fd2 ? 1.35 : 0.8); S.key = rb; S.keyEnd = te2;
      S.name = { dive: 'GOAL LINE DIVE', inside: 'INSIDE RUN', cut: 'CUTBACK RUN', sweep: mp === 'TE' ? 'TIGHT END AROUND' : 'SWEEP', jet: 'JET SWEEP', rev: 'END AROUND', toss: 'WR TOSS', break: 'POWER RUN', scramble: bkS ? bkS.n.toUpperCase() : 'DROPBACK PASS', draw: 'QB DRAW', sneak: 'QB SNEAK' }[rtype];
      if (sneak && (offT === 'PHI' || offT === 'BUF')) S.name = offT === 'PHI' ? 'TUSH PUSH' : 'BROTHERLY SHOVE';   // the push sneak those two made famous
      S.formation = bk ? bookLab(bk) : bkS ? bookLab(bkS) : (FORMLAB[form] || (sgun ? 'SHOTGUN TWINS' : 'SINGLEBACK')) + ' / ' + ({ dive: 'DIVE', inside: 'INSIDE ZONE', cut: 'POWER', sweep: 'STRETCH', jet: 'JET MOTION', rev: 'REVERSE', toss: 'TOSS', break: 'COUNTER', scramble: 'DROPBACK', draw: 'DRAW', sneak: 'SNEAK / SCRUM' }[rtype] || 'RUN') + (S.pulled ? ' (GUARD PULLS)' : '');
      S.note = gk && gp ? Math.round((gp[gk] || 0) * 100) + '% OF RUNS GO TO THE ' + gk.toUpperCase() : '';
    } else if (K.k === 'fg') {
      var spot = 120 - K.y, kt = 0.55, fl = 0.8 + K.y * 0.012, fy2 = 26.5;   // the hash comes later, with the rest of the play
      var snapper = A(true, [[0, spot + 7, fy2]], false, 'ol'), holder = A(true, [[0, spot - 0.2, fy2 + 0.8]]);
      [-1, 1].forEach(function (sd) { A(true, [[0, spot + 6.2, fy2 + sd * 6.4]], false, 'te'); A(false, [[0, spot + 8.4, fy2 + sd * 7.8], [0.25, spot + 8.4, fy2 + sd * 7.8], [kt + 0.35, spot + 5.4, fy2 + sd * 5.2]], false, 'lb'); A(false, [[0, spot + 17, fy2 + sd * 9], [kt + 0.5, spot + 15.5, fy2 + sd * 7]], false, 'db'); });   // the wings, and an eleventh man each side: edge rushers off the corners and two back deep
      var kicker = A(true, [[0, spot - 3.5, fy2 - 3], [kt, spot - 0.6, fy2 - 0.3], [kt + 0.3, spot + 0.6, fy2]], !ourIsDef, 'k'); kicker.role = 'main';
      [-5, -3.4, -1.7, 1.7, 3.4, 5].forEach(function (d) { var yy = fy2 + d; A(true, [[0, spot + 6.8, yy]]); A(false, [[0, spot + 8.2, yy + .3], [0.25, spot + 8.2, yy + .3], [kt + 0.3, spot + 7.3, yy]]); });
      A(false, [[0, spot + 8.2, fy2], [0.25, spot + 8.2, fy2], [kt + 0.35, spot + 6, fy2 + 0.3]]); S.los = spot + 7;
      var fv2 = K.miss ? 'miss' : pick(['clean', 'clean', 'bend', 'doink', 'low']);
      if (fv2 === 'low') fl = fl * 0.82;
      if (fv2 === 'doink') {   // off the upright and through
        var pk = [120, 26.5 - 3.1];
        S.ball = { hold: [[0, kt, holder]], fly: [[kt, kt + fl * 0.8, 6 + K.y * 0.07, null, pk, null, 9], [kt + fl * 0.8, kt + fl * 0.8 + 0.28, 1.4, pk, [123.5, 26.5 + 1.2], 9, 0]], to: [123.5, 27.7], from: [spot, fy2] };
        fl = fl * 0.8 + 0.28; S.texts.push({ t: kt + fl * 0.78, s: 'DOINK!', big: true, until: kt + fl + 0.1 });
      } else if (fv2 === 'miss') {   // wide of the upright, or off it and out
        var wide = pick([-1, 1]), off = pick([0, 0, 1]);
        if (off) { var pk2 = [120, 26.5 + wide * 3.1]; S.ball = { hold: [[0, kt, holder]], fly: [[kt, kt + fl * 0.8, 6 + K.y * 0.07, null, pk2, null, 9], [kt + fl * 0.8, kt + fl * 0.8 + 0.35, 1.2, pk2, [117.5, 26.5 + wide * 5.5], 9, 0]], to: [117.5, 26.5 + wide * 5.5], from: [spot, fy2] }; fl = fl * 0.8 + 0.35; S.texts.push({ t: kt + fl * 0.78, s: 'DOINK!', big: true, until: kt + fl }); }
        else S.ball = { hold: [[0, kt, holder]], fly: [[kt, kt + fl, 6 + K.y * 0.07, null, [126, 26.5 + wide * 6.5], null, 0, wide * 4]], to: [126, 26.5 + wide * 6.5], from: [spot, fy2] };
      } else { var lx = Math.min(134, 120 + (120 - spot) * 0.16 + 4); S.ball = { hold: [[0, kt, holder]], fly: [[kt, kt + fl * 1.08, (fv2 === 'low' ? 6 : 8) + K.y * 0.09, null, [lx, 26.5], null, 0, fv2 === 'bend' ? pick([-3, 3]) : 0]], to: [lx, 26.5], from: [spot, fy2] }; fl *= 1.08; }   // it lands out behind the posts, so it is seen to clear the bar on its way   // a draw or a fade bends the flight
      P(holder, 0.25, kt + 0.45, 'kneel'); P(snapper, 0.001, kt + 0.45, 'pblock'); S.ball.hold = [[0, 0.001, snapper, 0.45], [0.3, kt, holder, 0.55]]; S.ball.fly.unshift([0.001, 0.3, 0.6, [spot + 7.6, fy2], null, 0.45, null]); if (S.ball.fly[1][5] == null) S.ball.fly[1][5] = 0.5;   // the long snap back to the holder, who spots it on the turf for the kick
      S.posts = true; P(kicker, kt - 0.12, kt + 0.28, 'kick'); P(kicker, kt + 0.28, kt + fl, 'stand'); P(kicker, kt + fl, 99, K.miss ? 'hips' : pick(['cheer', 'cheer', 'point', 'flex']));
      P(holder, kt + 0.45, kt + 0.75, 'rise', 1); P(holder, kt + 0.75, kt + fl, 'stand', 1); P(holder, kt + fl, 99, K.miss ? 'hips' : 'cheer', 1); P(snapper, kt + 0.45, kt + fl, 'stand', 1); P(snapper, kt + fl, 99, K.miss ? 'hips' : 'cheer', 1);   // the recovery: the holder and the snapper get up and watch it, then celebrate it or hang their heads
      S.fx.push({ t: kt - 0.02, x: spot - 0.6, y: fy2 - 0.3, s: 1 }); imp('kick', kt + 0.28, spot + 0.6, fy2);   // the plant foot tears up the turf, and the boot leaves its mark slow(kt + 0.15, kt + 0.9, 0.5);
      S.name = K.miss ? 'FIELD GOAL TRY' : 'FIELD GOAL'; S.key = kicker; S.keyEnd = kt + 0.3; S.fgGood = !K.miss;
      for (var fz = kt + 0.3; fz <= kt + fl + 0.4; fz += 0.02) { var fb = ballAt(S, fz); if (fb && fb.x >= 119.9) { S.fgX = { t: fz, y: fb.y, x0: spot, y0: fy2 }; slow(fz - 0.4, fz + 0.25, 0.4); if (!K.miss) imp('td', fz, 120, fb.y); break; } }   // when it crosses the line of the posts, and where
      if (K.miss) S.texts.push({ t: kt + fl + 0.05, s: 'NO GOOD!', big: true }); else { S.tdT = kt + fl + 0.05; S.texts.push({ t: kt + fl + 0.05, s: "IT'S GOOD!", big: true, flash: true }); }
      S.end = kt + fl + 1.6; S.kickers = kicker;
    } else if (K.k === 'int') {
      // the defense (ours) picks it off and runs it back left, one of several ways: jumping the route, high-pointing it over the receiver, laying out for it, a tip drill,
      // a centre fielder under an overthrow, toes in on the sideline, or a ball batted at the line and caught by the man who batted it
      var IR = RL && RL.t === 'int' ? RL : null, ry3 = IR ? IR.ry : K.td ? K.y : R() < .3 ? Math.round(R() * 1.5) : Math.round(3 + R() * 15);   // how far it really came back
      var cx3, los3;
      if (IR) { los3 = clamp(110 - IR.ydl, 14, 104); cx3 = clamp(los3 + Math.max(2, IR.ay), 12, 106); if (IR.td) cx3 = clamp(7.5 + ry3, 12, 106); }
      else { cx3 = K.td ? clamp(7.5 + ry3, 12, 106) : 38 + R() * 40; los3 = Math.max(14, cx3 - pick([4, 8, 12, 12, 16, 24])); }   // nothing charted: a throw of any depth
      var air3 = IR && IR.ay != null ? IR.ay : cx3 - los3, td3 = IR ? !!IR.td : !!K.td;
      var pkDL = !!(hud && /^(DL|DE|DT|NT|IDL|EDGE)$/.test(hud.pos || '')), evLine = EVf(/(tipped|batted|deflected|knocked down) (at|near) (the )?line|at the line/i), evTip = !evLine && EVf(/tipped|deflect|bobbl|off (his|the) hands|ricochet|popped up/i);
      var iv3 = pkDL ? (evLine || air3 <= 2 ? 'line' : br('pdl', [['drop', 2], ['line', 1]])) : evLine ? 'line' : evTip ? 'tip' : evDive ? 'dive' : br('pick', air3 <= 0 ? [['under', 1]] : air3 <= 8 ? [['under', 3], ['dive', ry3 <= 2 ? 2 : 0], ['high', .6]] : air3 <= 19 ? [['under', 2], ['high', 1.6], ['dive', ry3 <= 2 ? 1.4 : 0], ['toe', ry3 <= 1 ? 1.8 : 0]] : [['deep', 3], ['high', 2], ['toe', ry3 <= 1 ? 1.2 : 0], ['dive', ry3 <= 2 ? .8 : 0]]);   // a tip, or a ball off a lineman's hands, only when the record says so
      if (td3 && (iv3 === 'dive' || iv3 === 'toe')) iv3 = 'under';
      var bst = iv3 === 'line' ? br('bat', [['swat', 2], ['block', 2], ['juggle', 1.2], ['mate', pkDL ? 1 : 4]]) : null;   // how it comes off the line: one hand straight up, both hands at the release (it pops back toward the passer), bobbled before he secures it, or off a teammate's hands
      var rs = pick([17, 36]);
      if (iv3 === 'toe') rs = rs < 26 ? 1.3 : 52; else if (iv3 === 'line') { cx3 = los3 + (bst === 'block' ? -0.6 : bst === 'mate' ? 1.6 : 0.7); rs = 26.5 + pick([-1.8, 1.8]); } else if (iv3 === 'deep') rs = 21 + R() * 11; else if (iv3 === 'drop') { cx3 = los3 + clamp(air3, 2, 7); rs = 26.5 + pick([-5, 5]); }
      var ds = rs < 26.5 ? 1 : -1, tt3 = iv3 === 'deep' ? 1.0 : 0.7, tc3 = tt3 + (iv3 === 'line' ? 0.55 : 0.3 + clamp(air3, 2, 40) * 0.018);
      var downAt = iv3 === 'dive' || iv3 === 'toe', back = td3 ? 7.5 : downAt ? cx3 - 0.3 - Math.min(ry3, 1) : Math.max(11, cx3 - ry3), te3 = downAt ? tc3 + 0.45 : Math.min(5.0, tc3 + 0.6 + Math.abs(cx3 - back) * 0.05);
      var q3 = A(true, [[0, los3 - 5, 26.5], [0.5, los3 - 7, 26.5]], false, 'qb');   // a shotgun snap, a drop and the throw
      var wr3 = A(true, iv3 === 'deep' ? [[0, los3 - 1, rs + 4 * ds], [tc3, cx3 - 2.2, rs + 0.8 * ds], [te3, back + 2, rs - 1]] : iv3 === 'under' ? [[0, los3 - 1, rs], [tc3, cx3 + 1.3, rs + 2.3 * ds], [te3, back + 2, rs - 1]] : [[0, los3 - 1, rs + (iv3 === 'toe' ? 3 * ds : 0)], [tc3, cx3 + 0.6, rs + 2 * ds], [te3, back + 2, rs + 2 * ds]], false, 'wr');   // the intended receiver, then chasing
      var bk3 = bookPick({ gun: IR && IR.ql ? IR.ql : 'G', air: Math.max(1, cx3 - los3), pa: false });   // the play the offense called, even though it ends in a pick
      if (bk3) S.formation = bookLab(bk3);
      line(los3, 0.9, false, rs < 26 ? 44 : 9, false, { skip: 'wide', concept: bk3 ? bk3.p.concept : null });
      var pkPos = iv3 === 'drop' || iv3 === 'line' && (pkDL || bst !== 'mate') ? 'dl' : iv3 === 'line' ? (air3 <= 3 ? 'lb' : 'db') : iv3 === 'deep' ? 'sf' : iv3 === 'under' && air3 <= 6 && R() < .6 ? 'lb' : 'db';
      var pick3 = takeDef(pkPos, rs, function (x, y0) {
        if (iv3 === 'line' && bst === 'mate') return [[0, x, y0], [tt3, x - 1.2, y0 + (rs - y0) * .4], [tc3, cx3, rs + 0.4], [te3, back, rs - 2 * ds]];   // it comes off a lineman's hands and he is the one under it
        if (iv3 === 'line') return [[0, x, y0], [0.3, x - 0.2, y0 + (rs - y0) * .5], [tt3 + 0.1, los3 + 0.7, rs], [tc3, cx3 - 0.2, rs + 0.3], [te3, back, rs - 2 * ds]];   // he gets a hand up, bats it and catches it himself
        if (iv3 === 'drop') return [[0, x, y0], [0.3, x - 0.4, y0], [tt3, cx3 - 0.8, rs + 0.6 * ds], [tc3, cx3 - 0.3, rs + 0.2 * ds], [te3, back, rs - 2 * ds]];   // a lineman dropping into a short zone: the ball is thrown right to him
        if (iv3 === 'under') return [[0, x, y0], [tt3 - 0.05, cx3 - 1.8, rs + 4.2 * ds], [tc3, cx3 - 0.3, rs + 2.1 * ds], [tc3 + 0.35, cx3 - 2, rs + 1.3 * ds], [te3, back, rs - 2 * ds]];   // he reads the quarterback, sticks his foot in the ground and breaks in front of the receiver
        if (iv3 === 'high') return [[0, x, y0], [tc3 - 0.3, cx3 - 0.5, rs + 1.5 * ds], [tc3, cx3 - 0.2, rs + 2.3 * ds], [tc3 + 0.42, cx3 - 2, rs + 1.2 * ds], [te3, back, rs - 2 * ds]];   // up over the receiver at the top of his jump
        if (iv3 === 'dive') return [[0, x, y0], [tc3 - 0.25, cx3 - 1.8, rs + 3.8 * ds], [tc3, cx3 - 0.3, rs + 2.6 * ds], [tc3 + 0.3, back, rs + 2.4 * ds], [te3 + 0.8, back, rs + 2.4 * ds]];   // full stretch for a ball at his shoetops, and he stays down with it
        if (iv3 === 'toe') return [[0, x, y0], [tc3 - 0.3, cx3 - 1.4, rs + 2.2 * ds], [tc3, cx3 - 0.3, rs], [te3, back, rs - 1.6 * ds], [te3 + 0.6, back - 0.6, rs - 2.2 * ds]];   // two feet down on the chalk, then over the line
        if (iv3 === 'deep') return [[0, x, y0], [tt3, x + 0.6, y0 + (rs - y0) * .3], [tc3 - 0.1, cx3 + 0.2, rs], [tc3 + 0.35, cx3 - 1, rs - 0.5 * ds], [te3, back, rs - 3 * ds]];   // the man in the middle of the field runs under an overthrow, over his shoulder
        return [[0, x, y0], [tc3, cx3 - 0.4, rs + 2.6 * ds], [tc3 + 0.42, cx3 - 2.4, rs + 0.6 * ds], [te3, back, rs - 2 * ds]];   // after the catch he gathers it in, turns and gets upfield (no burst sideways out of it)
      }) || takeDef('db', rs, function (x, y0) { return [[0, x, y0], [tc3, cx3 - 0.4, rs + 2.6 * ds], [tc3 + 0.42, cx3 - 2.4, rs + 0.6 * ds], [te3, back, rs - 2 * ds]]; });
      if (IR && IR.rc && IR.rc[1]) wr3.role = 'mate';   // the receiver it was meant for, by name
      pick3.hl = !!ourIsDef; pick3.role = 'main'; if (!ourIsDef) pick3.noFant = true;   // our passer threw it: the man who picked it off is a real defender, not the fantasy player
      takeDef('sf', 33, function (x, y0) { return [[0, x, y0], [te3, back + 5, 21]]; });
      P(q3, tt3 - 0.15, tt3 + 0.3, 'throw');
      var hit3 = IR && IR.hit && iv3 !== 'line', rq3 = IR && (IR.hit || IR.pr) && iv3 !== 'line' ? rushQB(q3, los3 - 7, 26.5, tt3, !!hit3) : null;   // most picks come with a man in the passer's face
      var pq3 = at(pick3.p, tc3);
      var bat3 = iv3 === 'line' && bst === 'mate' ? takeDef('dl', rs, function (x, y0) { return [[0, x, y0], [0.3, x - 0.3, y0 + (rs - y0) * .6], [tt3 + 0.1, los3 + 0.6, rs - 0.5 * ds], [tt3 + 0.8, los3 - 0.6, rs - 0.8 * ds]]; }) || pick3 : pick3;
      if (iv3 === 'line') { P(bat3, tt3 - 0.12, tt3 + 0.16, bst === 'swat' ? 'one' : 'leap'); P(pick3, tc3 - 0.16, tc3 + 0.12, 'catch'); if (bst === 'juggle') P(pick3, tc3 - 0.5, tc3 - 0.3, 'catch'); }
      else if (iv3 === 'drop') { P(pick3, tt3 - 0.1, tt3 + 0.1, 'ready'); P(pick3, tc3 - 0.14, tc3 + 0.12, 'catch'); }
      else if (iv3 === 'under') { P(pick3, tt3 - 0.12, tt3 + 0.04, 'plant'); P(pick3, tc3 - 0.14, tc3 + 0.1, 'catch'); P(wr3, tc3 - 0.12, tc3 + 0.22, 'lunge'); var pb3 = at(pick3.p, tt3 - 0.05); imp('cutk', tt3 - 0.03, pb3.x, pb3.y, [pick3]); }
      else if (iv3 === 'high') { P(pick3, tc3 - 0.25, tc3 + 0.28, 'leap'); P(wr3, tc3 - 0.25, tc3 + 0.26, 'leap'); act(tc3, pq3.x, pq3.y, pick3); }
      else if (iv3 === 'dive') { P(pick3, tc3 - 0.25, tc3 + 0.04, 'dive'); P(pick3, tc3 + 0.04, te3 + 0.3, 'pile'); P(pick3, te3 + 0.3, te3 + 0.6, 'rise'); imp('dive', tc3 + 0.02, pq3.x, pq3.y, [pick3]); act(tc3, pq3.x, pq3.y, pick3); }
      else if (iv3 === 'toe') { P(pick3, tc3 - 0.22, tc3 + 0.32, 'toetap'); P(wr3, tc3 - 0.15, tc3 + 0.2, 'lunge'); imp('toe', tc3 + 0.03, pq3.x, pq3.y, [pick3]); act(tc3, pq3.x, pq3.y, pick3); }
      else if (iv3 === 'deep') { P(pick3, tc3 - 0.32, tc3 + 0.12, 'osc'); P(wr3, tc3 - 0.25, tc3 + 0.1, 'catch'); }
      else P(pick3, tc3 - 0.18, tc3 + 0.12, 'catch');
      imp('int', tc3, pq3.x, pq3.y, [pick3]); imp('aura', tc3 + 0.1, pq3.x, pq3.y, [pick3]);
      if (iv3 === 'tip') {   // a tipped ball: it bounces off the receiver's hands and the corner dives for it
        var rx = cx3 + 0.2, ry = rs + 2 * ds, tp = tt3 + (tc3 - tt3) * .82;
        S.ball = { hold: [[0, tt3, q3], [tc3, 99, pick3]], fly: [[tt3, tp, arcFor(tp - tt3, 1), null, [rx, ry], RELEASE, HELD + 0.4], [tp, tc3, 1.2, [rx, ry], null, HELD + 0.4, HELD]] };
        S.poses = S.poses.filter(function (e) { return !(e.a === pick3 && e.p === 'catch'); }); P(pick3, tc3 - 0.25, tc3 + 0.1, 'dive');   // he dives for it and comes up with it (no second hands-up catch on top of the dive)
      } else if (iv3 === 'line') {
        var bxy = at(bat3.p, tt3 + 0.1), bx3 = bxy.x, by3 = bxy.y, tb3 = tt3 + 0.1;
        if (bst === 'juggle') { var jx = at(pick3.p, tc3 - 0.4); S.ball = { hold: [[0, tt3, q3], [tc3, 99, pick3]], fly: [[tt3, tb3, 0.4, null, [bx3, by3], RELEASE, HELD + 1.6], [tb3, tc3 - 0.4, 2.4, [bx3, by3], [jx.x, jx.y], HELD + 1.6, HELD + 0.6], [tc3 - 0.4, tc3, 1.3, [jx.x, jx.y], null, HELD + 0.6, HELD]] }; imp('fum', tc3 - 0.4, jx.x, jx.y, [pick3]); }   // off his hands, up again, and he hauls it in
        else S.ball = { hold: [[0, tt3, q3], [tc3, 99, pick3]], fly: [[tt3, tb3, 0.4, null, [bx3, by3], RELEASE, HELD + 1.6], [tb3, tc3, bst === 'block' ? 1.6 : bst === 'mate' ? 2.2 : 3.2, [bx3, by3], null, HELD + 1.6, HELD]] };
        imp('stiff', tb3, bx3, by3, [bat3]); S.texts.push({ t: tb3, s: bst === 'mate' ? 'TIPPED AT THE LINE!' : 'BATTED!', until: tb3 + 0.6 });
      }
      else S.ball = { hold: [[0, tt3, q3], [tc3, 99, pick3]], fly: [[tt3, tc3, arcFor(tc3 - tt3, iv3 === 'deep' ? 1.35 : 1), null, null, RELEASE, HELD]] };
      var nm3 = { line: bst === 'mate' ? 'TIPPED AT THE LINE AND PICKED' : 'BATTED AND PICKED', drop: 'ZONE DROP PICK', under: 'JUMPED THE ROUTE', high: 'SKY PICK', dive: 'DIVING PICK', toe: 'TOE-TAP PICK', deep: 'CENTER FIELD PICK', tip: 'TIPPED AND PICKED' }[iv3];
      S.name = nm3; S.pick = iv3; S.bat = bst;
      S.pvPlan = { a: 0.3, b: tt3, n: iv3 === 'line' || iv3 === 'drop' ? 1 : 2, tgt: wr3 };
      S.texts.push({ t: tc3, s: 'INTERCEPTED!', big: true, until: td3 ? te3 : 99 }); S.texts.push({ t: tc3 + 0.12, s: nm3 + '!', until: tc3 + 1.0 });
      if (!td3) P(q3, hit3 ? tt3 + 1.6 : tc3 + 0.35, hit3 ? tt3 + 2.8 : tc3 + 1.7, 'helm');   // on a pick six he has no time for that: he is the last man back   // the passer, hands on his helmet
      if (te3 - tc3 > 1.0) S.evade = { a: pick3, t0: tc3 + 0.35, t1: te3 - 0.3 };   // a long return: he has to make somebody miss
      if (td3) { turnover(pick3, tc3 + 0.1); tdText(te3 + 0.05, 'PICK SIX!'); celebrate(pick3, te3, S.ball); }
      else if (downAt) { S.down = { a: pick3, t: te3 }; slow(tc3 - 0.3, tc3 + 0.35, 0.4); S.texts.push({ t: te3 + 0.05, s: ry3 > 0 ? ry3 + ' YD RETURN' : 'INTERCEPTION', big: true, res: true }); S.down.up = iv3 === 'dive' ? te3 + 0.6 : te3 + 0.35; var tj1 = jogUp(pick3, S.down.up + 0.05, 2.8); celebrate(pick3, tj1, null); }
      else { S.down = { a: pick3, t: te3 }; wrap(pick3, te3, ry3 >= 15); slow(tc3 - 0.2, tc3 + 0.2, 0.55); S.texts.push({ t: te3 + 0.05, s: ry3 > 0 ? ry3 + ' YD RETURN' : 'NO RETURN', big: true, res: true }); S.down.up = S.down.t + (S.down.dur || .3) + .4; P(pick3, S.down.up, S.down.up + 0.35, 'riseb'); var tj2 = jogUp(pick3, S.down.up + 0.35, 2.8); celebrate(pick3, tj2, null); }   // the defense celebrates a pick: he pops up and his teammates mob him
      if (!ourIsDef) S.texts.forEach(function (x) { x.nmA = pick3; });   // the call-outs name the man who made the play
      S.end = td3 ? te3 + 1.5 : S.down.up + 2.1; S.key = pick3; S.keyEnd = te3;
    } else if (K.k === 'ret') {
      // a punt, kickoff or fumble run back: the returner (ours) catches it deep and the coverage is too late
      if (ourIsDef) { var sw = S.off; S.off = S.def; S.def = sw; sw = S.offT; S.offT = S.defT; S.defT = sw; S.swap = true; }   // a defender who scores: our team is the one returning
      var ry = K.y, sx = K.td ? clamp(110 - ry, 6, 90) : clamp(100 - ry - 12, 8, 60), tcr = K.loose ? 0.5 : 0.9, ter = Math.min(5.0, tcr + 0.3 + ry * 0.05), endR = K.td ? 112.5 : sx + ry;
      var rz = [[0, sx, 26.5], [tcr, sx, 26.5], [tcr + (ter - tcr) * .35, sx + (endR - sx) * .35, 26.5 + 5 * pickb([-1, 1])], [tcr + (ter - tcr) * .7, sx + (endR - sx) * .7, 24 + RB() * 5], [ter, endR, K.td ? 22 + RB() * 8 : 25]];
      var ret = A(true, rz, true, 'wr'); ret.role = 'main';
      [[7, 9], [13, 14], [19, 18], [34, 18], [38, 12], [45, 8]].forEach(function (b2, bi) { var bx = sx + b2[1], by2 = b2[0]; A(true, [[0, bx, by2], [tcr, bx - 1, by2], [ter, Math.min(109, bx + (endR - sx) * 0.75), by2 + (26.5 - by2) * 0.2]], false, 'ol'); });   // the rest of the return team, blocking
      for (var wi = 0; wi < 4; wi++) { var wy = 21 + wi * 3.4, wx = sx + 8 + wi * 1.4; A(true, [[0, wx, wy], [tcr, wx - 1, wy], [ter, Math.min(109, wx + (endR - sx) * .8), wy + (wi - 1.5) * 1.6]]); }   // the wedge
      [6, 11, 15, 19, 24, 29, 35, 39, 43, 47].forEach(function (cyy, ci) { C(false, sx + 26 + (ci % 3) * 2 + ci, cyy, 0.35 + ci * .03, 11, 'db'); });   // the coverage team, a step behind
      var kk = A(false, [[0, sx + 40, 26.5], [0.3, sx + 38.5, 26.5], [ter, sx + 20, 26.5]]);
      S.ball = { hold: [[tcr, 99, ret]], fly: [[0, tcr, K.loose ? 3 : 10, null, null, K.loose ? HELD : 1, HELD]], from: K.loose ? [sx + 3, 22] : [sx + 39, 26.5], to: [sx, 26.5] };
      S.los = null; S.kicker = kk; P(ret, tcr - 0.18, tcr + 0.12, 'catch');
      if (ry >= 8) S.evade = { a: ret, t0: tcr + 0.3, t1: ter - 0.3 };
      S.texts.push({ t: tcr, s: K.loose ? 'FUMBLE!' : K.punt ? 'PUNT!' : 'KICKOFF!', big: true, until: tcr + 0.7 });
      if (K.td) { tdText(ter + 0.05, K.loose ? 'FUMBLE SIX!' : K.punt ? 'PUNT RETURN TD!' : 'KICK RETURN TD!'); celebrate(ret, ter, S.ball); }
      else { S.down = { a: ret, t: ter }; wrap(ret, ter, ry >= 25); S.texts.push({ t: ter + 0.05, s: ry + ' YD RETURN', big: true }); if (K.loose) { S.down.up = S.down.t + (S.down.dur || .3) + .4; P(ret, S.down.up, S.down.up + 0.35, 'riseb'); celebrate(ret, S.down.up + 0.35, null); } }   // a takeaway: the defense celebrates it
      S.end = K.td ? ter + 1.5 : K.loose ? S.down.up + 1.5 : ter + 0.9; S.name = K.loose ? 'FUMBLE RECOVERY' : K.punt ? 'PUNT RETURN' : 'KICKOFF RETURN'; S.key = ret; S.keyEnd = ter;
    } else {   // sack or fumble: the rusher (ours, unless our ball carrier lost it) gets home
      // a takeaway with the real snap behind it (the defense's own game): where it was, pass or run, the catch, the sack, how far it came back
      var fRL = K.k === 'fum' && !K.off && RL && RL.t === 'fum' ? RL : null, KO = K.off || !!(fRL && !fRL.sk), lossN = fRL && fRL.sk ? clamp(-(fRL.yg || -6), 2, 14) : K.loss, gainN = fRL ? fRL.yg || 0 : 0;
      var fRY = fRL ? fRL.ry : K.ry, fRet = K.k === 'fum' && fRY != null && (K.td || fRY >= 3), fTD = fRet && !!K.td;
      var los4 = K.safe ? 9 : fRL ? clamp(110 - fRL.ydl, 12, 104) : fRet ? clamp(10 + fRY - 4, 14, 100) : 50, hit = KO && lossN ? 1.2 + Math.min(lossN, 22) * 0.045 : fRL && fRL.p && !fRL.sk ? 1.05 + clamp(gainN, 0, 20) * .03 : 1.05, rsd = pick([-1, 1]), sv = K.k === 'sack' && !K.safe ? pick(['edge', 'blitz', 'roll', 'stunt']) : fRL && fRL.sk ? (fRL.bl ? 'blitz' : 'edge') : 'edge';
      var cat4 = K.off && /catch/i.test(lab) || !!(fRL && fRL.p && !fRL.sk), cs4 = pick([-1, 1]), dpt4 = fRL ? clamp(gainN, 1, 18) : 5, run4 = fRL ? clamp(gainN, -3, 14) : 4;   // our man lost it after a catch (a quick slant), or on a handoff
      var lossQ = KO && lossN && !cat4 || !!(fRL && fRL.sk), carrier = lossQ ? A(true, [[0, los4 - 5, 26.5], [0.45, los4 - 6.8, 26.5], [hit * 0.6, los4 - 5 - lossN * 0.5, 26.5 + (R() < .5 ? -3 : 3)], [hit, los4 - Math.min(lossN, 24), 26.5 + (R() < .5 ? -1.5 : 1.5)]], !fRL, 'qb') : KO ? A(true, cat4 ? [[0, los4 - 1, 26.5 - 9 * cs4], [0.3, los4 + 1, 26.5 - 8 * cs4], [0.7, los4 + Math.min(3.5, dpt4 * .7), 26.5 - 3.5 * cs4], [hit, los4 + dpt4, 25.5]] : [[0, los4 - 6, 26.5], [0.3, los4 - 4, 26.4], [hit, los4 + run4, 24]], !fRL, cat4 ? 'wr' : 'rb') : A(true, sv === 'roll' ? [[0, los4 - 2, 26.5], [0.5, los4 - 7, 26.5], [hit, los4 - 8.5, 26.5 - 6.5 * rsd]] : [[0, los4 - 2, 26.5], [0.5, los4 - 7, 26.5], [hit, los4 - 7.5, 26]], false, 'qb');
      var qf4 = KO && !lossQ ? A(true, cat4 ? [[0, los4 - 5, 26.5], [0.4, los4 - 6.5, 26.5]] : [[0, los4 - 2, 26.5], [0.3, los4 - 3.6, 27.4]], false, 'qb') : null;   // the quarterback who gave it to him
      if (K.off) carrier.role = 'main'; else if (fRL && fRL.fm && !fRL.sk) carrier.role = 'mate';   // the man who really put it on the ground
      var hc = at(carrier.p, hit);
      var runF = KO && !cat4 && !lossQ, bk4 = bookPick(runF ? { run: 1, tp: mp || null, gun: 'U', gk: RL && RL.gap || null, dir: RL && RL.loc || 'R' } : { gun: fRL && fRL.ql ? fRL.ql : sv === 'roll' ? 'U' : 'G', air: cat4 ? dpt4 : 12, pa: sv === 'roll' || !!(fRL && fRL.pa) });   // the call that was on, sack or fumble or not
      if (bk4) S.formation = bookLab(bk4);
      line(los4, 0.8, !!K.off || runF, null, false, { concept: bk4 && !runF ? bk4.p.concept : null });
      var rush = KO && !(fRL && lossQ) ? takeDef('lb', 21, function (x, y0) { return [[0, x, y0], [hit, hc.x + 0.6, hc.y - 0.6]]; }) : sv === 'blitz' ? takeDef('lb', 26.5 + 5 * rsd, function (x, y0) { return [[0, x, y0], [0.45, x, y0], [hit - 0.25, los4 + 0.5, 26.3 + 1.5 * rsd], [hit, hc.x + 0.6, hc.y + 0.5 * rsd]]; }, true) : sv === 'stunt' ? takeDef('dl', 26.5 + 2 * rsd, function (x, y0) { return [[0, x, y0], [0.3, los4 + 0.8, 26.5 - 2.5 * rsd], [0.7, los4 - 2, 26.5 - 1 * rsd], [hit, hc.x + 0.6, hc.y + 0.8 * rsd]]; }) : takeDef('dl', 26.5 + 4 * rsd, function (x, y0) { return [[0, x, y0], [0.4, los4 - 1, 26 + 4.5 * rsd], [hit, hc.x + 0.6, hc.y + 0.8 * rsd]]; });
      if (K.k === 'sack' && !K.off) S.pvPlan = { a: 0.35, b: hit, n: 3, tgt: null };
      else if (KO && lossQ) S.pvPlan = { a: 0.35, b: hit, n: 3, tgt: null };   // a sacked-and-stripped passer has his pocket ring and his eyes too: its absence would give the play away
      else if (KO && cat4) S.pvPlan = { a: 0.3, b: 0.42, n: 2, tgt: carrier };   // a quick throw that is fumbled after the catch
      if (sv === 'stunt' || sv !== 'edge' && R() < .5 || K.k === 'sack' && R() < .3) {   // a second man comes free and joins the pile
        var r2 = takeDef('dl', 26.5 - 4 * rsd, function (x, y0) { return [[0, x, y0], [0.35, los4 + 0.6, 26.5 + (sv === 'stunt' ? 2.5 : 0) * rsd], [hit + 0.1, hc.x + 0.3, hc.y - 0.7 * rsd], [hit + 0.45, hc.x - 0.4, hc.y - 0.5 * rsd]]; });
        if (r2 && K.k === 'sack') { r2.p.push([hit + 0.5, hc.x - 0.3, hc.y - 0.6 * rsd]); P(r2, hit + 0.25, hit + 0.5, 'dive'); P(r2, hit + 0.5, 99, 'pile2'); }   // a second man piles on once the two are going down
        else if (r2) { P(r2, hit - 0.2, hit + 0.12, 'dive'); P(r2, hit + 0.12, 99, 'pile'); }
      }
      rush.hl = ourIsDef && K.k === 'sack';
      if (K.k === 'sack') {   // four beats: the HIT (a freeze, a burst and a shake), the WRAP (the two locked together), the FALL (both tip over slowly as one) and the GROUND (he lies flat with the rusher across him)
        var shy = hc.y + 0.25 * rsd; slow(hit, hit + 0.5, 0.6);
        imp('sack', hit, hc.x + 0.35, hc.y, [rush, carrier]);
        rush.p = rush.p.filter(function (z) { return z[0] < hit - 0.01; }).concat([[hit, hc.x + 0.7, shy], [hit + 0.1, hc.x + 0.6, shy], [hit + 0.5, hc.x - 0.2, shy + 0.05]]);
        carrier.p = carrier.p.filter(function (z) { return z[0] < hit - 0.01; }).concat([[hit, hc.x, hc.y], [hit + 0.1, hc.x - 0.05, hc.y], [hit + 0.5, hc.x - 0.9, hc.y]]);
        P(rush, hit - 0.25, hit + 0.1, 'lunge', -1); P(rush, hit + 0.1, hit + 0.5, 'fallf', -1); P(rush, hit + 0.5, K.safe ? 99 : hit + 0.95, 'laidf', -1);
        P(carrier, hit - 0.1, hit + 0.1, 'hit'); P(carrier, hit + 0.1, hit + 0.5, 'fall'); if (K.k !== 'sack' || K.safe) P(carrier, hit + 0.5, 99, 'laid');
      } else { S.down = { a: carrier, t: hit }; slow(hit - 0.25, hit + 0.3, 0.5);
      P(rush, hit - 0.3, hit + 0.08, 'dive'); P(rush, hit + 0.08, 99, 'pile'); rush.p.push([hit + 0.45, hc.x - 0.1, hc.y + 0.5]); carrier.p.push([hit + 0.45, hc.x - 0.8, hc.y]); }
      if (K.k === 'sack') {
        S.ball = { hold: [[0, 99, carrier]], fly: [] };
        if (K.safe) { S.tdT = hit; S.texts.push({ t: hit, s: 'SAFETY!', big: true, flash: true }); S.end = hit + 2.0; }
        else { S.texts.push({ t: hit, s: 'SACK!', big: true, flash: true }); var rp0 = at(rush.p, hit + 0.95), rsd2 = rp0.y >= hc.y ? 1 : -1; P(rush, hit + 0.95, hit + 1.4, 'rise', -1); rush.p.push([hit + 0.95, rp0.x, rp0.y], [hit + 1.4, rp0.x, rp0.y], [hit + 1.9, rp0.x - 0.6, rp0.y + rsd2 * 2.8], [hit + 2.6, at(carrier.p, hit + 0.55).x - 3.6, rp0.y + rsd2 * 3.0]); P(rush, hit + 1.4, hit + 2.6, 'run', -1); rush.celN = -1; celebrate(rush, hit + 2.6, null); S.end = hit + 3.4;   // he rolls off the quarterback and struts a few yards away, off to the side his team is coming from, to celebrate: nobody crosses the man on the ground
           var qp0 = at(carrier.p, hit + 0.55), qp = { x: qp0.x, y: qp0.y }, ols = S.actors.filter(function (z) { return z.o && z.pos === 'ol' && z.p.length; }).sort(function (u, v) { var pu = at(u.p, hit + 0.9), pv = at(v.p, hit + 0.9); return Math.hypot(pu.x - qp.x, pu.y - qp.y) - Math.hypot(pv.x - qp.x, pv.y - qp.y); });
           var tU = hit + 2.1, qcx = qp.x - 1.1;   // tU: the moment he is pulled up; qcx: the middle of him, lying on his back (his feet on his spot, his head back toward his own goal)
           S.ball.hold = [[0, hit + 0.6, carrier]]; var bF = [qp.x - 0.7, qp.y], bT = [qp.x - 1.9, qp.y + (qp.y > 26 ? -0.7 : 0.7)]; S.ball.fly.push([hit + 0.6, hit + 0.95, 0.5, bF, bT, 3.0, 0]); S.ball.rest = bT;   // the ball jars loose as he lands and lies on the turf beside him (the play is dead: nobody goes for it)
           var spot = at(rush.p, hit + 2.6), tD = hit + 0.55;
           S.sackClr = function () { var q2 = at(carrier.p, tD), qcx = q2.x - 1.1, qp = { x: q2.x, y: q2.y }, spot = at(rush.p, hit + 2.6); S.actors.forEach(function (d, di) {   // (where he lies now: later passes can slide the whole play across the field)
               // the defense clears out (run once the pursuers have their paths, so nobody chasing the ball ends up standing over him): anyone near the quarterback goes to the sacker (round him, never across the man on the ground) to cheer him on; the rest stay where their assignment took them
             if (d.o || d === rush || !d.p.length) return; var c0 = at(d.p, tD); var nr = Math.hypot(c0.x - qcx, c0.y - qp.y) < 9; for (var ck = tD; ck <= S.end + 0.01 && !nr; ck += 0.25) { var cz = at(d.p, ck); if (Math.hypot(cz.x - qcx, cz.y - qp.y) < 7) nr = true; } if (!nr) return; d.chase = null;
             var an = di * 2.39, tx = clamp(spot.x + Math.cos(an) * 1.9, 1, 118), ty = clamp(spot.y + Math.sin(an) * 1.5, 1, 52.3);
             var path = d.p.filter(function (z) { return z[0] < tD; }).concat([[tD, c0.x, c0.y]]), side = c0.y >= qp.y ? 1 : -1, tt0 = tD + 0.15;
             var lie = S.poses.filter(function (e) { return e.a === d && e.t0 <= tD && e.t1 > tD && /^(laid|laidf|fall|fallf|pile|pile2|dive|down)$/.test(e.p); })[0];
             S.poses = S.poses.filter(function (e) { return !(e.a === d && e.t1 > tD); });
             if (lie) { P(d, tD, tD + 0.45, 'rise', lie.d || 0); tt0 = tD + 0.5; path.push([tt0, c0.x, c0.y]); }
             var wy = clamp(qp.y + side * 5.6, 1, 52.3), tx0 = c0.x, ty0 = c0.y;
             if (Math.abs(c0.y - qp.y) < 5.6 && (c0.x - qcx) * (tx - qcx) < 16) { var tw = tt0 + Math.max(0.3, Math.abs(wy - c0.y) / 6); path.push([tw, c0.x, wy]); tt0 = tw; ty0 = wy; }   // (out wide of him first)
             var ta = tt0 + Math.max(0.35, Math.hypot(tx - tx0, ty - ty0) / 6.2); path.push([ta, tx, ty]); d.p = path; d.blk = null;
             P(d, tt0 - (lie ? 0 : 0.15), ta, 'run', tx >= tx0 ? 1 : -1); P(d, ta, 99, ['cheer', 'point', 'clap', 'chest', 'wings', 'cheer'][di % 6], spot.x >= tx ? 1 : -1);
           }); };
           ols.slice(0, 2).forEach(function (ol, oi) {   // two of his linemen come to pick him up, one either side of him: they crouch, reach down a hand each, and haul him up together
             var sd0 = oi ? -1 : 1, hx = qcx + (oi ? -0.2 : 0.4), hy = qp.y + sd0 * 1.05, t1 = hit + 0.55 + oi * 0.15, c1 = at(ol.p, t1), arr = t1 + Math.max(0.4, Math.hypot(hx - c1.x, hy - c1.y) / 5.2); if (arr > hit + 3.2) return;
             tU = Math.max(tU, arr + 0.45);
             ol.p = ol.p.filter(function (z) { return z[0] < t1; }).concat([[t1, c1.x, c1.y], [arr, hx, hy]]); ol.blk = null; S.poses = S.poses.filter(function (e) { return !(e.a === ol && e.t1 > t1); });
             ol._help = [arr, oi]; });
           ols.slice(0, 2).forEach(function (ol) { if (!ol._help) return; var arr = ol._help[0], oi = ol._help[1], fx = oi ? 1 : -1; delete ol._help; var c1 = at(ol.p, arr - 0.3);
             P(ol, arr - 0.6, arr, 'run', fx); P(ol, arr, tU, 'help', fx); P(ol, tU, tU + 0.6, 'pull', fx); P(ol, tU + 0.6, 99, oi ? 'clap' : 'pat', fx); });
           P(carrier, hit + 0.5, tU - 0.7, 'laid', 1); P(carrier, tU - 0.7, tU, 'laidh', 1); P(carrier, tU, tU + 0.6, 'riseh', 1); P(carrier, tU + 0.6, 99, 'stand', 1);   // flat on his back, then both arms up for their hands, and hauled to his feet
           S.end = Math.max(S.end, tU + 1.2);   // he rolls off the quarterback, turning his back on him, and gets up
           S.name = { edge: 'PASS - EDGE RUSH', blitz: 'PASS - BLITZ', roll: 'PASS - ROLLOUT', stunt: 'PASS - STUNT' }[sv]; (S.shake = S.shake || []).push({ t: hit, a: 1.4 }); }
      } else {   // a fumble: stripped from behind, punched out from the side, or dropped in a botched handoff; the ball bounces loose and everybody dives
        var fv = pick(['strip', 'punch', 'gang']), sd = hc.y > 26.5 ? -1 : 1;
        var l1 = [hc.x + 3.2, hc.y + 2.4 * sd], l2 = [l1[0] + 2.4, l1[1] + 1.6 * sd], l3 = [l2[0] + 1.3, l2[1] + 0.7 * sd];
        imp('fum', hit, hc.x + 0.3, hc.y, [carrier, rush]);   // the ball is out
        if (fv === 'punch') P(rush, hit - 0.34, hit - 0.04, 'throw');   // the swipe at the ball
        if (fv === 'gang') {   // two tacklers: one high, one low, and the ball squirts out sideways
          l1 = [hc.x + 0.6, hc.y + 3.4 * sd]; l2 = [l1[0] + 0.9, l1[1] + 1.8 * sd]; l3 = [l2[0] + .6, l2[1] + .8 * sd];
          var hi = takeDef('db', hc.y - 3 * sd, function (x, y0) { return [[0, x, y0], [hit - 0.5, hc.x + 4, hc.y - 3 * sd], [hit - 0.05, hc.x + 0.7, hc.y - 0.6 * sd], [hit + 0.5, hc.x + 0.2, hc.y - 0.2 * sd]]; });
          if (hi) { P(hi, hit - 0.3, hit + 0.05, 'dive'); P(hi, hit + 0.05, 99, 'pile'); }
        }
        var tb = hit + 0.5, tc2 = tb + 0.45, td2 = tc2 + 0.32, tr = td2 + 0.5;   // pops up, bounces twice, then the dive for it
        var fEZ = fRet && fRY <= 1;   // it squirts back into the end zone and he falls on it there
        if (fRet) {   // the real return: it comes loose where the play says, and the man who picks it up has fRY yards to go
          var lx = fEZ ? 6.5 : clamp(10 + fRY, hc.x - 7, hc.x + 8), ly = clamp(hc.y + (fEZ ? 2.5 : 3.6) * sd, 4, 49.3), lz = function (f, o) { return [hc.x + (lx - hc.x) * f, clamp(hc.y + (ly - hc.y) * f + o * sd, 2, 51.3)]; };
          l1 = lz(.5, 1.2); l2 = lz(.82, .5); l3 = [lx, ly];
          if (!fEZ) { tc2 = tb + 0.4; td2 = tc2 + 0.25; tr = td2 + 0.22; }   // he picks it up on the hop, on the run
        }
        var rtE = 0, rtX = 0;
        var rec = fRet && !fEZ ? takeDef(fRL && fRL.sk ? 'dl' : 'lb', l3[1], function (x, y0) {   // the scoop: he comes to the ball under control, gets it on the hop and turns upfield the other way
            var rp = [[0, x, y0], [hit - 0.1, (x + hc.x) / 2 + 2, (y0 + l3[1]) / 2], [tr - 0.3, l3[0] + 1.6, l3[1] + 0.5 * sd], [tr, l3[0], l3[1]]], gx = fTD ? 4.2 : clamp(l3[0] - fRY, 11, 108), dist = l3[0] - gx, wv = l3[1] < 26.5 ? 1 : -1;
            rtX = gx; rtE = tr + 0.3 + dist / Math.max(12, dist / Math.max(1.2, 8.6 - tr - 0.3));   // at full speed once he is going (scene time: a long one runs faster so it all fits)
            rp.push([tr + 0.3, l3[0] - 1.6, l3[1] - 0.6 * sd], [tr + 0.3 + (rtE - tr - 0.3) * .4, l3[0] - dist * .42, clamp(l3[1] + wv * 4.5, 3, 50.3)], [tr + 0.3 + (rtE - tr - 0.3) * .75, l3[0] - dist * .76, clamp(l3[1] + wv * 7, 3, 50.3)], [rtE, gx, clamp(l3[1] + wv * 6, 3, 50.3)]);
            return rp; })
          : takeDef('lb', l3[1], function (x, y0) { return [[0, x, y0], [hit - 0.2, hc.x + 3, hc.y + 4.5 * sd], [tr - 0.35, l3[0] - 1.2, l3[1] - 0.4 * sd], [tr + 0.1, l3[0] + 0.1, l3[1]], [tr + 0.9, l3[0] + 0.2, l3[1] + 0.2]]; });
        var rec2 = takeOff('te', l3[1] > 26.5 ? 31 : 22, function (x, y0) { return [[0, x, y0], [hit + 0.1, hc.x + 2, hc.y - 3 * sd], [tr - 0.3, l3[0] - 1.8, l3[1] + 1.3 * sd], [tr + 0.2, l3[0] - 0.6, l3[1] + 0.9 * sd], [tr + 0.9, l3[0] - 0.5, l3[1] + 1 * sd]]; });
        if (!rec) rec = A(false, [[0, los4 + 9, 31], [tr - 0.35, l3[0] - 1.2, l3[1]], [tr + 0.9, l3[0] + 0.2, l3[1] + 0.2]], ourIsDef);
        rec.hl = ourIsDef;
        S.ball = { hold: [[0, hit, carrier], [tr, 99, rec]], fly: [[hit, tb, 4.2, [hc.x, hc.y], l1.slice(), HELD, 0, 0, 'fum'], [tb, tc2, 1.5, l1.slice(), l2.slice(), 0, 0, 0, 'fum'], [tc2, td2, 0.5, l2.slice(), l3.slice(), 0, 0, 0, 'fum'], [td2, tr, 0.1, l3.slice(), null, 0, HELD, 0, 'fum']], from: [hc.x, hc.y], to: l3.slice() };
        if (fRet && !fEZ) { P(rec, tr - 0.16, tr + 0.1, 'crouch', -1); S.ffA = rush; } else { P(rec, tr - 0.4, tr + 0.08, 'dive'); P(rec, tr + 0.08, 99, 'pile'); } if (rec2) { P(rec2, tr - 0.38, tr + 0.1, 'dive'); P(rec2, tr + 0.1, 99, 'pile'); }
        S.fx.push({ t: tr, x: l3[0], y: l3[1] }); S.shake = (S.shake || []).concat([{ t: hit, a: 2 }, { t: tr, a: 1.4 }]);
        S.texts.push({ t: hit, s: 'FUMBLE!', big: true, flash: true });
        if (fRet && !fEZ) {   // the scoop and the return: the offense turn and chase, the defense turn and block
          S.texts.push({ t: tr + 0.1, s: fTD ? 'SCOOP AND SCORE!' : 'SCOOPED UP!', until: tr + 1.1 }); S.fum = { t: hit, rec: tr, v: fv, ret: true };
          turnover(rec, tr); if (rtE - tr > 1.3) S.evade = { a: rec, t0: tr + 0.5, t1: rtE - 0.3 };
          if (fTD) { tdText(rtE + 0.05, 'FUMBLE SIX!'); celebrate(rec, rtE, S.ball); S.end = rtE + 1.5; }
          else { if (S.down && S.down.a === carrier) { P(carrier, hit, hit + 0.4, 'fall'); P(carrier, hit + 0.4, 99, 'laid'); } S.down = { a: rec, t: rtE }; wrap(rec, rtE, fRY >= 15); S.texts.push({ t: rtE + 0.05, s: fRY + ' YD RETURN', big: true, res: true }); S.down.up = S.down.t + (S.down.dur || .3) + .4; P(rec, S.down.up, S.down.up + 0.35, 'riseb'); celebrate(rec, S.down.up + 0.35, null); S.end = S.down.up + 1.5; S.noConf = true; }
          S.key = rec; S.keyEnd = rtE;
        } else {
          // nobody picks it up clean: it becomes a scrum. The nearest men from both sides (whoever is closest when it squirts loose, the man who lost it too)
          // dive in one after another and stack up on the ball, the later ones landing on top, and the pile sits there while the officials dig it out
          var pileN = 0; (function () {
            var cand = S.actors.filter(function (a) { return a !== rec && a !== rec2 && a.p && a.p.length > 1 && !(S.down && S.down.a === a && a !== carrier); })
              .map(function (a) { var q = at(a.p, tr - 0.35); return { a: a, q: q, d: Math.hypot(q.x - l3[0], (q.y - l3[1]) * 1.2) }; })
              .filter(function (z) { return z.d < 15; }).sort(function (m, n) { return m.d - n.d; }).slice(0, 3 + Math.floor(RB() * 3));
            cand.forEach(function (z, i) {
              var a = z.a, tA = tr + 0.05 + i * 0.13 + Math.min(.35, z.d * .025), ang = i * 2.15 + RB() * .6, rr = .45 + .25 * (i % 3), px = l3[0] + Math.cos(ang) * rr * 1.2, py = l3[1] + Math.sin(ang) * rr, q0 = at(a.p, tA - 0.55);
              a.chase = null; a.blk = null; a.taken = true;
              a.p = a.p.filter(function (w) { return w[0] < tA - 0.55; }).concat([[tA - 0.55, q0.x, q0.y], [tA, px, py], [99, px, py]]);
              S.poses = S.poses.filter(function (e) { return !(e.a === a && e.t1 > tA - 0.55); });
              var fd = px >= q0.x ? 1 : -1; P(a, tA - 0.3, tA, 'dive', fd); P(a, tA, 99, i >= 2 ? 'pile2' : 'pile', fd);
              (S.shake = S.shake || []).push({ t: tA, a: .45 }); pileN++;
            });
          })();
          var tRec = tr + (pileN >= 3 ? 1.0 : 0.2);
          if (pileN >= 3) { S.texts.push({ t: tr + 0.45, s: 'PILE UP!', until: tr + 0.95 }); S.pileUp = { x: l3[0], y: l3[1], t: tr, n: pileN + 2 }; }
          S.texts.push({ t: tRec, s: fEZ ? 'IN THE END ZONE!' : 'RECOVERED!', big: true });
          S.end = tRec + 1.4; S.tdT = tr; if (!K.td) S.noConf = true; S.fum = { t: hit, rec: tr, v: fv }; if (fEZ && K.td) { tdText(tr + 0.25, 'FUMBLE SIX!'); S.key = rec; S.keyEnd = tr; }
        }
        slow(hit - 0.1, hit + 0.4, 0.45);   // a recovery gets its flash, not a score's confetti
        if (qf4 && cat4) { S.ball.hold.splice(0, 1, [0, 0.45, qf4], [0.68, hit, carrier]); S.ball.fly.unshift([0.45, 0.68, peakFor(5), null, null, RELEASE, null]); P(qf4, 0.3, 0.75, 'throw'); P(carrier, 0.5, 0.8, 'catch'); }   // the throw and the catch first
        else if (qf4) { S.ball.hold.splice(0, 1, [0, 0.24, qf4], [0.36, hit, carrier]); S.ball.fly.unshift([0.24, 0.36, 0.2, null, null, HELD - 0.4, null]); P(qf4, 0.05, 0.4, 'hand'); P(carrier, 0.14, 0.42, 'mesh'); }   // the handoff first
        S.name = lossQ ? 'SACK - STRIPPED!' : fv === 'gang' ? 'GANG TACKLE - RIPPED OUT' : fv === 'punch' ? 'PUNCHED OUT' : 'STRIPPED!';
      }
    }
    if (!S.key) { S.key = carrier; S.keyEnd = hit; S.name = S.name !== 'PLAY' ? S.name : K.safe ? 'PASS - BLITZ' : K.k === 'sack' ? 'PASS - BLITZ' : 'RUN - FUMBLE'; }
    // eleven a side: a formation that brought an extra back or receiver loses its last spare man (never one with a part in the play)
    [true, false].forEach(function (side) {
      var mine = S.actors.filter(function (a) { return a.o === side; }), busy = function (a) { return a.role || a.taken || a === S.key || S.ball.hold.some(function (h) { return h[2] === a; }) || S.down && S.down.a === a; };
      for (var i = mine.length - 1; i >= 0 && mine.length > 11; i--) { var a = mine[i]; if (busy(a) || /^(qb|ol|k)$/.test(a.pos || '')) continue; S.actors.splice(S.actors.indexOf(a), 1); mine.splice(i, 1); }
    });
    // the spot of the snap: NFL hashes are 70 ft 9 in from each sideline (23.6 yd), 18 ft 6 in apart. The real one where FTN charted it (left, middle, right, as the offense
    // faces), otherwise a hash at random, now and then the middle. The whole play slides over; a kick keeps aiming at the posts
    var HSY = { L: 23.58 - 26.65, M: 0, R: 29.75 - 26.65 }, hk = RL && HSY[RL.hash] != null ? RL.hash : R() < .14 ? 'M' : R() < .5 ? 'L' : 'R';
    S.hash = hk; S.hy = 0;
    if (K.k !== 'ret' && HSY[hk]) {
      var hy = HSY[hk], kick = K.k === 'fg'; S.hy = hy;
      S.actors.forEach(function (a) { a.p.forEach(function (q) { q[2] += hy; }); if (a.chase) a.chase.y += hy; });
      var B2 = S.ball; (B2.fly || []).forEach(function (f, fi) { if (f[3]) f[3][1] += hy; if (f[4] && !kick) f[4][1] += hy; });
      if (B2.from) B2.from[1] += hy; if (B2.to && !S.posts) B2.to[1] += hy; if (B2.rest && !kick) B2.rest[1] += hy; S.fx.forEach(function (e) { e.y += hy; });
    }
    // the defense is made of real players: the men FTN/nflverse put on the field when the play says (dd), otherwise the defense's best at each spot
    // (EA's ratings), with the real tackler, interceptor and recoverer where the play names them. Each brings his own number, build and speed:
    // a 4.3 corner closes on a ball carrier, a slow linebacker runs out of angle.
    (function () {
      var defTm = S.swap ? S.offT : S.defT, T = DEFP && DEFP.t && DEFP.t[defTm]; if (!T && !(RL && RL.dd && !S.swap)) return;   // a defense that scores is the side with the ball: its own men return it
      var nk = function (n) { return String(n || '').toLowerCase().replace(/[^a-z.]/g, '').replace(/(jr|sr|ii|iii|iv)$/, ''); }, rec = function (r) { return { name: r[12] || r[0], short: r[0], g: r[1], no: r[2], ovr: r[3], spd: r[4], acc: r[5], agi: r[6], pur: r[7], tak: r[8], hit: r[9], ht: r[10], wt: r[11], bsh: r[13], pmv: r[14], fmv: r[15], prc: r[16], mcv: r[17], zcv: r[18], str: r[19], jmp: r[20], prs: r[21] }; };
      var pool = (T || []).map(rec), byN = {}; pool.forEach(function (q) { byN[nk(q.short)] = q; });
      var GR = { DE: 'dl', DT: 'dl', NT: 'dl', DL: 'dl', OLB: 'lb', ILB: 'lb', MLB: 'lb', LB: 'lb', CB: 'db', DB: 'db', S: 'sf', FS: 'sf', SS: 'sf', SAF: 'sf' };
      if (RL && RL.dd && !S.swap) pool = RL.dd.split(';').map(function (x) { var f = x.split('|'), q = byN[nk(f[0])] || {}; return { name: q.name || f[0], short: f[0], g: GR[f[1]] || q.g || 'lb', no: +f[2] || q.no, ovr: q.ovr, spd: q.spd, acc: q.acc, agi: q.agi, pur: q.pur, tak: q.tak, hit: q.hit, ht: q.ht, wt: q.wt, bsh: q.bsh, pmv: q.pmv, fmv: q.fmv, prc: q.prc, mcv: q.mcv, zcv: q.zcv, str: q.str, jmp: q.jmp, prs: q.prs }; });
      var used = {}, take = function (g) { var q = pool.filter(function (z) { return !used[z.short] && z.g === g; })[0] || pool.filter(function (z) { return !used[z.short] && (g === 'sf' ? z.g === 'db' : g === 'db' ? z.g === 'sf' : g === 'lb' ? z.g === 'dl' : z.g === 'lb'); })[0]; if (q) used[q.short] = 1; return q; };
      var named = function (nm) { var q = nm && (pool.filter(function (z) { return nk(z.short) === nk(nm); })[0] || byN[nk(nm)]); if (q) used[q.short] = 1; return q; };
      if (S.swap) {   // the returner is the man the play names (recovered by / intercepted by), else the best ball-hawk; the escort by build, big men up front
        var rn = RL && (RL.ip && RL.ip[1] || (/(?:recovered|intercepted) by [A-Z]{2,3}-(?:\d+-)?([A-Z][A-Za-z.'\-]+)/.exec(RL.desc || '') || [])[1]);
        S.actors.filter(function (a) { return a.o; }).sort(function (a, b) { return (b.role === 'main') - (a.role === 'main'); }).forEach(function (a) {
          var q = a.role === 'main' && named(rn); if (!q) q = take(a.role === 'main' ? 'db' : a.pos === 'ol' ? 'dl' : a.pos === 'te' ? 'lb' : { wr: 'db', rb: 'lb', qb: 'sf' }[a.pos] || 'lb'); if (q) a.who = q; });
        return;
      }
      var defs = S.actors.filter(function (a) { return !a.o && /^(dl|lb|db|sf)$/.test(a.pos || ''); });
      if (RL && RL.tk) defs.filter(function (a) { return a.role === 'tk'; }).forEach(function (a, i) { var q = named(RL.tk[i] && RL.tk[i][1]); if (q) a.who = q; });
      if (RL && RL.mt) RL.mt.forEach(function (nm) {   // the men PFR charted missing a tackle on this play are out there, and they are the ones who get beaten
        var q = named(nm) || { name: nm, short: nm, g: 'lb' }, ok = function (z) { return !z.who && z.role !== 'tk' && z.role !== 'main' && !z.tkl; }, a = defs.filter(function (z) { return ok(z) && z.pos === q.g; })[0] || defs.filter(ok)[0];
        if (a) { a.who = q; a.mtk = 1; } });
      if (RL && RL.ip && S.pick) defs.filter(function (a) { return a.role === 'main' || a.role === 'pick'; }).slice(0, 1).forEach(function (a) { var q = named(RL.ip[1]); if (q) a.who = q; });
      if (RL && RL.rv && S.toRet && !S.toRet.o) { var qv = named(RL.rv); if (qv) S.toRet.who = qv; }   // who really came up with it
      if (RL && RL.ff && S.ffA && S.ffA !== S.toRet) { var qf = named(RL.ff); if (qf) S.ffA.who = qf; }   // who really knocked it out
      defs.forEach(function (a) { if (!a.who) { var q = take(a.pos); if (q) a.who = q; } });
      defs.forEach(function (a) { var q = a.who; if (!q || a.beat == null || q.pmv == null) return;   // the rusher who wins beats his man with his own best move: a power man rips through or bulls him back, a finesse man swims over or spins off
        var e = S.poses.filter(function (z) { return z.a === a && /^(rip|swim)$/.test(z.p); })[0]; if (!e) return;
        e.p = q.pmv >= q.fmv + 4 ? 'rip' : q.fmv >= 88 && q.agi >= 80 ? 'spin' : 'swim';
        if (q.pmv >= q.fmv + 10) S.poses.forEach(function (z) { if (z.a === a && z.p === 'bull') z.t1 = Math.max(z.t1, e.t0); }); });
      S.poses.forEach(function (e) { if (e.hiCap != null && e.a.who && e.a.who.jmp) e.hi = Math.min(clamp(0.75 + (e.a.who.jmp - 70) / 40, .7, 1.35), e.hiCap); });   // a defender who goes up with a receiver gets as high as his own legs take him, never over the man who caught it
      var pbk = TRAT && TRAT[offT] && TRAT[offT].pblkP != null ? TRAT[offT].pblkP : .5, ols = S.actors.filter(function (z) { return z.o && z.pos === 'ol'; });
      if (!S.posts) defs.forEach(function (a) { var q = a.who; if (!q || a.pos !== 'dl' || q.pmv == null || a.beat != null) return;   // the men who don't win still rush like themselves: the power men with a bull rush, the finesse men working a swim or a rip
        var e = S.poses.filter(function (z) { return z.a === a && /^(swim|bull|rip)$/.test(z.p) && z.t0 <= 0.31; })[0]; if (!e) return;
        var pw = q.pmv >= q.fmv; e.p = pw ? 'bull' : q.fmv >= 80 && (q.agi || 0) >= 78 ? 'swim' : 'rip';
        if (!pw || q.pmv < 84) return;   // a real bull rusher walks his blocker back toward the passer
        var a0 = a.p[0], o = null, od = 2.4; ols.forEach(function (z) { var d0 = Math.abs(z.p[0][2] - a0[2]); if (d0 < od) { od = d0; o = z; } }); if (!o) return;
        var push = clamp((q.pmv - 82) / 10, .2, 1) * clamp(1.4 - pbk, .5, 1.3) * 1.3;
        [a, o].forEach(function (z) { z.p = z.p.map(function (k) { return k[0] <= 0.5 ? k : [k[0], k[1] - push * clamp((k[0] - 0.5) / 1.4, 0, 1), k[2]]; }); });
        (S.pocket = S.pocket || []).push({ a: a, t: 1.6 }); });
      defs.forEach(function (a) { var q = a.who; if (!q || !a.chase) return;
        if (q.spd) a.chase.v *= clamp(1 + (q.spd - 84) / 55, 0.84, 1.14);   // his speed
        if (q.pur) a.chase.r *= clamp(1.12 - (q.pur - 70) / 125, 0.85, 1.15);   // how quickly he reads it and takes his angle
      });
    })();
    // pursuers are simulated once into smooth paths: they run at a fixed speed after the ball, never teleporting when it jumps
    var qbS = S.actors.filter(function (q) { return q.o && q.pos === 'qb'; })[0];   // the passer: blitzers run at where he is, not where he started
    var chaseSim = function (a) {
      var c = a.chase, x = c.x, y = c.y, pa = [[0, x, y]], pv = null, hx = 0, hy2 = 0, cv = c.cov, rr = cv ? (S.react != null ? S.react : 0.9) + c.r * 0.4 + (S.thr && cv.t === 'man' && cv.tgt && cv.tgt !== S.key ? 1 : 0) : c.r;   // a man covering a receiver the ball is not going to stays with him a second longer, so the route keeps developing
      for (var tt2 = 0.05; tt2 <= S.end + 0.1; tt2 += 0.05) {
        if (cv && tt2 <= rr) {   // before the ball is thrown: drop into a zone, shadow a man, or rush the passer
          var gx, gy, sp = c.v * 0.05 * (cv.t === 'zone' ? 0.8 : 1), bite = S.pa && cv.t === 'zone' && a.pos === 'lb' && tt2 > .3 && tt2 < .95;   // play action: the linebackers bite on the run fake
          if (bite) { gx = c.x + 2.2; gy = c.y; } else if (cv.t === 'zone') { gx = cv.x; gy = cv.y; } else if (cv.t === 'blitz') { var qz0 = qbS ? at(qbS.p, tt2) : { x: S.qbx, y: 26.5 }; gx = qz0.x - 0.2; gy = qz0.y; sp = c.v * 0.05 * 1.15; } else { var tp = at(cv.tgt.p, tt2); gx = tp.x + 1.1; gy = tp.y + cv.ly; sp = c.v * 0.05 * 1.15; }
          var ddx = gx - x, ddy = gy - y, dd2 = Math.sqrt(ddx * ddx + ddy * ddy); if (dd2 > 0.3) { var m2 = Math.min(sp, dd2); x += ddx / dd2 * m2; y += ddy / dd2 * m2; }
        } else if (tt2 - rr > 0) {   // pursuit: aim where the carrier is going to be (an angle that cuts him off, not a chase of his tail), with momentum: a burst up to speed, a limited turn, a plant that costs speed on a hard cut, and a breakdown as he closes
          var b0 = ballAt(S, Math.max(0, tt2 - 0.15)), d0 = Math.hypot(b0.x - x, b0.y - y), lead = 1.5, bb;
          for (var tau = 0; tau <= 1.5; tau += 0.1) { var fq = ballAt(S, tt2 - 0.15 + tau); if (Math.hypot(fq.x - x, fq.y - y) <= c.v * tau + 0.9) { lead = tau; break; } }   // the angle: the first spot he can get to as soon as the ball does (a man in front attacks, a man behind cuts across)
          bb = ballAt(S, tt2 - 0.15 + lead);
          var bt = c.bite; if (bt && tt2 >= bt.t0 && tt2 < bt.t1) bb = { x: bb.x + 0.4, y: bb.y + bt.dir * 2.2 };   // he bites on the jab: commits his hips to that side
          var dx = bb.x - x, dy = bb.y - y, d = Math.sqrt(dx * dx + dy * dy) || 1, wx = dx / d, wy = dy / d;
          if (pv == null) { pv = 0; hx = wx; hy2 = wy; }
          var cr = hx * wx + hy2 * wy, turn = Math.acos(clamp(cr, -1, 1)), mt = 5.5 * 0.05;   // he can turn about 300 degrees a second
          if (turn > mt) { var sgn = hx * wy - hy2 * wx >= 0 ? 1 : -1, ca = Math.cos(mt * sgn), sa = Math.sin(mt * sgn), nx = hx * ca - hy2 * sa; hy2 = hx * sa + hy2 * ca; hx = nx; if (turn > 1.6) pv *= 0.82; } else { hx = wx; hy2 = wy; }
          var want = d0 < 3.5 ? c.v * (0.55 + 0.45 * d0 / 3.5) : c.v; if (bt && tt2 >= bt.t1 && tt2 < bt.t1 + 0.45) { want *= 0.62; if (tt2 < bt.t1 + 0.1) pv *= 0.8; }   // caught leaning the wrong way: he has to flip his hips and gather
          pv = Math.min(want, pv + c.v * 0.05 / 0.45);   // full speed in under half a second; he gathers himself in the last few yards
          if (d0 > 1.3) { var mv = Math.min(pv * 0.05, Math.max(0, d0 - 1.3)); x += hx * mv; y += hy2 * mv; }
        }
        pa.push([tt2, x, y]);
      }
      return pa;
    };
    // a defender squarely in front of the ball carrier who does not make the tackle cannot just shadow him while he runs through: the carrier
    // makes him miss. Either a jab and a cut back the other way (the defender bites, flips his hips, loses a step) or a bend away from him that
    // keeps going downfield, so the gap opens instead of the two running side by side.
    var chs = S.actors.filter(function (a) { return a.chase; });
    var hl = (S.ball && S.ball.hold || []).filter(function (q) { return q[2] && (q[2].o || q[2] === S.toRet) && q[2].pos !== 'qb' && Math.min(q[1], S.end) - q[0] > 0.9; }), carH = hl[hl.length - 1];
    if (carH && chs.length) (function () {
      var car = carH[2], tA = carH[0] + 0.3, tB = Math.min(carH[1], S.end) - 0.45, done = tA, tk = S.tkT != null ? S.tkT : 99;
      for (var round = 0; round < 2; round++) {
        var paths = chs.map(function (a) { return chaseSim(a); }), hit = null;
        for (var t = done; t <= tB && !hit; t += 0.05) {
          if (t > tk - 0.55) break;
          var cq = at(car.p, t), cn = at(car.p, t + 0.3), sg = cn.x >= cq.x ? 1 : -1; if (Math.abs(cn.x - cq.x) < 0.5) continue;   // he has to be heading somewhere
          for (var i = 0; i < chs.length && !hit; i++) { if (chs[i].chase.bite) continue; var dq = at(paths[i], t), ah = (dq.x - cq.x) * sg; if (ah > 0.3 && ah < 3.0 && Math.abs(dq.y - cq.y) < 1.5) hit = { t: t, d: chs[i], dq: dq, cq: cq }; }
        }
        if (!hit) break;
        var te = Math.max(carH[0] + 0.12, hit.t - 0.5), cq0 = at(car.p, te), toMid = cq0.y < 26.5 ? 1 : -1, away = hit.dq.y > cq0.y + 0.2 ? -1 : hit.dq.y < cq0.y - 0.2 ? 1 : toMid;
        var jab = R() < 0.6, s2 = jab ? toMid : away, tEnd = Math.min(Math.min(carH[1], S.end, tk) - 0.15, te + 2.3);
        var off = jab ? function (t) { var u = t - te; if (u <= 0) return 0; if (u < 0.22) return -s2 * 0.9 * (u / 0.22); if (u < 0.6) return -s2 * 0.9 + s2 * 3.5 * ((u - 0.22) / 0.38); var r = (tEnd - t) / Math.max(0.3, tEnd - te - 0.6); return s2 * 2.6 * clamp(r, 0, 1) + 0 * u; }
          : function (t) { var u = t - te; if (u <= 0) return 0; var ramp = clamp(u / 0.7, 0, 1), r = clamp((tEnd - t) / Math.max(0.3, tEnd - te - 0.7), 0, 1); return s2 * 2.3 * (ramp * ramp * (3 - 2 * ramp)) * (u > 0.7 ? r : 1); };
        if (tEnd - te < 0.9) { done = hit.t + 0.3; continue; }
        var keep = car.p.filter(function (z) { return z[0] < te || z[0] > tEnd; }), add = [];
        for (var tq = te; tq <= tEnd + 0.001; tq += 0.08) { var z = at(car.p, tq); add.push([tq, z.x, clamp(z.y + off(tq), 1.0, 52.0)]); }
        car.p = keep.filter(function (z) { return z[0] < te; }).concat(add, keep.filter(function (z) { return z[0] > tEnd; }));
        if (jab) { hit.d.chase.bite = { t0: te + 0.08, t1: te + 0.6, dir: -s2 }; P(car, te + 0.16, te + 0.5, 'juke'); P(hit.d, te + 0.5, te + 0.95, 'hips'); imp('cut', te + 0.24, cq0.x, cq0.y, [car, hit.d]); }
        else hit.d.chase.bite = { t0: 0, t1: 0, dir: 0 };
        done = te + 1.0;
      }
    })();
    chs.forEach(function (a) { var pa = chaseSim(a), pre = a.chase.pre; if (pre) { var pp0 = pre.filter(function (z) { return z[0] < a.chase.r; }); if (!pp0.length) pp0 = [pre[0]]; var last = pp0[pp0.length - 1][0]; pa = pp0.concat(pa.filter(function (z) { return z[0] >= a.chase.r && z[0] > last; })); } a.p = pa; a.cvr = a.chase.cov; a.chase = null; });
    if (S.sackClr) { S.sackClr(); S.sackClr = null; }   // (once the pursuers have their paths)
    // the return team blocks: the nearest men to the ball each pick out a pursuer who is going to get to the ball carrier and meet him first, square him up
    // and drive him away from the ball. A big man on a skill player can put him on his back; otherwise the pursuer sheds late and trails the play
    if (S.retBlk) (function (rb) {
      var car = rb.a, t0 = rb.t0, tE = Math.min(S.tdT != null && S.tdT > t0 ? S.tdT : S.end, S.end) - 0.3, used = [], c0 = at(car.p, t0), sgR = at(car.p, tE).x >= c0.x ? 1 : -1;
      var down = function (a, t) { return S.poses.some(function (e) { return e.a === a && e.t1 > 90 && e.t0 < t; }); };
      var purs = S.actors.filter(function (a) { return a.retCh; }), blks = S.actors.filter(function (a) { return a.o === car.o && a !== car && a.p.length && !down(a, t0 + 0.8); });
      blks.sort(function (u, v) { var p = at(u.p, t0), q = at(v.p, t0); return Math.hypot(p.x - c0.x, p.y - c0.y) - Math.hypot(q.x - c0.x, q.y - c0.y); });
      blks.slice(0, 8).forEach(function (b, bi) {
        var tb0 = t0 + 0.25 + bi * 0.05, bp = at(b.p, tb0), best = null;
        purs.forEach(function (d) { if (used.indexOf(d) >= 0) return;
          for (var t = tb0 + 0.3; t < tE; t += 0.1) { var dq = at(d.p, t), cq = at(car.p, t), dc = Math.hypot(dq.x - cq.x, dq.y - cq.y); if (dc < 2.4) break; if (dc < 12 && Math.hypot(dq.x - bp.x, dq.y - bp.y) <= 7.6 * (t - tb0)) { if (!best || t < best.t) best = { d: d, t: t, q: dq, cq: cq }; break; } }
        });
        if (!best) {   // nobody to block yet: he turns and runs with the ball, a convoy a few yards off the carrier's hip, until he runs out of gas
          var pts = b.p.filter(function (z) { return z[0] < tb0; }).concat([[tb0, bp.x, bp.y]]), cx = bp.x, cy = bp.y, lane = (bi % 2 ? 1 : -1) * (2.5 + bi * 0.6), vb = (b.pos === 'dl' ? 8.2 : b.pos === 'lb' ? 9.6 : 10.6) * (0.92 + RB() * 0.12);
          for (var tq = tb0 + 0.2; tq <= tE + 0.6; tq += 0.2) { var cq2 = at(car.p, tq + 0.3), gx = cq2.x - sgR * 2.2, gy = clamp(cq2.y + lane, 1.5, 51.5), ddx = gx - cx, ddy = gy - cy, dd = Math.hypot(ddx, ddy), mv = Math.min(dd, vb * 0.2 * (tq > tb0 + 2.5 ? 0.8 : 1)); if (dd > 0.01) { cx += ddx / dd * mv; cy += ddy / dd * mv; } pts.push([tq, cx, cy]); }
          b.p = pts; S.poses = S.poses.filter(function (e) { return !(e.a === b && e.t0 >= tb0); }); return;
        }
        used.push(best.d);
        var d = best.d, tm = best.t, q = best.q, ax = q.x - best.cq.x, ay = q.y - best.cq.y, al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
        var hold = 0.6 + RB() * 0.5, big = b.pos === 'dl' || b.pos === 'lb', pan = big && /^(wr|rb|qb|db)$/.test(d.pos || '') ? RB() < .55 : RB() < .2, push = 1.0 + RB() * 0.8, e1 = { x: q.x + ax * push, y: clamp(q.y + ay * push, 1, 52) }, fb = ax >= 0 ? 1 : -1;
        b.p = b.p.filter(function (z) { return z[0] < tb0; }).concat([[tb0, bp.x, bp.y], [tm, q.x - ax * 0.85, q.y - ay * 0.85], [tm + hold, e1.x - ax * 0.85, e1.y - ay * 0.85], [tm + hold + 1.4, e1.x - ax * 0.85 + 2.4 * sgR, e1.y - ay * 0.85]]);
        d.p = d.p.filter(function (z) { return z[0] < tm; }).concat([[tm, q.x, q.y], [tm + hold, e1.x, e1.y]]);
        S.poses = S.poses.filter(function (e) { return !((e.a === b || e.a === d) && e.t0 >= tb0); });
        P(b, tm - 0.12, tm + hold, 'rblock', fb); P(d, tm, tm + hold, 'rblock', -fb);
        if (pan) { var e2 = [e1.x + ax * 0.8, clamp(e1.y + ay * 0.8, 1, 52)]; d.p.push([tm + hold + 0.35, e2[0], e2[1]], [99, e2[0], e2[1]]); P(d, tm + hold, tm + hold + 0.35, 'fall', -fb); P(d, tm + hold + 0.35, 99, 'laid', -fb); (S.shake = S.shake || []).push({ t: tm + hold + 0.35, a: .5 }); S.fx.push({ t: tm + hold + 0.35, x: e2[0], y: e2[1] }); }
        else d.p.push([tm + hold + 1.8, e1.x + 5 * sgR, clamp(e1.y - ay * 1.5, 1, 52)]);   // he sheds it late and trails the play
      });
    })(S.retBlk);
    // pressure that the pursuit produced: a blitzer or a rusher who comes free never just stands next to the passer. The first man to get within two yards
    // is the pressure: he flashes red while he closes, the passer slides away from him (a step up and away) and gets it off on the run or off his back foot,
    // and the rusher arrives with the ball: a shove that knocks the passer back a step, never a tackle. Anyone else who gets home is held a body's width off.
    if (S.pvPlan && S.pvPlan.tgt && !S.toRet) (function () {
      var qb = S.actors.filter(function (a) { return a.o && a.pos === 'qb'; })[0], rel = S.pvPlan.b; if (!qb || !(rel > 0.6)) return;
      if (S.actors.some(function (a) { return a.beat; })) return;   // rushQB has already staged this one
      var best = null;
      S.actors.forEach(function (d) { if (d.o || !d.p.length) return;
        for (var t = 0.4; t <= rel + 0.02; t += 0.05) { var q = at(qb.p, t), w = at(d.p, t); if (Math.hypot(w.x - q.x, w.y - q.y) < 2.0) { if (!best || t < best.t) best = { d: d, t: t, w: w }; break; } } });
      if (!best) return;
      var d = best.d, tP = Math.max(0.45, best.t), q0 = at(qb.p, tP), sy = best.w.y >= q0.y ? 1 : -1, early = tP < rel - 0.3;
      if (early) {   // he feels it: steps up and slides away, and throws on the move
        var kq = qb.p.filter(function (z) { return z[0] < tP - 0.05; }), qr = at(qb.p, rel), dx0 = 0.7, dy0 = -sy * 1.4;
        kq.push([tP - 0.05, q0.x, q0.y], [rel, qr.x + dx0, clamp(qr.y + dy0, 2, 51)]); qb.p.filter(function (z) { return z[0] > rel; }).forEach(function (z) { kq.push([z[0], z[1] + dx0, clamp(z[2] + dy0, 2, 51)]); }); qb.p = kq;
      }
      var qs = at(qb.p, rel), ux = best.w.x - at(qb.p, best.t).x, uy = best.w.y - at(qb.p, best.t).y, ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      var orig = d.p.slice(), kd = d.p.filter(function (z) { return z[0] < tP - 0.05; }), wP = at(d.p, tP - 0.05);
      kd.push([tP - 0.05, wP.x, wP.y], [rel - 0.02, qs.x + ux * 0.95, qs.y + uy * 0.95], [rel + 0.12, qs.x + ux * 0.45, qs.y + uy * 0.45], [rel + 0.45, qs.x - 0.7, qs.y + uy * 0.2]);
      var cx = qs.x - 0.7, cy = qs.y + uy * 0.2;   // then he turns and chases the ball like everyone else, from where he is (no skating to his old line)
      for (var tq = rel + 0.65; tq <= S.end + 0.6; tq += 0.2) { var go = at(orig, tq), ddx = go.x - cx, ddy = go.y - cy, dd = Math.hypot(ddx, ddy), mv = Math.min(dd, 1.7); if (dd > 0.01) { cx += ddx / dd * mv; cy += ddy / dd * mv; } kd.push([tq, cx, cy]); }
      d.p = kd;
      var qb2 = qb.p.filter(function (z) { return z[0] <= rel + 0.06; }), lastQ = qb.p[qb.p.length - 1][0];
      qb2.push([rel + 0.08, qs.x, qs.y], [rel + 0.4, qs.x - 1.1, qs.y - uy * 0.35], [Math.max(lastQ, rel + 1.2), qs.x - 1.1, qs.y - uy * 0.35]); qb.p = qb2;
      S.poses = S.poses.filter(function (e) { return !(e.a === qb && e.t0 > rel - 0.45 && e.t0 < rel + 0.1 && e.p === 'throw') && !(e.a === d && e.t1 > tP - 0.1 && e.t0 < rel + 0.5); });
      P(qb, rel - 0.16, rel + 0.08, 'fade'); P(qb, rel + 0.08, rel + 0.6, 'stumble'); P(qb, rel + 0.6, rel + 0.9, 'stand');
      P(d, rel - 0.3, rel + 0.02, 'lunge', ux < 0 ? -1 : 1); P(d, rel + 0.02, rel + 0.4, 'bull', ux < 0 ? -1 : 1);
      if (!(S.imp || []).some(function (e) { return e.k === 'press'; })) imp('press', Math.max(0.4, tP - 0.1), q0.x, q0.y, [qb]);
      imp('shove', rel + 0.06, qs.x + 0.35, qs.y + uy * 0.3, [qb, d]); S.texts.push({ t: rel + 0.08, s: early ? 'ON THE RUN!' : 'SHOVED!', until: rel + 0.8 });
      if (!d.blz && d.pos !== 'dl') { d.blz = 1; S.blitz = (S.blitz || 0) + 1; if (S.dart && !S.dart.some(function (e) { return e.a === d; })) S.dart.push({ a: d, cv: { t: 'blitz' } }); }   // a late blitz: whoever comes is shown as the blitzer
      (S.pressG = S.pressG || []).push({ a: d, t0: Math.max(0.3, tP - 0.45), t1: rel + 0.15 }); S.hurry = { t: tP, rel: rel };
      S.actors.forEach(function (o) { if (o.o || o === d || !o.p.length) return;   // a second man who gets home is held off: a body's width away, never through him
        o.p.forEach(function (z) { if (z[0] < 0.3 || z[0] > rel + 0.4) return; var q = at(qb.p, z[0]), dx = z[1] - q.x, dy = z[2] - q.y, dl = Math.hypot(dx, dy); if (dl < 1.3) { var f = 1.3 / (dl || 1); z[1] = q.x + (dl ? dx * f : 1.3); z[2] = q.y + (dl ? dy * f : 0); } }); });
    })();
    // acceleration: a quick back is at speed in two strides (the ground is covered early, then he cruises); a plodder winds up slowly. Same start, same finish, a different curve between
    if (RTG && S.key && S.keyEnd) (function (a) {
      var he = S.ball.hold.filter(function (h) { return h[2] === a && h[0] > 0.2; })[0]; if (!he) return;
      var h0 = he[0], h1 = S.keyEnd, pw = clamp(1.18 - 0.36 * (RTG.acc - 50) / 50 - (abBurst ? .08 : 0), .78, 1.22); if (!(h1 > h0 + 0.7)) return;
      a.p.forEach(function (z) { if (z[0] > h0 + 0.01 && z[0] < h1 - 0.01) z[0] = h0 + (h1 - h0) * Math.pow((z[0] - h0) / (h1 - h0), 1 / pw); });
      a.p.sort(function (m, n) { return m[0] - n[0]; });
    })(S.key);
    // dynamic evasion: wherever the carrier really meets a pursuer he beats him, a different way each time; a long run or catch-and-run can beat two men. Start and end of the play stay put
    if (S.evade) (function (ev) {
      // (a man who went up for the catch lands before his first move: no second jump on the way down)
      var rb = ev.a, sg = rb.o ? 1 : -1, tEnd = Math.min(S.keyEnd || 99, rb.p[rb.p.length - 1][0]), tFrom = Math.max((ev.t0 || 0.5) + 0.36, S.poses.reduce(function (m, e) { return e.a === (ev.a) && /^(leap|dive|toetap|osc|one)$/.test(e.p) && e.t0 < (ev.t0 || 0.5) + 0.5 ? Math.max(m, e.t1 + 0.34) : m; }, 0)), used = [], nMax = ev.t1 - tFrom > 1.3 ? 2 : 1;
      var ct = contactOf(S, rb, RL); if (ct) nMax = Math.min(nMax, Math.max(ct.budget, ct.yac >= 8 ? 1 : 0));   // charted: he beats as many men as PFR says, no more
      if (tEnd < 0.9) return;
      var reroute = function (pts) {   // his path through pts ([t, lag in s behind where he was, lateral yards]); the last offset then bleeds away over the rest of the run, so where he is tackled never moves
        var nw = pts.map(function (q) { var o = at(rb.p, q[0] - q[1]); return [q[0], o.x, o.y + q[2]]; }), t0 = pts[0][0], t1 = pts[pts.length - 1][0], off = pts[pts.length - 1][2], tm2 = (t1 + tEnd) / 2, om = at(rb.p, tm2);
        rb.p = rb.p.filter(function (z) { return z[0] < t0 - 0.02 || z[0] > t1 + 0.3 || z[0] >= tEnd - 0.01; }).concat(nw);
        if (!rb.p.some(function (z) { return Math.abs(z[0] - tm2) < 0.15; })) rb.p.push([tm2, om.x, om.y]);
        rb.p.sort(function (m, n) { return m[0] - n[0]; }).forEach(function (z) { if (z[0] > t1 + 0.02 && z[0] < tEnd - 0.01) z[2] += off * (tEnd - z[0]) / (tEnd - t1); });
      };
      var whiff = function (d, tA, spot, tL, lie, how) {   // the beaten man leaves his chase at tA, lands at spot at tL (on his face, or knocked on his back), lies there a beat, gets up and trails the play
        var q = at(d.p, tA), fd = spot[0] < q.x - 0.2 ? -1 : spot[0] > q.x + 0.2 ? 1 : -1, tR = tL + lie, g = at(rb.p, Math.min(tEnd, tR + 1.2)), ddx = g.x - 1.5 * sg - spot[0], ddy = g.y - spot[1], dl = Math.hypot(ddx, ddy) || 1, tz = Math.max(tR + 0.8, tEnd + 0.6), run = Math.min(dl, (tz - tR - 0.3) * 5.5);
        d.p = d.p.filter(function (z) { return z[0] < tA; }); d.p.push([tA, q.x, q.y], [tL, spot[0], spot[1]], [tR + 0.3, spot[0], spot[1]], [tz, spot[0] + ddx / dl * run, spot[1] + ddy / dl * run]); d.taken = true; d.whiff = true;
        if (how === 'shove') { P(d, tA + 0.04, tR + 0.25, 'stagger', fd); }   // shoved off: knocked back a step or two, arms out, still on his feet
        else if (how === 'back') { P(d, tA + 0.04, tL, 'hit', fd); P(d, tL, tR, 'down', fd); P(d, tR, tR + 0.3, 'riseb', fd); }
        else { P(d, tA + 0.04, tL - 0.34, 'lunge', fd); P(d, tL - 0.34, tL, 'dive', fd); P(d, tL, tR, 'pile', fd); P(d, tR, tR + 0.3, 'rise', fd); }
      };
      var airN = function (tq) { return S.poses.some(function (e) { return e.a === rb && /^(leap|dive|toetap)$/.test(e.p) && e.t1 > tq - 1.2 && e.t1 <= tq + 0.05; }); };   // he has only just come down from one jump: no hurdle straight after it
      S.poses = S.poses.filter(function (e) { return !(e.a === rb && e.p === 'stiff'); });
      // his build sets the mix: heavier carriers lower the shoulder and stiff-arm, lighter ones juke and spin; only backs and big receivers truck anyone
      var wh1 = rb.role && hud && hud.ppl && hud.ppl[rb.role] || {}, wt1 = wh1.wt || (rb.pos === 'rb' ? 215 : rb.pos === 'te' ? 250 : 200), hv = clamp((wt1 - 190) / 40, 0, 1), canTruck = rb.pos === 'rb' || rb.pos === 'wr' && wt1 >= 215;
      for (var n = 0; n < nMax; n++) {
        var best = null, agF, spF, bkF, tkF, forced, tLo = n ? used[n - 1].t + 0.95 : tFrom, tHi = Math.min(ev.t1, tEnd - (RL && RL.bt && !n ? 0.45 : 0.78));
        S.actors.forEach(function (d) {
          if (d.o === rb.o || d.tkl || d.whiff || d.pos === 'ol' || d.pos === 'qb' || d.p.length < 2) return;
          for (var t = tLo; t <= tHi; t += 0.05) { var u = at(rb.p, t), w = at(d.p, t), dd = Math.hypot(u.x - w.x, (u.y - w.y) * 1.3), ddk = dd - (d.mtk ? 1.6 : 0); if (dd < (RL && RL.bt && !n ? 5.8 : 4.4) && (!best || ddk < best.k)) best = { d: d, t: t, dd: dd, k: ddk }; }
        });
        if (best) { var bd0 = best.d, arr = Math.max(best.dd + 0.25, 2.6); for (var t5 = tLo; t5 < best.t; t5 += 0.05) { var u5 = at(rb.p, t5), w5 = at(bd0.p, t5); if (Math.hypot(u5.x - w5.x, (u5.y - w5.y) * 1.3) < arr) { best.t = Math.max(t5, tLo); break; } } }   // the move comes as he arrives, not after he has stood in front of him
        if (false) S.actors.forEach(function () {
        });
        if (!best) break;
        if (ct && !best.d.mtk) { var mk3 = S.actors.filter(function (z) { return z.mtk && !z.whiff && z !== best.d; })[0]; if (mk3) { var ws3 = mk3.who; mk3.who = best.d.who; best.d.who = ws3; mk3.mtk = 0; best.d.mtk = 1; } }   // the man he beats is the one PFR charted missing
        var d = best.d, tm = best.t, prev = n ? used[n - 1].mv : '', agF = RTG ? clamp(.55 + .9 * ((RTG.juk != null ? (RTG.juk + RTG.agi) / 2 : RTG.agi) - 50) / 50, .4, 1.5) * (abJuke ? 1.4 : 1) : 1, spF = RTG && RTG.spn != null ? clamp(.55 + .9 * (RTG.spn - 50) / 50, .4, 1.5) * (abJuke ? 1.3 : 1) : agF, bkF = RTG ? clamp(.6 + 1.2 * ((RTG.stf != null ? (RTG.stf + RTG.btk) / 2 : RTG.btk) - 50) / 50, .4, 1.8) * (abPower ? 1.35 : 1) : 1, tkF = RTG && RTG.trk != null ? clamp(.6 + 1.2 * (RTG.trk - 50) / 50, .4, 1.8) * (abPower ? 1.35 : 1) : bkF, forced = !!(RL && RL.bt && !n),   // agility sets the jukes and spins, break-tackle the stiff arms and trucks; a tackle the box score says he really broke is always one of the second kind
          dW = d.who || {}, dPrc = dW.prc || 70, dAgi = dW.agi || 78, dStr = dW.str || 70, dWt = dW.wt || ({ dl: 290, lb: 240, sf: 205, db: 195 }[d.pos] || 215), dTak = dW.tak || 70,
          jkV = clamp(1 + ((dPrc + dAgi) / 2 - 75) / -40, .55, 1.5), pwV = clamp(1 + ((dStr + (dWt - 200) / 3) / 2 - 62) / -45, .5, 1.6),   // who he is beating: a slow-reading, stiff-hipped man bites on a juke; a small, weak one gets run over or shoved off
          mv = br('move' + (n || ''), [['juke', (prev === 'juke' ? .8 : 3) * (1.35 - hv) * agF * jkV * (forced ? .4 : 1)], ['spin', (prev === 'spin' ? .6 : 2.2) * (1.35 - hv) * spF * jkV * (forced ? .6 : 1)], ['stiff', 1.3 * (0.7 + hv) * bkF * pwV * (forced ? 2.5 : 1)], ['hurdle', airN(tm) ? 0 : .9 * (1.2 - hv) * (d.pos === 'db' || d.pos === 'sf' ? 1.3 : .7) * (RTG && RTG.jmp ? clamp((RTG.jmp - 60) / 25, .4, 1.5) : 1)], ['truck', canTruck ? 1.2 * (0.5 + 1.5 * hv) * tkF * pwV * (forced ? 3 : 1) : 0]]),
          cPow = (RTG ? ((RTG.stf || RTG.btk || 70) + (RTG.str || 70) + (RTG.trk || RTG.btk || 70)) / 3 : 72) + (wt1 - 215) / 4, dPow = (dStr + dTak) / 2 + (dWt - 215) / 4 + (RB() - .5) * 16, power = cPow > dPow;   // power: he puts the man on the ground; otherwise it only buys him space
        if (forced) S.texts.push({ t: tm + 0.3, s: 'BROKEN TACKLE!', big: true });
        var u0 = at(rb.p, tm), w0 = at(d.p, tm), side = u0.y >= w0.y ? 1 : -1, sq;
        if (mv === 'juke') {   // he gears down, sells one way with a jab step and his shoulders, plants and cuts back the other; the defender bites on the fake, lunges at air and goes down
          sq = at(rb.p, tm - 0.14);
          reroute([[tm - 0.34, 0, 0], [tm - 0.14, 0.05, -side * 1.5], [tm + 0.14, 0.06, side * 1.6], [tm + 0.5, 0.01, side * 2.9]]);   // a wide swing: the jab step one way and the cut the other cover about two yards across, enough to read on screen
          imp('juke', tm - 0.12, sq.x, sq.y, []); P(rb, tm - 0.32, tm + 0.3, 'juke'); whiff(d, tm - 0.36, [sq.x + 0.3 * sg, sq.y - side * 2.0], tm + 0.14, 0.5); S.fx.push({ t: tm - 0.1, x: sq.x, y: sq.y - side * 0.8, s: 1 });
        } else if (mv === 'spin') {   // as the tackler gets there he plants, whirls a full circle off the contact and comes out on the far side of him; the tackler grabs where he was and hits the turf
          sq = at(rb.p, tm);
          reroute([[tm - 0.3, 0, 0], [tm - 0.08, 0.03, side * 0.4], [tm + 0.12, 0.07, side * 1.2], [tm + 0.4, 0.01, side * 1.8]]);
          imp('spin', tm - 0.06, sq.x, sq.y, []); P(rb, tm - 0.12, tm + 0.3, 'spin'); whiff(d, tm - 0.4, [sq.x - 0.2 * sg, sq.y - side * 1.0], tm + 0.1, 0.5); S.fx.push({ t: tm - 0.08, x: sq.x, y: sq.y + side * 0.3, s: 1 });
        } else if (mv === 'stiff' && power) { P(rb, tm - 0.14, tm + 0.3, 'stiff'); sq = at(rb.p, tm + 0.05); imp('truck', tm + 0.02, sq.x + 0.7 * sg, sq.y - side * 0.3, [d]); whiff(d, tm - 0.3, [sq.x - 0.4 * sg, sq.y - side * 1.8], tm + 0.16, 0.7, 'back'); (S.shake = S.shake || []).push({ t: tm + 0.05, a: .9 }); }   // the power stiff arm: locked out into his facemask, it drives him into the turf
        else if (mv === 'stiff') { P(rb, tm - 0.14, tm + 0.36, 'stiff'); sq = at(rb.p, tm + 0.05); imp('stiff', tm + 0.02, sq.x + 0.7 * sg, sq.y - side * 0.3, [d]); whiff(d, tm - 0.3, [sq.x + 0.2 * sg, sq.y - side * 2.1], tm + 0.22, 0.06, 'shove'); }   // a lighter one: a shove that only creates space; he stumbles off, stays up and chases from behind
        else if (mv === 'truck' && !power) { P(rb, tm - 0.3, tm - 0.1, 'lunge'); P(rb, tm - 0.1, tm + 0.18, 'hit'); sq = at(rb.p, tm); imp('tkl', tm, sq.x + 0.5 * sg, sq.y, [d, rb]); reroute([[tm - 0.1, 0, 0], [tm + 0.12, -0.05, side * 0.5], [tm + 0.4, 0.01, side * 0.9]]);   // a collision he does not win outright: they bounce off each other, he keeps his feet and spins away
           whiff(d, tm - 0.3, [sq.x + 0.6 * sg, sq.y - side * 0.9], tm + 0.14, 0.12, 'shove'); (S.shake = S.shake || []).push({ t: tm, a: .8 }); }
        else if (mv === 'truck') { P(rb, tm - 0.3, tm - 0.1, 'lunge'); P(rb, tm - 0.1, tm + 0.25, 'stiff'); sq = at(rb.p, tm); imp('truck', tm, sq.x + 0.5 * sg, sq.y, [d, rb]);   // anticipation: he gathers and drops his pad level a beat before the collision
           whiff(d, tm - 0.3, [sq.x + 1.3 * sg, sq.y - side * 0.5], tm + 0.04, 0.7, 'back'); (S.shake = S.shake || []).push({ t: tm, a: 1.2 }); }   // lowers the shoulder and runs straight over him
        else { P(rb, tm - 0.22, tm + 0.28, 'leap'); sq = at(rb.p, tm); whiff(d, tm - 0.4, [sq.x + 0.3 * sg, sq.y], tm + 0.02, 0.55); }   // the tackler goes low and he hurdles him
        S.texts.push({ t: tm + 0.05, s: mv === 'stiff' && power ? 'PUT HIM ON THE GROUND!' : mv === 'truck' && !power ? 'BOUNCES OFF!' : { juke: 'JUKED!', spin: 'SPIN MOVE!', stiff: 'STIFF ARM!', truck: 'TRUCKED!', hurdle: 'HURDLED HIM!' }[mv], until: tm + 0.7 });
        used.push({ t: tm, mv: mv, d: d, pw: power });
      }
      if (used.length) { S.move = used[0].mv; S.moves = used; }
    })(S.evade);
    // nobody runs stride for stride a yard in front of the ball carrier: a defender squarely in front of him who is not making a play (no tackle,
    // no lunge for a move) is beaten the way open-field runners beat people. The carrier bends away toward open grass, and the defender, who took
    // the wrong angle, flips his hips and falls off the pace, so the gap opens instead of the two running together.
    (function () {
      var hl2 = (S.ball && S.ball.hold || []).filter(function (q) { return q[2] && q[2].o && q[2].pos !== 'qb' && Math.min(q[1], S.end) - q[0] > 0.9; }), H = hl2[hl2.length - 1]; if (!H) return;
      var car = H[2], tA = H[0] + 0.05, tB = Math.min(H[1], S.end) - 0.25, tk = S.tkT != null ? S.tkT : 99, mvT = (S.moves || []).map(function (m) { return m.t; });
      var busy = function (d, t) { return S.poses.some(function (e) { return e.a === d && /lunge|dive|hit|pile|down|rise|riseb|wrap|trip/.test(e.p) && t >= e.t0 - 0.45 && t <= e.t1; }); };
      var misses = 0, rq = S.hud && S.hud.ppl && S.hud.ppl.main && S.hud.ppl.main.rt || {}, elus = clamp(((rq.agi || 80) + (rq.btk || rq.juk || 80)) / 2, 60, 99);
      // contact that is not the tackle: he gets there and it has to resolve. An arm tackle that slides off, a dive at the ankles that comes up empty,
      // or he is run through (a broken tackle when the play charted one); the defender goes down or stumbles and trails the play.
      // with PFR's charting he runs clean to the spot of first contact (the blocking holds), and from there the contacts are the play's own: its
      // broken tackles, and the men charted missing him. Uncharted, the contacts come as the defenders close, the mix spread by how elusive he is.
      var ct = contactOf(S, car, RL), btL = ct ? ct.bt : (RL && RL.bt ? 1 : 0), cap = ct ? Math.max(0, ct.budget - (S.moves || []).length) : 3, tC = -1, dir = car.o ? 1 : -1;
      if (ct && ct.ybc != null && S.los != null) { tC = tA; for (var tq = tA; tq <= tB; tq += 0.05) { if ((at(car.p, tq).x - S.los) * dir >= ct.ybc - 0.2) { tC = tq; break; } tC = tq; } }
      var resolve = function (d, t, kind, w) {
        var c = at(car.p, t), c2 = at(car.p, t + 0.25), sg = c2.x >= c.x ? 1 : -1, side = w.y > c.y ? 1 : -1, tL = t + (kind === 'dive' ? 0.32 : 0.22), lie = kind === 'arm' || kind === 'shed' ? 0.25 : 0.55;
        var spot = kind === 'dive' ? [c.x + 0.6 * sg, c.y + side * 0.7] : kind === 'arm' || kind === 'shed' ? [c.x - 0.4 * sg, c.y + side * 1.1] : [c.x - 0.6 * sg, c.y + side * 1.0];
        var gq = at(car.p, Math.min(tB + 0.2, tL + lie + 1.3)), tz = tL + lie + 1.4;
        d.p = d.p.filter(function (z) { return z[0] < t - 0.12 && !(w.t0 && z[0] >= w.t0); }).concat(w.t0 ? [[w.t0, w.x0, w.y0]] : [], [[t - 0.12, w.x, w.y], [tL, spot[0], spot[1]], [tL + lie + 0.25, spot[0], spot[1]], [tz, spot[0] + (gq.x - spot[0]) * 0.45, spot[1] + (gq.y - spot[1]) * 0.45]]); d.taken = true; d.whiff = true;
        var fd = sg;
        if (kind === 'dive') { P(d, t - 0.1, t, 'lunge', fd); P(d, t, tL + 0.04, 'dive', fd); P(d, tL, tL + lie, 'pile', fd); P(d, tL + lie, tL + lie + 0.3, 'rise', fd); }
        else if (kind === 'arm' || kind === 'shed') { P(d, t - 0.1, tL, 'lunge', fd); P(d, tL, tL + 0.4, 'stagger', fd); if (kind === 'shed') P(car, t - 0.05, t + 0.2, 'stiff'); }
        else { P(d, t - 0.1, tL, 'hit', fd); P(d, tL, tL + lie, 'down', fd); P(d, tL + lie, tL + lie + 0.3, 'riseb', fd); P(car, t - 0.05, t + 0.25, 'stiff'); imp('stiff', t + 0.02, c.x + 0.5 * sg, c.y, [d]); }
        S.texts.push({ t: t + 0.05, s: kind === 'broke' ? 'BROKEN TACKLE!' : kind === 'shed' ? 'THROUGH THE CONTACT!' : 'MISSED TACKLE!', until: t + 0.6 }); (S.misses = S.misses || []).push({ t: t, k: kind, d: d });
        misses++;
      };
      var kindOf = function () { if (btL > 0) { btL--; return 'broke'; } return R() * 100 < elus - 30 ? 'dive' : 'arm'; };
      // the first contact, where PFR puts it: the nearest man (a charted misser first) gets there as he does
      if (ct && tC > 0 && ct.yac >= 1.5 && tC < tk - 0.5 && !(S.moves || []).some(function (m) { return Math.abs(m.t - tC) < 0.5; })) {
        var cand = null; S.actors.forEach(function (d) {
          if (d.o || d.pos === 'ol' || d.tkl || d.whiff || d.p.length < 2 || busy(d, tC)) return;
          var c = at(car.p, tC), w = at(d.p, tC), dd = Math.hypot(c.x - w.x, c.y - w.y) - (d.mtk ? 2.5 : 0); if (dd < 7.5 && (!cand || dd < cand.dd)) cand = { d: d, dd: dd }; });
        if (cand) {
          var c0 = at(car.p, tC), w0 = at(cand.d.p, Math.max(tA, tC - 0.55)), sd = w0.y >= c0.y ? 1 : -1, kd = cap > 0 ? kindOf() : ct.yac >= 4 ? 'shed' : '';
          if (kd) { resolve(cand.d, tC, kd, { x: c0.x + 0.5 * dir, y: c0.y + sd * 0.8, t0: Math.max(tA, tC - 0.55), x0: w0.x, y0: w0.y }); if (kd !== 'shed') cap--; }
        }
      }
      // the rest of the charted contacts: each named misser (then the nearest man) takes his best angle in, at his closest approach, spaced from the other moves
      var evT = (S.moves || []).map(function (m) { return m.t; }).concat((S.misses || []).map(function (m) { return m.t; }));
      while (ct && cap > 0 && misses < 4) {
        var bst = null; S.actors.forEach(function (d) {
          if (d.o || d.pos === 'ol' || d.pos === 'qb' || d.tkl || d.whiff || d.p.length < 2) return;
          for (var t = Math.max(tA + 0.3, tC + 0.3); t <= Math.min(tB, tk - 0.6); t += 0.05) {
            if (evT.some(function (e) { return Math.abs(e - t) < 0.65; }) || busy(d, t)) continue;
            var c = at(car.p, t), w = at(d.p, t), dd = Math.hypot(c.x - w.x, c.y - w.y), L = -1;
            if (dd < 1.6) L = 0; else for (var l = 0.4; l <= 1.21; l += 0.2) { var w1 = at(d.p, t - l); if (t - l >= tA && Math.hypot(c.x - w1.x, c.y - w1.y) <= 8.5 * l) { L = l; break; } }   // can he get there at a burst?
            if (L < 0) continue; var sc = L + dd * 0.05 - (d.mtk ? 1 : 0); if (!bst || sc < bst.sc) bst = { d: d, t: t, sc: sc, dd: dd, L: L }; }
        });
        if (!bst) break;
        if (!bst.d.mtk) { var mk2 = S.actors.filter(function (z) { return z.mtk && !z.whiff && z !== bst.d; })[0]; if (mk2) { var wsw = mk2.who; mk2.who = bst.d.who; bst.d.who = wsw; mk2.mtk = 0; bst.d.mtk = 1; } }   // the charted man is the one who gets there
        var t0q = Math.max(tA, bst.t - Math.max(0.4, bst.L)), cq = at(car.p, bst.t), wq = at(bst.d.p, t0q), sq2 = wq.y >= cq.y ? 1 : -1;
        resolve(bst.d, bst.t, kindOf(), bst.L === 0 ? at(bst.d.p, bst.t) : { x: cq.x + 0.5 * dir, y: cq.y + sq2 * 0.8, t0: t0q, x0: wq.x, y0: wq.y }); evT.push(bst.t); cap--;
      }
      S.actors.slice().sort(function (a, b) { return (b.mtk || 0) - (a.mtk || 0); }).forEach(function (d) {
        if (ct || d.o || d.pos === 'ol' || d.tkl || d.whiff || d.p.length < 2 || misses >= 4 || cap <= 0) return;
        for (var t = Math.max(tA + 0.2, tC - 0.3); t <= Math.min(tB, tk - 0.6); t += 0.05) {
          var c = at(car.p, t), w = at(d.p, t); if (Math.hypot(c.x - w.x, (c.y - w.y) * 1.2) > 1.6 || busy(d, t)) continue;
          resolve(d, t, kindOf(), w); cap--; break;
        }
      });
      S.actors.forEach(function (d) {
        if (d.o || d.pos === 'ol' || d.tkl || d.p.length < 2) return;
        var seg = null, segs = [];
        for (var t = tA; t <= Math.min(tB, tk - 0.5); t += 0.05) {
          var c = at(car.p, t), c2 = at(car.p, t + 0.2), sg = c2.x >= c.x ? 1 : -1, w = at(d.p, t), ah = (w.x - c.x) * sg, on = Math.abs(c2.x - c.x) > 0.3 && ah > 0.15 && ah < 2.1 && Math.abs(w.y - c.y) < 1.3 && !busy(d, t);
          if (on) { if (!seg) seg = { a: t, sg: sg, dy: w.y - c.y }; seg.b = t; } else if (seg) { if (seg.b - seg.a >= 0.15) segs.push(seg); seg = null; }
        }
        if (seg && seg.b - seg.a >= 0.15) segs.push(seg);

        segs.forEach(function (g) {
          var cm = at(car.p, g.a), s2 = Math.abs(g.dy) > 0.25 ? (g.dy > 0 ? -1 : 1) : cm.y < 26.5 ? 1 : -1;   // away from him (toward the middle when he is dead ahead)
          var w0 = Math.max(H[0] + 0.02, g.a - 0.45), w1 = Math.min(g.b + 0.9, Math.min(H[1], S.end, tk) - 0.2), moveNear = mvT.some(function (m) { return m > w0 - 0.4 && m < w1 + 0.4; });
          var bump = function (t, A, rise, fall) { rise = Math.max(0.3, Math.min(rise, g.a + 0.2 - w0)); var u = (t - w0) / rise, v = (w1 - t) / fall; if (t <= w0 || t >= w1) return 0; var k = Math.min(1, u, v); return A * k * k * (3 - 2 * k); };
          if (!moveNear && w1 - w0 > 0.8) {   // the carrier makes the room
            var keep = car.p.filter(function (z) { return z[0] < w0 || z[0] > w1; }), add = [];
            for (var tq = w0; tq <= w1 + 0.001; tq += 0.08) { var z = at(car.p, tq); add.push([tq, z.x, clamp(z.y + bump(tq, s2 * 1.7, 0.55, 0.7), 1.0, 52.0)]); }
            car.p = keep.filter(function (z) { return z[0] < w0; }).concat(add, keep.filter(function (z) { return z[0] > w1; }));
          }
          // the defender over-runs his angle to the other side and loses a step as he turns
          var d0 = Math.max(w0, g.a - 0.3, H[0]), d1 = g.b + 1.1, kd = d.p.filter(function (z) { return z[0] < d0 || z[0] > d1 + 0.6; }), ad = [];
          for (var tq2 = d0; tq2 <= d1 + 0.6; tq2 += 0.08) { var z2 = at(d.p, tq2), k2 = clamp((tq2 - d0) / 0.5, 0, 1), back = clamp((tq2 - g.a) / 0.9, 0, 1), fade = tq2 > d1 ? clamp((d1 + 0.6 - tq2) / 0.6, 0, 1) : 1;
            ad.push([tq2, z2.x - g.sg * 1.6 * back * fade, clamp(z2.y - s2 * 1.3 * k2 * fade, 0.8, 52.5)]); }
          d.p = kd.filter(function (z) { return z[0] < d0; }).concat(ad, kd.filter(function (z) { return z[0] > d1 + 0.6; }));
          P(d, g.a + 0.1, g.a + 0.55, 'hips');
        });
      });
    })();
    // the pile: the rest of the pursuit gets there and piles on, the first man low, the next on top of him; the top of the pile peels off before the whistle
    if (S.pileOn && S.pileOn.n) (function (po) {
      var c = at(po.a.p, po.te + 0.02), cand = [];
      S.actors.forEach(function (d) { if (d.o === po.a.o || d.tkl || d.whiff || d.p.length < 2 || d.pos === 'ol' || d.pos === 'qb' || S.poses.some(function (e) { return e.a === d && e.t1 > po.te - 0.6; })) return; var tS = po.te - 0.8, q = at(d.p, tS), dd = Math.hypot(q.x - c.x, q.y - c.y); if (dd < 13) cand.push({ d: d, q: q, dd: dd, tS: tS }); });
      cand.sort(function (u, v) { return u.dd - v.dd; });
      cand.slice(0, po.n).forEach(function (o, k) {
        var d = o.d, cl = at(po.a.p, po.te + 0.45).x + (po.fwd ? 1.2 : -1.2) * po.sg, fd = o.q.x > cl + 0.3 ? -1 : o.q.x < cl - 0.3 ? 1 : -po.sg, sx2 = cl - fd * (1.35 + [0, 0.2, -0.5][k]), sy2 = c.y + (S.flip ? -1 : 1) * [0.25, 0.4, -0.25][k], ta = Math.max(po.te + 0.04 + k * 0.13, o.tS + 0.1 + Math.hypot(sx2 - o.q.x, sy2 - o.q.y) / 10.5);
        if (ta > po.te + 0.7) return;
        var top = k === 1, tR = Math.max(ta + 0.25, po.te + 0.42 + k * 0.06); if (!k || tR > S.end - 0.05) tR = 99;
        d.p = d.p.filter(function (z) { return z[0] < o.tS; }); d.p.push([o.tS, o.q.x, o.q.y], [ta, sx2, sy2], [99, sx2, sy2]); d.taken = true;
        P(d, ta - 0.32, ta, 'dive', fd); P(d, ta, tR, top ? 'pile2' : 'pile', fd);   // a pounce, long enough to see him leave the ground
        if (tR < 90) { P(d, tR, tR + 0.3, top ? 'rise2' : 'rise', fd); P(d, tR + 0.3, 99, 'stand', fd); }
        if (!k) S.fx.push({ t: ta, x: sx2, y: sy2 }); (S.shake = S.shake || []).push({ t: ta, a: .6 });
      });
    })(S.pileOn);
    // nobody outruns a sprinter: a man without the ball whose path has a leg faster than about 16 yards a second (in play time) borrows time from the legs either side,
    // so a pull, a blitz or a block downfield stays where it was aimed but never skates there
    var VMAX = 16; S.actors.forEach(function (a) {
      if (S.ball.hold.some(function (h) { return h[2] === a; }) || a.p.length < 3) return;
      var P2 = a.p, n = P2.length, d = function (i) { return Math.hypot(P2[i][1] - P2[i - 1][1], P2[i][2] - P2[i - 1][2]); };
      for (var it = 0; it < 12; it++) {
        var fixd = true;
        for (var i = 1; i < n; i++) {
          var need = d(i) / VMAX - (P2[i][0] - P2[i - 1][0]); if (need <= 1e-3 || P2[i][0] >= 90) continue; fixd = false;
          var sp = i - 1 >= 1 ? Math.max(0, (P2[i - 1][0] - P2[i - 2][0]) - d(i - 1) / VMAX) : 0, sn = i + 1 < n && P2[i + 1][0] < 90 ? Math.max(0, (P2[i + 1][0] - P2[i][0]) - d(i + 1) / VMAX) : i + 1 >= n ? need : 0;
          var e = Math.min(need / 2, sp * .9), l = Math.min(need - e, sn * .9); if (i - 1 >= 1) P2[i - 1][0] -= e; P2[i][0] += l;
        }
        if (fixd) break;
      }
    });
    // the man with the ball gets the same treatment on his own legs (a burst of 20 yards a second reads as a skate, not a cut), but every moment the play hangs on stays
    // pinned: the handoff, the catch, a juke or a hit, the tackle. Time is only traded between the legs in between, so he still gets there exactly when he did
    S.actors.forEach(function (a) {
      if (!S.ball.hold.some(function (h) { return h[2] === a; }) || a.p.length < 4 || a.pos === 'ol') return;
      var P2 = a.p, n = P2.length, pin = [], d = function (i) { return Math.hypot(P2[i][1] - P2[i - 1][1], P2[i][2] - P2[i - 1][2]); };
      S.ball.hold.forEach(function (h) { pin.push(h[0], h[1]); }); S.ball.fly.forEach(function (f) { pin.push(f[0], f[1]); }); if (S.down) pin.push(S.down.t);
      S.poses.forEach(function (e) { if (e.a === a) pin.push(e.t0, e.t1); });
      var fixed = function (i) { if (i <= 0 || i >= n - 1 || P2[i][0] >= 90) return true; for (var q = 0; q < pin.length; q++) if (Math.abs(pin[q] - P2[i][0]) < 0.02) return true; return false; };
      var V2 = 11;   // about 7 yards a second in play time: a back at full tilt
      for (var it = 0; it < 12; it++) {
        var fixd = true;
        for (var i = 1; i < n; i++) {
          var need = d(i) / V2 - (P2[i][0] - P2[i - 1][0]); if (need <= 1e-3 || P2[i][0] >= 90) continue;
          var sp = !fixed(i - 1) ? Math.max(0, (P2[i - 1][0] - P2[i - 2][0]) - d(i - 1) / V2 - 0.01) : 0, sn = !fixed(i) && i + 1 < n ? Math.max(0, (P2[i + 1][0] - P2[i][0]) - d(i + 1) / V2 - 0.01) : 0;
          var e = Math.min(need / 2, sp * .9), l = Math.min(need - e, sn * .9); if (e + l < 1e-3) continue; fixd = false; P2[i - 1][0] -= e; P2[i][0] += l;
        }
        if (fixd) break;
      }
    });
    // before the snap: a man in motion, safeties disguising the coverage and rotating at the last second, the quarterback calling it out
    S.presnap = function (SNAP) {
      var los = S.los || 30, live = !S.posts && K.k !== 'ret';
      var mid = 26.5 + (S.hy || 0); if (live) S.actors.forEach(function (a) { if (!a.o && a.pos === 'dl') a.p.forEach(function (z) { z[1] += 2.8 * clamp(1 - (z[0] - SNAP - 0.15) / 0.45, 0, 1); }); });   // the d-line sets up a few yards off the o-line in the neutral zone, then closes it in the first half second of the snap
      if (live) S.actors.forEach(function (a) { if (a.pos === 'ol' || a.pos === 'dl') { var sh = (a.p[0][2] - mid) * 0.5; a.p.forEach(function (z) { z[2] += sh * clamp(1 - (z[0] - SNAP - 0.3) / 1.0, 0, 1); }); } });   // the line is spread out so each man can be seen (a real split is a yard or two; here it is the readable version): each man slides over as a whole and eases back once the play is on, so a pull or a rush keeps its speed and still ends where it was aimed
      var al = function (a) { var z = a.p.filter(function (q) { return q[0] >= SNAP - 1e-6; })[0] || a.p[a.p.length - 1]; return [z[1], z[2]]; };   // where he lines up at the snap
      var pre = function (a, pts) { a.p = pts.concat(a.p.filter(function (z) { return z[0] >= SNAP - 1e-6; })); };   // his path before the snap; the play itself is untouched
      var offs = S.actors.filter(function (a) { return a.o && (a.pos === 'wr' || a.pos === 'te' || a.pos === 'rb') && !a.role && a.p.length > 1 && !a.po2; }), m = null, mstart = null, mal = null, mt0 = .46 * SNAP;
      var moP = RL && RL.ql ? (RL.mo ? .75 : 0) : S.book && S.book.mo ? .5 : (TEAMBOOK[offT] || {}).mo != null ? TEAMBOOK[offT].mo * .4 : .14;   // kept well under the real rate: on a replay this short, a man crossing the screen before every snap reads as noise   // charted motion when FTN has the play, else the team's habit
      if (live && offs.length && R() < moP && !S.preMo) {   // pre-snap motion, three kinds: a jet across the whole formation, a short shift to the other side of the ball, an orbit out of the backfield
        m = offs[Math.floor(R() * offs.length)]; mal = al(m); var kind = m.pos === 'rb' ? 'orbit' : R() < .35 ? 'jet' : 'short', sgn = mal[1] < 26.5 ? 1 : -1;
        mstart = kind === 'jet' ? [Math.min(mal[0], los - 2.6), clamp(mal[1] - sgn * (7 + R() * 2.5), 3, 50)] : kind === 'orbit' ? [los - 1.4, clamp(mal[1] - sgn * 7, 3, 50)] : [mal[0], clamp(mal[1] - sgn * (3.5 + R() * 2.5), 3, 50)];
        mt0 = Math.max(.15 * SNAP, SNAP - Math.hypot(mstart[0] - mal[0], mstart[1] - mal[1]) / (kind === 'jet' ? 8 : 6.5));   // a believable pace: a jog across for a shift, a run for a jet, never a blur
        S.motion = kind;
      }
      var hx0 = los - 8 - R() * 1.5, huddle = live && SNAP > 2.4 && R() < .5 && !m, offA = S.actors.filter(function (z) { return z.o && !z.chase && z.p.length > 1 && z.p[0][0] === 0; });
      offA.forEach(function (z, i) {   // the huddle breaks: a ring about eight yards back, a jog up to the alignment, then the stance
        var f = al(z), an = Math.PI * 2 * i / offA.length + (z.pos === 'qb' ? Math.PI - (Math.PI * 2 * i / offA.length) : 0), ring = [0, hx0 + Math.cos(an) * 1.8, mid + Math.sin(an) * 3.2];
        var arr = function (x, y, t0, t1) { return Math.min(t1, Math.max(t0, Math.hypot(x - ring[1], y - ring[2]) / 8.5)); };   // he jogs out of the huddle at a believable pace: the far wideouts leave first and take longer
        if (z === m) pre(z, huddle ? [ring, [arr(mstart[0], mstart[1], .38 * SNAP, mt0 - .05), mstart[0], mstart[1]], [mt0, mstart[0], mstart[1]]] : [[0, mstart[0], mstart[1]], [mt0, mstart[0], mstart[1]]]);
        else if (S.preMo && z === S.preMo.a) {   // our receiver's own motion: he sets, then goes in motion so he is where the play needs him at the snap (on the run for a jet, set in the backfield for a toss)
          var mo = S.preMo, mx0 = mo.from[0], my0 = mo.from[1] + (S.hy || 0), mtA = mo.t0 * SNAP, pts = huddle ? [ring, [arr(mx0, my0, .38 * SNAP, mtA - .05), mx0, my0], [mtA, mx0, my0]] : [[0, mx0, my0], [mtA, mx0, my0]];
          if (mo.set) pts.push([mo.set * SNAP, f[0], f[1]]); pre(z, pts); S.motion = 'jet';
        }
        else pre(z, huddle ? [ring, [arr(f[0], f[1], .4 * SNAP, .78 * SNAP), f[0], f[1]]] : [[0, f[0], f[1]]]);
      });
      if (huddle) S.huddle = true;
      S.actors.forEach(function (d) {   // the defense reads it: man coverage trails the motion man across the field, zone stays home and slides a step; everyone has a disguise of their own
        if (d.o || d.p.length < 2 || !live) return; var f = al(d), cv = d.cvr;
        if (m && cv && cv.t === 'man' && cv.tgt === m) { var ox = mstart[0] - mal[0], oy = mstart[1] - mal[1]; pre(d, [[0, f[0] + ox, f[1] + oy], [mt0 + .12, f[0] + ox, f[1] + oy]]); d.trail = true; }
        else if (d.pos === 'sf' && R() < .6) { var dd = S.shk === 'c2' || S.shk === 'c4' ? [f[0] - 1, 26.5 + (f[1] < 26.5 ? -3 : 3)] : [f[0] - 1, f[1] < 26.5 ? 13 : 40]; pre(d, [[0, dd[0], dd[1]], [.62 * SNAP, dd[0], dd[1]]]); d.disg = 1; P(d, .2 * SNAP, .56 * SNAP, 'point', f[1] < 26.5 ? 1 : -1); }   // a one-high look turns two-high late, or the other way
        else if (d.pos === 'lb' && R() < .4) pre(d, [[0, los + 1.8, f[1] + (R() < .5 ? -1.2 : 1.2)], [.66 * SNAP, los + 1.8, f[1]]]);   // a linebacker walks up into the gap as if he is coming, then bails out
        else if (d.pos === 'db' && R() < .3) pre(d, [[0, f[0] < los + 3 ? f[0] + 5 : los + 1.6, f[1]], [.62 * SNAP, f[0] < los + 3 ? f[0] + 5 : los + 1.6, f[1]]]);   // the corner shows press or shows off, then flips it
        else if (m && cv && cv.t === 'zone' && d.pos !== 'dl') pre(d, [[0, f[0], f[1]], [mt0 + .1, f[0], f[1]], [mt0 + .5 * (SNAP - mt0), f[0], f[1] + (mstart[1] - mal[1]) * .12]]);
      });
      // the centre is the lineman over the ball (the middle of the line wherever the hash put it, not the middle of the field)
      var qb0 = S.actors.filter(function (a) { return a.o && a.pos === 'qb'; })[0], ctr = S.actors.filter(function (a) { return a.o && a.pos === 'ol' && a.p.length > 1; }).sort(function (u, v) { var fu = u.p[1] || u.p[0], fv = v.p[1] || v.p[0]; return Math.abs(fu[2] - mid) - Math.abs(fv[2] - mid); })[0], h0 = S.ball.hold[0], gun = false;
      if (!S.posts && K.k !== 'ret' && qb0 && ctr && h0 && h0[2] === qb0 && h0[0] === 0) {   // the snap: the ball sits on the turf under the centre's hand until it is snapped, up into the hands of a quarterback under centre or back to a shotgun one
        var qf = qb0.p[1] || qb0.p[0], cf = ctr.p[1] || ctr.p[0], trc; gun = Math.abs(qf[1] - cf[1]) + Math.abs(qf[2] - cf[2]) > 1.8; trc = gun ? SNAP + 0.3 : SNAP + 0.08;
        var pc = at(ctr.p, SNAP); S.ball.hold.unshift([0, SNAP, ctr, 0.45]); h0[0] = trc;
        S.ball.fly.unshift([SNAP, trc, gun ? 0.9 : 0.05, [pc.x + 0.6, pc.y], null, 0.45, null]);   // it lands where his hands are, at the height he carries it, so there is no hop when he has it
      }
      var qb = qb0;
      if (qb && live) { P(qb, SNAP * .3, SNAP * .55, 'signal'); P(qb, SNAP * .58, SNAP * .8, 'point'); P(qb, SNAP * .84, SNAP + (gun ? 0.3 : 0.08), gun ? 'gun' : 'uc'); }   // he calls the protection, points out the front, then gets his hands ready for the snap on the cadence
      S.actors.forEach(function (a) { if (!a.o && a.pos !== 'dl') { if (!a.disg) P(a, 0, SNAP * .6, 'stand'); P(a, SNAP * .6, SNAP + .2, 'ready'); } });   // the back seven loosen up, then get into their stance
      if (live) S.actors.forEach(function (a) { if (!a.o && a.pos === 'db' && a.chase && a.chase.cov && a.chase.cov.t === 'man' && a.p[0][1] < los + 3) {   // a press corner jams his man at the line: who wins it is his press against the receiver's release
        var tg = a.chase.cov.tgt, tr = tg && tg.role && hud && hud.ppl && hud.ppl[tg.role] && hud.ppl[tg.role].rt, rls = tr && tr.rls || (tg === S.key && RTG && RTG.rls) || 72, prs = a.who && a.who.prs || 70, dv = prs - rls;
        if (tg && dv <= -8) { P(a, SNAP + .02, SNAP + .2, 'jam', -1); P(a, SNAP + .2, SNAP + .5, 'stagger', -1); P(tg, SNAP + .04, SNAP + .32, 'swim'); if (tg === S.key && !S.posts) S.texts.push({ t: SNAP + .25, s: 'BEATS THE JAM!', until: SNAP + .9 }); }   // a clean release: he swims over the punch and is gone
        else if (tg && dv >= 8) { P(a, SNAP + .02, SNAP + .55, 'jam', -1); P(tg, SNAP + .1, SNAP + .34, 'stagger'); }   // the corner gets his hands on him and knocks him off his line
        else P(a, SNAP + .02, SNAP + .42, 'jam', -1); } });
    };
    // blocking has a shape. On a run the two men at the point of attack double-team the lineman in front of them (one on each shoulder, the man driven back),
    // and the lineman furthest from the play climbs to the second level to take a linebacker; the rest stay on their men
    (function () {
      if (S.posts || K.k !== 'run' || !S.key || !S.key.p || S.key.p.length < 2) return;
      var car = S.key, ce = at(car.p, Math.min(2.2, S.end)), tAt = function (a, t) { return at(a.p, t); };
      var ols = S.actors.filter(function (a) { return a.o && a.pos === 'ol' && a.p.length > 1 && !a.pulling && !a.blk; }).sort(function (u, v) { return u.p[0][2] - v.p[0][2]; });
      var dls = S.actors.filter(function (a) { return !a.o && a.pos === 'dl' && a.p.length > 1; });
      if (ols.length < 4 || !dls.length) return;
      var poa = ols.slice().sort(function (u, v) { return Math.abs(u.p[0][2] - ce.y) - Math.abs(v.p[0][2] - ce.y); })[0];
      var nb = ols.filter(function (a) { return a !== poa; }).sort(function (u, v) { return Math.abs(u.p[0][2] - poa.p[0][2]) - Math.abs(v.p[0][2] - poa.p[0][2]); })[0];
      var my = (poa.p[0][2] + nb.p[0][2]) / 2, dt0 = dls.slice().sort(function (u, v) { return Math.abs(u.p[0][2] - my) - Math.abs(v.p[0][2] - my); })[0];
      if (Math.abs(dt0.p[0][2] - my) < 3.2) {   // a double team: both of them go to the same man, one on each shoulder
        var up = poa.p[0][2] <= nb.p[0][2] ? poa : nb, dn = up === poa ? nb : poa;
        [[up, -0.62], [dn, 0.62]].forEach(function (u) { var a = u[0], off = u[1]; a.p = a.p.map(function (z) { if (z[0] < 0.55 || z[0] > 3.6) return z; var q = tAt(dt0, z[0]); return [z[0], z[1] - 0.15, z[2] + (q.y + off - z[2]) * clamp((z[0] - 0.5) / 0.35, 0, 1)]; }); a.dbl = 1; });
        S.poses = S.poses.filter(function (e) { return !((e.a === poa || e.a === nb) && e.t0 >= 0.29 && e.t0 <= 0.31); });
        P(poa, 0.3, 3.5, 'rblock', 1); P(nb, 0.3, 3.5, 'rblock', 1);
      }
      var far = ols.filter(function (a) { return a !== poa && a !== nb; }).sort(function (u, v) { return Math.abs(v.p[0][2] - ce.y) - Math.abs(u.p[0][2] - ce.y); })[0];
      var lbs = S.actors.filter(function (a) { return !a.o && a.pos === 'lb' && !a.taken && a.p.length > 1; });
      if (far && lbs.length && Math.abs(far.p[0][2] - ce.y) > 4) {   // the climb: off his man after the first step, up to a linebacker, and onto him
        var lb = lbs.sort(function (u, v) { return Math.abs(tAt(u, 1.3).y - far.p[0][2]) - Math.abs(tAt(v, 1.3).y - far.p[0][2]); })[0], f0 = far.p[0], pts = [[0, f0[1], f0[2]], [0.3, f0[1], f0[2]], [0.62, f0[1] + 0.5, f0[2]]];
        for (var tq = 1.2; tq <= 3.5; tq += 0.3) { var lq = tAt(lb, tq); pts.push([tq, lq.x - 0.85, lq.y + (far.p[0][2] < lq.y ? -0.3 : 0.3)]); }
        far.p = pts; far.climb = 1; S.poses = S.poses.filter(function (e) { return !(e.a === far && e.t0 >= 0.29); });
        P(far, 0.3, 0.62, 'rblock', 1); P(far, 0.62, 1.2, 'run', 1); P(far, 1.2, 3.5, 'rblock', 1); P(lb, 1.25, 2.4, 'rblock', -1);
      }
    })();
    // near the goal line nobody runs out of the back of the end zone or off the field: on a run, a wideout, tight end or back with no part in it
    // picks up a defender and stays on him; on a pass, a route that would leave the field stops at the end line or the sideline
    (function () {
      if (S.posts || K.k === 'ret') return;
      var has = S.ball.hold.map(function (h) { return h[2]; }), used = [], T1 = 0.35;
      var out = function (z) { return z[0] < 90 && (z[1] > 117.6 || z[1] < 2.4 || z[2] < 0.8 || z[2] > 52.5); };
      var defs = S.actors.filter(function (d) { return !d.o && !d.chase && d.p.length > 1 && d.pos !== 'dl'; });
      S.actors.forEach(function (a) {
        if (!a.o || a.chase || has.indexOf(a) >= 0 || a.pos === 'ol' || a.pos === 'qb' || a.p.length < 2 || !a.p.some(out)) return;
        var me = at(a.p, T1), best = null;
        if (K.k === 'run') defs.forEach(function (d) { if (used.indexOf(d) >= 0) return; var q = at(d.p, T1 + 0.5), dd = Math.hypot(q.x - me.x, q.y - me.y); if (dd < 16 && (!best || dd < best.dd)) best = { d: d, dd: dd }; });
        if (best) {
          used.push(best.d); var d = best.d, side = me.y < at(d.p, T1 + 0.5).y ? -0.55 : 0.55, pts = a.p.filter(function (z) { return z[0] <= T1; });
          var reach = T1 + Math.max(0.35, best.dd / 7.5);
          for (var t = reach; t <= S.end + 0.6; t += 0.3) { var q = at(d.p, t); pts.push([t, clamp(q.x - 0.75, 0, 117.4), clamp(q.y + side, 0.8, 52.5)]); }
          a.p = pts; S.poses = S.poses.filter(function (e) { return e.a !== a || e.t1 <= T1; }); P(a, reach - 0.1, 99, 'rblock'); a.blk = d;
        } else a.p.forEach(function (z) { if (z[0] < 90) { z[1] = clamp(z[1], 2.4, 117.4); z[2] = clamp(z[2], 0.8, 52.5); } });
      });
    })();
    if (RL && RL.dn === 4 && !RL.td && !RL.fl && ['run', 'pass', 'sack'].indexOf(RL.t) >= 0 && !((RL.t === 'sack' ? 0 : RL.comp === 0 ? 0 : RL.y || 0) >= RL.tg)) { S.texts.push({ t: S.end + 0.05, s: 'TURNOVER ON DOWNS!', big: true, flash: true, col: '#ff6a5a' }); S.end += 1.1; }   // went for it on fourth and came up short
    S.end = clamp(S.end, 2.6, S.toRet ? 10.2 : 6.4);   // a long return gets the time to go the distance
    // real time: a play takes as long as an NFL play (a pre-snap phase, then the play developing at a believable pace), and the replay is
    // simply played back faster so it still fits the time it was given
    // Prime Vision: the passer's progression as a list of who he is looking at and when. The last read is the man he throws to; the ones before it are the
    // routes furthest from that one (he works across the field to him). A sack has no target: he just keeps working through them.
    if (S.pvPlan) (function (pl) {
      var qb = S.actors.filter(function (a) { return a.o && a.pos === 'qb'; })[0]; if (!qb || !(pl.b > pl.a + 0.15)) return;
      var q0 = at(qb.p, pl.a), ang = function (a) { var w = at(a.p, pl.a + 0.4); return Math.atan2(w.y - q0.y, w.x - q0.x); }, df = function (u, v) { var d = u - v; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
      var rec = S.actors.filter(function (a) { return a.o && a !== pl.tgt && /^(wr|te|rb)$/.test(a.pos || '') && a.p.length > 1; }), tA = pl.tgt ? ang(pl.tgt) : 0;
      var PG = PROG[S.concept] || null, pi = function (a) { if (!PG || !a.rt) return 99; var i = PG.indexOf(a.rt); if (i < 0) i = PG.indexOf(RTAL[a.rt]); return i < 0 ? 99 : i; };
      rec.sort(function (u, v) { return pi(u) - pi(v) || df(ang(v), tA) - df(ang(u), tA); });   // the concept's progression first, then furthest from the throw
      var seq = pl.tgt ? rec.slice(0, Math.max(0, pl.n - 1)).concat([pl.tgt]) : rec.slice(0, Math.max(1, pl.n));
      if (!seq.length) return;
      var w = seq.map(function (a, i) { return i === 0 && seq.length > 1 ? 1.5 - 0.7 * QQ : 1; }), tw = w.reduce(function (m, x) { return m + x; }, 0), t0 = pl.a, reads = [];   // a backup stares down his first read longer
      seq.forEach(function (a, i) { var d = (pl.b - pl.a) * w[i] / tw; reads.push({ a: a, t0: t0, t1: t0 + d }); t0 += d; });
      S.pv = { qb: qb, reads: reads, q: QQ, rel: pl.b, sack: !pl.tgt, prog: !!PG };
    })(S.pvPlan);
    // hard cuts: any receiver or back who changes direction sharply at speed on his route plants, kicks up turf and bursts out of it, whether or not the ball is coming to him
    if (!S.posts) (function () {
      var n0 = 0, imp0 = function (k, t, x, y, a) { (S.imp = S.imp || []).push({ k: k, t: t, x: x, y: y, acts: [a] }); };
      S.actors.forEach(function (a) {
        if (!a.o || !/^(wr|te|rb)$/.test(a.pos || '') || a.p.length < 4 || n0 >= 4 || (S.imp || []).some(function (e) { return /^cut/.test(e.k) && e.acts[0] === a; })) return;
        var hb = S.ball.hold.filter(function (h) { return h[2] === a; })[0], tLim = Math.min(hb ? hb[0] - 0.08 : 99, 4.2);   // on his route, before he has the ball
        for (var i = 1; i < a.p.length - 1; i++) {
          var p0 = a.p[i - 1], p1 = a.p[i], p2 = a.p[i + 1]; if (p1[0] < 0.45 || p1[0] > tLim) continue;
          var d1 = Math.max(.05, p1[0] - p0[0]), d2 = Math.max(.05, p2[0] - p1[0]), vx1 = (p1[1] - p0[1]) / d1, vy1 = (p1[2] - p0[2]) / d1, vx2 = (p2[1] - p1[1]) / d2, vy2 = (p2[2] - p1[2]) / d2, s1 = Math.hypot(vx1, vy1), s2 = Math.hypot(vx2, vy2);
          var kr = a === S.key ? (S.rrq != null ? S.rrq : .4) : .4;   // the better route runner's breaks show up more (a 55 degree cut counts for the best)
          if (s1 < 4.5 - kr || s2 < 3.5 - kr || (vx1 * vx2 + vy1 * vy2) / (s1 * s2) > 0.15 + 0.45 * kr) continue;   // a hard turn, at speed
          imp0(a === S.key ? 'cutk' : 'cut', p1[0], p1[1], p1[2], a); n0++; break;
        }
      });
    })();
    var wall0 = S.end / (S.end > 3.2 ? Math.max(0.78, 1 - (S.end - 3.2) * 0.11) : 1), KK = S.posts ? 1.3 : 1.6, SNAP = S.posts ? 0.9 : 2.5;   // a short look at the formation, then the snap: the time goes to the play itself
    var tf = function (t) { return t >= 90 ? t : SNAP + t * KK; };
    S.actors.forEach(function (a) { var p0 = a.p[0], q = a.p.map(function (z) { return [tf(z[0]), z[1], z[2]]; }); a.p = [[0, p0[1], p0[2]]].concat(q); });
    S.poses.forEach(function (e) { e.t0 = tf(e.t0); e.t1 = tf(e.t1); });
    var preB = S.ball.from && S.ball.fly.length && S.ball.fly[0][0] < 0.001; S.ball.pre = !!preB;
    S.ball.hold.forEach(function (h, i) { h[0] = i || h[0] > 0.01 ? tf(h[0]) : 0; h[1] = tf(h[1]); });
    S.ball.fly.forEach(function (f) { f[0] = tf(f[0]); f[1] = tf(f[1]); });
    if (S.obT != null && S.ball && S.ball.hold && S.ball.hold.length) (function () {   // out of bounds, whatever drew his line: the man with the ball stays inbounds until the whistle and crosses the chalk on it
      var c = S.ball.hold[S.ball.hold.length - 1][2], te = tf(S.obT) + 0.05; if (!c || !c.p || c.p.length < 2) return;
      var aft = c.p.filter(function (z) { return z[0] > te; }), far = aft.length && aft[aft.length - 1][2] < 26.5, lim = far ? 0.9 : 52.4;
      var atT = at(c.p, te); c.p.forEach(function (z) { if (z[0] <= te) z[2] = far ? Math.max(z[2], lim) : Math.min(z[2], lim); });
      if (!c.p.some(function (z) { return Math.abs(z[0] - te) < 0.03; })) { c.p.push([te, atT.x, lim]); c.p.sort(function (a, b) { return a[0] - b[0]; }); }
    })();
    if (S.obT != null && S.ball && S.ball.hold && S.ball.hold.length && QBR && (QBR.awr || 0) >= 78) (function () {   // a heady quarterback going out: he holds the ball out over the line in his inside hand so the spot is as far as the ball got, not his body
      var c = S.ball.hold[S.ball.hold.length - 1][2], te = tf(S.obT) + 0.05; if (!c || !c.o || c.pos !== 'qb' || !c.p || c.p.length < 3) return;
      var far = c.p[c.p.length - 1][2] < 26.5, t0 = te - 0.34, D = 0.55;   // inside hand: going out at the near sideline that is the far arm, at the far sideline the near one
      var q0 = at(c.p, t0); c.p = c.p.filter(function (z) { return z[0] < t0; }).concat([[t0, q0.x, q0.y]], c.p.filter(function (z) { return z[0] > t0; }).map(function (z) { return [z[0], z[1] - D * Math.min(1, (z[0] - t0) / 0.3), z[2]]; }));   // his body a step short, the ball where he would have carried it
      P(c, t0, te + 0.14, far ? 'reachn' : 'reachf');
    })();
    if (S.tdT != null && S.ball && S.ball.hold && !S.fgX && !S.posts && !S.toRet) (function () {   // a touchdown with a man closing on him: he doesn't just jog in. How he finishes depends on where he is and who he is
      var iv = function (t) { return (t - SNAP) / KK; };   // texts and shakes are put in play time below: this runs after the paths were
      var c = S.key || (S.ball.hold[S.ball.hold.length - 1] || [])[2], tc = null, fx = c && c.p && c.p.length ? c.p[c.p.length - 1][1] : 0; if (!c || !c.o || !c.p || c.p.length < 3) return; if (fx < 110.5) return;
      var hc0 = S.ball.hold.filter(function (h) { return h[2] === c; }).pop(), tz = c.p[c.p.length - 1][0]; if (!hc0 || at(c.p, hc0[0]).x >= 109.6) return;   // he has to carry it in: a catch made in the end zone has its own finish
      for (var t9 = hc0[0] + 0.05; t9 < tz; t9 += 0.04) { if (at(c.p, t9).x >= 110) { tc = t9; break; } } if (tc == null || tc < 1) return;
      if (S.poses.some(function (e) { return e.a === c && /dive|leap|lunge/.test(e.p) && e.t1 > tc - 0.6 && e.t0 < tc + 0.3; })) return;   // the play already has its own finish (the sneak, a diving catch)
      var u = at(c.p, tc), dn = 99; S.actors.forEach(function (d) { if (d.o === c.o || !d.p || d.p.length < 2) return; var w = at(d.p, tc); dn = Math.min(dn, Math.hypot(w.x - u.x, (w.y - u.y) * 1.2)); });
      if (dn > 3.2) return;
      var rt = S.hud && S.hud.ppl && S.hud.ppl.main && S.hud.ppl.main.rt || {}, side = u.y < 9 || u.y > 44.3, ux = at(c.p, tc - 0.3);
      var kind = side ? 'pylon' : br('finish', [['stretch', 2], ['over', rt.jmp ? clamp((rt.jmp - 70) / 12, .2, 2) : .6], ['dive', 1]]);
      var t0 = tc - (kind === 'over' ? 0.3 : 0.34), dy = u.y - ux.y, pre = c.p.filter(function (z) { return z[0] < t0; }), aft = c.p.filter(function (z) { return z[0] > tc + 1.0; }), q0 = at(c.p, t0);
      if (kind === 'over') { c.p = pre.concat([[t0, q0.x, q0.y], [tc + 0.15, 111.2, u.y + dy * .4], [tc + 1.0, 111.8, u.y + dy * .5]], aft); P(c, t0, tc + 0.2, 'leap'); S.texts.push({ t: iv(tc), s: 'OVER THE TOP!', until: iv(tc + 0.8) }); }
      else { var lx = kind === 'stretch' ? 110.4 : 111, sy = kind === 'pylon' ? clamp(u.y + (u.y < 26.5 ? -1.2 : 1.2), 0.3, 53) : u.y + dy * .3;
        c.p = pre.concat([[t0, q0.x, q0.y], [tc + 0.04, lx, sy], [tc + 0.28, lx + 0.7, sy], [tc + 1.0, lx + 0.7, sy]], aft);
        P(c, t0, tc + 0.04, kind === 'stretch' ? 'lunge' : 'dive'); P(c, tc + 0.04, tc + 0.7, kind === 'stretch' ? 'down' : 'pile'); P(c, tc + 0.7, tc + 1.0, 'rise');
        if (kind === 'stretch') S.poses.push({ a: c, t0: tc - 0.1, t1: tc + 0.04, p: 'dive', d: 0 });   // the last lunge: he lays out and reaches the ball across
        S.texts.push({ t: iv(tc + 0.05), s: kind === 'pylon' ? 'PYLON DIVE!' : kind === 'stretch' ? 'STRETCHES IT OVER!' : 'DIVES IN!', until: iv(tc + 0.8) }); (S.shake = S.shake || []).push({ t: iv(tc + 0.05), a: .7 }); }
    })();
    (function () {   // one call per moment: the progression shows only when he got off his first read (the read the ball went to), and the broken tackles say it once, then build
      var rd = S.texts.filter(function (x) { return / READ$/.test(x.s); });
      if (rd.length) { var lr = rd[rd.length - 1]; S.texts = S.texts.filter(function (x) { return rd.indexOf(x) < 0 || x === lr && rd.length > 1; }); if (rd.length > 1) { lr.t = rd[1].t; lr.s = 'TO THE ' + lr.s; } }
      var EV = /^(MISSED TACKLE|BROKEN TACKLE|THROUGH THE CONTACT|JUKED|SPIN MOVE|STIFF ARM|TRUCKED|HURDLED HIM)!$/, seen = {}, nE = 0, MORE = ['ANOTHER ONE!', 'STILL UP!', 'CAN\'T BRING HIM DOWN!'];
      S.texts = S.texts.filter(function (x) {
        if (!EV.test(x.s)) return true; nE++; if (nE > 3) return false;
        if (seen[x.s] || nE === 3) x.s = MORE[(nE - 2) % MORE.length]; seen[x.s] = 1; return true;
      });
    })();
    (function () {   // a Madden ability, called out on the man when the play is the thing it is for: the juke for Juke Box, the truck for Freight Train, the deep out for Deep Out Elite, the 50-50 for Double Me, the throw under pressure for Fearless
      var C = RTG && RTG.ab || [], Q = QBR && QBR.ab || [], I = S.abI, out = null, big = S.td || (K.y || 0) >= 15;
      var say = function (L, nm, t, who) { if (!out && t != null && who && L.indexOf(nm) >= 0) out = { s: nm.toUpperCase(), t: t, until: t + 1.5, a: who }; };
      var tx = function (re) { var x = S.texts.filter(function (z) { return re.test(z.s); })[0]; return x ? x.t : null; };
      var key = S.key && S.key.o ? S.key : null;
      ['Ankle Breaker', 'Juke Box', 'Human Joystick', 'Evasive'].forEach(function (n) { say(C, n, tx(/^(JUKED|SPIN MOVE)!$/), key); });
      ['Freight Train', 'Steamroller', 'Tank', 'Bruiser', 'Truzz', 'Backlash'].forEach(function (n) { say(C, n, tx(/^(TRUCKED|BOUNCES OFF|PUT HIM ON THE GROUND)!$/), key); });
      say(C, 'Arm Bar', tx(/^STIFF ARM!$/), key);
      if (I && !K.inc && I.wr === key) {
        var c = S.ctyp, dIn = /^(dig|slant|cross|post|drag|mesh1|mesh2|xdeep|xdeep2|scpost|seam|spot|angle)$/.test(I.rt), dOut = /^(out|corner|flat|wheel|comeback|whip|sccorner|go|fade)$/.test(I.rt), dep = I.air >= 20 ? 'Deep' : I.air >= 10 ? 'Mid' : 'Short';
        if (I.ctb || c === 'leap') { say(C, 'Double Me', I.tc, key); say(C, 'Quick Jump', c === 'leap' ? I.tc - 0.2 : null, key); say(Q, 'High Point Deadeye', c === 'leap' ? I.tt : null, I.qb); }
        if (c === 'dive' || c === 'toe' || c === 'osc') say(C, 'Acrobat', I.tc, key);
        if (I.yac >= 8) say(C, "YAC 'Em Up", I.tc + 0.6, key);
        if (big) { if (dIn || dOut) say(C, dep + ' ' + (dIn ? 'In' : 'Out') + ' Elite', I.tc, key); if (dep === 'Deep') say(C, 'Deep Elite', I.tc, key); }
        if (S.td && I.los >= 90) { say(C, 'Red Zone Threat', I.tc, key); say(Q, 'Red Zone Deadeye', I.tt, I.qb); }
        if (RL && RL.dn === 3 && RL.y >= RL.tg) say(C, '3rd Down Threat', I.tc, key);
        if (I.press) say(Q, 'Fearless', I.tt, I.qb);
        if (S.scram) { say(Q, 'Extender', S.scram, I.qb); say(Q, 'Run & Gun', I.tt, I.qb); say(Q, 'Dashing Deadeye', I.tt, I.qb); }
        if (big) { say(Q, 'Bazooka', I.air >= 45 ? I.tt : null, I.qb); say(Q, 'Long Range Deadeye', I.air >= 35 ? I.tt : null, I.qb); say(Q, 'Dots', I.air >= 20 ? I.tt : null, I.qb); say(Q, 'Lofting Deadeye', I.air >= 20 && /^(go|wheel|fade|corner)$/.test(I.rt) ? I.tt : null, I.qb);
          say(Q, 'Sideline Deadeye', dOut && I.air >= 10 || c === 'toe' ? I.tt : null, I.qb); say(Q, 'Inside Deadeye', dIn && I.air >= 8 ? I.tt : null, I.qb); say(Q, 'Gunslinger', I.bul ? I.tt : null, I.qb); }
      }
      if (out && false) { out.t = Math.max(out.t, 0.4); S.abil = out; }   // (off: the owner did not want the Madden ability tags; the ratings still drive the moves)
    })();
    S.texts.forEach(function (x) { x.t = tf(x.t); if (x.until) x.until = tf(x.until); });
    if (S.abil) { S.abil.t = tf(S.abil.t); S.abil.until = tf(S.abil.until); } if (S.esc) S.esc.t = tf(S.esc.t);
    S.fx.forEach(function (e) { e.t = tf(e.t); }); (S.hits || []).forEach(function (e) { e.t = tf(e.t); }); (S.shake || []).forEach(function (e) { e.t = tf(e.t); });
    if (S.slow) { S.slow.a = tf(S.slow.a); S.slow.b = tf(S.slow.b); }
    if (S.fgX) S.fgX.t = tf(S.fgX.t); if (S.fum) { S.fum.t = tf(S.fum.t); S.fum.rec = tf(S.fum.rec); } (S.misses || []).forEach(function (m) { m.t = tf(m.t); });
    (S.imp || []).forEach(function (e) { e.t = tf(e.t); }); if (S.cue && S.cue.yac != null) S.cue.yac = tf(S.cue.yac);
    if (S.pv) { S.pv.reads.forEach(function (r) { r.t0 = tf(r.t0); r.t1 = tf(r.t1); }); S.pv.rel = tf(S.pv.rel); }
    if (S.pressG) S.pressG.forEach(function (e) { e.t0 = tf(e.t0); e.t1 = tf(e.t1); });
    if (S.down) { S.down.t = tf(S.down.t); if (S.down.up) S.down.up = tf(S.down.up); } ['tdT', 'tkT', 'keyEnd', 'end'].forEach(function (k2) { if (S[k2] != null) S[k2] = tf(S[k2]); });
    if (S.los != null && !S.posts && S.ball && S.ball.hold && S.ball.hold.length && !S.toRet && !S.pick) (function () {   // forward progress: the ball is spotted where it got to, so the furthest the ball gets is the real gain, and never a line the play did not reach
      var c = S.ball.hold[S.ball.hold.length - 1][2]; if (!c || !c.o || !c.p || c.p.length < 2) return;
      var lim = 1e9, tgl = S.real ? S.real.tg : 10, fd = S.texts.some(function (x) { return x.s === 'FIRST DOWN!'; }), sc = S.td || K.two;
      if (!sc) lim = 110 - 0.3;   // tackled at the one is short of the goal line: a fall or a lunge forward never carries the ball over it
      if (!sc && !fd && tgl && S.los + tgl < 110) lim = Math.min(lim, S.los + tgl - 0.3);   // nor past the line to gain on a play that came up short
      var yv = S.real && S.real.y != null ? +S.real.y : K.y, spot = !sc && yv != null && isFinite(yv) && K.k !== 'sack' ? S.los + yv : null;   // where the play really ended
      if (spot != null) lim = Math.min(lim, spot + 0.6);   // the ball rides a little ahead of his feet
      if (lim > 1e8) return;
      var h0 = S.ball.hold[S.ball.hold.length - 1][0], tEnd = c.p[c.p.length - 1][0];
      for (var it = 0, tPrev = -1; it < 3; it++) {
        var mx = -1e9, tM = null, t1 = null; for (var t = Math.max(h0, 0.05); t <= tEnd + 0.01; t += 0.03) { var b = ballAt(S, t); if (!b || b.air) continue; if (b.x > mx) { mx = b.x; tM = t; } if (b.x > lim && t1 == null) t1 = t; }
        if (tM == null) return;
        var D = 0; if (mx > lim + 0.02) D = mx - lim + 0.06; else if (spot != null && spot - mx > 0.6 && tM > h0 + 0.3) { D = -(spot + 0.3 - mx); t1 = tM; }   // too far: pulled back to the spot; short of it: carried on to it
        if (D > 0 && t1 < h0 + 0.3) t1 = h0 + 0.3;   // over it the instant he has it (caught and wrapped up at once): ease him back over the catch
        if (!D || Math.abs(D) > 6 || t1 <= tPrev + 0.05) return; tPrev = t1;   // each pass fixes something later in the play: never the same stretch twice   // only what happens with the ball in hand (a catch made past the spot is the throw's business), and never a jump
        var ts = Math.max(h0 + 0.05, t1 - clamp(Math.abs(D) * 0.2, 0.35, 1.0)), cq = at(c.p, t1), cz = at(c.p, tEnd);
        S.actors.forEach(function (a) {   // he and the men on him (the tackler, the pile) move together, easing in, so the contact still lines up
          if (a.chase || !a.p || a.p.length < 2) return;
          var w1 = at(a.p, t1), wz = at(a.p, tEnd), near = a === c || Math.hypot(w1.x - cq.x, w1.y - cq.y) < 3.5 || Math.hypot(wz.x - cz.x, wz.y - cz.y) < 3;
          if (!near) return; var q0 = at(a.p, ts);
          a.p = a.p.filter(function (z) { return z[0] < ts; }).concat([[ts, q0.x, q0.y]], a.p.filter(function (z) { return z[0] > ts; }).map(function (z) { return [z[0], z[1] - D * Math.min(1, (z[0] - ts) / Math.max(0.05, t1 - ts)), z[2]]; }));
        });
      }
    })();
    S.snap = SNAP; S.tempo = 0.82;   // ONE game speed for every play (it used to stretch with the length of the play): close to real game speed, routes and the pocket have time to develop
    if (S.presnap) S.presnap(SNAP);
    S.scoreT = S.tdT != null ? S.tdT : S.texts.length ? Math.max(S.keyEnd || 0, S.texts.reduce(function (m, x) { return Math.max(m, x.t); }, 0)) : S.end * 0.6;   // when the fantasy score ticks up: the end of the play, never a mid-run call like TRUCKED!
    S.intro = 0;   // straight to the snap (no play-call board)
    if (S.hud && S.hud.fbq && S.hud.fbq.games && S.hud.fb) { S.intro = 3.7 + (S.hud.fbq.pq >= 1 && S.hud.fbq.pq <= 3 && !S.hud.q45 ? 1.7 : 0); S.qcard = 1; }
    else if (S.hud && (S.hud.fb || S.hud.nfl) && S.hud.chg) { S.intro = S.hud.chg.third ? 3.0 : 2.6; S.pcard = 1; }   // the ball changes hands: the possession screen over the field
    else if (S.hud && (S.hud.fb || S.hud.nfl) && S.hud.fbx && S.hud.fbx.two) { S.intro = 2.2; S.twocard = 1; }   // the two-minute warning
    else if (S.hud && S.hud.wh && S.hud.wh.first && S.hud.fb) { S.intro = 2.9; S.whcard = 1; }
    if (S.hud && S.hud.ko && (S.hud.fb || S.hud.nfl) && S.hud.ko.st != null) { S.koT = 2.5; S.intro += S.koT; }   // the kickoff after a score, before the first snap of the drive
    if (S.hud && S.hud.reel && S.hud.reel.list && S.hud.reel.list.length) {   // the catch-up reel, after any card and before the snap
      var RLs = S.hud.reel.list, rt0 = 0.15; var qk = S.hud.reel.quick; RLs.forEach(function (r) { r.t0 = rt0; r.d = r.lock ? (qk ? 0.7 : 0.8) : (qk ? 0.8 : 0.95); rt0 += r.d; });   S.reelT = rt0 + 0.15; S.intro += S.reelT;   // (quicker in the 45-second cut)
    }
    if (S.hud && S.hud.fb && (S.tdT != null || S.fgX) && S.hud.fb.s1 && S.hud.fb.s0 && Math.max(Math.abs(S.hud.fb.s1[0] - S.hud.fb.s0[0]), Math.abs(S.hud.fb.s1[1] - S.hud.fb.s0[1])) >= 2.5) { S.sting = S.end; S.end += 1.5; }   // a score: the scoreboard gets a beat of its own before the next snap   // the two-minute warning, and the Witching Hour begins   // a new Fantasy Bowl quarter: the break card first (the score after the last one, then the window of games ahead)
    // getting up: a man who went down on a play that wasn't a score doesn't lie there until it fades: tacklers push themselves up off the pile one after
    // another (the top of the pile first), then the carrier, all before the play ends
    if (S.down && S.down.dur && !S.down.up) S.end = Math.max(S.end, S.down.t + S.down.dur + 0.9);   // a long fall is seen all the way to the turf
    if (!S.tdT && S.end > 1.5) {
      var upT = S.end - 0.5, ups = 0;
      S.poses.slice().sort(function (m, n) { return (n.p === 'pile2') - (m.p === 'pile2') || m.t0 - n.t0; }).forEach(function (e) {
        if (e.t1 < 99 || !/^(pile|pile2|down|laid|laidf)$/.test(e.p) || upT - e.t0 < 1.15) return;
        var u0 = upT - 0.95 + Math.min(ups++, 3) * 0.14; e.t1 = u0; S.poses.push({ a: e.a, t0: u0, t1: u0 + 0.42, p: e.p === 'pile2' ? 'rise2' : e.p === 'laid' || e.p === 'down' && e.d === 0 ? 'riseb' : 'rise', d: e.d });
      });
      if (S.down && !S.down.up && upT - S.down.t > 1.25) { S.down.up = upT - 0.25; S.poses.push({ a: S.down.a, t0: S.down.up, t1: S.down.up + 0.42, p: S.down.fwd ? 'rise' : 'riseb', d: 0 }); }
    }
    if (hud && hud.fk && hud.side) {   // the Fantasy Bowl's sideline: both benches along the bottom of the picture, his on the left, the other manager's on the right (hockey style), his injured reserve laid out by a medical tent
      S.bench = []; S.tents = []; S.benchX = []; var IRS = [], HURT = [];
      var FL = !S.flip, AX = function (sx) { return FL ? 120 - sx : sx; }, BY0 = FL ? 52.8 : 0.5, tR = S.scoreT != null ? S.scoreT : S.keyEnd != null ? S.keyEnd + 0.3 : S.end * .6, MD = hud.mood || {};
      // the whole sideline moves with the camera (a fixed place in the picture), but the team areas never come inside either 20-yard line
      var SP = 1.9, nIR = ['a', 'b'].reduce(function (m0, k) { return m0 + Math.ceil(Math.min(4, ((hud.side[k] || {}).ir || []).length) / 2); }, 0), nH = ['a', 'b'].reduce(function (m0, k) { return m0 + ((hud.side[k] || {}).hurt || []).length; }, 0);
      var TH = nIR || nH ? (Math.max(1, nIR) * 3.4 + 5) / 2 + (nH ? 2.6 : 0) : 0.6, NB = Math.max.apply(null, ['a', 'b'].map(function (k) { return Math.min(14, ((hud.side[k] || {}).bench || []).length); }));
      var HS = TH + 1 + NB * SP; S.bspan = HS; var bcAt = function (x) { return HS >= 30 ? 60 : clamp(x, 30 + HS, 90 - HS); };
      [['a', 60 - TH - 1, -1], ['b', 60 + TH + 1, 1]].forEach(function (sd) {
        var T = hud.side[sd[0]]; if (!T) return; var n0 = Math.min(14, (T.bench || []).length);
        S.benchX.push([AX(sd[1] - sd[2] * 1.2), AX(sd[1] + sd[2] * n0 * SP)]); S.benchT = (S.benchT || []).concat([{ a: AX(sd[1] - sd[2] * 1.2), b: AX(sd[1] + sd[2] * Math.max(2, n0) * SP), code: T.code, ab: T.ab || '', col: T.col, y: BY0 }]);
        var react = MD.happy ? (MD.happy === sd[0] ? 'up' : MD.big ? 'down' : 'meh') : '';
        var bl = [];   // (this side's bench, in order along the sideline: neighbours high-five on a big play)
        (T.bench || []).slice(0, n0).forEach(function (w, j) {
          var bx = AX(sd[1] + sd[2] * j * SP), a = { o: true, bench: true, pos: w.pos || 'wr', who: w, fbCode: T.code, p: [[0, bx, BY0 + (BY0 < 26 ? 0.9 : -0.9)]] }; S.bench.push(a); bl.push([a, bx]);   // (standing on the field side of the bench)
          var br = rng(hash((w.name || '') + j + (S.offT || '') + sd[0])), tt = -6;
          var face = function (ts) { var bb = ballAt(S, Math.max(0, Math.min(ts, S.end))), dx = bb.x - (bx + bcAt(bb.x + 5) - 60); return Math.abs(dx) < 12 ? (br() < .5 ? 1 : -1) : (br() < .9 ? (dx > 0 ? 1 : -1) : (dx > 0 ? -1 : 1)); };   // watching the ball: all one way when the play is down at one end, a mix when it is in front of them
          var pick = function (L) { return L[Math.floor(br() * L.length)]; };
          S.poses.push({ a: a, t0: -99, t1: tt, p: 'stand', d: face(0) });
          while (tt < 40) {
            var len = 0.7 + br() * 1.3, after = tt >= tR, pz = !after || !react ? pick(['stand', 'stand', 'ready', 'stand', 'clap', 'ready']) : react === 'up' ? pick(['cheer', 'cheer', 'clap', 'point', 'cheer']) : react === 'down' ? pick(['hips', 'helm', 'kneel', 'hips']) : pick(['hips', 'stand', 'stand']);
            if (!after && tt + len > tR && react) len = Math.max(0.2, tR - tt);   // the whole bench reacts together, when the play is decided
            S.poses.push({ a: a, t0: tt, t1: tt + len, p: pz, d: face(tt + len / 2), fc: pz !== 'kneel' && br() < (after ? .35 : .62) ? 'b' : null }); tt += len;   // mostly his back to us, watching the field; now and then turned side-on, following the ball
          }
          S.poses.push({ a: a, t0: tt, t1: 999, p: 'stand', d: face(tt) });
        });
        if (react === 'up') { var h5 = rng(hash('five' + sd[0] + (S.offT || '') + tR)); for (var j5 = 0; j5 + 1 < bl.length; j5 += 2) { if (h5() < (MD.big ? .25 : .6)) continue; var t5 = tR + 0.2 + h5() * 0.6, s5 = bl[j5 + 1][1] > bl[j5][1] ? 1 : -1;
          S.poses.push({ a: bl[j5][0], t0: t5, t1: t5 + 1.1, p: 'five', d: s5 }, { a: bl[j5 + 1][0], t0: t5, t1: t5 + 1.1, p: 'five', d: -s5 }); } }   // the bench goes up together, and the men side by side slap hands
        (T.ir || []).slice(0, 4).forEach(function (w, j) { IRS.push([w, T.code, sd[2], j % 2, Math.floor(j / 2), T.col]); }); (T.hurt || []).forEach(function (w) { HURT.push([w, T.code, sd[2]]); });
      });
      if (IRS.length || HURT.length) {   // the medical tent, at midfield between the benches: a bunk bed for each side's injured reserve (his on the left, the other manager's on the right); a quarterback hurt today lies on the grass beside it
        var inw = BY0 < 26 ? 1 : -1, bunks = [],   /* (toward the field, whichever sideline the benches are on) */ bcol = [], sides = [-1, 1].filter(function (sg) { return IRS.some(function (z) { return z[2] === sg; }); }), slots = [];
        sides.forEach(function (sg) { var nb = 1 + IRS.filter(function (z) { return z[2] === sg; }).reduce(function (m0, z) { return Math.max(m0, z[4]); }, 0); for (var k = 0; k < nb; k++) slots.push([sg, sg < 0 ? nb - 1 - k : k]); });   // his bunks on the left, the other manager's on the right, each side's first nearest the middle
        var BSP = 4.6, nU = slots.length + HURT.length;   // (room for a man lying full length on each cot, and the hurt quarterbacks on the floor inside)
        slots.forEach(function (sl, bi) { var bx = AX(60 + (bi + (HURT.filter(function (z) { return z[2] < 0; }).length) - (nU - 1) / 2) * BSP), z0 = IRS.filter(function (z) { return z[2] === sl[0]; })[0]; bunks.push(bx); bcol.push(z0 ? (z0[5] || '#ffffff') : '#ffffff');
          IRS.filter(function (z) { return z[2] === sl[0] && z[4] === sl[1]; }).forEach(function (z) { var cy = BY0 + inw * (z[3] ? 3.3 : 0.6), a = { o: true, bench: true, ir: 1 + (z[3] || 0), pos: z[0].pos || 'wr', who: z[0], fbCode: z[1], p: [[0, bx, cy]] }; S.bench.push(a); S.poses.push({ a: a, t0: -99, t1: 999, p: 'laid', d: sl[0] < 0 ? 1 : -1 }); }); });
        var hl0 = 0, hr0 = 0; HURT.forEach(function (z, k) { var ui = z[2] < 0 ? hl0++ : nU - 1 - hr0++, hx = AX(60 + (ui - (nU - 1) / 2) * BSP), a = { o: true, bench: true, pos: 'qb', who: z[0], fbCode: z[1], p: [[0, hx, BY0 + inw * 0.4]] }; S.bench.push(a); S.poses.push({ a: a, t0: -99, t1: 999, p: 'laid', d: z[2] < 0 ? -1 : 1 }); });
        S.tents.push({ x: AX(60), y: BY0, n: Math.max(1, nU), sp: BSP, bunks: bunks, bcol: bcol, inw: inw });
      }
    }
    if (hud && hud.nfl && !S.fkz) S.cardTm = [offT, defT];   // (an NFL game's cards: the two teams' own colours)
    var CZ = S.fkz || S.cardTm;
    if (S.koT && CZ) { S.bench = S.bench || []; S.koA = [0, 1, 1, 0, 0, 0, 0, 0].map(function (rcv, i) { var a = { o: true, bench: true, reel: 1, pos: i === 3 ? 'k' : rcv ? 'wr' : 'lb', who: {}, fbCode: CZ[i < 3 ? 0 : 1], p: [[0, -80, -80]], fixed: 1 }; S.bench.push(a); return a; }); S.koA[0].pos = 'rb'; }   // the returner and his two blockers (his colours), the kicker and the coverage (theirs)
    if (S.pcard && hud.chg && /^(int|fum|punt|fgx)$/.test(hud.chg.k || '') && CZ) { S.bench = S.bench || []; var pk9 = hud.chg.k === 'punt' || hud.chg.k === 'fgx'; S.pcA = { o: true, bench: true, reel: 1, pos: pk9 ? 'k' : 'db', who: {}, fbCode: CZ[pk9 ? 1 : 0], p: [[0, -80, -80]], fixed: 1 }; S.bench.push(S.pcA); }   // the possession card's man: the punter or kicker of the side giving it up, or the defender who took it away
    if (S.reelT && hud.reel) { S.bench = S.bench || []; S.reelA = hud.reel.list.map(function (r) { if (r.lock) return null; var a = { o: true, bench: true, reel: 1, pos: r.k === 'qb' ? 'qb' : r.k === 'k' ? 'k' : r.k === 'def' ? 'lb' : r.k === 'run' ? 'rb' : 'wr', who: r.who || {}, fbCode: r.code, p: [[0, -80, -80]], fixed: 1 }; S.bench.push(a); return a; }); }   // the reel's men (kitted in their NFL uniforms like the sideline)
    if (S.tdTail && S.end < S.tdTail) S.end = S.tdTail;   // a score's celebration plays out (and he trots off) before the play is over
    if (hud && hud.fbEnd && !S.vf && S.actors.length) {   // the end of the game: nobody just stops. Safely ahead, the winners take a knee in victory formation and the clock runs out; in a close one the clock hits zero on the last play and they celebrate
      var FE = hud.fbEnd, winO = !hud.fk || hud.fk.o === FE.w, cel = ['cheer', 'dance', 'flex', 'point', 'cheer', 'clap'], sad = ['hips', 'stand', 'hips', 'kneel'];
        var mingle = function (men, M0, MEND, cx0) {   // after the game, the handshake line: both teams and everybody off the bench walk out around the last play's spot and mingle. Rounds of handshakes (a shake, a hug, a high five) across the two teams, a pat or a clap among teammates, and nobody ever stands still for long
          var mr = rng(hash('mingle' + (FE.n || '') + (S.name || ''))), skip = {};
          S.poses.forEach(function (e) { if (e.p === 'laid' && e.t0 === -99) skip[S.bench.indexOf(e.a)] = 1; });
          var crowdA = men.slice();
          (S.bench || []).forEach(function (b, bi) { if (!skip[bi] && !b.reel && !b.ir && b.who && (b.who.name || b.who.nm || b.who.n)) crowdA.push(b); });
          for (var j = crowdA.length - 1; j > 0; j--) { var k = Math.floor(mr() * (j + 1)), tmp = crowdA[j]; crowdA[j] = crowdA[k]; crowdA[k] = tmp; }
          var nG = 1, cent = [[cx0, 26.5]];   // one big blob: everybody walks into the same crowd at midfield, not into separate groups
          var ST = [], tk = function (a) { return a.fbCode || (a.o ? 'o' : 'd'); }, cl = function (v) { return clamp(v, 2, 51.3); };
          crowdA.forEach(function (a, i) {
            var c0 = cent[0], ang = i * 2.4 + (mr() - .5) * 0.6, rad = 0.8 + 0.95 * Math.sqrt(i) + mr() * 0.5, p0 = where(S, a, M0), sx = p0.x + (a.bench && !a.fixed && S.bsh ? S.bsh : 0), sy = p0.y;
            var tx = c0[0] + Math.cos(ang) * rad, ty = cl(c0[1] + Math.sin(ang) * rad), ts = M0 + mr() * 0.7, tA = ts + Math.min(3.2, Math.hypot(tx - sx, ty - sy) / 3.4), path = a.p.filter(function (z) { return z[0] < M0; });
            if (a.bench) a.fixed = true;
            path.push([M0, sx, sy], [ts, sx, sy], [tA, tx, ty]); a.p = path;
            S.poses = S.poses.filter(function (e) { return !(e.a === a && e.t1 > M0 + 0.01 && e.t0 >= M0 - 0.01) && !(e.a === a && e.a.bench && e.t1 > M0); });   // the bench's own scripted watching stops: he walks out
            ST.push({ a: a, x: tx, y: ty, c: tA + 0.15, k: tk(a), home: [tx, ty] });   // (each man mills about his own spot in the crowd)
          });
          var go = function (s, x, y, tMin) { var t0 = Math.max(s.c, tMin || 0), d = Math.hypot(x - s.x, y - s.y), t1 = t0 + Math.max(0.35, d / (1.9 + mr() * 0.8)); s.a.p.push([t0, s.x, s.y], [t1, x, cl(y)]); s.x = x; s.y = cl(y); s.c = t1; return t1; };
          var mill = function (s, until) {   // between handshakes: a step or two around his group, turning to whoever is next to him, a clap or a pat
            while (s.c < until - 0.5) { var r0 = mr(); if (r0 < .55) go(s, s.home[0] + (mr() - .5) * 3.4, s.home[1] + (mr() - .5) * 3.4); else { var d0 = 0.5 + mr() * 0.6; P(s.a, s.c, s.c + d0, r0 < .7 ? 'clap' : r0 < .82 ? 'pat' : r0 < .92 ? 'hips' : 'point', mr() < .5 ? 1 : -1); s.c += d0; } s.c += 0.1 + mr() * 0.35; }
          };
          var R0 = M0 + 1.6, RG = 2.0;
          for (var rd = 0; R0 + rd * RG < MEND - 1.2; rd++) {   // a round: each man pairs off with one from the other side (teammates left over pat each other on the back)
            var RT = R0 + rd * RG, free = ST.filter(function (s) { return s.c < RT + 0.4; });
            free.forEach(function (s) { mill(s, RT); });
            var ka = free.filter(function (s) { return s.k === free[0].k; }), kb = free.filter(function (s) { return s.k !== free[0].k; });
            for (var q = kb.length - 1; q > 0; q--) { var w2 = Math.floor(mr() * (q + 1)), t2 = kb[q]; kb[q] = kb[w2]; kb[w2] = t2; }
            var left = ka.slice(kb.length).concat(kb.slice(ka.length));   // the men with nobody across from them this round: teammates, so they high-five in twos
            for (var lq = 0; lq + 1 < left.length; lq += 2) { var u1 = left[lq], u2 = left[lq + 1], m5x = (u1.x + u2.x) / 2, m5y = cl((u1.y + u2.y) / 2), U1 = u1.x <= u2.x ? u1 : u2, U2 = U1 === u1 ? u2 : u1;
              var e1 = go(U1, m5x - 1.0, m5y, RT), e2 = go(U2, m5x + 1.0, m5y, RT), m5 = Math.max(e1, e2) + 0.05; P(U1.a, m5, m5 + 1.1, 'five', 1); P(U2.a, m5, m5 + 1.1, 'five', -1); U1.c = U2.c = m5 + 1.2; }
            ka.forEach(function (s, n) {
              var o = kb[n]; if (!o) return;
              var mx0 = (s.x + o.x) / 2 + (mr() - .5) * 1.5, my0 = cl((s.y + o.y) / 2 + (mr() - .5) * 1.5), L = s.x <= o.x ? s : o, Rr = L === s ? o : s;
              var r1 = mr(), kind = r1 < .66 ? 'shake' : 'hug', dur = kind === 'hug' ? 1.3 : 1.0,   /* (across the two teams: a handshake or a hug; high fives are for teammates) */ gap = kind === 'hug' ? 0.8 : 1.0;   // (a yard either side: the hands meet in the middle)
              var a1 = go(L, mx0 - gap, my0, RT), b1 = go(Rr, mx0 + gap, my0, RT), meet = Math.max(a1, b1) + 0.05;
              L.c = Rr.c = meet; P(L.a, meet, meet + dur, kind, 1); P(Rr.a, meet, meet + dur, kind, -1); L.c = Rr.c = meet + dur + 0.1;
              if (mr() < .4) { P(L.a, L.c, L.c + 0.5, 'pat', 1); L.c += 0.5; }   // (sometimes a pat on the way off)
            });
          }
          ST.forEach(function (s) { mill(s, MEND + 3); s.a.p.push([MEND + 3.5, s.x, s.y]); });   // and on past the end, so the picture never freezes while it fades
        };
      if (FE.mg >= 3) {
        var E0 = Math.max(S.end + 0.2, S.sting != null ? S.sting + 1.8 : 0), IN = E0 + 0.35, SN = E0 + 1.9, LX = 44;
        S.actors.forEach(function (a) { a.tOut = IN; }); S.texts.forEach(function (x) { if (x.until == null || x.until > IN) x.until = IN; });
        if (S.ball && S.ball.hold) S.ball.hold.forEach(function (h) { if (h[1] > IN) h[1] = IN; });
        var V = function (o, x, y, pos, pz) { var a = A(o, [[0, x, y]], false, pos); a.tIn = IN; a.fbCode = o ? FE.w : FE.l; a.noFant = true; a.who = {}; P(a, IN, SN, pz, o ? 1 : -1); return a; };
        var ol = [-2.6, -1.3, 0, 1.3, 2.6].map(function (dy) { return V(true, LX - 0.7, 26.5 + dy, 'ol', 'crouch'); }), te = [-3.9, 3.9].map(function (dy) { return V(true, LX - 0.9, 26.5 + dy, 'te', 'crouch'); });
        var qbV = V(true, LX - 1.8, 26.5, 'qb', 'uc'), ub = [-1.4, 1.4].map(function (dy) { return V(true, LX - 3.6, 26.5 + dy, 'rb', 'ready'); }), deep = V(true, LX - 8.5, 26.5, 'rb', 'stand');
        var dl = [-2.4, -0.8, 0.8, 2.4].map(function (dy) { return V(false, LX + 0.7, 26.5 + dy, 'dl', 'set'); }), lbs = [-3.5, 0, 3.5].map(function (dy) { return V(false, LX + 4.5, 26.5 + dy, 'lb', 'ready'); }), dbs = [-12, -5.5, 5.5, 12].map(function (dy) { return V(false, LX + 9 + Math.abs(dy) * .2, 26.5 + dy, 'db', 'stand'); });
        var offV = ol.concat(te, [qbV], ub, [deep]), defV = dl.concat(lbs, dbs), ZT = SN + 1.3;
        if (S.ball) { S.ball.hold = (S.ball.hold || []).concat([[IN, SN + 0.05, ol[2]], [SN + 0.05, 99, qbV]]); }
        ol.concat(te).forEach(function (a) { P(a, SN, SN + 0.7, 'pblock', 1); P(a, SN + 0.7, ZT, 'stand', 1); });
        ub.concat([deep]).forEach(function (a) { P(a, SN, ZT, 'stand', 1); });
        P(qbV, SN, SN + 0.2, 'uc', 1); P(qbV, SN + 0.2, ZT + 0.1, 'kneel', 1); P(qbV, ZT + 0.1, ZT + 0.4, 'riseb', 1);
        defV.forEach(function (a, i) { P(a, SN, SN + 0.5, i < 4 ? 'set' : 'ready', -1); P(a, SN + 0.5, ZT, 'stand', -1); });
        offV.forEach(function (a, i) { var z = ZT + 0.12 + (i % 4) * 0.07; P(a, a === qbV ? ZT + 0.4 : z, ZT + 1.5, cel[(i * 3 + 1) % cel.length], i % 2 ? 1 : -1); });   // the clock hits zero: helmets up, hugs, a dance
        defV.forEach(function (a, i) { P(a, ZT + 0.2 + (i % 3) * 0.1, ZT + 1.5, sad[i % sad.length], -1); });
        S.texts.push({ t: E0 + 0.7, s: 'VICTORY FORMATION', until: SN + 0.9 }); S.texts.push({ t: ZT, s: 'FINAL', big: true, noNm: 1, until: ZT + 0.9 }); S.texts.push({ t: ZT + 0.9, s: FE.n + ' WINS!', big: true, noNm: 1, flash: true, col: lum(FE.c || '#ffd23f') > .3 ? FE.c : '#ffd23f' });
        S.vf = { t0: E0 + 0.5, t1: ZT, from: 38, wipe: E0, cut: IN }; S.down = null; S.end = ZT + 5.5;   // (four seconds shorter than it was)
        mingle(offV.concat(defV), ZT + 1.5, ZT + 5.2, LX);
      } else {   // too close to kneel: the last snap runs the clock out, and the winners celebrate where they are
        var T0 = Math.max(S.end - 0.3, S.sting != null ? S.sting + 1.8 : 0);   // (after the last score's sting has had its moment: the celebration never plays under it)
        S.texts.forEach(function (x) { if (x.until == null || x.until > T0 + 0.2) x.until = T0 + 0.2; });   // (the last play's callouts clear for FINAL)
        S.actors.forEach(function (a, i) { var mine = a.o === winO; P(a, T0 + 0.25 + (i % 4) * 0.08, T0 + 1.6, mine ? cel[(i * 5 + 2) % cel.length] : sad[i % sad.length], mine ? (i % 2 ? 1 : -1) : -1); });
        S.texts.push({ t: T0 + 0.3, s: 'FINAL', big: true, noNm: 1, until: T0 + 1.1 }); S.texts.push({ t: T0 + 1.1, s: FE.n + ' WINS!', big: true, noNm: 1, flash: true, col: lum(FE.c || '#ffd23f') > .3 ? FE.c : '#ffd23f' });
        var men9 = S.actors.filter(function (a) { return !a.tIn && !a.bench; }), lx9 = clamp(S.key ? where(S, S.key, Math.max(0, T0 - 0.2)).x : men9.reduce(function (m, a) { return m + where(S, a, Math.max(0, T0 - 0.2)).x; }, 0) / Math.max(1, men9.length), 24, 102);   // (around the man the last play was about, where the camera is)
        S.vf = { t0: S.end - 1.6, t1: T0 + 0.25, from: 6, cut: T0 + 0.2 }; S.end = T0 + 5.4; mingle(men9, T0 + 1.6, T0 + 5.1, lx9);   // (the clock hit zero in a close one: they still shake hands, around where the last play ended)
      }
    }
    if (hud && hud.poEnd && !S.pres) { S.pres = S.end + 0.6; S.end += hud.poEnd.k === 'champ' ? 6 : 2.8; }   // the end of a playoff game: the trophy presentation (the final) or the winner moving on
    if (hud && hud.inj && hud.inj.pre) S.inj = { t: 0.15, u: Math.max(2.2, (S.snap || 2.4) - 0.1), out: hud.inj.out, inn: hud.inj.innN };   // (his last snap is not in this cut: the news comes before the backup's first one)
    else if (hud && hud.inj) {   // the league's QB rule on the field: his quarterback goes down at the end of his last snap, and the backup runs on to take over
      var qb = S.actors.filter(function (a) { return a.o && a.pos === 'qb'; })[0];
      if (qb) {
        if (hud.inj.outW) { qb.who = hud.inj.outW; qb.noFant = true; qb.kit = null; }   // it is his quarterback under center for the snap he goes down on
        var e0 = S.end - 0.3, qp = where(S, qb, e0), side0 = qp.y < 26.6 ? -2.6 : 55.9;
        S.poses.push({ a: qb, t0: e0, t1: e0 + 0.35, p: 'fallf', d: 1 }); S.poses.push({ a: qb, t0: e0 + 0.35, t1: 999, p: 'laid', d: 1 });
        var bk = { o: true, bench: true, fixed: true, pos: 'qb', who: hud.inj.inn, noFant: true, p: [[0, qp.x - 6, side0], [e0 + 0.6, qp.x - 6, side0], [e0 + 2.3, qp.x - 1.4, qp.y + (side0 < 0 ? -1 : 1)], [e0 + 9, qp.x - 1.4, qp.y + (side0 < 0 ? -1 : 1)]] };
        S.bench = (S.bench || []).concat([bk]); S.poses.push({ a: bk, t0: e0 + 2.3, t1: 999, p: 'point', d: 1 });
        S.inj = { t: e0 + 0.5, out: hud.inj.out, inn: hud.inj.innN }; S.end = e0 + 3.6; S.cardT = e0 + 2.9;
      }
    }
    (function () {   // nobody outruns his card: if the real play's yards make a man run faster than his speed rating allows over any stretch, the whole play slows (everyone together, so every catch and hit still lines up)
      var T0 = S.snap || 0, worst = 1;
      S.actors.forEach(function (a) { if (a.bench || a.fixed || a.chase || a.pos === 'ol' || a.pos === 'dl' || !a.p || a.p.length < 2) return;
        var rt = (a.who && a.who.rt) || a.rt || null, sp = rt && rt.spd ? rt.spd : (a.spd || 86), vmax = 6.5 + (sp - 60) * 0.11, P = [];   // (99 speed: about 10.8 yards a second; 85: 9.2)
        for (var tt = T0; tt <= S.end; tt += 0.1) P.push(at(a.p, tt));
        for (var k = 3; k < P.length; k++) { var v = Math.sqrt((P[k].x - P[k - 3].x) * (P[k].x - P[k - 3].x) + (P[k].y - P[k - 3].y) * (P[k].y - P[k - 3].y)) / 0.3 * S.tempo; if (v > 2) worst = Math.max(worst, v / vmax); } });
      if (worst > 1.06) S.tempo /= Math.min(1.1, worst / 1.03);   // (a man never moves faster than he really can, but the play is only ever a touch slower for it: the speed stays even)
    })();
    if (hud && hud.quick && (hud.quick < 1.5 || K.td || S.tdT != null)) { /* (a big moment keeps the same speed as every other play: the every-play cut trims dead time, it never speeds the play up) */
      if (hud.q45 && SNAP > 1.2) S.skip = [0.02, SNAP - 0.9];   // the 45-second cut: straight to the snap, the last play too
      if (hud.q45 && !S.qcard && !S.pcard && !S.koT && !S.reelT && !S.whcard) S.intro *= 0.6;
      if (hud.q45 && !hud.fbEnd) {   // and on to the next one once his card has had its moment
        var ke2 = Math.max(S.keyEnd || 0, S.tdT != null ? S.tdT + 1.6 : 0) || S.end; if (S.end > ke2 + 1.6) { S.end = ke2 + 1.6; S.texts.forEach(function (x) { if (x.until == null || x.until > S.end) x.until = S.end; }); }
      }
    }
    else if (hud && hud.quick) {   // a routine play in the every-play cut: no slow motion or hit-stops, a quicker clock, and off the field soon after the whistle
      S.slow = null; S.noStop = 1; if (S.pcard && !S.koT && !S.reelT) S.intro *= 0.7;   // (and the line-up is cut to a beat before the snap; the possession screen is brief)
      if (SNAP > 1.2) S.skip = [0.02, SNAP - 0.85]; if (hud.q45 && !S.qcard && !S.pcard && !S.koT && !S.reelT && !S.whcard) S.intro *= 0.6;
      var ke = S.keyEnd || S.end; if (S.end > ke + 0.8) { S.end = ke + 0.8; S.texts.forEach(function (x) { if (x.until == null || x.until > S.end) x.until = S.end; }); }
    }
    if (hud && hud.q45 && S.qcard) S.intro *= 0.55;   // (the 45-second cut: the quarter break is a quick beat)
    if (hud && hud.cardOnly) { S.end = Math.min(S.end, 0.35); S.endCard = false; }   // a kickoff or a punt in an NFL game: its card over the field, then a look at the new offense lining up
    (function () {   // last touches, once every path and pose is final
      var fly0 = passFly(S), lyRe = /^(pile|pile2|down|laid|laidf|laidh|fall|fallf|dive)$/, rr = rng(hash('after' + (S.name || '') + S.end.toFixed(2)));
      if (fly0 && !S.posts) { var tr = fly0[0] + 0.35;   // the receivers not thrown to ease off to a jog once the ball is gone (unless the play still needs them: a block, a celebration)
        S.actors.forEach(function (a) { if (!a.o || a === S.key || a.bench || a.blk || a.chase || !/^(wr|te)$/.test(a.pos || '') || !a.p || a.p.length < 2) return;
          if (S.poses.some(function (e) { return e.a === a && e.t1 > tr; })) return; var c0 = at(a.p, tr), np = a.p.filter(function (z) { return z[0] < tr; }).concat([[tr, c0.x, c0.y]]);
          a.p.forEach(function (z) { if (z[0] > tr) { var k = Math.max(0.15, 0.55 - (z[0] - tr) * 0.25); np.push([z[0], c0.x + (z[1] - c0.x) * k, c0.y + (z[2] - c0.y) * k]); } }); a.p = np; });
      }
      if (S.down && S.down.up && S.down.up < S.end - 0.35 && !S.down.fwd && !S.tdT) {   // after the whistle: the man who brought him down offers him a hand up, or lets him know about it
        var car = S.down.a, u = S.down.up, cq = at(car.p, S.down.t), best = null, bd = 3.2;
        S.actors.forEach(function (d) { if (d.o === car.o || d.bench || !d.p || !d.p.length) return; if (S.poses.some(function (e) { return e.a === d && lyRe.test(e.p) && e.t1 > u - 0.6; })) return; var w0 = at(d.p, u - 0.6), dd = Math.hypot(w0.x - cq.x, w0.y - cq.y); if (dd < bd) { bd = dd; best = d; } });
        if (best) { var r0 = rr(), w1 = at(best.p, u - 0.6), sd = w1.x >= cq.x ? 1 : -1;
          if (r0 < .6) { var hx = cq.x + sd * 1.0, hy = cq.y + 0.2; best.p = best.p.filter(function (z) { return z[0] < u - 0.6; }).concat([[u - 0.6, w1.x, w1.y], [u - 0.25, hx, hy]]); S.poses = S.poses.filter(function (e) { return !(e.a === best && e.t1 > u - 0.6); });
            P(best, u - 0.25, u + 0.02, 'help', -sd); P(best, u + 0.02, u + 0.42, 'pull', -sd); P(best, u + 0.42, 99, 'pat', -sd);
            S.poses.forEach(function (e) { if (e.a === car && Math.abs(e.t0 - u) < 0.01 && /^rise/.test(e.p)) e.p = 'riseh'; }); }
          else if (r0 < .8) { S.poses = S.poses.filter(function (e) { return !(e.a === best && e.t1 > u - 0.4); }); P(best, u - 0.4, u + 0.5, 'point', w1.x >= cq.x ? -1 : 1); P(best, u + 0.5, 99, 'stand', w1.x >= cq.x ? -1 : 1); }
        }
      }
      S.poses.slice().forEach(function (e) {   // nobody is left lying on the turf at the whistle unless he only just went down
        if (e.t1 < 99 || e.a.bench || !lyRe.test(e.p) || e.t0 > S.end - 1.3) return; var u2 = Math.max(e.t0 + 0.8, S.end - 1.0);
        if (S.poses.some(function (z) { return z.a === e.a && z !== e && z.t0 >= e.t0 && z.t0 < 99 && /^rise/.test(z.p); })) return;
        e.t1 = u2; S.poses.push({ a: e.a, t0: u2, t1: u2 + 0.45, p: /^(laid|laidh|fall|down)$/.test(e.p) ? 'riseb' : e.p === 'pile2' ? 'rise2' : 'rise', d: e.d }); S.poses.push({ a: e.a, t0: u2 + 0.45, t1: 99, p: 'stand', d: e.d });
      });
    })();
    S.dur = (S.intro + S.end - (S.skip ? S.skip[1] - S.skip[0] : 0) + (S.slow ? (S.slow.b - S.slow.a) * (1 / S.slow.f - 1) : 0) + (S.noStop ? [] : S.imp || []).reduce(function (m, e) { var h = HSTOP[e.k]; return m + (h ? h[0] * (1 / h[1] - 1) : 0); }, 0)) / S.tempo;   // real seconds, intro and slow motion included
    return S;
  }
  function peakFor(air) { return 3 + air * 0.22; }
  // a pass's arc from its hang time, under real gravity: the apex above the line from hand to hands is g T^2 / 8 (T in play seconds, design time x 1.6), in the
  // picture's height units (a man is drawn about 2.4 times taller than the field is deep). A bullet stays on a line, a deep shot climbs, touch (lob) throws get a little extra air
  function arcFor(Td, touch) { var T = Td * 1.6; return Math.max(0.7, 10.7 * T * T / 8 * 2.4 * (touch || 1)); }

  // ---- drawing
  var HELD = 3.0;   // a carried ball sits this high (yards of lift), so a throw leaves the hand where the carry left off
  // PFR's contact charting on this play (laid on the plays by tools/pfr_contact.py), for the man with the ball: where he was first hit (runs),
  // how far he went after, how many tackles he broke and who missed him. null when the play was not charted.
  function contactOf(S, car, RL) {
    if (!RL || !car || !car.o || S.swap || S.pick || (car.role !== 'main' && car !== S.key)) return null;
    var mt = RL.mt || [], bt = RL.bt === true ? 1 : (RL.bt | 0); if (RL.ybc == null && !bt && !mt.length) return null;
    var y = RL.y != null ? RL.y : 0, ybc = RL.ybc != null ? Math.min(RL.ybc, y) : null;
    return { ybc: ybc, yac: ybc != null ? y - ybc : (RL.yac || 0), bt: bt, mt: mt, budget: Math.min(4, bt + mt.length) };
  }
  function ballAt(S, t) {
    var B = S.ball, i;
    if (B.pre && t < B.fly[0][0]) return { x: B.from[0], y: B.from[1], h: B.fly[0][5] != null ? B.fly[0][5] : HELD };
    for (i = 0; i < B.fly.length; i++) {
      var f = B.fly[i]; if (t >= f[0] && t < f[1]) {
        var k = (t - f[0]) / (f[1] - f[0]);
        var e1 = !f[4] && holdAt(B, f[1] + 1e-3) && !flyAt(B, f[1] + 1e-3) ? ballAt(S, f[1] + 1e-3) : null;   // caught: it ends exactly where his hands have it the next instant (up high, on a dive, on the ground)
        var a = f[3] ? { x: f[3][0], y: f[3][1] } : holdAt(B, f[0] - 1e-3) ? posHeld(S, f[0] - 1e-3) : B.from ? { x: B.from[0], y: B.from[1] } : { x: 60, y: 26.5 }, b = f[4] ? { x: f[4][0], y: f[4][1] } : e1 ? e1 : B.to ? { x: B.to[0], y: B.to[1] } : posHeld(S, f[1] + 1e-3);
        var h0 = f[5] != null ? f[5] : HELD, h1 = e1 ? e1.h : f[6] != null ? f[6] : HELD;   // leaves a hand, arrives in a hand, unless the flight says otherwise (off the foot, onto the grass)
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + (f[7] ? 4 * f[7] * k * (1 - k) : 0), h: h0 + (h1 - h0) * k + 4 * f[2] * k * (1 - k), air: true };
      }
    }
    var p = posHeld(S, t); if (p) { var he = holdEnt(B, t); if (he && he[3] != null) return { x: p.x, y: p.y, h: he[3], held: true, snap: true };   // on the turf under the centre's hand
      var hw = handAt(S, t), ha = holdAt(B, t), cp = hw ? null : carryPt(S, ha, t), dd = ha.o ? .6 : -.6; return hw ? { x: p.x - dd + hw.dx, y: p.y, h: hw.h, held: true } : cp ? { x: p.x - dd + cp.dx, y: p.y, h: cp.h, held: true } : { x: p.x, y: p.y, h: HELD, held: true }; }
    return (B.rest ? { x: B.rest[0], y: B.rest[1], h: 0 } : B.to ? { x: B.to[0], y: B.to[1], h: 0 } : { x: 60, y: 26.5, h: 0 });
  }
  // a passer's hand: the ball is gathered at the chest, taken back behind the ear, and let go out in front of the head (the throw pose runs from 0.15 s before release to 0.3 s after)
  var HK = { p: [0, .15, .26, .333, .5, 1], dx: [.5, .3, -.5, .6, .6, .6], h: [2.0, 2.2, 3.5, 3.8, 2.8, 2.0] };
  var RELEASE = 3.8;   // yards: the ball leaves the hand this high
  function handAt(S, t) {
    var a = holdAt(S.ball, t); if (!a) return null;
    var TH = poseIx(S).thr;   // only the throws (built once a scene's poses are set): this runs for every ball draw
    for (var i = 0; i < TH.length; i++) {
      var e = TH[i]; if (e.a !== a || t < e.t0 || t >= e.t1) continue;
      var ph = (t - e.t0) / Math.max(.01, e.t1 - e.t0), j = 0; while (j < HK.p.length - 2 && ph > HK.p[j + 1]) j++;
      var k = clamp((ph - HK.p[j]) / (HK.p[j + 1] - HK.p[j]), 0, 1), dir = a.o ? 1 : -1;
      return { dx: (HK.dx[j] + (HK.dx[j + 1] - HK.dx[j]) * k) * dir, h: HK.h[j] + (HK.h[j + 1] - HK.h[j]) * k };
    }
    return null;
  }
  // a scene's poses indexed by actor and the throws on their own, rebuilt only if poses are added (lookups run several times a frame)
  function riseFix(S, e) {   // what he is getting up from: the pose that laid him there (or the tackle that put him down), so a man face down presses up and one on his back sits up, turned the way he fell
    if (e._rx) return; e._rx = 1; var pv = null; (poseIx(S).by.get(e.a) || []).forEach(function (z) { if (z !== e && /^(laid|laidf|laidh|fall|fallf|pile|pile2|dive|down)$/.test(z.p) && Math.abs(z.t1 - e.t0) < 0.12) pv = z; });
    var fwd = pv ? /^(laidf|fallf|pile|pile2|dive)$/.test(pv.p) : S.down && S.down.a === e.a ? !!S.down.fwd : e.p !== 'riseb';
    if (e.p !== 'riseh') e._rp = !fwd ? 'riseb' : pv && pv.p === 'pile2' ? 'rise2' : pv && /^(laidf|fallf)$/.test(pv.p) ? 'risef' : e.p === 'riseb' ? 'risef' : e.p;
    if (pv && pv.d) e._rd = pv.d; else if (S.down && S.down.a === e.a && e.a._dnD) e._rd = e.a._dnD;
  }
  function poseIx(S) {
    var X = S._pix; if (X && X.n === S.poses.length && X.arr === S.poses) return X;
    X = S._pix = { n: S.poses.length, arr: S.poses, thr: [], by: new Map() };
    S.poses.forEach(function (e) { if (e.p === 'throw') X.thr.push(e); var l = X.by.get(e.a); if (!l) X.by.set(e.a, l = []); l.push(e); });
    return X;
  }
  // what an actor is doing at t: the same rule draw() uses, so the ball can follow his hands
  function poseAt(S, a, t) {
    var r = null; (poseIx(S).by.get(a) || []).forEach(function (e) { if (e.a === a && t >= e.t0 && t < e.t1) { var ph = (t - e.t0) / Math.max(.01, e.t1 - e.t0); r = { p: e.p, t0: e.t0, ph: e.p === 'down' ? Math.max(.001, (t - e.t0) / 0.3) : ph, lift: e.p === 'leap' ? Math.round(Math.sin(Math.PI * ph) * 6 * (e.hi || 1)) : 0 }; } });
    if (S.down && S.down.a === a && t >= S.down.t && !(S.down.up && t >= S.down.up)) r = { p: 'down', ph: (S.down.fwd ? -1 : 1) * Math.max(.001, (t - S.down.t) / (S.down.dur || 0.3)), lift: 0 };
    return r;
  }
  // where the carrier's hands have the ball, as an offset from his feet: up over his head on a leaping catch, and with him as he goes to the ground (the
  // tackled body is the standing rig tipped over about the feet, so the ball turns with it rather than hanging in the air where his chest was)
  function carryPt(S, a, t) {   // (the tipping rig starts at the standing carry point, so a fall or a dive turns the ball smoothly from where it was)
    var q = poseAt(S, a, t); if (!q) return null;
    if (q.p === 'fall' || q.p === 'laid') q = { p: 'down', ph: q.p === 'laid' ? 1 : Math.max(.001, q.ph), lift: 0, t0: q.t0 };
    var d0 = a.o ? 1 : -1, b = a.kit && a.kit.bs || { sx: 1, sy: 1 };
    var hd0 = holdEnt(S.ball, t); if (q.p === 'leap' && hd0 && hd0[0] < q.t0 - 0.05) return { dx: 0.6 * d0, h: HELD + q.lift / SY };   // a hurdle with the ball already tucked: it rises with him
    if ((q.p === 'catch' || q.p === 'leap') && q.ph < .8) { var up = { dx: 0.75 * d0 * b.sx, h: (25 * b.sy + q.lift) / SY }, kq = clamp((q.ph - .45) / .35, 0, 1); kq = kq * kq * (3 - 2 * kq); return { dx: up.dx + (0.6 * d0 - up.dx) * kq, h: up.h + (HELD - up.h) * kq }; }   // both hands up and out in front, then the ball is brought down and tucked (eased, so it never pops from the hands to the hip)
    if (q.p === 'reachn' || q.p === 'reachf') { var rk2 = Math.min(1, q.ph * 3.5); return { dx: (0.6 + 0.55 * rk2) * d0, h: HELD + 0.15 * rk2 }; }   // held out at arm's length
    if (q.p !== 'down' && q.p !== 'dive' && q.p !== 'pile') return null;
    var rot, lift = 0, shift = 0, e1 = Math.min(1, Math.abs(q.ph)), sm = e1 * e1 * (3 - 2 * e1);
    if (q.p === 'down') { rot = (q.ph < 0 ? 1 : -1) * d0 * 1.5 * sm; lift = Math.round(Math.sin(Math.PI * e1) * 3); }
    else if (q.p === 'dive') { var lau = Math.min(1, e1 / .45), lsm = lau * lau * (3 - 2 * lau); rot = d0 * (0.5 + 1.0 * lsm); var dv = Math.round(Math.sin(Math.PI * Math.min(1, e1 / .85)) * 8); shift = d0 * Math.round(3 * Math.max(0, (e1 - .8) / .2)); var cx2 = 0.6 * SX * d0, cy2 = -(HELD * SY), c2 = Math.cos(rot), s2 = Math.sin(rot); return { dx: (cx2 * c2 - cy2 * s2 + shift) / SX, h: Math.max(0.35, (-(cx2 * s2 + cy2 * c2) + dv) / SY) }; }   // the ball goes with the new dive: laid out, lifted by its arc, the skid
    else { rot = d0 * 1.5; shift = d0 * 3; }
    var cx = 0.6 * SX * d0, cy = -(HELD * SY + lift), c = Math.cos(rot), s = Math.sin(rot), px = cx * c - cy * s + shift, py = cx * s + cy * c;
    return { dx: px / SX, h: Math.max(0.35, -py / SY) };
  }
  function flyAt(B, t) { for (var i = 0; i < B.fly.length; i++) if (t >= B.fly[i][0] && t < B.fly[i][1]) return B.fly[i]; return null; }
  function holdEnt(B, t) { for (var i = 0; i < B.hold.length; i++) if (t >= B.hold[i][0] && t < B.hold[i][1]) return B.hold[i]; return null; }
  // our player's arrow only shows once he has the ball (or kicks it, or makes the sack): never before the play tells you who it is
  function hlFrom(S, a) {
    if (a._hlf != null) return a._hlf;
    var f = Infinity; (S.ball && S.ball.hold || []).forEach(function (h) { if (h[2] === a && h[0] < f) f = h[0]; });
    if (f === Infinity) f = a === S.key && S.keyEnd ? S.keyEnd - 0.3 : S.down ? S.down.t : (S.scoreT || S.end || 0);
    return (a._hlf = f);
  }
  function holdAt(B, t) { for (var i = 0; i < B.hold.length; i++) if (t >= B.hold[i][0] && t < B.hold[i][1]) return B.hold[i][2]; return null; }
  function posHeld(S, t) { var a = holdAt(S.ball, t); if (!a) return null; var p = where(S, a, t); return { x: p.x + (a.o ? .6 : -.6), y: p.y }; }
  // where an actor is: on its path, or (a pursuer) closing on the ball from where it lined up
  function where(S, a, t) {
    if (!a.chase) return at(a.p, t, a.pos === 'ol' || a.pos === 'dl');
    var c = a.chase, go = Math.max(0, t - c.r);
    if (!go) return { x: c.x, y: c.y, mv: false, d: 0, v: 0 };
    var b = ballAt(S, Math.max(0, t - 0.3)), dx = b.x - c.x, dy = b.y - c.y, d = Math.sqrt(dx * dx + dy * dy) || 1, run = Math.min(go * c.v, Math.max(0, d - 1.6));
    return { x: c.x + dx / d * run, y: c.y + dy / d * run, mv: run < d - 1.6, d: run, v: run < d - 1.6 ? c.v : 0 };
  }

  // the field, drawn once per scene at full size and then panned: grass in mowed 5-yard bands with a little noise, lines, hash marks,
  // the yard numbers lying on the grass, and the end zones in the teams' colours
  var M = 5;   // yards of sideline drawn beyond each edge of the field

  function blobLayer(fw, fh, seed, cell, thr, paint) {   // lumpy patches (snow drifts, puddles) from two octaves of smooth noise; paint(i, edgeAbove, edgeBelow, n) -> [r,g,b,a] or null
    var sr = seed; function q() { sr = (sr * 16807) % 2147483647; return sr / 2147483647; }
    var gw = Math.ceil(fw / cell) + 2, gh = Math.ceil(fh / cell) + 2, A = [], B = [], i, x, y;
    for (i = 0; i < gw * gh; i++) A.push(q()); for (i = 0; i < (gw * 2) * (gh * 2); i++) B.push(q());
    var smooth = function (t) { return t * t * (3 - 2 * t); };
    var samp = function (G, gw2, c, px, py) { var gx = px / c, gy = py / c, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = smooth(gx - x0), fy = smooth(gy - y0), a = G[y0 * gw2 + x0], b = G[y0 * gw2 + x0 + 1], d = G[(y0 + 1) * gw2 + x0], e = G[(y0 + 1) * gw2 + x0 + 1]; return (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy; };
    var N = new Float32Array(fw * fh); for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) N[y * fw + x] = samp(A, gw, cell, x, y) * .68 + samp(B, gw * 2, cell / 2, x, y) * .32;
    var cv = document.createElement('canvas'); cv.width = fw; cv.height = fh; var cg = cv.getContext('2d'), im = cg.createImageData(fw, fh), d = im.data;
    for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) { var n = N[y * fw + x]; if (n < thr) continue; var up = y > 0 && N[(y - 1) * fw + x] >= thr, dn = y < fh - 1 && N[(y + 1) * fw + x] >= thr, c = paint(n, !up, !dn, x, y); if (!c) continue; var o = (y * fw + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = c[3]; }
    cg.putImageData(im, 0, 0); return cv;
  }

  // ---- end zone paint. The NFL end zone is one recipe with a few things that change team to team. Always: the team's main colour filling the whole zone, its name across it in big
  // outlined letters reading along the sideline, its logo either side of the name, the white goal and end lines, the pylons. What differs: the pattern behind the name (plain, stripes,
  // chevrons, stars, bands), the lettering colours and slant, and the trim (a band along the end line, a line or two inset round the zone). A Fantasy Bowl team's data/fbkit_themes.json
  // `ez` picks each of those from its uniform, so the grass wears the same colours as the kit. (The playoff rounds and the final keep their own paint, as in the NFL postseason.)
  function ezWord(g, nm, cx, cy, rot, ez) {
    var tw = nm.length * 6 + 4, c = document.createElement('canvas'); c.width = tw; c.height = 10; var tg = c.getContext('2d');
    [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].forEach(function (o) { text(tg, nm, tw / 2 + o[0], 2 + o[1], 1, ez.edge || '#000000', true, true); });
    text(tg, nm, tw / 2, 2, 1, ez.ink || '#ffffff', true, true);
    g.save(); g.translate(cx, cy); g.rotate(rot); if (ez.mk === 'ital') g.transform(1, 0, -0.22, 1, 0, 0); g.imageSmoothingEnabled = false; var kz = Math.min(4.5, 228 / tw); g.scale(kz, kz); g.drawImage(c, -tw / 2, -5); g.restore();   // a long name shrinks to fit the zone
  }
  function ezDecal(g, td, cx, cy, rot, ez) {
    var bm = td.decal && td.decal.big, pl = td.pal; if (!bm || !pl) return;
    var c = document.createElement('canvas'); c.width = 13; c.height = 12; var cg = c.getContext('2d'), set = {}, yy, xx;
    for (yy = 0; yy < bm.length; yy++) for (xx = 0; xx < bm[yy].length; xx++) if (bm[yy].charAt(xx) !== '.') set[(xx + 1) + ',' + (yy + 1)] = pl['abcdefgh'.indexOf(bm[yy].charAt(xx))] || '#ffffff';
    cg.fillStyle = ez.edge || '#000000'; Object.keys(set).forEach(function (k) { var q = k.split(',').map(Number); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { if (!set[(q[0] + d[0]) + ',' + (q[1] + d[1])]) cg.fillRect(q[0] + d[0], q[1] + d[1], 1, 1); }); });
    Object.keys(set).forEach(function (k) { var q = k.split(',').map(Number); cg.fillStyle = set[k]; cg.fillRect(q[0], q[1], 1, 1); });
    g.save(); g.translate(cx, cy); g.rotate(rot); g.imageSmoothingEnabled = false; g.drawImage(c, -c.width * 1.5, -c.height * 1.5, c.width * 3, c.height * 3); g.restore();
  }
  function ezPaint(g, x0, y0, w, h, ez, d) {   // d: +1 when the goal line is on the right of this zone, -1 when it is on the left; u runs from the end line (0) to the goal line (w)
    var pc = ez.pc || ez.trim || '#ffffff', tr = ez.trim || pc, U = function (u) { return d > 0 ? x0 + u : x0 + w - u; }, bar = function (u, tk, y, hh) { g.fillRect(d > 0 ? x0 + u : x0 + w - u - tk, y0 + y, tk, hh); }, k, y, x;
    g.fillStyle = pc; g.globalAlpha = .3;
    if (ez.pat === 'stripes') { for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (((x + y) % 18) < 6) g.fillRect(x0 + x, y0 + y, 1, 1); }
    else if (ez.pat === 'chevron') { for (y = 0; y < h; y++) { var off = Math.abs(y - h / 2) * .3; for (k = -1; k < 5; k++) { var u = 8 + k * 18 - off; if (u > -4 && u < w) { g.fillRect(d > 0 ? x0 + Math.max(0, u) : x0 + w - Math.max(0, u) - 5, y0 + y, 5, 1); } } } }
    else if (ez.pat === 'plaid') { for (k = 0; k < h; k += 24) { g.fillRect(x0, y0 + k, w, 5); g.fillRect(x0, y0 + k + 8, w, 1); } for (k = 0; k < w; k += 20) { g.fillRect(x0 + k, y0, 5, h); g.fillRect(x0 + k + 8, y0, 1, h); } }
    else if (ez.pat === 'dots') { g.globalAlpha = .34; for (y = 4; y < h; y += 12) for (x = ((y / 12 | 0) % 2 ? 10 : 4); x < w; x += 12) g.fillRect(x0 + x, y0 + y, 4, 4); }
    else if (ez.pat === 'stars') { g.globalAlpha = .5; var st = [[3, 0], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [1, 5], [2, 5], [4, 5], [5, 5]]; for (y = 14; y < h - 20; y += 36) [8, w - 22].forEach(function (u) { st.forEach(function (p) { g.fillRect(x0 + u + p[0] * 2, y0 + y + p[1] * 2, 2, 2); }); }); }
    else if (ez.pat === 'bolts') { g.globalAlpha = .5; [11, w - 13].forEach(function (u) { for (y = 0; y < h; y++) { var zz = y % 20 < 10 ? (y % 10) * .8 : 8 - (y % 10) * .8; g.fillRect(x0 + u + Math.round(zz), y0 + y, 2, 1); } }); }
    else if (ez.pat === 'staff') { g.globalAlpha = .6; for (k = 0; k < 5; k++) g.fillRect(x0 + w / 2 - 14 + k * 7, y0, 1, h); }
    else if (ez.pat === 'flames') { g.globalAlpha = .7; for (y = 0; y < h; y += 12) { var fh = 14 + (y * 7 % 11); for (k = 0; k < fh; k++) { var fw = Math.round((fh - k) * 6 / fh); if (fw > 0) g.fillRect(d > 0 ? x0 + 5 + k : x0 + w - 5 - k - 1, y0 + y + 6 - fw / 2 + (k % 2 ? 0 : 0), 1, fw); } } }
    else if (ez.pat === 'speed') { g.globalAlpha = .5; var sd = 11; for (k = 0; k < 26; k++) { sd = (sd * 16807) % 2147483647; var sy = sd % h, sl = 12 + (sd >> 8) % 26, su = (sd >> 4) % Math.max(1, w - sl); g.fillRect(x0 + su, y0 + sy, sl, 1); } }
    else if (ez.pat === 'bands') { g.globalAlpha = 1; g.fillStyle = pc; bar(w * .62, 6, 0, h); g.fillStyle = '#ffffff'; bar(w * .62 + 8, 2, 0, h); }
    g.globalAlpha = 1; g.fillStyle = tr;
    if (ez.bdr === 'inset' || ez.bdr === 'double') { [3, 7].slice(0, ez.bdr === 'double' ? 2 : 1).forEach(function (o) { g.fillRect(U(o) - (d > 0 ? 0 : 1), y0 + o, 1, h - 2 * o); g.fillRect(x0 + o, y0 + o, w - 2 * o, 1); g.fillRect(x0 + o, y0 + h - o - 1, w - 2 * o, 1); }); }
    else if (ez.bdr === 'ends') { bar(0, 6, 0, h); g.fillStyle = '#ffffff'; bar(8, 1, 0, h); }
  }
  function field(S) {
    var fw = Math.ceil(130 * SX), fh = Math.ceil((53.3 + 2 * M) * SY), cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
    var g = cv.getContext('2d'), X = function (x) { return Math.round((x + 5) * SX); }, Y = function (y) { return Math.round((y + M) * SY); };
    var WX = S.hud && S.hud.wx || {}, TURF = !!WX.turf, SNOW = WX.k === 'snow', SEA = S.hud && S.hud.season || null, SS = SEA && !WX.dome ? SEA.s : '';
    var GR = TURF ? null : ({ summer: ['#428a2f', '#63aa43', '#6db54d'], late: ['#3e7430', '#5a9341', '#639d47'], winter: ['#3d6a31', '#58884a', '#5f9150'] })[SS] || ['#3f7a2e', '#5d9c3f', '#67a848'];   // the grass through the season: lush in September, tired and dull by December (turf never changes)
    g.fillStyle = TURF ? '#2f6e32' : GR[0]; g.fillRect(0, 0, fw, fh);
    for (var yd = 0; yd < 120; yd += 5) {   // grass is mown in wide light and dark bands; artificial turf is flatter, with a finer weave
      g.fillStyle = TURF ? ((yd / 5) % 2 ? '#3f8a3f' : '#46934a') : (yd / 5) % 2 ? GR[1] : GR[2]; g.fillRect(X(yd), Y(0), X(yd + 5) - X(yd), Y(53.3) - Y(0)); }
    if (!TURF && (SS === 'late' || SS === 'winter')) {   // a season of football on it: the middle of the field worn to dirt between the hashes, worst at midfield
      var sw0 = 7, rq = function () { sw0 = (sw0 * 16807) % 2147483647; return sw0 / 2147483647; }, wn = SS === 'winter' ? 1400 : 600;
      for (var wi = 0; wi < wn; wi++) { var wx = 30 + rq() * 60, wy = 18 + rq() * 17.3, wk0 = 1 - Math.abs(wx - 60) / 30; if (rq() > wk0 * 0.9) continue; g.fillStyle = rq() < .5 ? '#7a6a45' : '#6d6040'; g.globalAlpha = 0.25 + rq() * 0.35; g.fillRect(X(wx), Y(wy), 2, 1); }
      g.globalAlpha = 1;
    }
    if (!TURF && SS === 'winter' && SEA.t != null && SEA.t <= 34) {   // frost along the sidelines on a freezing day
      var fz = 3; for (var fi2 = 0; fi2 < 900; fi2++) { fz = (fz * 48271) % 2147483647; var fxx = (fz % 1000) / 1000 * 120, fz2 = (fz >> 10) % 1000 / 1000, fyy = fz2 < .5 ? fz2 * 6 : 53.3 - (fz2 - .5) * 6; g.fillStyle = '#e8f2ff'; g.globalAlpha = 0.18; g.fillRect(X(fxx), Y(fyy), 1, 1); }
      g.globalAlpha = 1;
    }
    if (TURF) { g.fillStyle = '#00000012'; for (var ty0 = Y(0); ty0 < Y(53.3); ty0 += 3) g.fillRect(X(0), ty0, X(120) - X(0), 1); g.fillStyle = '#ffffff10'; for (var tx0 = X(0); tx0 < X(120); tx0 += 24) g.fillRect(tx0, Y(0), 1, Y(53.3) - Y(0)); }
    [[0, S.fkz && !S.home ? colors(S.fkz[S.flip ? 1 : 0]) : S.home ? colors(S.home) : S.flip ? S.def : S.off], [110, S.fkz && !S.home ? colors(S.fkz[S.flip ? 0 : 1]) : S.home ? colors(S.home) : S.flip ? S.off : S.def]].forEach(function (z) {   // end zones, with diagonal stripes: the home team's at both ends
      var EZs0 = S.fkz && S.home && EZ[S.home] || null; g.fillStyle = EZs0 && EZs0.bg || z[1][0]; g.fillRect(X(z[0]), Y(0), X(z[0] + 10) - X(z[0]), Y(53.3) - Y(0));
      var x0 = X(z[0]), w = X(z[0] + 10) - x0, h = Y(53.3) - Y(0);
      var PT0 = S.hud && S.hud.poT;
      if (PT0 && PT0.k === 'champ') {   // the final, dressed like a bowl game: an argyle of diamonds and a gold frame round the end zone
        g.fillStyle = '#ffffff16'; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { var dx = Math.abs(((xx + 8) % 16) - 8), dy = Math.abs(((yy + 12) % 24) - 12); if (dx / 8 + dy / 12 < 0.55) g.fillRect(x0 + xx, Y(0) + yy, 1, 1); }
        g.fillStyle = '#00000022'; for (var yy2 = 0; yy2 < h; yy2 += 2) for (var xx2 = 0; xx2 < w; xx2++) if (((xx2 + yy2) % 32) === 0 || ((xx2 - yy2 + 3200) % 32) === 0) g.fillRect(x0 + xx2, Y(0) + yy2, 1, 2);
        g.fillStyle = '#e8c14a'; g.fillRect(x0 + 2, Y(0) + 2, w - 4, 2); g.fillRect(x0 + 2, Y(53.3) - 4, w - 4, 2); g.fillRect(x0 + 2, Y(0) + 2, 2, h - 4); g.fillRect(x0 + w - 4, Y(0) + 2, 2, h - 4);
        g.fillStyle = '#fff3b0'; g.fillRect(x0 + 2, Y(0) + 2, w - 4, 1);
      } else if (PT0) {   // the other playoff rounds: a checkerboard, the old college end zone
        g.fillStyle = '#ffffff22'; for (var cy0 = 0; cy0 < h; cy0 += 8) for (var cx0 = 0; cx0 < w; cx0 += 8) if (((cx0 + cy0) / 8) % 2 === 0) g.fillRect(x0 + cx0, Y(0) + cy0, Math.min(8, w - cx0), Math.min(8, h - cy0));
        g.fillStyle = '#d0d4da'; g.fillRect(x0 + 2, Y(0) + 2, w - 4, 1); g.fillRect(x0 + 2, Y(53.3) - 3, w - 4, 1);
      } else if (EZs0) { ezPaint(g, x0, Y(0), w, h, EZs0, z[0] === 0 ? 1 : -1);   // a regular-season game: the home team's own end zone paint (below)
      } else { g.fillStyle = '#ffffff1c'; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (((xx + yy) % 14) < 4) g.fillRect(x0 + xx, Y(0) + yy, 1, 1); }
    });
    [[0, S.fkz ? S.homeN || S.fkn[S.flip ? 1 : 0] : S.home || (S.flip ? S.defT : S.offT), -Math.PI / 2], [110, S.fkz ? S.homeN || S.fkn[S.flip ? 0 : 1] : S.home || (S.flip ? S.offT : S.defT), Math.PI / 2]].forEach(function (z) {   // the team's name painted in its end zone, with its logo either side
      var nm = String(z[1] || ''), tw = nm.length * 6 + 2, tcv = document.createElement('canvas'); tcv.width = tw; tcv.height = 7; var EZw = S.fkz && S.home && EZ[S.home] || null, PTz = S.hud && S.hud.poT;
      if (EZw && !PTz) ezWord(g, String(EZw.nick || nm), (X(z[0]) + X(z[0] + 10)) / 2, (Y(0) + Y(53.3)) / 2, z[2], EZw);   // his own lettering: fill, outline and slant
      else { text(tcv.getContext('2d'), nm, tw / 2, 1, 1, '#ffffffe6', true, true);
      g.save(); g.translate((X(z[0]) + X(z[0] + 10)) / 2, (Y(0) + Y(53.3)) / 2); g.rotate(z[2]); g.imageSmoothingEnabled = false; g.scale(4.5, 4.5); g.drawImage(tcv, -tw / 2, -3.5); g.restore(); }
      if (EZw && !PTz && EZw.decal !== false && FBTS[S.home] && FBTS[S.home].decal) [7.5, 45.8].forEach(function (yy) { ezDecal(g, FBTS[S.home], (X(z[0]) + X(z[0] + 10)) / 2, Y(yy), z[2], EZw); });   // his helmet decal either side of the name, as the NFL puts its logo
      var PT1 = S.hud && S.hud.poT, TRz = PT1 && ptro(S, function () { S.fieldImg = null; });
      if (PT1 && TRz && TRz.ok) {   // in the playoffs the end zone carries the round, and in the final the trophy either side of the name
        var sub = PT1.nit ? 'NIT CHAMPIONSHIP PLAYOFFS' : PT1.k === 'champ' ? (PT1.yr ? PT1.yr + ' ' : '') + 'DTF CLUB CHAMPIONSHIP' : 'DTF CLUB ' + PT1.label, sw = sub.length * 6 + 2, scv = document.createElement('canvas'); scv.width = sw; scv.height = 7; text(scv.getContext('2d'), sub, sw / 2, 1, 1, PT1.k === 'champ' ? '#ffe27a' : '#ffffffd0', true, true);
        g.save(); g.translate(X(z[0]) + (X(z[0] + 10) - X(z[0])) * (z[0] ? 0.82 : 0.18), (Y(0) + Y(53.3)) / 2); g.rotate(z[2]); g.imageSmoothingEnabled = false; g.scale(1.6, 1.6); g.drawImage(scv, -sw / 2, -3.5); g.restore();
        if (PT1.k === 'champ') { var tw3 = TRz.cookie ? 13 : 7, tc3 = document.createElement('canvas'); tc3.width = tw3; tc3.height = 13; tc3.getContext('2d').drawImage(TRz.img, 0, 0, tw3, 13); [8.5, 44.8].forEach(function (yy) { g.save(); g.translate((X(z[0]) + X(z[0] + 10)) / 2, Y(yy)); g.rotate(z[2]); g.imageSmoothingEnabled = false; g.globalAlpha = .9; g.drawImage(tc3, -tw3 * 1.5, -19.5, tw3 * 3, 39); g.restore(); }); }
      }
      var L = S.fkz ? null : LOGOS[z[1]]; if (L && L.ok) [7.5, 45.8].forEach(function (yy) { var im = chunky(L, 24, 2); g.save(); g.translate((X(z[0]) + X(z[0] + 10)) / 2, Y(yy)); g.rotate(z[2]); g.drawImage(im, -im.width / 2, -im.height / 2); g.restore(); });   // turned with the wordmark, like the paint
    });
    var HL = S.home && LOGOS[S.home]; if (HL && HL.ok) { var hm = chunky(HL, 44, 2); g.globalAlpha = S.fkz ? .4 : .7;   /* paint on the grass, under the play */ g.drawImage(hm, X(60) - hm.width / 2, Y(26.65) - hm.height / 2); if (S.fkz && TINI[S.home]) { var mi = String(TINI[S.home]).toUpperCase(), mic = (TEAMC[S.home] || ['#ffffff'])[0]; g.globalAlpha = .34; [-1, 1].forEach(function (sd) { text(g, mi, X(60) + sd * (hm.width / 2 + 10 + mi.length * 10), Y(26.65) - 10, 4, lum(mic) < .2 ? '#f4f4ee' : mic, true, true); }); } g.globalAlpha = 1; }   // the home logo at midfield (the Fantasy Bowl: his initials either side, college style)
    var rnd = 7; function r() { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }
    for (var n = 0; n < fw * fh / 9; n++) { g.fillStyle = r() < .5 ? '#00000014' : '#ffffff12'; g.fillRect(Math.floor(r() * fw), Math.floor(r() * fh), 1, 1); }
    g.fillStyle = '#f4f4ee';
    g.fillRect(X(0), Y(0) - 2, X(120) - X(0), 2); g.fillRect(X(0), Y(53.3), X(120) - X(0), 2); g.fillRect(X(0) - 1, Y(0), 2, Y(53.3) - Y(0)); g.fillRect(X(120) - 1, Y(0), 2, Y(53.3) - Y(0));
    for (yd = 10; yd <= 110; yd += 5) g.fillRect(X(yd), Y(0), yd % 10 ? 1 : 2, Y(53.3) - Y(0));
    for (yd = 11; yd < 110; yd++) if (yd % 5) [[0.5, 2], [23.3, 3], [29.4, 3], [52.5, 2]].forEach(function (h) { g.fillRect(X(yd), Y(h[0]), 1, h[1]); });
    [35, 85].forEach(function (q) {   // the quarter-field logos sit on each side of the field at the 25s, between the numbers and the hash marks, not down the middle; in the playoffs the DTF club trophy is that logo
      var L = S.home && LOGOS[S.home], TR = S.hud && S.hud.po && ptro(S, function () { S.fieldImg = null; });
      if (S.fkz && !(S.hud && S.hud.poT)) { fbTiles(S, q, X, Y, g); return; }   // the Fantasy Bowl: the hub's other tiles, a different few each game (a playoff game: the trophy)
      if (S.hud && S.hud.po) { if (TR && TR.ok) {
        if (!TR.big) { var tw2 = TR.cookie ? 17 : 9, tc2 = document.createElement('canvas'); tc2.width = tw2; tc2.height = 17; tc2.getContext('2d').drawImage(TR.img, 0, 0, tw2, 17); var up = document.createElement('canvas'); up.width = tw2 * 3; up.height = 51; var ug = up.getContext('2d'); ug.imageSmoothingEnabled = false; ug.drawImage(tc2, 0, 0, tw2 * 3, 51); TR.big = up; }
        var CH = S.hud.poT && S.hud.poT.k === 'champ'; [15.5, 37.8].forEach(function (yy) { if (CH) { g.globalAlpha = .45; g.fillStyle = '#e8c14a'; for (var ra = 0; ra < 360; ra += 4) { var rr0 = ra * Math.PI / 180; g.fillRect(Math.round(X(q) + Math.cos(rr0) * 22), Math.round(Y(yy) + Math.sin(rr0) * 30), 2, 2); } } g.globalAlpha = .85; g.drawImage(TR.big, X(q) - TR.big.width / 2, Y(yy) - TR.big.height / 2); }); g.globalAlpha = 1;   // (in the final, a gold ring round it)
      } }
      else if (L && L.ok) { var im = chunky(L, 15, 2); g.globalAlpha = .42; [15.5, 37.8].forEach(function (yy) { g.drawImage(im, X(q) - im.width / 2, Y(yy) - im.height / 2); }); g.globalAlpha = 1; }
    });
    if (SNOW) {   // snow: lumpy white drifts over the turf, thicker toward the sidelines, grey where they overhang
      var sl = blobLayer(fw, fh, 5, 22, .6, function (n, top, bot) { return bot ? [196, 208, 228, 255] : top ? [255, 255, 255, 255] : n > .74 ? [250, 252, 255, 255] : [236, 242, 252, 255]; });
      g.globalAlpha = .96; g.drawImage(sl, 0, 0); g.globalAlpha = 1;
      g.fillStyle = '#e8eefa'; g.fillRect(X(0) - 6, Y(0) - 8, X(120) - X(0) + 12, 6); g.fillRect(X(0) - 6, Y(53.3) + 3, X(120) - X(0) + 12, 6);
    }
    if (WX.k === 'rain' || WX.k === 'storm') {   // standing water: dark patches with a bright rim
      var pl = blobLayer(fw, fh, 9, 12, .8, function (n, top, bot) { return top ? [170, 200, 228, 235] : bot ? [40, 66, 96, 230] : [58, 92, 128, 215]; });
      g.globalAlpha = .75; g.drawImage(pl, 0, 0); g.globalAlpha = 1; g.fillStyle = '#10203a22'; g.fillRect(0, 0, fw, fh);
    }
    for (var dx0 = X(0); dx0 < X(120); dx0 += 10) { g.fillStyle = '#f4f4ee'; g.fillRect(dx0, Y(-0.9), 6, 1); g.fillRect(dx0, Y(54.2), 6, 1); g.fillStyle = '#e6c23a'; g.fillRect(dx0 + 3, Y(-1.5), 6, 1); g.fillRect(dx0 + 3, Y(54.8), 6, 1); }   // the white and yellow dashed lines beyond the sideline
    [0, 10, 110, 120].forEach(function (cq) { [Y(-2.1), Y(55.4)].forEach(function (cyy) { g.fillStyle = '#f0731a'; g.fillRect(X(cq), cyy, 4, 3); g.fillStyle = '#c4570d'; g.fillRect(X(cq) + 3, cyy, 1, 3); g.fillStyle = '#ffffff'; g.fillRect(X(cq) + 1, cyy + 1, 2, 1); }); });   // pylons at the corners of both end zones, where the goal lines and end lines meet the sidelines
    var HC = colors(S.home || S.offT), VC = colors(S.vis || S.defT);
    var hh0 = S.hud && S.hud.fk ? S.hud.fkh : null, HSC = hh0 ? colors(hh0) : null; if (HSC) HC = HSC;   // the Fantasy Bowl: the home manager's crowd
    var VSC = hh0 ? colors(S.hud.fk.o === hh0 ? S.hud.fk.d : S.hud.fk.o) : S.vis ? VC : ['#9a9aa6', '#55555f'], AWY = [Math.round(fw * 0.6), Math.round(fw * 0.78)];   // the visitors' section: a block of the stands in the other side's colours
    [[0, VC], [1, HC]].forEach(function (z) {   // the benches: the visitors on the far sideline, the home team on the near one, the same whichever way the ball is going
      var zi = z[0], br = 5 + zi; function bq() { br = (br * 16807) % 2147483647; return br / 2147483647; }
      [[22, 46], [74, 98]].forEach(function (rg) { var yy = zi ? Y(54.1) : Y(-1.3); g.fillStyle = '#1a1a22'; g.fillRect(X(rg[0]), yy, X(rg[1]) - X(rg[0]), 3);
        for (var bx = rg[0]; bx < rg[1]; bx += 1.1) { var sk0 = bq(); g.fillStyle = sk0 < .7 ? z[1][0] : z[1][1] || '#ddd'; g.fillRect(X(bx), yy, 3, 3); g.fillStyle = '#d9a77a'; g.fillRect(X(bx), yy - 1, 3, 1);
          if (bq() < .45) { g.fillStyle = z[1][0]; g.fillRect(X(bx), yy - 4, 3, 2); g.fillStyle = '#d9a77a'; g.fillRect(X(bx) + 1, yy - 2, 1, 1); } } });   // some of the bench are up on their feet
      var cy = zi ? Y(54.1) + 3 : Y(-1.3) - 5; g.fillStyle = '#111'; g.fillRect(X(58), cy, 4, 4); g.fillStyle = '#f4f4ee'; g.fillRect(X(58), cy - 1, 4, 1);   // the head coach on the sideline, headset and white cap
    });
    // yard numbers, read from the sidelines (turned on their side) like painted ones
    for (yd = 20; yd <= 100; yd += 10) {
      var num = String(Math.min(yd - 10, 110 - yd)), tc = document.createElement('canvas'); tc.width = 40; tc.height = 9; var tg = tc.getContext('2d');
      text(tg, num, 20, 2, 1, '#f4f4eecc', true, true);
      [[8, Math.PI / 2], [45.3, -Math.PI / 2]].forEach(function (q) { g.save(); g.translate(X(yd), Y(q[0])); g.rotate(q[1]); g.scale(3, 3); g.drawImage(tc, -20, -4); g.restore(); });
    }
    // the stands: a dark wall and rows of fans in both sidelines' margins
    [[0, Y(-1.4)], [Y(54.7), fh]].forEach(function (z, zi) {
      g.fillStyle = WX.dome ? '#232a3c' : '#16161f'; g.fillRect(0, z[0], fw, z[1] - z[0]);
      if (WX.dome) { g.fillStyle = '#ffffff14'; for (var rx = 0; rx < fw; rx += 18) g.fillRect(rx, z[0], 1, z[1] - z[0]); g.fillStyle = '#ffd23f40'; g.fillRect(0, zi ? z[0] + 2 : z[1] - 5, fw, 1); }   // under a roof: steel ribs and a ribbon board
      var sr = 11; function q() { sr = (sr * 16807) % 2147483647; return sr / 2147483647; }
      var SUMW = ['#f4f4f4', '#ffe9a8', '#bfe3ff', '#f4f4f4'], WINC = ['#2a2d3a', '#3b2f2a', '#1f2a3a', '#4a1f24'];   // what the crowd wears: white tees in September, dark coats and wool hats in December
      for (var ai = 46; ai < fw; ai += 112) { g.fillStyle = '#2c2c38'; g.fillRect(ai, z[0], 4, z[1] - z[0]); g.fillStyle = '#3c3c4a'; for (var st = z[0] + 1; st < z[1] - 3; st += 2) g.fillRect(ai, st, 4, 1); }   // the aisles: stairs between the sections
      for (var yy = z[0] + 2; yy < z[1] - 3; yy += 5) for (var xx = 0; xx < fw; xx += 4) { if ((xx - 46 + 112) % 112 < 4) continue; var inA = xx >= AWY[0] && xx < AWY[1], SC = inA ? VSC : HC; if (q() < .85) { var sh0 = q() < (inA ? .75 : .55) ? (q() < .7 ? SC[0] : SC[1] || '#ddd') : STANDS[Math.floor(q() * STANDS.length)];
        if (SS === 'summer' && q() < .35) sh0 = SUMW[Math.floor(q() * SUMW.length)]; else if (SS === 'winter' && q() < .4) sh0 = WINC[Math.floor(q() * WINC.length)]; else if (SS === 'fall' && q() < .15) sh0 = ['#b5651d', '#7a5230', '#c8a165'][Math.floor(q() * 3)];
        g.fillStyle = sh0; g.fillRect(xx, yy, 3, 2); g.fillStyle = SS === 'winter' && q() < .5 ? (q() < .6 ? HC[0] : '#2a2a2a') : SS === 'late' && q() < .2 ? HC[0] : '#d9a77a'; g.fillRect(xx, yy - 1, 3, 1); } }
      g.fillStyle = zi ? '#00000055' : '#00000033'; g.fillRect(0, zi ? z[0] : z[1] - 3, fw, 3);
      var ry = zi ? z[0] + 3 : z[1] - 4; for (var rx2 = 0; rx2 < fw; rx2 += 2) { var inA2 = rx2 >= AWY[0] && rx2 < AWY[1], rc = inA2 ? VSC : HC; g.fillStyle = (rx2 >> 3) % 2 ? rc[0] : shade(rc[0], 1.35); g.fillRect(rx2, ry, 2, 1); }   // the ribbon board along the front of the stands, in each section's colours
    });
    return { cv: cv, X: X, Y: Y, away: AWY, ry: Y(-1.4) - 4 };
  }

  var SKIN = ['#f0c8a0', '#e0ac69', '#c68642', '#a86b3c', '#8d5524', '#5c3a1e'];   // lightest to darkest, the index data/skin.json uses
  var NUMS = { qb: [1, 19], sf: [20, 39, 40, 49], rb: [20, 39], wr: [10, 19, 80, 89], te: [80, 89, 40, 49], ol: [60, 79], dl: [90, 99, 70, 79], lb: [50, 59, 40, 49], db: [20, 39, 40, 49], k: [1, 19] };
  function numFor(pos, o, used, r) {   // a number that fits the position, not worn twice on a team
    var rg = NUMS[pos] || NUMS.wr, n, tries = 0;
    do { var k = Math.floor(r() * (rg.length / 2)) * 2; n = rg[k] + Math.floor(r() * (rg[k + 1] - rg[k] + 1)); } while (used[n] && ++tries < 12);
    used[n] = 1; return n;
  }
  var JDIG = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 3, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7] };
  var SHADEC = {}, SHADEN = 0;
  function shade(hex, k) {   // darker (k < 1) or lighter (k > 1), hue-shifted the way pixel artists ramp a colour: shadows lean cool (toward blue), highlights lean warm (toward yellow). Remembered: it is asked for the same few colours every frame
    var key = hex + k, hit = SHADEC[key]; if (hit) return hit; if (++SHADEN > 4000) { SHADEC = {}; SHADEN = 0; }
    return (SHADEC[key] = shade0(hex, k));
  }
  function shade0(hex, k) {
    var n = parseInt(hex.slice(1, 7), 16), d = Math.abs(k - 1), wm = [1, .96, .82], cl = [.92, .97, 1.12];
    var c = [n >> 16, n >> 8 & 255, n & 255].map(function (v, i) { return Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) * wm[i] : v * k * (1 + (cl[i] - 1) * Math.min(1, d * 1.6))))); });
    return '#' + c.map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  // build: a named player's real height and weight (data/builds.json) set his width and height; everyone else gets the build of his position
  // a build: height scales the sprite; weight goes into the body itself, not a stretch of the whole figure (which widened the helmet): bulk thickens the torso and pads,
  // and the big men (linemen, or anyone that heavy) carry a belly, as in Retro Bowl. Skill players stay sleek unless they really are big (a tight end, a DK Metcalf)
  var ARCH = { qb: [1.04, .15, 0], rb: [.95, .3, 0], wr: [1.02, 0, 0], te: [1.06, .55, 0], ol: [1.07, 1, 1], dl: [1.05, 1, .8], lb: [1.02, .5, 0], db: [.98, 0, 0], cb: [.98, 0, 0], s: [.99, .1, 0], k: [1, 0, 0], p: [1, .1, 0] };
  function buildScale(who, pos) {
    var ps = String(pos || '').toLowerCase(), line = ps === 'ol' || ps === 'dl';
    if (who && who.ht && who.wt) {
      var bmi = who.wt / (who.ht * who.ht) * 703, bulk = clamp((bmi - 27.5) / 7, 0, 1), belly = clamp((who.wt - 285) / 45, 0, 1) * (line || who.wt >= 290 ? 1 : 0);
      return { sx: clamp(1 + (who.wt - 230) * 0.0009, .95, 1.09), sy: clamp(1 + (who.ht - 72) * 0.015, .9, 1.11), bulk: bulk, belly: belly };   // wider for the heavy men, a touch slimmer for the 190-pound receivers
    }
    var a = ARCH[ps]; return a ? { sx: 1, sy: a[0], bulk: a[1], belly: a[2] } : null;
  }
  // a player's look: a curated entry from data/looks.json when there is one (hair, beard, gloves...), otherwise one that is made up but always the same for that player
  // put a man in his team's alternate (or, when it is the other side wearing one, make sure the two sides still read apart: one dark, one white)
  function dressAlt(k, off, AL, OA, pc) {
    if (AL) { k.alt = AL === OA ? null : Object.keys(ALTS).filter(function (q) { return ALTS[q] === AL; })[0]; if (AL.h) { k.helmet = AL.h; k.stripe = lum(AL.h) > .6 ? (AL.n || pc[0]) : (AL.n || pc[1]); } if (AL.j) { k.shirt = AL.j; k.num = AL.n || (lum(AL.j) > .6 ? pc[0] : '#ffffff'); } if (AL.p) k.pants = AL.p; if (AL.j && AL.p) k.sock = lum(AL.p) > .7 ? AL.j : AL.p; if (AL.n) k.stripe = AL.n; }
    var mine = AL && AL.j || k.shirt, theirs = OA && OA.j;
    if (!AL && theirs) { var wht = lum(theirs) > .7; k.shirt = wht ? pc[0] : '#f2f2f2'; k.num = wht ? (lum(pc[0]) > .7 ? '#111111' : '#ffffff') : pc[0]; }   // they are in white: we wear our colour; they are in colour: we wear white
    else if (AL && AL.j && theirs && lum(AL.j) > .7 === lum(theirs) > .7) { }   // both teams in an alternate: as they wore them
    return k;
  }
  function lookOf(who, tm, pos, no, skinI, pc) {
    var L = who && who.look || {}, h = hash(String(who && who.name || tm + '|' + no + '|' + pos)), r = rng(h), pk = function (a) { return a[Math.floor(r() * a.length)]; }, ps = String(pos || '').toLowerCase(), line = ps === 'ol' || ps === 'dl';
    var dark = skinI >= 3, hcs = dark ? ['#2d2420', '#2d2420', '#2d2420', '#2a1c12', '#3a2a1a'] : ['#2d2420', '#2a1c12', '#4a3320', '#6b4a28', '#8a6a3a', '#d8b868'];
    var o = { hair: 'none', hc: pk(hcs), beard: r() < .38 ? pk([1, 2, 2, 3]) : 0 };
    o.glove = r() < (line ? .7 : ps === 'qb' || ps === 'k' || ps === 'p' ? .1 : .62) ? pk(['#111111', '#f2f2f2', pc[1], pc[1]]) : null;
    o.visor = r() < (ps === 'qb' ? .1 : line ? .03 : .15) ? (r() < .7 ? 2 : 1) : 0;
    o.shoe = pk(['#111111', '#111111', '#111111', '#f2f2f2', '#f2f2f2', pc[1]]);
    o.sleeve = r() < .12; o.tape = r() < (line ? .5 : .3); o.eyeblack = r() < (line ? .25 : .18); o.mg = pk(['#e8e8e8', '#c43c3c', '#3a5fc8', '#f0c43a', null]);   // arm sleeves, wrist tape, eye black, a coloured mouthguard
    o.towel = ps === 'qb' && r() < .4; o.band = !line && r() < .12 ? pk([pc[1], '#f2f2f2', '#111111']) : null;
    // the rest of NFL 2K5's equipment slots: wristbands, the QB's play card, elbow pads, a neck roll, a turtleneck, spats (taped cleats)
    var tc = [pc[0], pc[1], '#f2f2f2', '#111111'];
    o.card = ps === 'qb' && r() < .6 ? 'left' : null;
    o.wrist = !line && ps !== 'qb' && r() < .35 ? pk(tc) : null;
    o.elbow = r() < (line ? .4 : ps === 'lb' || ps === 'rb' ? .15 : .04) ? pk(['#f2f2f2', '#111111', pc[0]]) : null;
    o.roll = (line || ps === 'lb') && r() < .22 ? (r() < .3 ? 'big' : 'roll') : null;
    o.neck = r() < .04 ? pk(['#f2f2f2', '#111111', pc[0]]) : null;
    o.spats = !line && ps !== 'qb' && r() < .12;
    for (var key in L) o[key] = L[key];
    return o;
  }
  var RISEROT = 0, OFFT = null, HANDP = null, LASTHAND = null, OWNBALL = false, GAIT = null, NOSH = false, FLASH = 0, OFFW = null;   // NOSH: shadows already laid in their own pass; FLASH: 0..1 white hit flash   // set by draw() for the man being drawn: d (yards run: legs turn over by distance, not by the clock), v (speed), acc (speeding up or braking), far (ball in the far arm), two (both hands on it)
  var POSE0 = '', OFFC = null, OFFS = null, OFFF = null, OFFG = null, DUSTQ = null, MASKQ = null, LEANS = { lunge: ['run', .6], hit: ['stagger', -.55], trip: ['stagger', .55], fade: ['throw', -.42], brace: ['stagger', -.3] };
  // every player is drawn to a small buffer, given a clean one-pixel ink outline (the thing that makes pixel art read as a character), then
  // stamped onto the field, scaled by his real build when it is not the default
  // the referee: in the backfield behind the play, trailing the ball at a distance, and at the whistle he comes in toward the spot and gives the signal
  // (touchdown: both arms straight up; first down: an arm pointed the way the offense is going; incomplete: arms crossing and uncrossing low)
  function refAt(S, t) {   // (no referee in the replays any more, except on a field goal, where this already returned none: the posts scene has its own staging)
    if (S.kind !== 'fg' || S.posts || S.los == null || S.snap == null || (S.hud && S.hud.live0) || S.koA && t < 0) return null;
    var side = S._refS || (S._refS = (hash(S.name || 'r') % 2 ? 1 : -1)), sp = function (tt) { var b = ballAt(S, Math.max(S.snap, tt)); if (!b) return null; var bx = tt < S.snap + 0.4 ? S.los : b.x;
      return { x: Math.min(bx - 7.5, Math.max(S.los - 13, bx - 11)), y: clamp((tt < S.snap + 0.4 ? 26.65 : b.y) + side * 6.5, 3, 50.3) }; };
    var wt = S.tdT != null ? S.tdT : S.down ? S.down.t : S.tkT != null ? S.tkT : null, lag = 0.55, a = refAtRaw(S, t, sp, wt, lag, side); if (!a) return null;
    var p0 = refAtRaw(S, t - 0.1, sp, wt, lag, side), mv = p0 && Math.hypot(a.x - p0.x, a.y - p0.y) > 0.12, sig = null;
    if (wt != null && t > wt + 0.9) { var fdT = (S.texts || []).some(function (x) { return x.s === 'FIRST DOWN!'; }); sig = S.tdT != null ? 'td' : /^INCOMPLETE/.test(S.name || '') ? 'inc' : fdT ? 'first' : null; }
    return { x: a.x, y: a.y, mv: mv, dir: mv && p0 ? (a.x >= p0.x ? 1 : -1) : 1, sig: sig };
  }
  function refAtRaw(S, t, sp, wt, lag, side) {
    var a = sp(t - lag); if (!a) return null; if (t < S.snap) return { x: S.los - 12, y: 26.65 + side * 5 };
    if (wt != null && t > wt + lag) { var w0 = sp(wt), b2 = ballAt(S, wt) || w0, k = clamp((t - wt - lag) / 0.9, 0, 1); return { x: w0.x + (b2.x - 5.5 - w0.x) * k * 0.75, y: w0.y + (b2.y + side * 5 - w0.y) * k * 0.75 }; }
    return a;
  }
  function drawRef(g, x, y, dir, R, t) {   // a small striped official: black cap, white knickers, black socks, the shirt in black and white stripes
    var X0 = Math.round(x), Y0 = Math.round(y), D = dir >= 0 ? 1 : -1, run = R.mv, ph = Math.floor(t * 9) % 2, sig = R.sig;
    var SK = '#b8835a', BLK = '#15151c', WH = '#f2f2ee', INK = '#0d1018';
    var shapes = [];   // [colour, dx, dy, w, h] in his own pixels, facing right
    var lg0 = run ? (ph ? -2 : 2) : -1, lg1 = run ? (ph ? 2 : -2) : 1;
    shapes.push([BLK, lg0 - 1, -1, 3, 1], [BLK, lg1, -1, 3, 1]);   // shoes
    shapes.push([BLK, lg0, -8, 2, 7], [BLK, lg1, -8, 2, 7]);   // socks
    shapes.push([WH, -2, -12, 5, 4]);   // knickers
    for (var c = 0; c < 6; c++) shapes.push([c % 2 ? BLK : WH, -3 + c, -21, 1, 9]);   // the striped shirt
    var arm = function (ax, ay, ex, ey) { var n = Math.max(Math.abs(ex - ax), Math.abs(ey - ay)); for (var i = 0; i <= n; i++) { var u = n ? i / n : 0; shapes.push([i % 2 ? BLK : WH, Math.round(ax + (ex - ax) * u), Math.round(ay + (ey - ay) * u), 1, 1]); } shapes.push([SK, ex, ey, 1, 1]); };
    if (sig === 'td') { arm(-3, -21, -3, -29); arm(2, -21, 2, -29); }
    else if (sig === 'first') { arm(-3, -20, -4, -13); arm(2, -20, 8, -20); }
    else if (sig === 'inc') { var sw = Math.floor(t * 4) % 2; arm(-3, -20, sw ? 3 : -7, -15); arm(2, -20, sw ? -4 : 7, -15); }
    else { var s2 = run ? (ph ? 2 : -2) : 0; arm(-3, -20, -4 - s2, -13); arm(2, -20, 3 + s2, -13); }
    shapes.push([SK, -2, -26, 4, 5], [SK, 1, -25, 2, 1]);   // the head, the nose toward where he faces
    shapes.push([BLK, -3, -28, 6, 2], [BLK, 2, -27, 3, 1]);   // the cap and its brim
    var F2 = function (c, dx, dy, w, h, o) { g.fillStyle = c; g.fillRect(X0 + (D > 0 ? dx : -dx - w) - o, Y0 + dy - o, w + 2 * o, h + 2 * o); };
    shapes.forEach(function (q) { F2(INK, q[1], q[2], q[3], q[4], 1); });   // a one-pixel outline round the whole figure
    shapes.forEach(function (q) { F2(q[0], q[1], q[2], q[3], q[4], 0); });
  }
  function shadowAt(g, x, y) {   // the shadow, under every sprite (laid first, in its own pass, so no man's shadow ever falls across another man's legs)
    g.fillStyle = '#00000030'; g.fillRect(Math.round(x) - 5, Math.round(y) - 1, 11, 3); g.fillStyle = '#0000003c'; g.fillRect(Math.round(x) - 4, Math.round(y), 9, 2); g.fillStyle = '#00000022'; g.fillRect(Math.round(x) - 3, Math.round(y) + 2, 7, 1);
  }
  function player(g, x, y, k, dir, pose, t, hl, lift, ph, hasBall) {
    var stk = 0, rsx = 0, dust = 0, dvl = 0;   // dvl: a diver's height off the grass (applied after the body is laid flat, so it lifts him rather than sliding him)   // stk: how high a man lies on top of the pile; rsx: the shift of a body lying face down
    if (pose === 'pile2') { pose = 'pile'; stk = 5; }
    var hup = pose === 'laidh';   // (on his back, arms up for a hand)
    if (pose === 'laidh') pose = 'laid';
    if (/^(rise|rise2|risef|riseb|riseh)$/.test(pose) && typeof document !== 'undefined') {   // getting up in frames, the way a man really does: press up off the turf (face down) or sit up (on his back), up to a knee near his hips, then on his feet stepping back over his spot
      var bk = pose === 'riseb' || pose === 'riseh', u0 = clamp(ph, 0, 1), d1 = dir >= 0 ? 1 : -1, sh0 = pose === 'rise' || pose === 'rise2' ? 3 : 0, st0 = pose === 'rise2' ? 5 : 0;
      if (u0 < .38) { var ua = u0 / .38; return player(g, x + d1 * sh0, y, k, dir, bk ? 'laidr' : 'laidp', t, hl, st0 * (1 - ua), ua, hasBall); }
      if (u0 < .7) return player(g, x + d1 * (bk ? -6 : 9), y, k, bk ? dir : dir, 'kneel', t, hl, 0, .5, hasBall);
      var uc = (u0 - .7) / .3; return player(g, x + d1 * (bk ? -6 : 9) * (1 - uc), y, k, dir, uc < .5 ? 'stagger' : 'stand', t, hl, uc < .4 ? 1 : 0, .5, hasBall);
    }
    if (pose === 'laidp' || pose === 'laidr') { var ub = ph, bk2 = pose === 'laidr', dd = dir >= 0 ? 1 : -1; rot = 0; return (function () { RISEROT = (bk2 ? -1 : 1) * dd * (1.5 - (bk2 ? .45 : .32) * ub); return player(g, x, y - Math.round(ub * (bk2 ? 0 : 1)), k, dir, 'armsf', t, hl, lift, .5, hasBall); })(); }
    else if (pose === 'rise' || pose === 'rise2' || pose === 'riseb') { rsx = pose === 'riseb' ? 0 : 3; stk = pose === 'rise2' ? 5 : 0; ph = (pose === 'riseb' ? 1 : -1) * Math.max(.001, 1 - ph); pose = 'down'; }   // getting up: the fall played backwards
    if (typeof document === 'undefined') return player0(g, x, y, k, dir, pose, t, hl, lift, ph, hasBall);
    if (pose === 'fall' || pose === 'fallf' || pose === 'laid' || pose === 'laidf') { var lf0 = pose.charAt(0) === 'l' ? 1 : Math.max(.001, ph); ph = (/f$/.test(pose) ? -1 : 1) * lf0; pose = 'down'; }   // a slow fall (the whole tip takes as long as the pose window) and the body flat on the grass afterwards
    var rot = 0, d0 = dir >= 0 ? 1 : -1;   // tackled and tackling bodies are the same rig as a standing player, tipped over about the feet
    // the in-between frames of a tackle: DRAG, a man hanging on round the carrier's waist, tipped well forward with his feet trailing as he is carried;
    // DRIVE, the tackler locked on after a head-on hit, a forward lean that deepens as his legs keep churning him into the carrier
    var prerot = 0; if (pose === 'drag') { prerot = d0 * (0.6 + 0.35 * ph); lift = 1 + Math.round(ph); pose = 'wrap'; } else if (pose === 'drive2') { prerot = d0 * (0.22 + 0.22 * ph); pose = 'wrap'; }
    if (pose === 'down' || pose === 'dive' || pose === 'pile') {
      var fwd = ph < 0, e1 = Math.min(1, Math.abs(ph)), sm = e1 * e1 * (3 - 2 * e1);
      if (pose === 'down') { rot = (fwd ? 1 : -1) * d0 * 1.5 * sm; lift = Math.round(Math.sin(Math.PI * e1) * 3 + stk * sm); x += d0 * rsx * sm; pose = e1 < .55 ? 'stagger' : hup ? 'armsf' : 'stand'; hasBall = hasBall && e1 > .0; }
      else if (pose === 'dive') {   // a real dive: the push off the plant foot, laid out flat in the air with both arms reaching past the helmet, then belly-down onto the turf and a short skid
        var lau = Math.min(1, e1 / .45), lsm = lau * lau * (3 - 2 * lau), arc = Math.sin(Math.PI * Math.min(1, e1 / .85));
        rot = d0 * (0.5 + 1.0 * lsm); lift = 0; dvl = Math.round(arc * 8); x += d0 * Math.round(3 * Math.max(0, (e1 - .8) / .2));
        pose = e1 < .12 ? 'lunge' : 'swim'; hasBall = hasBall && e1 > .0; if (e1 > .82) dust = 1;
      }
      else { rot = d0 * 1.5; lift = stk; pose = 'stand'; x += d0 * 3; }
      ph = .5;
    }
    if (prerot) rot = prerot;
    if (RISEROT) { rot = RISEROT; RISEROT = 0; }
    // squash and stretch on the beats that carry weight: the crouch before a leap, the stretch in the air, the squash when he lands; a tackler compressing into the hit; the gather before a lunge
    var vsq = 1, hs2 = 1;
    if (pose === 'leap') { if (ph < .12) { vsq = .9; hs2 = 1.06; } else if (ph > .88) { vsq = .9; hs2 = 1.07; } else if (ph > .2 && ph < .75) { vsq = 1.06; hs2 = .96; } }
    else if (pose === 'hit' && ph < .2) { vsq = .92; hs2 = 1.07; }
    else if (pose === 'lunge' && ph < .5) { vsq = .95; hs2 = 1.03; }
    else if ((pose === 'pop' || pose === 'wrap') && ph > .78) { vsq = .93; hs2 = 1.06; }   // the contact frame of a tackle
    var rcy = 0; if (pose === 'flip') { var fq = (t % 2.4) / 2.4; if (fq < .34) { var fe = fq / .34; rot = -d0 * Math.PI * 2 * fe * fe * (3 - 2 * fe); rcy = 11 + Math.round(Math.sin(Math.PI * fe) * 15); lift = 0; pose = 'ready'; } else pose = fq < .42 ? 'ready' : 'pump'; }   // a standing backflip: up, tucked round about his middle, sticks the landing and pumps a fist
    var lean = 0, ln = LEANS[pose], hsq = 1, pose0 = pose; if (ln) { lean = dir * ln[1] * (0.3 + 0.7 * ph); pose = ln[0]; }
    // a spin move is a real pirouette: the body turns through a full circle, so from the side it narrows to a sliver, comes round facing the other way and back again; a juke is a head-and-shoulders fake one way, then a hard plant and lean the other
    if (pose === 'spin') { var th0 = ph * 2 * Math.PI, cs0 = Math.cos(th0); hsq = Math.max(.36, Math.abs(cs0)); if (cs0 < 0) dir = -dir; lift = Math.round(Math.sin(Math.PI * ph) * 2.4); pose = 'run'; lean = dir * .3 * Math.sin(th0); }
    else if (pose === 'juke') {   // gears down and sits back as he sells it (shoulders turned toward the fake), plants hard, then explodes out the other way leaning into it
      if (ph < .33) { lean = -dir * .55 * ph / .33; hsq = 1 - .4 * Math.sin(Math.PI * ph / .33); }
      else if (ph < .45) { lean = -dir * .7; hsq = .7; dust = 1; pose = 'ready'; }
      else { var jq = (ph - .45) / .55; lean = dir * .8 * (1 - jq * .5); hsq = .8 + .2 * Math.min(1, jq * 2); lift = jq > .08 && jq < .25 ? 1 : 0; }
      if (pose === 'juke') pose = 'run';
    }
    else if (pose === 'hips') { var hp0 = Math.cos(ph * Math.PI); hsq = Math.max(.42, Math.abs(hp0)); if (hp0 < 0) dir = -dir; pose = ph < .5 ? 'back' : 'run'; lean = dir * .2 * ph; }   // a corner opens his hips: from the backpedal he turns side-on and comes round running with the receiver
    else if (pose === 'plant') { pose = 'ready'; lean = dir * .45; dust = 1; }
    else if (pose === 'skid') { pose = 'ready'; lean = -dir * (.38 - .2 * ph); dust = ph < .6 ? 1 : 0; vsq = .95; hs2 = 1.04; }   // pulling up hard: heels dug in, sitting back against his own weight, a scuff of turf   // he sticks his back foot in the ground and drives on the break
    else if (pose === 'stiff') lean = dir * .35 * Math.min(1, ph * 3);
    else if (pose === 'bend') { lean = dir * .55; dust = Math.floor(t * 8) % 2; }
    else if (pose === 'edgeset') lean = dir * .5;
    if (GAIT && (pose === 'run' || pose === 'stiff' || pose === 'catch') && GAIT.v > 1) lean += dir * (clamp(GAIT.acc / 45, -.32, .3) + (GAIT.two && pose === 'run' ? .22 : 0));   // driving forward out of a cut, sitting back on his heels as he plants into one; the shoulder dropped into contact
    // each man keeps the sprite he was last drawn with and is redrawn every other frame (the bench every third), staggered so half the field renders each frame:
    // his limbs move at 30 frames a second, his position still at the screen's rate. A change of pose, facing or ball, or a jump in time, redraws him at once
    var ca = CURA; CURA = null; var sig = ca ? pose + '|' + pose0 + '|' + dir + '|' + (hl ? 1 : 0) + '|' + lift + '|' + (hasBall ? 1 : 0) + '|' + (FACE || '') + (HEADT || '') + '|' + (rot ? 1 : 0) + '|' + (k.bs ? k.bs.sx + 'x' + k.bs.sy : '') : null, cs = ca && ca._spr;
    if (ca && ca._par == null) ca._par = SPRN++ % 6;
    var every = ca && ca.bench ? 3 : 2, reuse = !!(cs && cs.sig === sig && cs.kit === k && t >= cs.t && t - cs.t < 0.15 && (FID + ca._par) % every !== 0);
    if (!OFFC) { OFFC = document.createElement('canvas'); OFFS = document.createElement('canvas'); OFFF = document.createElement('canvas'); OFFG = document.createElement('canvas'); OFFT = document.createElement('canvas'); [OFFC, OFFS, OFFF, OFFG, OFFT].forEach(function (c) { c.width = 72; c.height = 72; }); }
    if (!OFFX) OFFX = { c: OFFC.getContext('2d'), s: OFFS.getContext('2d'), f: OFFF.getContext('2d'), g: OFFG.getContext('2d'), t: OFFT.getContext('2d') };
    var b = k.bs || { sx: 1, sy: 1 }, og = OFFX.c, sg = OFFX.s, fg = OFFX.f, hp0;
    if (reuse) { fg.clearRect(0, 0, 72, 72); fg.drawImage(cs.cv, 0, 0); hp0 = cs.hp; DUSTQ = dust ? d0 : null; OWNBALL = false; }
    else {
    og.clearRect(0, 0, 72, 72); og.imageSmoothingEnabled = false; DUSTQ = null;
    OWNBALL = !!(g.canvas && (g.canvas.width === 44 || g.canvas.getAttribute && g.canvas.getAttribute('data-ownball')));   // the end card's and the mascot's 44-wide canvases: no play there to draw the ball
    HANDP = null; MASKQ = []; var fb = FACE && /^(run|stand|ready|back|shrug)$/.test(pose) && !rot; if (fb) { lean = 0; playerFB(og, 36, 54, k, FACE, pose, t, hl, lift, ph, hasBall); } else { POSE0 = pose0; player0(og, 36, 54, k, dir, pose, t, hl, lift, ph, hasBall); POSE0 = ''; } OWNBALL = false; hp0 = HANDP; HANDP = null; var mq = MASKQ; MASKQ = null; if (dust) DUSTQ = d0;
    sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, 72, 72); sg.drawImage(OFFC, 0, 0);
    sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#0d1018'; sg.fillRect(0, 0, 72, 72); sg.globalCompositeOperation = 'source-over';
    fg.clearRect(0, 0, 72, 72); fg.imageSmoothingEnabled = false;
    // a one-pixel outline all round (it is what makes a small sprite read as one figure), selectively coloured: ink on the shadow side (below and to the right), which grounds him,
    // and on the lit side (above and to the left) a dark, cool tint of his helmet or jersey, so he reads as a rounded, lit body rather than a cut-out. Never lighter than a deep tint, so it keeps its edge on the grass.
    var tg0 = OFFX.t, tnt = function (c) { var l0 = lum(c) || .01; return shade(c, Math.min(.42, .2 / l0)); };
    tg0.globalCompositeOperation = 'source-over'; tg0.clearRect(0, 0, 72, 72); tg0.drawImage(OFFC, 0, 0); tg0.globalCompositeOperation = 'source-in';
    tg0.fillStyle = tnt(k.shirt || '#888888'); tg0.fillRect(0, 0, 72, 72); tg0.fillStyle = tnt(k.helmet || k.shirt || '#888888'); tg0.fillRect(0, 0, 72, 40); tg0.globalCompositeOperation = 'source-over';
    var lit = [[-1, 0], [0, -1]], shd = [[1, 0], [0, 1]];   // one light for the whole field, high and to the left, whichever way a man faces
    shd.forEach(function (d) { fg.drawImage(OFFS, d[0], d[1]); }); lit.forEach(function (d) { fg.drawImage(OFFT, d[0], d[1]); }); fg.drawImage(OFFC, 0, 0); mq.forEach(function (f) { f(fg); });
      if (ca) { if (!cs) { cs = ca._spr = { cv: document.createElement('canvas') }; cs.cv.width = 72; cs.cv.height = 72; cs.g = cs.cv.getContext('2d'); } cs.g.clearRect(0, 0, 72, 72); cs.g.drawImage(OFFF, 0, 0); cs.sig = sig; cs.kit = k; cs.t = t; cs.hp = hp0; }
    }
    var w = Math.round(72 * b.sx * hsq * hs2), h = Math.round(72 * b.sy * vsq), px = Math.round(x - 36 * b.sx * hsq * hs2), py = Math.round(y - 54 * b.sy * vsq);   // scaled about the feet, so a squash stays planted
    if (!NOSH) shadowAt(g, x, y);
    var src = OFFF; if (lean) { var lg = OFFX.g; lg.clearRect(0, 0, 72, 72); lg.imageSmoothingEnabled = false; for (var rw = 0; rw < 72;) { var sh0 = Math.round((54 - rw) * lean * 0.26), r1 = rw + 1; while (r1 < 72 && Math.round((54 - r1) * lean * 0.26) === sh0) r1++; lg.drawImage(OFFF, 0, rw, 72, r1 - rw, sh0, rw, 72, r1 - rw); rw = r1; } src = OFFG; }   // a pixel-crisp lean: each band of rows slides over (one copy per band, not per row)   // a pixel-crisp lean: each row slides over
    g.imageSmoothingEnabled = false;
    if (GLOW && GLOW.a > 0.02) {   // the aura: his silhouette in the glow colour, one pixel out all round, under the figure
      if (!OFFR) { OFFR = document.createElement('canvas'); OFFR.width = 72; OFFR.height = 72; }
      var rg = OFFR.getContext('2d'); rg.globalCompositeOperation = 'source-over'; rg.clearRect(0, 0, 72, 72); rg.drawImage(src, 0, 0); rg.globalCompositeOperation = 'source-in'; rg.fillStyle = GLOW.c; rg.fillRect(0, 0, 72, 72); rg.globalCompositeOperation = 'source-over';
      var gaR = g.globalAlpha; g.globalAlpha = gaR * GLOW.a;
      [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1]].forEach(function (o) { if (rot) { g.save(); g.translate(Math.round(x) + o[0], Math.round(y) - rcy - dvl + o[1]); g.rotate(rot); g.drawImage(OFFR, 0, 0, 72, 72, Math.round(-36 * b.sx), Math.round(-54 * b.sy) + (rcy ? 11 : 0), w, h); g.restore(); } else g.drawImage(OFFR, 0, 0, 72, 72, px + o[0], py + o[1], w, h); });
      g.globalAlpha = gaR;
    }
    if (rot) {
      if (!rcy) { var sl = Math.min(1, Math.abs(rot) / 1.2); g.fillStyle = '#0000003a'; g.fillRect(Math.round(x) + (rot > 0 ? -3 : -22 * sl + 3), Math.round(y) - 1, Math.round(22 * sl) + 4, 3); }
      g.save(); g.translate(Math.round(x), Math.round(y) - rcy - dvl); g.rotate(rot); g.drawImage(src, 0, 0, 72, 72, Math.round(-36 * b.sx), Math.round(-54 * b.sy) + (rcy ? 11 : 0), w, h); g.restore();
    } else {
      if (V2 && GAIT && GAIT.v > 7.5 && /^(run|stiff|catch)$/.test(pose)) { var ga0 = g.globalAlpha, sp0 = clamp((GAIT.v - 7.5) / 2.5, 0, 1); g.globalAlpha = ga0 * .16 * sp0; g.drawImage(src, 0, 0, 72, 72, px - d0 * 3, py, w, h); g.globalAlpha = ga0; }   // v2: a fast man leaves an afterimage
      g.drawImage(src, 0, 0, 72, 72, px, py, w, h);
    }
    LASTHAND = null; if (hp0) {   // the hand, carried through the same lean, scale and tip as the body, in screen pixels
      var hx0 = hp0[0] + Math.round((54 - hp0[1]) * lean * 0.26), hy0 = hp0[1];
      if (rot) { var lx0 = (hx0 - 36) * b.sx, ly0 = (hy0 - 54) * b.sy + (rcy ? 11 : 0), cr = Math.cos(rot), sr = Math.sin(rot); LASTHAND = [Math.round(x) + lx0 * cr - ly0 * sr, Math.round(y) - rcy - dvl + lx0 * sr + ly0 * cr]; }
      else LASTHAND = [px + hx0 * w / 72, py + hy0 * h / 72];
    }
    if (FLASH > 0 && !rot) {   // the hit flash: the whole figure goes white for a frame or two, then fades back
      if (!OFFW) { OFFW = document.createElement('canvas'); OFFW.width = 72; OFFW.height = 72; }
      var wg = OFFW.getContext('2d'); wg.globalCompositeOperation = 'source-over'; wg.clearRect(0, 0, 72, 72); wg.drawImage(src, 0, 0); wg.globalCompositeOperation = 'source-in'; wg.fillStyle = '#ffffff'; wg.fillRect(0, 0, 72, 72); wg.globalCompositeOperation = 'source-over';
      var ga = g.globalAlpha; g.globalAlpha = ga * FLASH; g.drawImage(OFFW, 0, 0, 72, 72, px, py, w, h); g.globalAlpha = ga;
    }
    if (DUSTQ) { g.fillStyle = '#e4dcc080'; g.fillRect(Math.round(x) - DUSTQ * 7, Math.round(y) - 2, 2, 1); g.fillRect(Math.round(x) - DUSTQ * 9, Math.round(y) - 3, 1, 1); g.fillRect(Math.round(x) - DUSTQ * 11, Math.round(y) - 1, 1, 1); }
  }
  // a player, about 12 x 19 pixels, feet at (x, y). k = { shirt, helmet, stripe, pants, num, skin, no }
  // a player, drawn from a little skeleton (hips, a leaning torso, two-jointed arms and legs) so that every pose is real motion, seen from the side with the
  // big round helmet and long strides of Retro Bowl; feet at (x, y), about 22 px tall. Looks (hair, beard, gloves, sleeves, tape, eye black, mouthguard...) make each player his own.
  // the same man seen from the front (coming at the camera) or the back (going away), built on the profile rig's own measurements so the three views are one player:
  // the same height (helmet, pads, torso and legs row for row), the same kit, build, gear and look, the same light high on the screen's left. The helmet is read off the
  // team's own helmet art (its shell, its cage and the edge of its logo seen side-on), not drawn as a plain box.
  var LEGS = null;   // the scene that showed the red-glow legend (once a visit)
  var GLOW = null, OFFR = null, OFFX = null, CURA = null, FID = 0, SPRN = 0;   // GLOW { c, a }: a coloured aura round the next player drawn (a rusher bearing down, a player on the other side)
  var HEADT = null;   // the head alone turned toward the camera ('f')
  var FACE = null, FACING = true; try { FACING = !/[?&]facing=0\b/.test(location.search); } catch (e) { }
  var HSTRIPE = { CLE: ['#ffffff', '#4a2a12'], GB: ['#ffffff', '#1f3d2c'], PIT: ['#ffb612'], LV: ['#101014'], DAL: ['#ffffff', '#0b2a5c'], IND: ['#0b3d91'], BUF: ['#c60c30', '#00338d'] };   // the centre stripes the real helmets carry (no stripe is drawn on a helmet that has none)
  var FBH = {};
  function fbHelm(k) {   // the helmet seen from the front and the back, from the side art: the shell's colour, the cage's, and the slivers of the logo that show at each edge
    var hcv = helmetCanvas(k.tm, false, k.alt), key = k.tm + '|' + (k.alt || '') + (hcv.art ? 'A' : '') + hcv.width; if (FBH[key]) return FBH[key];
    var W = hcv.width, Hh = hcv.height, d = hcv.getContext('2d').getImageData(0, 0, W, Hh).data, px = function (x0, y0) { if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= Hh) return null; var i = (y0 * W + x0) * 4; return d[i + 3] > 200 ? [d[i], d[i + 1], d[i + 2]] : null; };
    var hex = function (c) { return '#' + c.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join(''); }, cnt = {}, best = 0, sh = null;
    for (var yy = 0; yy < 9; yy++) for (var xx = 0; xx < 11; xx++) { var c0 = px(xx, yy); if (!c0 || c0[0] + c0[1] + c0[2] < 60) continue; var ck = hex(c0); cnt[ck] = (cnt[ck] || 0) + 1; if (cnt[ck] > best) { best = cnt[ck]; sh = c0; } }
    sh = sh || [136, 136, 136]; var dc = {}, db = 0, bk = null, dkn = 0; for (yy = 1; yy < 11; yy++) for (xx = 0; xx < 11; xx++) { var c4 = px(xx, yy); if (!c4) continue; if (c4[0] + c4[1] + c4[2] < 40) { dkn++; continue; } var k4 = (c4[0] >> 5) + ',' + (c4[1] >> 5) + ',' + (c4[2] >> 5), e4 = dc[k4] || (dc[k4] = [0, 0, 0, 0]); e4[0] += c4[0]; e4[1] += c4[1]; e4[2] += c4[2]; e4[3]++; if (e4[3] > db) { db = e4[3]; bk = k4; } }   // the shell's own tone: the commonest shade on the dome itself, up top and behind the logo (lower down, the logo and the rim's shadow take over), shades close together counted as one
    if (bk) sh = dc[bk].slice(0, 3).map(function (v) { return v / db; });
    var want = /^#[0-9a-f]{6}$/i.test(k.helmet || '') ? [1, 3, 5].map(function (i) { return parseInt(k.helmet.slice(i, i + 2), 16); }) : null;
    if (dkn > db * 1.2) sh = want && lum(k.helmet) < .2 ? want : [24, 24, 28];   // a black shell (its black is darker than the rest of the art's colours): the team's black
    var SHX = hex(sh), dist = function (c) { return Math.abs(c[0] - sh[0]) + Math.abs(c[1] - sh[1]) + Math.abs(c[2] - sh[2]); };
    var mc = {}, mb = 0, mk = null; for (yy = 6; yy < 12; yy++) for (xx = 14; xx < W; xx++) { var c1 = px(xx, yy); if (!c1 || c1[0] + c1[1] + c1[2] < 70 || dist(c1) < 40) continue; var k1 = hex(c1); mc[k1] = (mc[k1] || 0) + 1; if (mc[k1] > mb) { mb = mc[k1]; mk = k1; } }
    if (!mk) { mk = TEAMH[k.tm] || '#c9ccd2'; if (lum(mk) < .2) mk = '#7a8294'; }
    var logo = function (sx, sy) { var c2 = px(sx, sy); if (!c2 || dist(c2) < 70) return null; if (!px(sx - 1, sy) || !px(sx + 1, sy) || !px(sx, sy - 1) || !px(sx, sy + 1)) return null; return hex(c2); };   // only the logo inside the shell, never the art's own rim
    var L = { f: [], b: [] }; for (yy = 2; yy <= 9; yy++) { [[1, 7], [2, 9]].forEach(function (m) { var c3 = logo(m[1], yy); if (c3) L.f.push([m[0], yy, c3]); }); [[1, 3], [2, 5], [3, 7]].forEach(function (m) { var c3 = logo(m[1], yy); if (c3) L.b.push([m[0], yy, c3]); }); }
    var st = /^FX/.test(k.tm) ? [k.stripe && Math.abs(lum(k.stripe) - lum(SHX)) > .15 ? k.stripe : '#ffffff', shade(SHX, .55)] : HSTRIPE[k.tm] || null;
    return FBH[key] = { sh: SHX, mk: mk, L: L, st: st };
  }
  function litKit(k) {   // a black kit is lifted a shade so its folds and edges still read (as in the profile rig)
    if (!(k.shirt && k.pants && (lum(k.shirt) < .14 || lum(k.pants) < .14))) return k;
    if (!k._lit) { k._lit = {}; for (var kk0 in k) if (kk0 !== '_lit') k._lit[kk0] = k[kk0]; ['shirt', 'pants', 'sock'].forEach(function (n) { if (k._lit[n] && lum(k._lit[n]) < .14) k._lit[n] = shade(k._lit[n], 1.1); }); }
    return k._lit;
  }
  // the edge rushers: the outermost defensive lineman on each side (the data does not split DE from DT), set in a sprinter's stance; the men inside go down in a four-point stance
  function edgeOf(S, a) {
    if (!S._edge) { var dl = S.actors.filter(function (z) { return !z.o && z.pos === 'dl' && z.p && z.p.length; }); S._edge = [];
      if (dl.length >= 3) { dl.sort(function (u, v) { return u.p[0][2] - v.p[0][2]; }); S._edge = [dl[0], dl[dl.length - 1]]; } }
    return S._edge.indexOf(a) >= 0;
  }
  function playerFB(g, x, y, k, face, pose, t, hl, lift, ph, hasBall) {
    k = litKit(k);
    var lk = k.look || {}, fr = face === 'f', SK = k.skin || '#a8714a', SH = lk.shoe || '#111111', SOCK = k.sock || k.helmet || '#888888', BK = (k.bs && k.bs.bulk) || 0, BL = Math.min(.6, (k.bs && k.bs.belly) || 0), hc = lk.hc || '#2d2420';
    var P = function (c, a, b, w, h) { if (!c) return; g.fillStyle = c; g.fillRect(Math.round(a), Math.round(b), w || 1, h || 1); };
    var HR = function (c, x0, x1, yy) { if (x1 >= x0) P(c, x0, yy, x1 - x0 + 1, 1); };   // a run of pixels along one row
    if (lift) y -= lift;
    var cx = Math.round(x), bp = pose === 'back', run = pose === 'run' || bp, rdy = pose === 'ready' || bp;
    var th = GAIT ? GAIT.d * (bp ? 3.6 : 2.5) * (GAIT.sf || 1) : t * (bp ? 15 : 21), gv = GAIT ? clamp(GAIT.v / 8, 0, 1.15) : 1, amp = bp ? .5 : .55 + .45 * Math.min(1, gv);
    var s1 = run ? Math.sin(th) : 0, bob = run ? Math.round(Math.abs(Math.cos(th)) * (bp ? .5 : 1)) : 0, br = pose === 'stand' && Math.floor(t * 2) % 2 ? 1 : 0;
    var bw = Math.round(BK * 1.5), hy = y - 14 + (rdy ? 2 : 0) - bob, sy = hy - 12 + (rdy ? 1 : 0) + br;   // hy: the hips; sy: the top of the shoulders (a row longer in the leg and the torso than the side view's rows: seen square on, a man's width makes him read shorter, so he is given the height back)
    var PANT = k.pants, PL = shade(PANT, 1.16), PD = shade(PANT, .76), STR = k.stripe || shade(PANT, .6), SHI = k.shirt, SL = shade(SHI, 1.2), SD = shade(SHI, .74), SDD = shade(SHI, .6);
    // ---- legs: each from its own hip; the one driving comes toward the camera (front: the knee rises, the pad catches the light) or kicks up behind him (back: the sole shows)
    var leg = function (side, u) {   // side -1 = screen left; u 0..1 how far this leg is off the ground
      var out = side * ((rdy ? 1 : 0) + bw), ox = side < 0 ? cx - 5 - out : cx + 1 + out;   // the thigh's left column
      var kr = fr ? Math.round(3 * u) : Math.round(1 * u), ky = hy + 6 - kr + (rdy ? -1 : 0), fy = fr ? y - Math.round(5 * u) : y - Math.round(6 * u), kx = side * (rdy ? 1 : 0);
      for (var r = hy + 1; r < ky; r++) { var f0 = (r - hy) / Math.max(1, ky - hy), w0 = 5 - Math.round(f0), x0 = side < 0 ? ox + Math.round(f0 * kx) : ox + 5 - w0 + Math.round(f0 * kx);   // the thigh: full at the hip, tapering to the knee
        HR(PANT, x0, x0 + w0 - 1, r); P(PL, x0 + (side < 0 ? 1 : 0), r); P(PD, x0 + w0 - (side < 0 ? 1 : 2), r); P(STR, side < 0 ? x0 : x0 + w0 - 1, r); }
      var kx0 = (side < 0 ? ox : ox + 1) + kx, kw = fr && u > .4 ? 4 : 4;
      HR(PANT, kx0, kx0 + kw - 1, ky); HR(shade(PANT, fr && u > .3 ? 1.42 : 1.26), kx0 + 1, kx0 + kw - 2, ky);   // the knee pad, brighter as it comes at the camera
      var sx0 = (side < 0 ? ox + 1 : ox + 2) + kx, sTop = ky + 1, sBot = fy - 2;
      if (sBot >= sTop) { HR(lk.sockS || STR, sx0, sx0 + 2, sTop); for (var r2 = sTop + 1; r2 <= sBot; r2++) { HR(SOCK, sx0, sx0 + 2, r2); P(shade(SOCK, 1.2), sx0, r2); P(shade(SOCK, .72), sx0 + 2, r2); } }
      var fx0 = (side < 0 ? ox : ox + 1) + Math.round(kx * 1.5) + side * (rdy ? 1 : 0);
      if (!fr && u > .25) { HR(shade(SH, lum(SH) > .5 ? .7 : 1.5), fx0, fx0 + 3, fy - 1); HR(shade(SH, .55), fx0, fx0 + 3, fy); P('#d8d8d0', fx0 + 1, fy); P('#d8d8d0', fx0 + 3, fy - 1); }   // the sole and its studs, kicked up behind him
      else { HR(SH, fx0, fx0 + 3, fy - 1); HR(shade(SH, .6), fx0, fx0 + 3, fy); if (fr) P(shade(SH, lum(SH) > .5 ? .8 : 1.8), fx0 + 1, fy - 1, 2, 1); }   // the cleat: toe cap catching the light from the front, the heel counter from behind
      if (lk.spats) { HR(u > .25 && !fr ? '#c8c8c0' : '#f4f4ee', fx0, fx0 + 3, fy - 1); P('#c8c8c0', fx0 + 3, fy - 1); HR('#f4f4ee', sx0, sx0 + 2, fy - 2); }
    };
    var uL = run ? Math.max(0, s1) * amp : 0, uR = run ? Math.max(0, -s1) * amp : 0;
    // ---- arms: the shoulder under the cap of the pads, the sleeve, the forearm and the hand; side -1 screen left. sw: the swing (+ toward the camera)
    var sdOf = function (side) { return (fr ? side < 0 : side > 0) ? 'right' : 'left'; }, gear = function (n, side) { var v = lk[n + (sdOf(side) === 'left' ? 'L' : 'R')]; return v === undefined ? lk[n] : v; };
    var pw = 7 + bw, AW = BK > .6 ? 3 : 2;   // (the pads a column narrower each side than they once were: square on he was reading as squat)
    var shr = pose === 'shrug', shu = shr && Math.floor(t * 3) % 2 ? 1 : 0;   // the shrug: shoulders up, elbows out and bent, palms up and open toward us
    var armPts = function (side, sw) {   // shoulder, elbow, hand
      var shx = cx + side * (pw - 1), shy = sy + 2, elx = shx + side * (rdy ? 1 : 0), ely = sy + 6, hx, hy2;
      if (shr) return [shx, shy - shu, shx + side * 1, sy + 8 - shu, shx + side * 5, sy + 3 - shu];   // elbows bent hard and tucked by the ribs, forearms angled up and out
      if (rdy) { elx = shx + side; ely = sy + 6; hx = cx + side * 3; hy2 = sy + 9; }   // ready: elbows out, hands in front of his thighs, ready to punch or shed
      else if (sw > 0) { hx = shx - side * Math.round(2.5 * sw); hy2 = sy + 11 - Math.round(5 * sw); elx = shx + side * Math.round(sw); }   // pumping toward the camera: the hand comes up and in
      else { var b0 = -sw; hx = shx + side * Math.round(1 * b0); hy2 = sy + 11 - Math.round(1.5 * b0); elx = shx + side * Math.round(1.5 * b0); ely = sy + 6 - Math.round(1.5 * b0); }   // driving back: the elbow out and up, the hand at the hip
      return [shx, shy, elx, ely, hx, hy2];
    };
    var limb = function (c, x0, y0, x1, y1, w) { var n = Math.max(1, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))); for (var q = 0; q <= n; q++) P(c, x0 + (x1 - x0) * q / n - (w > 2 ? 1 : w > 1 ? .5 : 0), y0 + (y1 - y0) * q / n, w, 1); };
    var arm = function (side, sw, dim) {
      var p = armPts(side, sw), sh0 = dim ? .8 : 1, sk = shade(SK, sh0), sv = lk.sleeve && (!lk.sleeveArm || lk.sleeveArm === sdOf(side)), svc = typeof lk.sleeve === 'string' ? lk.sleeve : SHI;
      limb(shade(SHI, sh0 * (side < 0 ? 1.08 : .9)), p[0], p[1], p[2], p[3] - 1, AW + 1);   // the jersey sleeve over the upper arm
      P(STR, p[0] + (p[2] - p[0]) * .6 - 1, p[1] + (p[3] - p[1]) * .7, AW + 1, 1);   // its stripe
      limb(sv ? shade(svc, sh0) : sk, p[2], p[3], p[4], p[5], AW);   // the forearm
      if (!sv) P(shade(SK, sh0 * (side < 0 ? 1.22 : .72)), p[2] + (side < 0 ? -.5 : .5), p[3] + 1, 1, 1);
      var el = gear('elbow', side); if (el) P(shade(el, sh0), p[2] - 1, p[3], 2, 1);
      var wx = p[4] + (p[2] - p[4]) * .3, wy = p[5] + (p[3] - p[5]) * .3, wr = gear('wrist', side);
      if (lk.card && lk.card === sdOf(side)) P('#f4f4f4', wx - 1, wy, 2, 1); else if (wr) P(shade(wr, sh0), wx - 1, wy, 2, 1);
      if (lk.tape) P('#f4f4ee', p[2] + (p[4] - p[2]) * .4 - .5, p[3] + (p[5] - p[3]) * .4, AW, 1);
      var gl = gear('glove', side); P(gl ? shade(gl, sh0) : sk, p[4] - 1, p[5], AW + 1, 2); if (shr) { var hx0 = p[4], hy0 = p[5]; P(shade(sk, .85), side > 0 ? hx0 : hx0 - 1, hy0, 2, 1); P(shade(sk, 1.4), side > 0 ? hx0 + 1 : hx0 - 5, hy0 - 1, 4, 1); P(shade(sk, 1.15), side > 0 ? hx0 + 4 : hx0 - 6, hy0 - 2, 1, 1); }   // wrist bent back: the palm flat and level, the fingertips curling up   // the hand (a shrug: held out flat, the palm, lighter, up and open to us, the fingertips curling a touch)
      return p;
    };
    var swL = run ? -s1 * amp : 0, swR = run ? s1 * amp : 0;   // each arm swings against its own leg
    var carry = hasBall && !OWNBALL ? true : hasBall, cs = fr ? -1 : 1;   // the ball goes in his right arm: screen left from the front, screen right from behind
    var hidden = function (side) { var sw = side < 0 ? swL : swR; return !fr && sw > .15 && !(carry && side === cs); };   // from behind, a hand driving forward goes out of sight in front of him
    [-1, 1].forEach(function (s) { if (hidden(s)) arm(s, s < 0 ? swL : swR, true); });
    leg(-1, uL); leg(1, uR);
    // ---- hips and torso: the pants at the hips, the jersey tucked in at a narrow waist and opening to the chest
    HR(PANT, cx - 5 - bw, cx + 5 + bw, hy); HR(PANT, cx - 5 - bw, cx + 5 + bw, hy + 1); P(PL, cx - 5 - bw, hy, 1, 2); P(PD, cx + 5 + bw, hy, 1, 2); HR(STR, cx - 4 - bw, cx + 4 + bw, hy);   // the belt line
    var rows = hy - 1 - (sy + 2) + 1;
    for (var r = 0; r < rows; r++) {   // r 0 = the hem
      var yy = hy - 1 - r, f = r / Math.max(1, rows - 1), half = Math.round(4 + 2.2 * Math.min(1, f * 1.4)) + bw + (f < .5 ? Math.round(BL * 2) : 0), x0 = cx - half, x1 = cx + half;
      HR(SHI, x0, x1, yy); P(SL, x0, yy); P(SD, x1 - 1, yy); P(SDD, x1, yy); if (r === 0) HR(SD, x0 + 1, x1 - 1, yy);
    }
    var no = String(k.no != null ? k.no : ''), nc = k.num || STR;
    if (/^\d{1,2}$/.test(no)) { var nw = no.length * 4 - 1, nx0 = cx - Math.floor(nw / 2), ny0 = sy + 4 + (!fr && (lk.hair === 'long' || lk.hair === 'dreads') ? 1 : 0); for (var i = 0; i < no.length; i++) { var gl0 = JDIG[no[i]]; for (var rr = 0; rr < 5; rr++) for (var c = 0; c < 3; c++) if (gl0[rr] & (4 >> c)) P(nc, nx0 + i * 4 + c, ny0 + rr); } }   // the number: on the chest, and on the back
    if (lk.towel && fr) { P('#f2f2f2', cx - 4, hy - 1, 2, 4); P('#cfcfc8', cx - 3, hy + 2, 1, 1); }   // the towel tucked in at the front of his pants
    // ---- the shoulder pads: a dome wider than the chest, rounded at the caps, the stripe on the sleeves
    HR(SHI, cx - pw + 3, cx + pw - 3, sy - 1); HR(SHI, cx - pw + 1, cx + pw - 1, sy); HR(SHI, cx - pw, cx + pw, sy + 1); HR(SHI, cx - pw, cx + pw, sy + 2); HR(SD, cx - pw + 1, cx + pw - 1, sy + 3);
    HR(SL, cx - pw + 3, cx - 1, sy - 1); P(SL, cx - pw + 1, sy, 2, 1); P(SL, cx - pw, sy + 1, 1, 2); P(SD, cx + pw, sy + 1, 1, 2); P(SDD, cx + pw - 1, sy + 3, 1, 1);
    P(STR, cx - pw, sy + 2, 2, 1); P(STR, cx + pw - 1, sy + 2, 2, 1);
    if (lk.roll) HR(lk.roll === 'big' ? '#e6e6e0' : shade(SHI, 1.15), cx - 5, cx + 5, sy - 1);   // a neck roll riding on the pads
    if (rdy && !fr) [-1, 1].forEach(function (s) { var p0 = armPts(s, 0); limb(SD, p0[0], p0[1], p0[2], p0[3], AW + 1); });   // from behind, a man in his stance shows only his elbows out
    else [-1, 1].forEach(function (s) { if (!hidden(s) && !(carry && s === cs)) arm(s, s < 0 ? swL : swR, !fr && false); });
    if (carry) {   // the ball high and tight in the near arm, the forearm across it; from behind only its tip shows past his elbow
      var ex0 = cx + cs * (pw - 1);
      if (fr) { limb(SHI, ex0, sy + 2, ex0, sy + 5, AW + 1); var bx = cx + cs * 3, by = sy + 5; P('#5a2a0d', bx - 2, by - 1, 5, 3); P('#7a3f17', bx - 1, by - 1, 3, 1); P('#f4e9d8', bx, by, 1, 1); limb(SK, ex0, sy + 6, cx + cs * 1, sy + 6, 2); P(gear('glove', cs) || SK, cx + cs * 1 - 1, sy + 5, 2, 2); HANDP = [bx, by]; }
      else { limb(SHI, ex0, sy + 2, ex0 + cs, sy + 5, AW + 1); limb(SK, ex0 + cs, sy + 6, ex0 - cs, sy + 8, 2); HANDP = [ex0 + cs * 2, sy + 6]; }
      if (!OWNBALL) HANDP = HANDP; else if (!fr) { P('#5a2a0d', ex0 + cs * 2 - 1, sy + 5, 3, 2); }
    }
    // ---- the helmet, 15 x 13, sat down into the pads
    var hx = cx - 7, hy0 = sy - 11, HP = function (c, u, v, w, h) { P(c, hx + u, hy0 + v, w, h); };
    fbHead(HP, k, fr);
    if (lk.hair === 'long' || lk.hair === 'dreads') {   // hair from under the helmet: down over his shoulders from the front, over the back of his pads from behind, swinging with the stride
      var sw2 = run ? Math.round(s1) : 0, hl0 = shade(hc, 1.45), dr = lk.hair === 'dreads';
      if (fr) [[0, 4], [1, 5], [13, 5], [14, 4]].forEach(function (q, j) { HP(j === 1 || j === 2 ? hl0 : hc, q[0], 11, 1, q[1]); });
      else for (var dq = 0; dq < 11; dq++) { if (dr && dq % 2) continue; var ln = (dr ? 5 : 4) + (dq > 2 && dq < 8 ? 1 : 0) - (dq % 4 === 0 ? 1 : 0), xx2 = 2 + dq + (dq > 5 ? sw2 : dq < 5 ? -sw2 * 0 : 0); HP(dq % 4 === 2 ? hl0 : hc, xx2, 12, 1, ln); if (dr) P(shade(hc, .7), hx + xx2, hy0 + 12 + ln - 1); }
    }
  }
  function fbHead(HP, k, fr) {   // the helmet from the front (the face in it) or the back, in its own 15 x 13 grid
    var lk = k.look || {}, SK = k.skin || '#a8714a', hc = lk.hc || '#2d2420';
    var HM = fbHelm(k), B = HM.sh, BLt = shade(B, 1.32), BD = shade(B, .74), BDD = shade(B, .56), M = HM.mk, P = function (c, u, v) { HP(c, u, v, 1, 1); }, hx = 0, hy0 = 0, SHAPE = [[4, 10], [2, 12], [1, 13], [0, 14], [0, 14], [0, 14], [0, 14], [0, 14], [0, 14], [0, 14], [1, 13], [1, 13], [2, 12]];
    SHAPE.forEach(function (s, v) { HP(B, s[0], v, s[1] - s[0] + 1, 1); P(BD, hx + s[1], hy0 + v); if (v > 2 && v < 10) P(BD, hx + s[1] - 1, hy0 + v); });
    HP(BLt, 3, 1, 3, 1); HP(BLt, 2, 2, 2, 1); HP(shade(B, 1.55), 3, 2, 1, 1); HP(BDD, 2, 12, 9, 1);   // the light on the dome; the shadow under the rim
    if (HM.st) { var e0 = HM.st[1]; HP(HM.st[0], 7, 0, 1, fr ? 4 : 11); if (e0) { HP(e0, 6, 0, 1, fr ? 4 : 11); HP(e0, 8, 0, 1, fr ? 4 : 11); } }
    (fr ? HM.L.f : HM.L.b).forEach(function (q) { HP(q[2], q[0], q[1]); HP(q[2], 14 - q[0], q[1]); });   // the edge of the logo, both sides
    if (fr) {
      HP(BDD, 3, 4, 9, 1);   // the brow of the shell over the face
      HP(shade(SK, .55), 4, 5, 7, 1); HP(SK, 4, 6, 7, 4); HP(shade(SK, .8), 9, 6, 2, 4); HP(shade(SK, .62), 4, 9, 7, 1);   // the face in the helmet's shadow
      HP('#15100c', 5, 6); HP('#15100c', 9, 6);   // the eyes
      if (lk.eyeblack) { HP('#0b0b0f', 5, 7); HP('#0b0b0f', 9, 7); }
      if (lk.beard) HP(lk.beard > 1 ? shade(hc, 1.05) : shade(SK, .5), 5, 9, 5, lk.beard > 1 ? 2 : 1);
      if (lk.visor) HP(lk.visor === 2 ? '#1c2f66' : '#a9d4ff', 4, 6, 7, 1); if (lk.visor && lk.visor !== 2) { HP('#15100c', 5, 6); HP('#15100c', 9, 6); }
      var MH = shade(M, lum(M) > .55 ? 1.12 : 1.5), MD = shade(M, .66);
      HP(M, 3, 5, 1, 6); HP(M, 11, 5, 1, 6); HP(MH, 3, 5, 1, 2); HP(M, 3, 8, 9, 1); HP(MH, 4, 8, 3, 1); HP(M, 4, 10, 7, 1); HP(M, 7, 8, 1, 4); HP(MD, 5, 11, 5, 1); HP(MD, 11, 8, 1, 3);   // the cage: the side posts, two bars and the upright
      HP('#ece8e0', 6, 12, 3, 1);   // the chin cup
    } else {
      HP(BD, 2, 11, 11, 1); HP(BDD, 3, 12, 9, 1);   // the bumper along the back of the shell
    }
  }
  var OUTL = false;   // the little list-row players (on a dark page, no pitch behind them): a faint rim round the cleats so a black one shows
  function player0(g, x, y, k, dir, pose, t, hl, lift, ph, hasBall) {
    if (pose === 'down' || pose === 'dive' || pose === 'pile') return playerGround(g, x, y, k, dir, pose, t, hl, lift, ph, hasBall);
    if (k.shirt && k.pants && (lum(k.shirt) < .14 || lum(k.pants) < .14)) { if (!k._lit) { k._lit = {}; for (var kk0 in k) if (kk0 !== '_lit') k._lit[kk0] = k[kk0]; ['shirt', 'pants', 'sock'].forEach(function (n) { if (k._lit[n] && lum(k._lit[n]) < .14) k._lit[n] = shade(k._lit[n], 1.1); }); } k = k._lit; }   // black kit lifted a step off the ink outline, so the outline still reads as an edge
    var lk = k.look || {}, SH = lk.shoe || '#111111', SOCK = k.sock || k.helmet, D = dir >= 0 ? 1 : -1, RAD = Math.PI / 180, ex = 'calm', i;
    if (pose === 'cheer' || pose === 'dance') y -= Math.round(Math.abs(Math.sin(t * 9)) * 3);
    if (lift) y -= lift;
    if (pose === 'spin') { D = Math.floor(t * 14) % 2 ? D : -D; pose = 'run'; y -= 1; }
    if (pose === 'juke') { D = Math.floor(t * 9) % 2 ? D : -D; pose = 'run'; }
    if (pose === 'flex') y -= Math.round(Math.abs(Math.sin(t * 5)) * 2);
    var leapt = pose === 'leap' || pose === 'catch' && lift > 0; if (pose === 'leap') pose = 'catch';
    var F = function (c, a, b, w, h) { g.fillStyle = c; var ra = Math.round(a); g.fillRect(x + (D > 0 ? ra : -ra - w), y + Math.round(b), w, h); };
    var LN = function (c, x0, y0, x1, y1, w) { var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), lk = ''; for (var q = 0; q <= n; q++) { var ax = x0 + (x1 - x0) * q / n - w / 2, ay = y0 + (y1 - y0) * q / n - w / 2, k3 = Math.round(ax) + ',' + Math.round(ay); if (k3 === lk) continue; lk = k3; F(c, ax, ay, w, w); } };   // (a stamp that lands on the last one's pixels is skipped)
    var JP = function (ox, oy, a, l) { return [ox + l * Math.sin(a * RAD), oy + l * Math.cos(a * RAD)]; };
    // ---- the pose: torso vector, head offset, legs [thigh angle, knee bend] far/near, arms [shoulder, elbow] far/near
    var T = [0, -7.6], hd = [1, -4], lg = [[-8, 0], [8, 0]], ar = [[-8, 12], [8, 12]], tuck = false, running = false, th = t * 21, sa = 1, we = 0;
    var ss = Math.sin, cs = Math.cos, mx = Math.max;
    var trl = pose === 'trail', osc = pose === 'osc', one = pose === 'one', look = pose === 'look', cov = pose === 'cover', htilt = 0; if (trl || osc || one || look || cov) pose = 'run';   // htilt: how far the helmet is thrown back (radians), chin up, to look at a ball above or behind him
    var rch = pose === 'reachn' ? 1 : pose === 'reachf' ? 0 : -1; if (rch >= 0) pose = 'run';   // reaching the ball out: 1 the near arm, 0 the far one   // trailing a receiver deep: flat out, head turned back for the ball, the near arm coming up to play it
    if (pose === 'run' || pose === 'stiff' || pose === 'back' || pose === 'hand') {
      var bk = pose === 'back', gv = GAIT ? clamp(GAIT.v / 8, 0, 1.15) : 1, sw = bk ? 26 : 50 * (.5 + .5 * gv); running = true; th = GAIT ? GAIT.d * (bk ? 3.6 : 2.5) * (GAIT.sf || 1) : t * (bk ? 15 : 21);   // the legs turn over with the ground covered: short choppy steps jogging, long strides flat out
      var KB = function (p) { return -(28 + 56 * (.45 + .55 * gv) * mx(0, cs(p - .3)) + (bk ? 0 : 22 * mx(0, ss(p)))); };   // the knee: tucked high as the leg swings through, still bent as the thigh reaches forward so the foot lands under the knee (no straight leg kicked out in front), soft through the stance, extending only at toe-off
      lg = [[sw * ss(th), KB(th)], [sw * ss(th + Math.PI), KB(th + Math.PI)]];
      T = bk ? [-1, -7] : [1.2 + 1.4 * Math.min(1, gv), -6.8]; hd = bk ? [0, -4.2] : [1.5, -4]; var am = bk ? 20 : 52 * (.55 + .45 * gv);
      ar = [[-am * ss(th), 70 + 25 * cs(th)], [am * ss(th), 70 - 25 * cs(th)]];
      if (pose === 'stiff') { var sx0 = Math.min(1, ph * 3.2); sx0 = sx0 * sx0 * (3 - 2 * sx0); ar[1] = [38 + 56 * sx0, 6 * (1 - sx0)]; } if (pose === 'hand') { ar[1] = [78, 12]; ar[0] = [-30, 70]; }
      if (hasBall && GAIT && GAIT.qb && pose !== 'hand') { ar[1] = [34, 92]; ar[0] = [44, 84]; tuck = true; }   // a quarterback in his drop: the ball up at his chest in both hands, ready to throw
      else if (hasBall && pose !== 'hand') {   // high and tight, in the arm away from the nearest tackler; both hands over it in traffic
        if (GAIT && GAIT.two) { ar[1] = [14, 104]; ar[0] = [52, 96]; } else if (pose === 'stiff') ar[0] = [14, 104]; else if (GAIT && GAIT.far) { ar[0] = [14, 104]; ar[1][0] *= 1.1; } else ar[1] = [14, 104];   // a stiff arm: the ball goes to the other arm
        tuck = true;
        var cA = pose === 'stiff' || GAIT && GAIT.far && !GAIT.two ? 0 : 1, sw2 = GAIT && GAIT.two ? 3 : 8 * (.5 + .5 * gv) * (GAIT && GAIT.loose ? 1.6 : 1);   // the carrying arm rides with the stride (a short pump, elbow locked to the ribs), so the ball moves with him instead of floating at his chest
        ar[cA] = [ar[cA][0] + sw2 * ss(th + (cA ? 0 : Math.PI)), ar[cA][1] - sw2 * .7 * cs(th)];
      }
      ex = pose === 'stiff' || GAIT && GAIT.two ? 'grit' : 'calm';
      if (rch >= 0 && hasBall) { var rk = Math.min(1, ph * 3.5); ar[rch] = [34 + 60 * rk, 60 * (1 - rk)]; ar[1 - rch] = [-40 + 20 * ss(th), 60]; ex = 'grit'; }   // the ball held out at arm's length in the inside hand, for every inch before he goes out
      if (trl) { hd = [0.1, -4.3]; if (ph > .4) ar[1] = [140 + 50 * Math.min(1, (ph - .4) * 2.5), 10]; ex = 'grit'; htilt = 0.4 * Math.min(1, ph * 3); }   // the trailing corner's head is back too, looking for the ball
      if (look && !hasBall) { hd = [-0.3, -4.4]; ex = 'grit'; htilt = 0.32 * Math.min(1, ph * 4); }   // a receiver at full speed picks the ball up: his helmet turns back toward the passer
      if (cov && hasBall) { ar = [[50, 86], [42, 94]]; T = [T[0] + 1.4, T[1] + 0.3]; ex = 'grit'; }   // both arms clamped round the ball as the hit comes
      if (osc && !hasBall) { hd = [-0.5, -4.5]; ar = [[164, 8], [150, 12]]; ex = 'grit'; htilt = 0.78 * Math.min(1, ph * 5); }   // the helmet thrown back 45 degrees, eyes on the ball over his shoulder   // over the shoulder: still in full stride, eyes back, both hands up for a ball dropping in behind his helmet
      if (one && !hasBall) { hd = [0.6, -4.4]; ar[1] = [176, -10]; ex = 'grit'; }   // one hand at full stretch, the other still pumping
    }
    else if (pose === 'drop') {   // the quarterback's drop, side on: shoulders square to the sideline and eyes downfield while he gets depth with quick crossover steps, the ball up at his chest in both hands
      running = true; th = GAIT ? GAIT.d * 3.4 : t * 14;
      var c0 = -10, xa = 30, k0 = mx(0, cs(th + .4)), k1 = mx(0, cs(th + Math.PI + .4));
      lg = [[c0 + xa * ss(th), -(10 + 38 * k0)], [c0 + xa * ss(th + Math.PI), -(10 + 38 * k1)]];   // the back foot reaches for depth, the front one crosses over behind it
      T = [0.4, -7.3]; hd = [1.8, -4.1]; ar = [[44, 84], [34, 92]]; tuck = true; ex = 'calm';
    }
    else if (pose === 'qbset') {   // at the top of the drop: the hitch into a balanced base, knees flexed, feet alive under him, the ball high and ready
      var ch = Math.floor(t * 5) % 2;   // (tall in the pocket: a light patter of the feet, not a squat)
      T = [1.0, -7.0]; hd = [1.8, -4]; lg = [[12, -(14 + ch * 5)], [-10, -(14 + (1 - ch) * 5)]]; ar = [[44, 84], [34, 92]]; tuck = true; ex = 'calm';
    }
    else if (pose === 'stand') { var br0 = Math.floor(t * 2) % 2 ? 0.4 : 0; T = [0, -7 + br0]; lg = [[-7, 0], [7, 0]]; ar = [[-6 + br0 * 6, 14], [7 - br0 * 6, 14]]; if (hasBall) { if (GAIT && GAIT.qb) { ar[1] = [34, 92]; ar[0] = [44, 84]; } else ar[1] = [14, 104]; tuck = true; } }
    else if (pose === 'set') { T = [7.4, .6]; hd = [15, 4.4]; lg = [[-30, -6], [28, -58]]; ar = [[58, -40], [52, -34]]; ex = 'grit'; }   // a three-point stance: feet staggered, knees bent and ahead of the hips, a flat back, the near hand straight down to the grass, the other forearm resting on the thigh, eyes up
    else if (pose === 'crouch') { T = [5.6, -3.6]; hd = [3.6, -3]; lg = [[60, -84], [48, -74]]; ar = [[36, 30], [28, 36]]; ex = 'grit'; }   // an offensive lineman before the snap: a two-point crouch, knees bent, leaning forward, hands out, eyes up (the four-point stance is the defensive line's)
    else if (pose === 'four') { var fb = Math.floor(t * 2.4) % 2 ? .5 : 0; T = [7.2, 1 - fb * .3]; hd = [14, 4.6]; lg = [[-30, -6], [28, -58]]; ar = [[56, -38], [50, -32]]; ex = 'grit'; }   // a defensive lineman's four-point stance: weight on the fingertips, hips up and back, shoulders low over the hands, eyes up, the heart barely moving
    else if (pose === 'wrset') { T = [2.6, -6.4]; hd = [1.6, -3.9]; lg = [[26, -34], [-20, -8]]; ar = [[-34, 50], [44, 62]]; ex = 'grit'; }   // a receiver's staggered two-point stance, leaning over the front foot
    else if (pose === 'gun' || pose === 'uc') { var gb = Math.floor(t * 2) % 2 ? 0.3 : 0; T = [1.2, -6.8 + gb]; hd = [1.8, -4]; lg = [[10, -16], [-8, -14]]; ar = [[40, 74], [32, 80]]; ex = 'calm'; }   // in the shotgun: tall, knees soft, hands together at the belt for the snap
    else if (pose === 'pblock') { var pf = Math.floor(t * 6) % 2, pj = Math.floor(t * 4) % 2; T = [2 + pj * .8, -6.5]; lg = [[-30, 25], [30, -45]]; ar = [[72 + pj * 26 + pf * 4, 8], [98 - pj * 26 - pf * 4, 14]]; ex = 'grit'; }   // hands punching out at the rusher, one then the other
    else if (pose === 'rblock') { T = [4.4, -5.6]; var cu = ss(t * 14); lg = [[-34 + cu * 8, 30], [34 - cu * 8, -50]]; ar = [[88, 4], [84, 10]]; ex = 'grit'; }
    else if (pose === 'wrap') { var wq = ss(t * 10); T = [5.6, -5.6]; lg = [[-36 + wq * 4, 30], [34, -52]]; ar = [[82 + wq * 6, 36], [74, 42]]; ex = 'grit'; }   // the wrap-up tackle: low and driving, both arms closing round the carrier
    else if (pose === 'pop') { T = [6.4, -5.5]; lg = [[-28, 18], [30, -30]]; ar = [[36, 82], [28, 88]]; ex = 'grit'; }   // the shoulder hit: arms tucked, the pads doing the work
    else if (pose === 'bull') { var bq = ss(t * 12); T = [5.4, -6]; lg = [[-36 + bq * 4, 30], [36, -50]]; ar = [[112, 8], [106, 10]]; ex = 'grit'; }   // a bull rush: hands up in the blocker's chest, legs driving
    else if (pose === 'rip') { var rq = ss(t * 10); T = [3.2, -6.4]; lg = [[-30, 26], [32, -44]]; ar = [[40, 50], [120 + rq * 50, 8]]; ex = 'grit'; }   // a rip move: the outside arm comes up under the blocker's
    else if (pose === 'jam') { var jp = ss(t * 14); T = [1.4, -6.9]; hd = [1.6, -4]; lg = [[-14, 8], [18, -10]]; ar = [[92 + jp * 8, 4], [88 + jp * 8, 8]]; ex = 'grit'; }   // press coverage: square at the line, both hands punching into the receiver's chest
    else if (pose === 'edgeset') { var eb0 = Math.floor(t * 2.4) % 2 ? .4 : 0; T = [5.4, -4.4 + eb0]; lg = [[-38, 32], [32, -42]]; ar = [[8, 2], [-44, 36]]; ex = 'grit'; }   // set on the edge before the snap: the bend, held still, a hand in the dirt, coiled to go
    else if (pose === 'bend') { var bs0 = Math.floor(t * 10) % 2; T = [5.4, -4.4]; lg = bs0 ? [[-38, 32], [32, -42]] : [[32, -42], [-38, 32]]; ar = [[8, 2], [-44, 36]]; ex = 'grit'; }   // bending the edge: chest low over his knees, the inside hand skimming the turf, the far arm driving back
    else if (pose === 'swim') { var sw2 = ss(t * 9); T = [3, -6.2]; lg = [[-28, 28], [30, -45]]; ar = [[160 + sw2 * 20, 5], [84, 12]]; ex = 'grit'; }
    else if (pose === 'kneel') { T = [-1, -6.6]; lg = [[62, -62], [-4, -88]]; ar = [[40, 80], [30, 85]]; var kp = Math.floor(t * 3) % 2; if (kp) ar = [[150, 10], [140, 15]]; }
    else if (pose === 'kick') {   // one continuous motion, never a jump between key poses: the heel cocks up behind him, the leg whips through with the knee snapping straight at the ball, then follows through high and settles; the plant leg stays soft
      var sm3 = function (v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, kth, kkn;
      if (ph < .3) { var w0 = sm3(ph / .3); kth = -32 * w0; kkn = -105 * w0; }
      else if (ph < .5) { var w1 = sm3((ph - .3) / .2); kth = -32 + 140 * w1; kkn = -105 + 101 * w1; }
      else { var w2 = sm3((ph - .5) / .5); kth = 108 - 40 * w2; kkn = -4 - 26 * w2; }
      var lb = ph > .3 && ph < .7 ? Math.sin(Math.PI * (ph - .3) / .4) : 0; T = [-1.5 - 1.6 * lb, -7]; lg = [[-6, -10], [kth, kkn]]; ar = [[-62 - 14 * lb, 20], [48 + 10 * lb, 30]]; ex = 'grit';   // he leans back as the leg comes through, the arms spread for balance
    }
    else if (pose === 'throw') {
      ex = 'grit';
      if (ph < .15) { T = [0, -7]; lg = [[-18, 0], [22, 0]]; ar = [[38, 105], [30, 112]]; ex = 'calm'; }
      else if (ph < .22) { T = [-.8, -7]; lg = [[-22, 0], [26, 0]]; ar = [[96, 0], [-88, -88]]; }
      else if (ph < .334) { T = [-1.6, -7]; lg = [[34, -6], [-24, 0]]; ar = [[100, 0], [-120, -60]]; }
      else if (ph < .45) { T = [2.2, -6.6]; lg = [[32, -12], [-28, -60]]; ar = [[18, 100], [140, 22]]; ex = 'yell'; }
      else if (ph < .6) { T = [3, -6.2]; lg = [[32, -12], [-30, -55]]; ar = [[-20, 40], [64, 42]]; }
      else { T = [1, -6.8]; lg = [[26, -6], [-16, 0]]; ar = [[8, 40], [22, 32]]; ex = 'calm'; }
      if (lk.lefty) ar = [ar[1], ar[0]];   // a left-hander throws with the other arm
    }
    else if (pose === 'toetap') {   // the sideline catch: stretched out for it, the back toe dragging and the front one on the chalk, then it is tucked as he goes over
      if (ph < .55) { T = [3.4, -6.2]; hd = [1.8, -4.1]; lg = [[-58, 4], [26, -6]]; ar = [[108, 4], [98, 8]]; } else { T = [3.2, -6.3]; hd = [1.5, -3.9]; lg = [[-52, 6], [22, -8]]; ar = [[14, 104], [36, 105]]; tuck = true; }
      ex = 'grit'; dust = 1;
    }
    else if (pose === 'helm') { var hb0 = Math.floor(t * 1.5) % 2; T = [-.4, -7]; hd = [hb0 ? .2 : .6, -4.1]; lg = [[-8, 0], [8, 0]]; ar = [[122, 128], [112, 134]]; ex = 'calm'; }   // hands on his helmet: he can't believe it
    else if (pose === 'catch') {   // eyes and hands to the ball, then it is put away; on the run the legs keep going (no skid to a stop to catch it), in the air they tuck under him
      var cv0 = GAIT ? clamp(GAIT.v / 8, 0, 1.1) : 0, cth = GAIT ? GAIT.d * 2.5 : 0, rl = [[40 * cv0 * ss(cth), -(18 + 50 * cv0 * mx(0, cs(cth + .5)))], [40 * cv0 * ss(cth + Math.PI), -(18 + 50 * cv0 * mx(0, cs(cth + Math.PI + .5)))]];
      if (leapt && !hasBall && ph < .62) htilt = 0.5 * Math.min(1, ph * 6);   // up for it: chin up, eyes on the ball
      if (ph < .6) { T = [1, -6.9]; lg = leapt ? [[34, -70], [8, -40]] : cv0 > .35 ? rl : GAIT && GAIT.toe ? [[2, 0], [-30, -36]] : [[-10, 0], [28, -48]]; ar = leapt ? [[160, 6], [152, 10]] : cv0 > .7 && ph < .45 ? [[148, 14], [140, 18]] : [[132, 8], [122, 12]]; ex = 'grit'; running = cv0 > .35 && !leapt; }   // a high point with both arms full stretch; reaching out in stride over the shoulder on a ball he runs under
      else { T = [1.4 + cv0, -6.8]; lg = cv0 > .35 ? rl : [[-8, 0], [12, -10]]; ar = [[14, 104], [36, 105]]; tuck = true; running = cv0 > .35; }
    }
    else if (pose === 'cheer') { var ch = Math.floor(t * 6) % 2, hop = Math.abs(ss(t * 9)), sq0 = 1 - Math.min(1, hop * 2.5); T = [0, -7 + sq0 * 1.2]; lg = [[-8 + 30 * sq0, -56 * sq0], [12 + 26 * sq0, -50 * sq0]]; ar = [[132 + ch * 22, 14 - sq0 * 30], [132 + (1 - ch) * 22, 14 - sq0 * 30]]; hd = [1, -4.5]; ex = 'yell'; }   // a jump for joy: squats into it, straightens out at the top
    else if (pose === 'dance') { var dl = Math.floor(t * 5) % 2; T = [dl ? 1 : -1, -7]; lg = [[dl ? 24 : -14, dl ? -30 : 0], [dl ? -14 : 24, dl ? 0 : -30]]; ar = [[dl ? 150 : 60, 20], [dl ? 60 : 150, 20]]; ex = 'yell'; }
    else if (pose === 'flex') { var fl = Math.floor(t * 6) % 2; T = [1.6, -6.2]; hd = [1.6, -3.8]; lg = [[-28, 24], [32, -40]]; ar = [[96 - fl * 6, 70], [104 + fl * 6, 64]]; ex = fl ? 'yell' : 'grit'; }   // a wide, sat-down stance, hunched forward, both biceps up in front of him and pumping
    else if (pose === 'point') { var pu = Math.floor(t * 4) % 2; T = [-.6, -7]; lg = [[-12, 0], [12, 0]]; ar = [[-12, 24], [pu ? 160 : 140, 0]]; hd = [.6, -4.4]; ex = 'yell'; }
    else if (pose === 'signal') { var sg = Math.floor(t * 3) % 2; T = [0, -7]; lg = [[-16, 0], [18, 0]]; ar = [[-10, 40], [sg ? 160 : 145, 0]]; }
    else if (pose === 'mesh') { running = true; th = t * 12; lg = [[22 * ss(th), -(14 + 36 * mx(0, cs(th + .5)))], [22 * ss(th + Math.PI), -(14 + 36 * mx(0, cs(th + Math.PI + .5)))]]; T = [3.6, -6.3]; hd = [1.2, -4]; ar = [[44, 100], [62, 84]]; ex = 'grit'; }
    else if (pose === 'ready') { var rb0 = Math.floor(t * 2.2) % 2 ? .3 : 0; T = [3, -6.4 + rb0]; hd = [1.5, -4]; lg = [[30, -46], [22, -40]]; ar = [[46, 44 - rb0 * 10], [38, 52]]; ex = 'grit'; }
    else if (pose === 'plane') { running = true; th = t * 18; lg = [[26 * ss(th), -(18 + 50 * mx(0, cs(th + .5)))], [26 * ss(th + Math.PI), -(18 + 50 * mx(0, cs(th + Math.PI + .5)))]]; T = [1.4 + ss(t * 5) * 1.2, -6.9]; ar = [[92, 4], [-88, 4]]; ex = 'yell'; }
    else if (pose === 'dab') { var db0 = Math.floor(t * 2.4) % 2; T = [1, -7]; hd = [1.6, -3.7]; lg = [[-10, 0], [10, 0]]; ar = db0 ? [[104, 104], [152, 0]] : [[152, 0], [104, 104]]; ex = 'yell'; }
    else if (pose === 'chest') { var ct = Math.floor(t * 5) % 2; T = [0, -7]; lg = [[-12, 0], [12, 0]]; ar = [[-8, 14], ct ? [34, 126] : [24, 132]]; ex = 'yell'; hd = [1.2, -4.3]; }
    else if (pose === 'cradle') { var cr = ss(t * 5); T = [cr * 1.2, -7]; lg = [[-8, 0], [10, 0]]; ar = [[46 + cr * 8, 76], [40 - cr * 8, 82]]; ex = 'yell'; }
    else if (pose === 'clap') { var cl = Math.floor(t * 6) % 2; T = [0, -7]; lg = [[-8, 0], [8, 0]]; ar = [[66 + cl * 12, 84], [72 + cl * 10, 78]]; ex = 'yell'; }
    else if (pose === 'pump') { var pm = Math.floor(t * 5) % 2; T = [0, -7]; lg = [[-12, 0], [12, 0]]; ar = [[-10, 24], [pm ? 168 : 138, pm ? 0 : 40]]; ex = 'yell'; }
    else if (pose === 'griddy') { var gq = Math.floor(t * 6) % 2; y -= gq; T = [1.4, -6.8]; hd = [1.8, -3.8]; lg = gq ? [[-4, 0], [-22, -112]] : [[-22, -112], [-4, 0]]; ar = gq ? [[64, 76], [-46, 64]] : [[-46, 64], [64, 76]]; ex = 'yell'; }   // the Griddy: hopping heel to heel, the arms swinging through across the body
    else if (pose === 'salute') { var sl0 = (t % 2) < .25; T = [-.4, -7.4]; hd = [.8, -4.4]; lg = [[-3, 0], [3, 0]]; ar = [[-4, 6], sl0 ? [70, 60] : [100, 116]]; ex = 'grit'; }   // stands to attention and snaps a salute at the crowd
    else if (pose === 'archer') { var ac = (t % 1.6) / 1.6; T = [-.6, -7]; hd = [1.4, -4.2]; lg = [[-24, 0], [26, 0]]; ar = ac < .62 ? [[90, 0], [-88 + 10 * (1 - ac / .62), 176 - 40 * (1 - ac / .62)]] : [[94, 0], [-112, 12]]; ex = ac < .62 ? 'grit' : 'yell'; }   // bow and arrow: the far arm holds the bow out, the near one draws the string to his chin and lets it fly
    else if (pose === 'guns') { var gn = Math.floor(t * 4) % 2; T = [.6, -7]; hd = [1.4, -4]; lg = [[-18, 0], [20, 0]]; ar = gn ? [[104, 14], [112, 10]] : [[86, 4], [90, 2]]; ex = 'yell'; }   // finger guns at the camera, the hands kicking up with each shot
    else if (pose === 'akimbo') { T = [0, -7 + (Math.floor(t * 1.2) % 2 ? .3 : 0)]; lg = [[-7, 0], [7, 0]]; ar = [[-38, 104], [-30, 98]]; ex = 'calm'; }   // hands on his hips, catching his breath
    else if (pose === 'open') { var wv = Math.floor(t * 5) % 2; T = [0, -7]; lg = [[-8, 0], [8, 0]]; ar = [[-8, 14], [wv ? 168 : 150, 8]]; ex = 'yell'; }   // a receiver who has come open: the near hand up, waving for it
    else if (pose === 'swat') { var hp9 = Math.abs(ss(t * 7)); T = [0, -7.4 - hp9 * .8]; lg = [[-6 + 10 * hp9, -14 * hp9], [6 + 8 * hp9, -12 * hp9]]; ar = [[168, 6], [158, 6]]; ex = 'grit'; }   // a lineman getting his hands up into the passing lane
    else if (pose === 'armsf') { T = [0, -7]; lg = [[-6, 0], [6, 0]]; ar = [[84, 6], [94, 4]]; ex = 'grit'; }   // both arms straight out in front (lying on his back: reaching up for a hand; face down: pressing the turf)
    else if (pose === 'help') { T = [3.6, -5.6]; hd = [1.6, -4]; lg = [[-24, 18], [22, -10]]; ar = [[40, 10], [52, 6]]; ex = 'calm'; }   // a lineman bent over his quarterback, both hands down to him
    else if (pose === 'pull') { T = [-2.2, -6.8]; hd = [-.6, -4.4]; lg = [[-18, 0], [20, 0]]; ar = [[76, 8], [86, 6]]; ex = 'grit'; }   // and hauling him up: sat back on his heels, arms straight
    else if (pose === 'shake') { var pm2 = ss(t * 13); T = [.7, -7.2]; hd = [1.4, -4.2]; lg = [[-10, 0], [12, 0]]; ar = [[-6, 16], [70 + pm2 * 9, 22 - pm2 * 8]]; ex = 'calm'; }   // the handshake: leaning in a touch, the near hand out to his, pumping
    else if (pose === 'five') { var f5 = (t % 1.1) / 1.1, up5 = f5 < .45 ? f5 / .45 : f5 < .6 ? 1 : 1 - (f5 - .6) / .4; y -= Math.round(up5 * 2); T = [.4, -7.3]; hd = [1.2, -4.5]; lg = [[-6, -up5 * 20], [10, -up5 * 24]]; ar = [[-10, 20], [110 + 58 * up5, 30 - 26 * up5]]; ex = up5 > .8 ? 'yell' : 'calm'; }   // a high five: a little hop and the hand up to meet his
    else if (pose === 'hug') { var hg = ss(t * 4); T = [1.3 + hg * .3, -6.9]; hd = [1.8, -4]; lg = [[-6, 0], [14, -10]]; ar = [[86, 72 + hg * 4], [94, 64 - hg * 4]]; ex = 'calm'; }   // a bro hug: both arms round him, rocking
    else if (pose === 'pat') { var pt2 = Math.floor(t * 5) % 2; T = [.5, -7.2]; hd = [1.2, -4.2]; lg = [[-10, 0], [10, 0]]; ar = [[-8, 16], [100 + pt2 * 12, 40 - pt2 * 10]]; ex = 'calm'; }   // a pat on the shoulder pads
    else if (pose === 'heart') { var hw = ss(t * 3); T = [hw * .8, -7.2]; hd = [1, -4.4]; lg = [[-8, 0], [8, 0]]; ar = [[154, 68], [160, 62]]; ex = 'calm'; }   // a heart over his head for the fans, swaying with it
    else if (pose === 'bowc') { var bq = (t % 2.2) / 2.2, dn = bq < .55 ? 1 : 0; T = dn ? [4.6, -5] : [-.6, -7.2]; hd = dn ? [2.4, -3.2] : [.6, -4.4]; lg = [[-6, 0], [12, 0]]; ar = dn ? [[-58, 8], [30, 104]] : [[-20, 30], [156, 6]]; ex = dn ? 'calm' : 'yell'; }   // a bow to the crowd, one hand across his waist, then up with an arm to the sky
    else if (pose === 'shush') { T = [.4, -7]; hd = [1.6, -4]; lg = [[-14, 0], [14, 0]]; ar = [[-10, 20], [56, 124]]; ex = 'calm'; }   // a finger to the facemask: quiet, road crowd
    else if (pose === 'chop') { var cq = (t % .7) / .7, up0 = cq < .45; T = up0 ? [-.8, -7.2] : [3.2, -6.2]; hd = up0 ? [.6, -4.4] : [2, -3.6]; lg = [[-20, 0], [26, -10]]; ar = up0 ? [[170 - cq * 20, 8], [176 - cq * 20, 6]] : [[64, 6], [58, 8]]; ex = 'yell'; }   // the lumberjack: winds the axe up over his head, chops it down after a sack
    else if (pose === 'belt') { var bt = Math.floor(t * 4) % 2; T = [bt ? .8 : -.8, -7]; hd = [1.2, -4.2]; lg = [[-14, 0], [14, 0]]; ar = (t % 2.2) < 1.3 ? [[22, 96], [26, 92]] : [[150, 20], [156, 16]]; ex = 'yell'; }   // the title belt: hands round his waist fastening it, a shimmy, then holds it up over his head
    else if (pose === 'nono') { var wg0 = Math.floor(t * 7) % 2; T = [.2, -7.2]; hd = [wg0 ? 1.4 : .6, -4.2]; lg = [[-10, 0], [10, 0]]; ar = [[-8, 20], [146, wg0 ? 26 : -6]]; ex = 'yell'; }   // the finger wag: not in my house
    else if (pose === 'wings') { var wf = ss(t * 12); y -= Math.round(Math.abs(ss(t * 6))); T = [1.6, -6.8]; hd = [1.6, -3.9]; lg = [[-16 + wf * 10, -20], [18 - wf * 10, -24]]; ar = [[-96 + wf * 22, 4], [96 - wf * 22, 4]]; ex = 'yell'; }   // arms out like wings, flapping, banking away from the play
    else if (pose === 'stretch') { var st = ss(t * 3); T = [st * 1.6, -7]; lg = [[-16, 0], [16, 0]]; ar = [[164, 0], [172, 0]]; }
    else if (pose === 'stumble') { var sb = ss(t * 16); T = [-1.6, -7.1]; hd = [-.4, -4.1]; lg = [[16 + sb * 14, -26 - mx(0, sb) * 20], [-14 - sb * 14, -26 - mx(0, -sb) * 20]]; ar = [[-34, 30], [48, 34]]; ex = 'grit'; }   // shoved: short choppy steps backward, chest up, arms low and out a little for balance
    else if (pose === 'stagger') { var sk = ss(t * 12); T = [-2.4, -6.7]; lg = [[24 + sk * 8, -20], [-20 - sk * 8, -30]]; ar = [[-76, 20], [116, 24]]; ex = 'shock';
      if (hasBall) {   // a man with the ball being taken down covers it up: the ball arm clamps it to his chest, the other hand goes out to break the fall (forward) or flails back (knocked off his feet)
        if (POSE0 === 'trip') { T = [1.8, -6.6]; lg = [[30 + sk * 6, -26], [-16, -34]]; ar = [[64 - 24 * ph, 14 + 10 * ph], [24, 112]]; ex = 'grit'; }
        else { ar = [[-118 + sk * 10, 30], [22, 110]]; ex = 'grit'; }
      } }
    // proportions: a team helmet for a head (about a third of the height), broad shoulder pads tapering to a narrow waist, thick thighs, long shins, real hands
    T = [T[0] * 1.15, T[1] * 1.45]; hd = [hd[0] * .4 + .6, -6.4 + (hd[1] + 4) * .4];
    var BK0 = (k.bs && k.bs.bulk) || 0, LTH = V2 ? 5.7 - BK0 * 1.1 : 4.8, LSH = V2 ? 6.3 - BK0 * 1.3 : 5.1;   // v2: long legs on the fast men (a sprinter's build under the big helmet), shorter, thicker ones under the big men
    if (pose === 'kneel') { var kc = Math.acos(clamp((LTH - LSH) / LTH, -1, 1)) / RAD; lg = [[kc, -kc], [0, -90]]; }   // taking a knee: the front knee bent a right angle (thigh level, shin straight down), the back thigh straight down with the knee on the turf and the shin lying flat behind it; the hip sits at the height that makes both true
    if (V2) T = [T[0] * 1.08, T[1] * (1.06 + BK0 * .05)];   // v2: long legs on the fast men, shorter, thicker ones under the big men
    if (V2 && BK0 > .6 && /^(pblock|rblock|ready)$/.test(pose)) { lg = [[lg[0][0] - 6, lg[0][1]], [lg[1][0] + 6, lg[1][1]]]; T = [T[0] + .4, T[1] + .4]; }   // a big man's base: feet wider, sat lower
    var K0 = JP(0, 0, lg[0][0], LTH), F0 = JP(K0[0], K0[1], lg[0][0] + lg[0][1], LSH), K1 = JP(0, 0, lg[1][0], LTH), F1 = JP(K1[0], K1[1], lg[1][0] + lg[1][1], LSH);
    var hy = -Math.max(F0[1], F1[1]); hy = Math.max(-12, Math.min(-3, hy));
    var S = [T[0], hy + T[1]], HIP = [0, hy], CC = [S[0] + hd[0], S[1] + hd[1]];
    var SL = D > 0 ? -1 : 1, rW = function (v) { return Math.max(1, Math.round(v)); };   // SL: one pixel toward the screen's left (the light) in the body's own mirrored space
    var LNT = function (c, x0, y0, x1, y1, w0, w1) { var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5)); for (var q = 0, lk = ''; q <= n; q++) { var f = q / n, w = rW(w0 + (w1 - w0) * f), cx0 = x0 + (x1 - x0) * f - w / 2, cy0 = y0 + (y1 - y0) * f - w / 2, k3 = Math.round(cx0) + ',' + Math.round(cy0) + ',' + w; if (k3 === lk) continue; lk = k3; if (w < 3) F(c, cx0, cy0, w, w); else { F(c, cx0 + 1, cy0, w - 2, 1); F(c, cx0, cy0 + 1, w, w - 2); F(c, cx0 + 1, cy0 + w - 1, w - 2, 1); } } };   // a tapered limb, whole pixels only, its brush with the corners cut so limbs are round, never boxes
    var leg2 = function (a, b, near) {   // v2: a thigh that is full at the hip and tapers to the knee, a knee pad, a calf that swells behind the shin and thins to the ankle, a low cleat
      var col = near ? k.pants : shade(k.pants, .62), kn = JP(HIP[0], HIP[1], a, LTH), ft = JP(kn[0], kn[1], a + b, LSH); if (pose === 'kneel' && Math.abs(a + b) > 75) { kn[1] = -2; ft[1] = -1; }   /* the back knee and the heel at one height: the shin level on the turf */ if (running) for (var ik = 0; ik < 12 && ft[1] > 0; ik++) { b -= 5; ft = JP(kn[0], kn[1], a + b, LSH); } ft[1] = Math.min(ft[1], 0);   /* a planted foot that would go through the turf flexes the knee (an athlete runs on a bent leg), never a shin squashed flat into a locked-back knee */
      var rt = [HIP[0] + clamp((kn[0] - HIP[0]) * .35, -1.6, 1.6) + (near ? .4 : -.4), HIP[1]], TW = 4.3 + BK0 * .3, SW = 2.7 + BK0 * .2, sa2 = (a + b) * RAD, bkv = [-Math.cos(sa2), Math.sin(sa2)];
      var sk2 = near ? SOCK : shade(SOCK, .66), cf = [kn[0] + (ft[0] - kn[0]) * .3 + bkv[0] * .9, kn[1] + (ft[1] - kn[1]) * .3 + bkv[1] * .9];
      if (near) { var ink = shade(k.pants, .38); LNT(ink, rt[0], rt[1] + 1, kn[0], kn[1], TW + 1.2, TW); LNT(ink, kn[0], kn[1] + 1, ft[0], ft[1] - 1, SW + 1.4, SW + .6); }   // its own dark edge where it crosses the far leg
      var kb = pose === 'kneel' && Math.abs(a + b) > 75;   // the kneeling man's back leg: the shin a dead straight bar lying on the turf, its underside on the ground, level with the sole of the front cleat
      if (kb) { var bx0 = Math.round(Math.min(kn[0], ft[0])), bw0 = Math.max(2, Math.round(Math.abs(kn[0] - ft[0]))); F(sk2, bx0, -3, bw0, 2); F(shade(sk2, .6), bx0, -1, bw0, 1); F(shade(sk2, 1.25), bx0, -3, bw0, 1); F(near ? shade(k.pants, 1.3) : shade(k.pants, .9), Math.round(kn[0]) - 1, -3, 2, 1); }
      else { LNT(sk2, kn[0], kn[1] + 1, ft[0], ft[1] - 1, SW + .4, SW - .6); LNT(sk2, kn[0], kn[1] + 1.2, cf[0], cf[1], SW, SW + .6); }   // the sock over the calf, down to a thin ankle
      if (near) { LN(shade(SOCK, 1.22), kn[0] + SL * .8, kn[1] + 1.5, cf[0] + SL * .8, cf[1], 1); F(lk.sockS || k.stripe, kn[0] - 1, kn[1] + 1.6, 2, 1); }   // the lit shin, a band at the top of the sock
      if (!near && pose === 'kneel') { var ink2 = shade(k.pants, .38); LNT(ink2, rt[0], rt[1] + 1, kn[0], kn[1], TW + 1.2, TW); }   // a kneeling man's back leg gets its own dark edge too, so the gap between his two legs shows (even in white pants)
      LNT(col, rt[0], rt[1], kn[0], kn[1], TW, TW - 1.2);   // the thigh
      var ta2 = a * RAD, bk2 = [-Math.cos(ta2), Math.sin(ta2)]; LNT(col, rt[0] + bk2[0] * 1.2, rt[1] + bk2[1] * 1.2, rt[0] + (kn[0] - rt[0]) * .3 + bk2[0] * 1, rt[1] + (kn[1] - rt[1]) * .3 + bk2[1] * 1, TW - .6, TW - 1.2);   // the seat: a rounded glute behind the top of the thigh
      if (near) { LN(shade(col, 1.2), rt[0] + SL * 1.1, rt[1] + .5, kn[0] + SL * .7, kn[1] - .5, 1); LN(k.stripe, rt[0], rt[1] + .5, kn[0], kn[1] - .5, 1); F(shade(col, 1.3), kn[0] - .5 + SL * .5, kn[1] - .5, 1, 1); }   // lit front, the side stripe, a knee pad
      else LN(shade(col, .78), rt[0] - SL, rt[1] + .5, kn[0] - SL * .6, kn[1], 1);
      if (near) { var tmx = (rt[0] + kn[0]) / 2, tmy = (rt[1] + kn[1]) / 2; LN(shade(col, .72), tmx - SL * 1.4, tmy - 1, kn[0] - SL * 1.1, kn[1] - .5, 1); F(shade(col, 1.35), tmx + SL * 1.2 - .5, tmy - .5, 1, 1); F(shade(SOCK, 1.3), cf[0] - .5, cf[1] - .5, 1, 1); F(shade(SOCK, .7), cf[0] + bkv[0] * .8 - .5, cf[1] + bkv[1] * .8 + .5, 1, 1); }   // the quad's bulge lit, the hamstring in shade, a lit calf
      var shc = near ? SH : shade(SH, .7);
      if (OUTL && lum(SH) < .35) { g.fillStyle = 'rgba(205,215,230,.55)'; if (kb) g.fillRect(Math.round(ft[0]) - 5, -4, 6, 8); else g.fillRect(Math.round(ft[0] - 2.5), Math.round(ft[1] - 3), 8, 5); }   // (a faint light rim round a dark cleat)
      if (kb) { var fx = Math.round(ft[0]) - 3; F(shc, fx, -3, 3, 4); F(shc, fx, 1, 2, 1); F(shade(shc, .8), fx + 1, 2, 1, 1); F(shade(shc, .5), fx - 1, -3, 1, 4); F(shade(shc, .5), fx - 1, 1, 1, 1); F(shade(shc, 1.35), fx + 1, -3, 1, 1); }   // his back foot hangs off the end of the shin with the toes pointing down into the turf (a right angle to the shin, tapering to the toe), the sole (dark) to the back
      else { F(shc, ft[0] - 1.5, ft[1] - 2, 4, 1); F(shc, ft[0] - 1.5, ft[1] - 1, 6, 1); F(shade(shc, .6), ft[0] - 1.5, ft[1], 6, 1); }   // a low cleat with a pointed toe and a dark sole
      if (near) F(shade(SH, lum(SH) > .5 ? .78 : 1.7), ft[0] + 1.5, ft[1] - 1, 2, 1);
      if (lk.spats) F(near ? '#f4f4ee' : '#c8c8c0', ft[0] - 1.5, ft[1] - 3, 4, 2);

    };
    var leg = function (a, b, col) {   // thigh in pants (stripe down the side), shin in a sock with a band, a shoe with a lit toe
      if (V2) return leg2(a, b, col === k.pants);
      var kn = JP(HIP[0], HIP[1], a, 4.8), ft = JP(kn[0], kn[1], a + b, 5.1), near = col === k.pants; ft[1] = Math.min(ft[1], 0);
      var rt = [HIP[0] + clamp((kn[0] - HIP[0]) * .4, -1.8, 1.8), HIP[1]], mq = [rt[0] + (kn[0] - rt[0]) * .55, rt[1] + (kn[1] - rt[1]) * .55], cf = [kn[0] + (ft[0] - kn[0]) * .35, kn[1] + (ft[1] - kn[1]) * .35];   // each leg hangs from its own hip socket (not one point between them, which made a cone), the thigh full to mid-way, the calf swelling under the knee
      var sk2 = near ? SOCK : shade(SOCK, .7);
      if (near) { var ink = shade(col, .4); LN(ink, mq[0], mq[1], kn[0], kn[1], 5); LN(ink, kn[0], kn[1] + 1, ft[0], ft[1] - 1, 3.6); }   // the near leg carries its own dark edge where it crosses the far one: two legs, never one shape
      LN(col, rt[0], rt[1], mq[0], mq[1], 4); LN(col, rt[0], rt[1], kn[0], kn[1], 3);
      if (near) { LN(shade(col, 1.18), rt[0] + 1, rt[1], mq[0] + .5, mq[1], 1); LN(k.stripe, rt[0] + 1, rt[1] + 1, kn[0] + 1, kn[1], 1); F(shade(col, 1.25), kn[0] - .5, kn[1] - .5, 1, 1); }   // a lit front of the thigh, the side stripe, a knee pad catching the light
      LN(sk2, kn[0], kn[1] + 1, ft[0], ft[1] - 1, 2); LN(sk2, kn[0], kn[1] + 1.5, cf[0] - .5, cf[1], 3); if (near) LN(k.stripe, kn[0], kn[1] + 1.5, kn[0] + (ft[0] - kn[0]) * .2, kn[1] + 2.2, 2);
      var shc = near ? SH : shade(SH, .78); F(shc, ft[0] - 1.5, ft[1] - 2, 4, 1); F(shc, ft[0] - 1.5, ft[1] - 1, 5, 1); if (near) { F(shade(SH, lum(SH) > .5 ? .8 : 1.6), ft[0] + .5, ft[1] - 2, 1, 1); F(shade(SH, .45), ft[0] - 1.5, ft[1] - 1, 1, 1); }   // a slim cleat: a low heel collar, a pointed toe, a lit lace line, a heel stud
      if (lk.spats) F(near ? '#f4f4ee' : '#c8c8c0', ft[0] - 1.5, ft[1] - 3, 4, 2);   // spats: the ankle and the top of the cleat taped white
    };
    var arm = function (a, b, col, near) {
      var up = clamp((a - 100) / 55, 0, 1) * clamp(1 - Math.abs(b) / 70, 0, 1), sh = [S[0], S[1] + 1 - up], el = JP(sh[0], sh[1], a, (V2 ? 5.8 - BK0 * .6 : 5) + up * 2.4), hn = JP(el[0], el[1], a + b, (V2 ? 5.2 - BK0 * .4 : 4.6) + up * 3), sk = near ? k.skin : shade(k.skin, .85);   // a raised arm reaches up past the big helmet (a hand over the head reads as joy from across the field)
      var sd = near === (D > 0) ? 'right' : 'left', sv = lk.sleeve && (!lk.sleeveArm || lk.sleeveArm === sd);   // a sleeve on both arms, or on one (sleeveArm 'left' | 'right'), in the jersey colour or its own
      var svc = typeof lk.sleeve === 'string' ? (near ? lk.sleeve : shade(lk.sleeve, .85)) : col;
      if (near && (up > .2 || hn[1] < S[1] - 3)) { var ik = lum(k.helmet) < .2 ? '#6a7080' : '#0d1018'; LN(ik, sh[0], sh[1] + 1, el[0], el[1], 3); LN(ik, el[0], el[1], hn[0], hn[1], 3); F(ik, hn[0] - 1.5, hn[1] - 1.5, 4, 4); }   // thin, and a light rim instead of ink against a black shell   // a raised arm crosses the helmet: its own ink edge keeps it from melting into the shell
      var AW = V2 ? 2.6 + BK0 * .5 : 2, SVW = V2 ? 4 + BK0 * .4 : 3;   // v2: a big man's arms are thicker, the sleeve hugs a bigger upper arm
      if (V2) { LNT(sv ? svc : sk, sh[0], sh[1], el[0], el[1], AW + 1, AW); LNT(sv ? svc : sk, el[0], el[1], hn[0], hn[1], AW + .4, AW - .4); if (!sv) {   // muscle: the forearm lit along its top and shaded underneath, a bicep catching the light below the sleeve, a tricep in shadow
          var ux = el[0] - sh[0], uy = el[1] - sh[1], ul = Math.hypot(ux, uy) || 1, nx = -uy / ul, ny = ux / ul; if (nx * SL < 0) { nx = -nx; ny = -ny; }   // the normal toward the light
          var fx = hn[0] - el[0], fy = hn[1] - el[1], fl = Math.hypot(fx, fy) || 1, mx2 = -fy / fl, my2 = fx / fl; if (mx2 * SL < 0) { mx2 = -mx2; my2 = -my2; }
          var hiC = shade(k.skin, near ? 1.24 : 1.05), loC = shade(k.skin, near ? .66 : .6);
          LN(loC, el[0] - mx2 * .9, el[1] - my2 * .9, el[0] + fx * .7 - mx2 * .8, el[1] + fy * .7 - my2 * .8, 1);
          if (near) { LN(hiC, el[0] + fx * .1 + mx2 * .7, el[1] + fy * .1 + my2 * .7, el[0] + fx * .55 + mx2 * .6, el[1] + fy * .55 + my2 * .6, 1); F(hiC, sh[0] + ux * .62 + nx * .9 - .5, sh[1] + uy * .62 + ny * .9 - .5, 1, 1); F(loC, sh[0] + ux * .7 - nx * 1.1 - .5, sh[1] + uy * .7 - ny * 1.1 - .5, 1, 1); }
        } }
      else { LN(sv ? svc : sk, sh[0], sh[1], el[0], el[1], 2); LN(sv ? svc : sk, el[0], el[1], hn[0], hn[1], 2); }
      LN(col, sh[0], sh[1], sh[0] + (el[0] - sh[0]) * (V2 ? .5 : .45), sh[1] + (el[1] - sh[1]) * (V2 ? .5 : .45), SVW);   // the jersey sleeve
      if (near) F(k.stripe, sh[0] + (el[0] - sh[0]) * .4 - .5, sh[1] + (el[1] - sh[1]) * .4 - .5, 2, 1);   // a sleeve stripe
      var sk2 = sd === 'left' ? 'L' : 'R', pk2 = function (n) { var v = lk[n + sk2]; return v === undefined ? lk[n] : v; }, dm = function (c) { return near ? c : shade(c, .85); };   // each arm its own gear, as NFL 2K5's left / right slots
      var el2 = pk2('elbow'); if (el2) F(dm(el2), el[0] - 1, el[1] - 1, 2, 2);   // an elbow pad
      var wr2 = pk2('wrist'), wp = [el[0] + (hn[0] - el[0]) * .72, el[1] + (hn[1] - el[1]) * .72];
      if (lk.card && lk.card === sd) { F('#f4f4f4', wp[0] - 1.5, wp[1] - 1, 3, 2); F('#1a1a1a', wp[0] - .5, wp[1] - .5, 1, 1); }   // the quarterback's play card on his wrist
      else if (wr2) F(dm(wr2), wp[0] - 1, wp[1] - .5, 2, 1);   // a wristband
      var gv = pk2('glove'); F(gv ? dm(gv) : sk, hn[0] - 1, hn[1] - 1, 3, 3); if (lk.tape) F('#f4f4ee', el[0] + (hn[0] - el[0]) * .3 - 1, el[1] + (hn[1] - el[1]) * .3 - 1, 2, 1);
      var carry = hasBall && (rch >= 0 ? rch === 0 : (pose === 'stiff' || GAIT && GAIT.far && !GAIT.two && !GAIT.qb) && pose !== 'catch') ? !near : near;   // which hand has the ball: the near one, or the far one when he has switched it away from a tackler
      if (carry) { var bh = hasBall && tuck ? [hn[0] + (el[0] - hn[0]) * .3 + .5, hn[1] + (el[1] - hn[1]) * .3 + .5] : hasBall ? [hn[0] + .5, hn[1] - 2] : [hn[0] + .5, hn[1]]; HANDP = [x + D * bh[0], y + bh[1]]; }   // where the ball is in his hands (or where his hands are, for a catch): the field ball is drawn right there
      if (near && hasBall && OWNBALL) {   // the card's sprite carries its own ball (on the field the play draws it): tucked high and tight against the chest, or up in the throwing hand
        var bc = tuck ? [hn[0] + (el[0] - hn[0]) * .3 + .5, hn[1] + (el[1] - hn[1]) * .3 + .5] : [hn[0] + .5, hn[1] - 2];
        F('#5a2a0d', bc[0] - 2, bc[1] - 1, 5, 2); F('#7a3f17', bc[0] - 1.5, bc[1] - 1.5, 4, 1); F('#a05a2a', bc[0] - .5, bc[1] - 1.5, 2, 1); F('#5a2a0d', bc[0] - 1.5, bc[1] + .5, 3, 1); F('#f4e9d8', bc[0] - .5, bc[1] - .5, 2, 1);   // a fat brown oval, lit on top, a white lace line
        if (tuck) F(gv ? dm(gv) : sk, hn[0] - 1, hn[1] - 1, 2, 2);   // the hand over the nose of it
      }
      return hn;
    };
    var far = shade(k.pants, .64), farS = shade(k.shirt, .72);   // the far leg drops well back into shade: depth, and the two legs read apart
    if (running && (Math.floor(t * 14)) % 2 === 0) DUSTQ = D;
    arm(ar[0][0], ar[0][1], farS, false); leg(lg[0][0], lg[0][1], far);
    var nsteps = Math.max(3, Math.round(Math.abs(T[1]))), q2;
    var BK = (k.bs && k.bs.bulk) || 0, BL = (k.bs && k.bs.belly) || 0;   // a slim, tapered torso (a V from the waist up) unless he is built big; a belly pushes out the front
    if (V2) {   // v2 torso: a narrow waist opening to a wide chest (the V of an athlete), a belly on the big men; lit on the screen's left, shaded on the right
      var tw0 = 5 + BK * 1.8 + Math.min(BL, .5) * 1.2, tw1 = 8 + BK * 1.8, tdx = S[0] - HIP[0], tdy = S[1] - HIP[1], tln = Math.hypot(tdx, tdy) || 1, tnx = -tdy / tln, tny = tdx / tln; if (tnx * SL + tny * -1 < 0) { tnx = -tnx; tny = -tny; }   // the torso is a tapered tube along the spine, so it keeps its thickness bent over in a stance; tn: its side toward the light
      var BP = function (f0) { return [HIP[0] + tdx * f0, HIP[1] + tdy * f0]; }, w0 = function (f0) { var e0 = f0 * f0 * (3 - 2 * f0); return tw0 + (tw1 - tw0) * e0; };
      var f00 = clamp((tw0 / 2 - 1.4) / tln, .06, .45), p0 = BP(f00), p1 = BP(Math.max(.55, f00 + .1)), p2 = BP(1);   // the jersey's bottom edge sits on the hips: only the hems hang below
      LNT(k.pants, HIP[0], HIP[1] + .5, p0[0], p0[1] + .5, tw0, tw0);   // the hips in the pants, under the jersey's hem
      LNT(shade(k.shirt, .7), p0[0] - tnx * .8, p0[1] - tny * .8, p1[0] - tnx * .8, p1[1] - tny * .8, w0(f00), w0(.55)); LNT(shade(k.shirt, .7), p1[0] - tnx * .8, p1[1] - tny * .8, p2[0] - tnx * .8, p2[1] - tny * .8, w0(.55), w0(1));   // the shadow side
      LNT(k.shirt, p0[0], p0[1], p1[0], p1[1], w0(f00) - .6, w0(.55) - .6); LNT(k.shirt, p1[0], p1[1], p2[0], p2[1], w0(.55) - .6, w0(1) - .6);
      LN(shade(k.shirt, 1.18), p0[0] + tnx * (w0(f00) / 2 - .8), p0[1] + tny * (w0(f00) / 2 - .8), p2[0] + tnx * (w0(1) / 2 - 1), p2[1] + tny * (w0(1) / 2 - 1), 1);   // the lit edge
      if (BL > 0) { var bp = BP(.32); LNT(k.shirt, bp[0], bp[1], bp[0] + Math.min(BL, .5) * 1.6, bp[1], w0(.32) - 1, w0(.32) - 1.6); }   // a belly out front
      var PW2 = rW(10 + BK * 2), PX2 = S[0] + 1.5 - PW2 / 2, PT = S[1] - 2, PS = shade(k.shirt, .58), PL = shade(k.shirt, 1.42);   // shoulder pads: a dome that rides higher than the neck (the helmet nests between them), rounded at both ends
      F(k.shirt, PX2 + 2, PT, PW2 - 4, 1); F(k.shirt, PX2 + 1, PT + 1, PW2 - 2, 1); F(k.shirt, PX2, PT + 2, PW2, 2); F(PS, PX2 + 1, PT + 4, PW2 - 2, 1);
      F(PL, PX2 + 2 + (D > 0 ? 0 : PW2 - 8), PT, 4, 1); F(PL, D > 0 ? PX2 + 1 : PX2 + PW2 - 2, PT + 1, 1, 2); F(PS, D > 0 ? PX2 + PW2 - 1 : PX2, PT + 2, 1, 2);
      F(k.stripe, PX2 + 1, PT + 3, PW2 - 2, 1);
    } else
    for (q2 = 0; q2 <= nsteps; q2++) {
      var fr = q2 / nsteps, px = HIP[0] + (S[0] - HIP[0]) * fr, py = HIP[1] + (S[1] - HIP[1]) * fr, wd = Math.round(5 + 3 * Math.min(1, fr * 1.25) + BK * 3.4), gut = BL > 0 && fr > .04 && fr < .6 ? Math.round(BL * 2.2 * Math.sin(Math.PI * (fr - .04) / .56)) : 0;
      var lx = px - wd / 2 - (D < 0 ? gut : 0); wd += gut;   // the belly bulges toward the way he faces
      F(fr < .16 ? k.pants : k.shirt, lx, py - .5, wd, 1.5); if (fr >= .16) { F(shade(k.shirt, .76), D > 0 ? lx + wd - 2 : lx, py - .5, 2, 1.5); F(shade(k.shirt, 1.14), D > 0 ? lx : lx + wd - 1, py - .5, 1, 1.5); }   // one light for the whole field, high on the screen's left: the lit edge and the cool shadow side stay put whichever way he faces
    }
    if (!V2) { var PW = Math.round(11 + BK * 3), PX = S[0] - PW / 2;   // modern shoulder pads: wider than the chest and rounded at both ends, a lit crown, a shaded shelf under them, a trim line
    F(k.shirt, PX + 1, S[1] - 1.5, PW - 2, 1); F(k.shirt, PX, S[1] - .5, PW, 2); F(shade(k.shirt, 1.3), PX + 2, S[1] - 1.5, PW - 4, 1); F(shade(k.shirt, .72), PX + 1, S[1] + 1.5, PW - 2, 1); F(k.stripe, PX + 2, S[1] + 2.5, PW - 4, 1);
    F(shade(k.pants, 1.2), HIP[0] - 3.5, HIP[1] - 1, 7, 1); F(k.stripe, HIP[0] - 3.5, HIP[1], 7, 1); }
    var no = String(k.no), nw = no.length * 4 - 1, nx0 = (S[0] + HIP[0]) / 2 - nw / 2 + .5, ny0 = Math.min(S[1], HIP[1]) + 3;
    // on the end card's big sprite only: his real number on the jersey (at field size it would just be noise)
    if (OWNBALL && k.realNo && /^\d{1,2}$/.test(no) && k.num && Math.abs(T[0]) < 3.5 && S[1] < HIP[1] - 8) for (i = 0; i < no.length; i++) { var gl = JDIG[no[i]]; for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) if (gl[r] & (4 >> c)) F(k.num, nx0 + (D > 0 ? i * 4 + c : (no.length - 1 - i) * 4 + 2 - c), ny0 + r, 1, 1); }   // read left to right whichever way he faces
    if (lk.towel) F('#f2f2f2', HIP[0] - 5.5, HIP[1] - 2, 2, 6);
    leg(lg[1][0], lg[1][1], k.pants);
    // the head IS the team's helmet (13 x 12, as on the Tecmo team-select screen); the face shows through the carved opening behind the mask
    var cx = CC[0], cy = CC[1], hc = lk.hc || '#2d2420', wob = running ? (Math.floor(t * 14) % 2 ? 1 : 0) : 0, hx = Math.round(cx) - 5 - (helmetCanvas(k.tm, false, k.alt).art ? 5 : 0), hy2 = Math.round(cy) - 5 + (V2 ? 1 : 0);   // the helmet art's mask reaches well forward, so the head sits back over the shoulders to keep him upright
    F(lk.neck || shade(k.skin, .8), S[0] - 1, S[1] - 3, 3, 3);   // the neck, or a turtleneck over it
    if (lk.roll) { F('#0a0a12', S[0] - 4, S[1] - 3, 8, 3); F(lk.roll === 'big' ? '#e6e6e0' : shade(k.shirt, 1.15), S[0] - 3, S[1] - 2.5, 6, 2); }   // a neck roll on the shoulder pads (a big 'washboard' one in white)
    var hcv = helmetCanvas(k.tm, false, k.alt), ART = !!hcv.art, H0 = hx - 1, V0 = hy2 - (ART ? 2 : 1), HP = function (c, cx2, cy2, w, h) { F(c, H0 + cx2, V0 + cy2, w || 1, h || 1); };   // a pixel in the helmet's own grid (19 x 13 art, or the 17 x 12 stand-in), facing right
    var htOn = htilt && HEADT !== 'f' && HEADT !== 'k', htX = x + D * (H0 + 9), htY = y + V0 + 11, htA = -D * htilt, htSet = function (gg) { gg.save(); gg.translate(htX, htY); gg.rotate(htA); gg.translate(-htX, -htY); };
    if (htOn) htSet(g);   // the head (face, hair, helmet) turns about the base of the neck; the pixels turn with it
    if (HEADT === 'f' || HEADT === 'k') { } else if (ART) {   // the face, from the same hand-drawn grid as the mask in front of it: the helmet's dark inside, the cheek and jaw in skin, one bright eye
      var FPL = { D: '#141018', K: k.skin, k: shade(k.skin, .7), E: ex === 'shock' ? '#ffffff' : '#f2ece0' };
      FACEMASK.forEach(function (row, ry) { for (var rx = 0; rx < row.length; rx++) { var fc = FPL[row.charAt(rx)]; if (fc) HP(fc, 11 + rx, 4 + ry); } });
    } else { HP(k.skin, 11, 6, 4, 3); HP(shade(k.skin, .78), 11, 9, 3, 1); }   // the face behind the mask, the jaw in shadow
    if (HEADT !== 'f' && HEADT !== 'k' && (lk.hair === 'long' || lk.hair === 'dreads')) {   // the only hair that shows: long hair (a loose sheet from under the helmet over the neck to the pads) or dreads, swinging with the stride
      var hh = Math.round(hy2) + 5, hb = hx - 2, g2 = running ? -1 : 0, fl = running ? -(1 + (Math.floor(t * 14) % 2)) : (Math.round(Math.sin(t * 2)) > 0 ? -1 : 0), hi = shade(hc, 1.4), lw = shade(hc, .7);
      if (lk.hair === 'long') {
        var ht = Math.min(hh + 4, Math.round(S[1]) - 3), hbt = Math.round(S[1]) + 1, hx0 = hb + 1, hx1 = Math.max(hb + 5, Math.round(S[0]) - 1);   // a loose sheet of hair from under the helmet's rim, over the back of the neck, down onto the shoulder pads: spread out, not tied back
        for (var hcx = hx0; hcx <= hx1; hcx++) {
          var bk2 = (hx1 - hcx) / Math.max(1, hx1 - hx0), hln = hbt - ht + (hcx % 2 ? 0 : 1) - (hcx === hx1 ? 2 : 0), sw2 = Math.round(fl * bk2 * .7), hcol = (hcx - hx0) % 3 === 0 ? lw : (hcx - hx0) % 3 === 1 ? hc : shade(hc, 1.12);
          F(hcol, hcx, ht, 1, Math.ceil(hln * .55)); F(hcol, hcx + sw2, ht + Math.ceil(hln * .55), 1, hln - Math.ceil(hln * .55));   // each strand: straight under the helmet, the lower half swaying back with the stride
          if (hcx % 2) F(hi, hcx, ht + 1 + (hcx % 3), 1, 2);   // a few lighter strands for shine
        }
        F(hc, hx0 - 1 + Math.round(fl * .8), hbt - 2, 1, 2); F(lw, hx0 - 1 + Math.round(fl * .8), hbt, 1, 1);   // the back edge flares out a touch at the pads
      } else {   // dreads: separate locks of different lengths with a light tip, hanging from under the helmet's bottom edge rather than out of its back
        hh += 3; hb = Math.round(cx) - 7;   // (anchored on the back of his neck, whatever the helmet art's size) (they start at the base of the helmet, on the back of his neck, and hang down: they don't fan out behind him)
        [[2, 5, 0], [1, 6, .12], [0, 7, .25], [-1, 6, .38], [-2, 5, .5]].forEach(function (L2, li) {   // dreads: five short cords side by side, each twisted (light and dark every other pixel) with a lighter tip, the back ones swinging most
          var lx0 = hb + L2[0] + Math.round((g2 + fl * .6) * L2[2]), c0 = li % 2 ? lw : hc;
          for (var dy = 0; dy < L2[1]; dy++) F((dy + li) % 2 ? c0 : shade(c0, 1.1), lx0 + (dy > 3 ? Math.round(fl * L2[2] * .4) : 0), hh + dy, 1, 1);
          F(hi, lx0 + Math.round(fl * L2[2] * .4), hh + L2[1] - 1, 1, 1);
        });
        F(hc, hb - 1, hh - 1, 4, 2);
      }
    }
    if (HEADT === 'f' || HEADT === 'k') {   // his head turned to the camera ('f') or away from it ('k', over the far shoulder): drawn last (below), in front of his shoulder pads
    } else {
    var stamp = function (gg, im) { if (D > 0) gg.drawImage(im, x + H0, y + V0); else if (im.lf) gg.drawImage(im.lf, x - H0 - im.width, y + V0); else { gg.save(); gg.translate(x, y); gg.scale(-1, 1); gg.drawImage(im, H0, V0); gg.restore(); } };
    if (ART) { if (MASKQ) MASKQ.push(function (gg) { if (htOn) htSet(gg); stamp(gg, hcv); if (htOn) gg.restore(); }); else stamp(g, hcv); }   // the art has its own rim: laid on after the ink outline, so the outline never runs round the mask
    else { stamp(g, hcv); if (hcv.mask) { if (MASKQ) MASKQ.push(function (gg) { if (htOn) htSet(gg); stamp(gg, hcv.mask); if (htOn) gg.restore(); }); else stamp(g, hcv.mask); } }
    if (k.snow) { HP('#ffffff', 4, -1, 6, 1); HP('#e6eefc', 5, 0, 4, 1); }
    var FX = ART ? 1 : 0, FY = ART ? 0 : 0;   // the art's face sits a column further forward
    if (ART) {   // expressions on the hand-drawn face: eye black under the eye, a straining brow, a yell, a beard on the jaw, a visor over the eye
      if (lk.eyeblack) HP('#15151c', 13, 7); if (ex === 'grit') HP(shade(k.skin, .5), 13, 6);
      if (ex === 'yell') { HP('#5a1414', 13, 9, 2, 1); HP('#ffffff', 14, 9); } else if (ex === 'shock') HP('#4a1010', 13, 10);
      if (lk.beard && ex !== 'yell') HP(lk.beard > 1 ? shade(hc, 1.1) : shade(k.skin, .55), 12, 9 + (lk.beard > 1 ? 0 : 1), 2, lk.beard > 1 ? 2 : 1);
      if (lk.visor) HP(lk.visor === 2 ? '#1c2f66' : '#a9d4ff', 12, 6, 4, 1);
    } else {
    HP(ex === 'shock' ? '#ffffff' : '#15151c', 14 + FX, 7); if (ex === 'grit') HP(shade(k.skin, .6), 13 + FX, 7);   // the eye; a furrowed brow when he is straining
    if (lk.eyeblack) HP('#15151c', 13 + FX, 7);
    if (ex === 'yell') { HP('#5a1414', 12 + FX, 10, 2, 1); HP('#ffffff', 13 + FX, 10); } else if (ex === 'shock') HP('#4a1010', 13 + FX, 10);
    if (lk.beard && ex !== 'yell') HP(lk.beard > 1 ? shade(hc, 1.1) : shade(k.skin, .62), 12 + FX, 10 + FY, 2, 1);
    if (lk.visor) HP(lk.visor === 2 ? '#1c2f66dd' : '#a9d4ffcc', 12 + FX, 7, 3, 1);
    }
    }
    if (htOn) g.restore();
    // the near shoulder pad: a rounded cap over the top of the arm (the shape that says "football" side on), lit on the screen's left, the trim stripe across it
    var cpx = S[0] - 2.5 + (V2 ? .5 : 0), cpy = S[1] - (V2 ? 2.5 : 1.5), cpl = D > 0;
    F(k.shirt, cpx + 1, cpy, 4, 1); F(k.shirt, cpx, cpy + 1, 6, 3); F(k.shirt, cpx + 1, cpy + 4, 4, 1); F(shade(k.shirt, 1.28), cpl ? cpx + 1 : cpx + 3, cpy, 2, 1); F(shade(k.shirt, 1.14), cpl ? cpx : cpx + 5, cpy + 1, 1, 2);
    F(shade(k.shirt, .7), cpl ? cpx + 5 : cpx, cpy + 2, 1, 2); F(shade(k.shirt, .7), cpx + 1, cpy + 4, 4, 1); F(k.stripe, cpx, cpy + 2, 6, 1);
    var hn1 = arm(ar[1][0], ar[1][1], k.shirt, true);
    if (MASKQ && hn1[1] < S[1] - 2) MASKQ.push(function (gg) { var g0 = g; g = gg; arm(ar[1][0], ar[1][1], k.shirt, true); g = g0; });   // a hand raised past the shoulder (a ball cocked, a reach, a fist in the air) is drawn again over the helmet art, which is laid on last
    if (HEADT === 'f' || HEADT === 'k') { var fhx = Math.round(cx) - 8 - (ART ? 1 : 0), fhy = V0 + (ART ? 2 : 1); fbHead(function (c, u, v, w, h) { F(c, fhx + u, fhy + v, w || 1, h || 1); }, k, HEADT === 'f'); }   // the front of the helmet, the face in it, sat down in front of the pads so he reads as turned toward us
    if (hl) { var ab = Math.floor(t * 4) % 2 ? 0 : -1, ay = cy - 12 + ab; R2(g, x, y, '#ffd23f', -4, ay, 9, 1); R2(g, x, y, '#ffd23f', -3, ay + 1, 7, 1); R2(g, x, y, '#ffd23f', -2, ay + 2, 5, 1); R2(g, x, y, '#ffd23f', -1, ay + 3, 3, 1); R2(g, x, y, '#ffd23f', 0, ay + 4, 1, 1); }
  }
  function R2(g, x, y, c, a, b, w, h) { g.fillStyle = c; g.fillRect(x + a, Math.round(y + b), w, h); }
  function playerGround(g, x, y, k, dir, pose, t, hl, lift, ph, hasBall) {
    var R = function (c, a, b, w, h) { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); }, lk = k.look || {}, SH = lk.shoe || '#111111';
    if (pose === 'cheer' || pose === 'dance') y -= Math.round(Math.abs(Math.sin(t * 9)) * 3);   // a hop
    if (lift) y -= lift;
    if (pose === 'spin') { dir = Math.floor(t * 14) % 2 ? dir : -dir; pose = 'run'; lift = (lift || 0) + 1; }   // a spin move: he whirls, facing flips
    if (pose === 'juke') { dir = Math.floor(t * 9) % 2 ? dir : -dir; pose = 'run'; }
    if (pose === 'dance') { x += Math.round(Math.sin(t * 6) * 2); if (Math.floor(t * 1.6) % 2) dir = -dir; }
    if (pose === 'flex' || pose === 'point') y -= Math.round(Math.abs(Math.sin(t * 5)) * 2);
    if (pose === 'leap') pose = 'catch';
    var blk = pose === 'pblock' || pose === 'rblock' || pose === 'swim';
    if (pose === 'down' || pose === 'dive' || pose === 'pile') {   // tackled: flat on the grass, helmet first (a tackler launches off the ground, then lies across the carrier)
      if (pose === 'dive') y -= 5; else if (pose === 'pile') y -= 3;
      R(k.pants, -5 * dir - (dir < 0 ? 3 : 0), -4, 5, 3); R(k.shirt, -1 + (dir < 0 ? -2 : 0), -5, 6, 4); R(k.helmet, dir > 0 ? 5 : -8, -5, 4, 4); R(SH, dir > 0 ? -9 : 6, -3, 3, 2);
      if (pose === 'dive') R(k.skin, dir > 0 ? 9 : -12, -4, 3, 1);   // arms reaching to wrap up
      return;
    }
    var bpd = pose === 'back', running = pose === 'run' || pose === 'stiff' || bpd, f4 = running ? Math.floor(t * (bpd ? 10 : 14)) % 4 : 0, f = f4 % 2, lo = pose === 'set' ? 3 : pose === 'kneel' ? 5 : blk ? 2 : 0;
    var bob = running && f4 % 2 === 0 ? 0 : running ? -1 : (pose === 'stand' ? (Math.floor(t * 2) % 2 ? -1 : 0) : 0);   // bounce in the stride, a slow breath standing
    var lx = bpd ? -dir : running ? dir : 0;   // lean into the run, or back on a backpedal
    if (pose === 'throw') { lx = ph < .15 ? 0 : ph < .34 ? -dir * 2 : ph < .5 ? dir : dir * 3; bob = ph > .34 && ph < .6 ? -1 : 0; }
    else if (pose === 'catch') lx = 0;
    // legs: socks in the helmet colour, black shoes; a four-frame stride
    if (blk) { R(k.pants, -5, -4, 3, 3); R(k.pants, 2, -4, 3, 3); R(SH, -6, -1, 3, 1); R(SH, 3, -1, 3, 1); }
    else if (pose === 'set') { R(k.pants, -4, -4, 3, 3); R(k.pants, 1, -4, 3, 3); R(SH, -5, -1, 3, 1); R(SH, 2, -1, 3, 1); }
    else if (running) {
      var SA = (bpd ? [2, 0, -2, 0] : [3, 0, -3, 0])[f4] * dir, SB = -SA, LA = f4 % 2 ? 2 : 0, LB = f4 % 2 ? 2 : 0;
      R(k.helmet, -3 + SA, -4 - LA, 2, 3); R(k.helmet, 1 + SB, -4 - LB, 2, 3);
      R(SH, -3 + SA + (dir > 0 ? 0 : -1) + (SA * dir > 0 ? dir : 0), -1 - LA, 3, 1); R(SH, 1 + SB + (dir > 0 ? 0 : -1) + (SB * dir > 0 ? dir : 0), -1 - LB, 3, 1);
    }
    else if (pose === 'kick') { R(k.helmet, -3 - dir, -4, 2, 3); R(SH, -3 - dir + (dir > 0 ? 0 : -1), -1, 3, 1); R(k.helmet, dir > 0 ? 1 : -8, -7, 8, 2); R(SH, dir > 0 ? 8 : -10, -8, 2, 3); }   // the kicking leg swung through, straight out in front
    else if (pose === 'kneel') { R(k.pants, -4, -4, 8, 3); R(SH, dir > 0 ? -7 : 4, -2, 3, 1); R(k.helmet, -3, -3, 6, 1); }
    else if (pose === 'throw') {   // a real throwing base: feet set, the front foot steps into it, the back foot comes off the ground in the follow-through
      var fs = ph < .2 ? 2 : 4, bl = ph > .5 ? 3 : 0;
      R(k.helmet, -4 - (dir > 0 ? 0 : 0) * 0, -4 - bl, 2, 3); R(SH, -4 + (dir > 0 ? 0 : -1), -1 - bl, 3, 1);
      R(k.helmet, (dir > 0 ? fs - 1 : -fs - 1), -4, 2, 3); R(SH, (dir > 0 ? fs - 1 : -fs - 2), -1, 3, 1);
    }
    else {
      R(k.helmet, -3, -4, 2, 3); R(k.helmet, 1, -4, 2, 3); R(SH, -3 + (dir > 0 ? 0 : -1), -1, 3, 1); R(SH, 1 + (dir > 0 ? 0 : -1), -1, 3, 1);
    }
    if (running && f4 % 2 === 0) DUSTQ = dir;   // dust kicked up behind a sprinter (drawn outside the outline)
    var RU = function (c, a, b2, w, h) { R(c, a + lx, b2 + bob, w, h); };
    var RS = function (a, b2, w, h) {   // an arm, with the glove on the hand end
      RU(k.skin, a, b2, w, h); var gv = lk.glove; if (!gv) return;
      if (w >= 3 && h <= 2) RU(gv, dir > 0 ? a + w - 1 : a, b2, 1, h); else if (b2 < -14) RU(gv, a, b2, w, Math.min(2, h)); else if (h >= 2) RU(gv, a, b2 + h - 1, w, 1);
    };
    R(k.pants, -4, -7 + lo, 8, 3); R(shade(k.pants, .75), 2, -7 + lo, 2, 3); R(k.stripe, dir > 0 ? 1 : -3, -7 + lo, 2, 3); R(shade(k.pants, 1.3), -4, -7 + lo, 8, 1);   // pants with a side stripe and a belt line
    // the jersey: broad shoulder pads tapering to a trim waist, shaded on the far side, a lit top edge
    RU(k.shirt, -5, -14 + lo, 10, 3); RU(k.shirt, -4, -11 + lo, 8, 4); RU(shade(k.shirt, .7), 2, -14 + lo, 3, 7); RU(shade(k.shirt, 1.3), -5, -14 + lo, 10, 1); RU(shade(k.shirt, .8), -4, -8 + lo, 8, 1);
    var no = String(k.no); for (var i = 0; false && i < no.length; i++) { var gl = JDIG[no[i]]; for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) if (gl[r] & (4 >> c)) RU(k.num, -3 + i * 4 - (no.length === 1 ? -2 : 0) + c, -12 + lo + r, 1, 1); }
    // arms: swinging when running, down at the ground in a stance
    var a1 = [-2, 0, 2, 0][f4], a2 = -a1, RD0 = function (c, dx, dy, w, h) { RU(c, dir > 0 ? dx : 1 - dx - w, dy, w, h); }, RD0S = function (dx, dy, w, h) { RS(dir > 0 ? dx : 1 - dx - w, dy, w, h); };
    if (pose === 'set') { RS(-6, -11 + lo, 1, 5); RS(5, -11 + lo, 1, 5); }
    else if (pose === 'pblock') { var pf = Math.floor(t * 6) % 2; RS(dir > 0 ? 3 : -6, -12 + lo + pf, 3, 1); RS(dir > 0 ? 3 : -6, -10 + lo - pf, 3, 1); RU(k.shirt, -6, -13 + lo, 1, 2); RU(k.shirt, 5, -13 + lo, 1, 2); }   // hands out in pass protection
    else if (pose === 'rblock') { RS(dir > 0 ? 3 : -6, -11 + lo, 3, 2); RU(k.shirt, -6, -13 + lo, 1, 2); RU(k.shirt, 5, -13 + lo, 1, 2); }   // driving with the hands inside
    else if (pose === 'swim') { var sw2 = Math.floor(t * 5) % 2; RS(dir > 0 ? 2 : -3, sw2 ? -22 : -19, 1, 7); RS(dir > 0 ? 3 : -6, -10 + lo, 3, 1); RU(k.shirt, -6, -13 + lo, 1, 2); RU(k.shirt, 5, -13 + lo, 1, 2); }   // a swim move over the blocker
    else if (pose === 'groan') { var gq = Math.floor(t * 4) % 2; RU(k.shirt, -7, -13, 2, 3); RU(k.shirt, 5, -13, 2, 3); RS(-7, -20 + gq, 1, 5); RS(6, -20 + gq, 1, 5); RS(-5, -21 + gq, 2, 1); RS(4, -21 + gq, 2, 1); }   // both hands on his helmet
    else if (pose === 'signal') { var sg = Math.floor(t * 3) % 2; RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(dir > 0 ? 4 : -5, sg ? -21 : -19, 1, 8); RS(dir > 0 ? -6 : 5, -11, 1, 3); }   // the quarterback calls it out
    else if (pose === 'stagger') { RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(-8, -14, 2, 1); RS(6, -14, 2, 1); RS(-9, -15, 1, 2); RS(8, -15, 1, 2); }   // arms flung out, knocked off balance
    else if (pose === 'dance') { var dl = Math.floor(t * 5) % 2; RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(-6, dl ? -20 : -14, 1, dl ? 7 : 3); RS(5, dl ? -14 : -20, 1, dl ? 3 : 7); }   // arms pumping
    else if (pose === 'kick') { RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(dir > 0 ? -7 : 6, -12, 1, 4); RS(dir > 0 ? 6 : -7, -14, 1, 3); }   // arms out for balance
    else if (pose === 'flex') { RU(k.shirt, -8, -13, 3, 2); RU(k.shirt, 5, -13, 3, 2); RS(-8, -17, 1, 4); RS(7, -17, 1, 4); if (Math.floor(t * 6) % 2) { RS(-9, -18, 1, 2); RS(8, -18, 1, 2); } }   // both biceps
    else if (pose === 'point') { var pu = Math.floor(t * 4) % 2; RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(dir > 0 ? 5 : -6, pu ? -23 : -19, 1, pu ? 10 : 6); RS(dir > 0 ? -6 : 5, -11, 1, 3); }   // finger to the sky, pumping
    else if (pose === 'kneel') { var kp = Math.floor(t * 3) % 2; RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(-6, kp ? -19 : -15, 1, kp ? 6 : 3); RS(5, kp ? -19 : -15, 1, kp ? 6 : 3); }
    else if (pose === 'cheer') { var ch = Math.floor(t * 6) % 2; RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RS(-6, ch ? -20 : -18, 1, ch ? 7 : 5); RS(5, ch ? -18 : -20, 1, ch ? 5 : 7); }
    else if (pose === 'catch') {   // hands up and out for it, then tucked in once it arrives
      RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2);
      if (ph < .6) { RS(dir > 0 ? 5 : -6, -20, 1, 7); RS(dir > 0 ? 6 : -7, -21, 1, 3); RS(dir > 0 ? 3 : -4, -19, 1, 5); }
      else { RS(dir > 0 ? 3 : -4, -12, 2, 1); RS(dir > 0 ? -6 : 5, -11, 1, 3); }
    }
    else if (pose === 'throw') {   // gather at the chest, cock the ball behind the ear with the other arm pointing at the target, snap it over the top, follow through across the body
      var RD = function (c, dx, dy, w, h) { RU(c, dir > 0 ? dx : 1 - dx - w, dy, w, h); }, sk = k.skin;
      RD(k.shirt, -1, -13, 3, 2);
      if (ph < .15) { RD(sk, 1, -11, 3, 2); RD(sk, 0, -12, 2, 1); }
      else if (ph < .22) { RD(sk, -2, -15, 3, 2); RD(sk, -3, -18, 2, 3); RD(sk, 1, -14, 4, 2); }
      else if (ph < .334) { RD(sk, -4, -14, 4, 2); RD(sk, -4, -21, 2, 7); RD(sk, 1, -15, 5, 2); RD(sk, 5, -16, 2, 1); }
      else if (ph < .45) { RD(sk, 0, -15, 2, 3); RD(sk, 2, -19, 2, 4); RD(sk, 4, -23, 2, 3); RD(sk, -2, -12, 2, 3); }
      else if (ph < .6) { RD(sk, 3, -17, 2, 3); RD(sk, 3, -14, 2, 3); RD(sk, -3, -13, 2, 3); }
      else { RD(sk, 1, -12, 2, 4); RD(sk, -2, -9, 3, 2); RD(sk, -3, -12, 2, 3); }
    }
    else if (pose === 'stiff') { RS(dir > 0 ? 5 : -9, -12, 4, 1); RU(k.shirt, dir > 0 ? -6 : 5, -13, 1, 2); RS(dir > 0 ? -6 : 5, -11 + a2, 1, 3); }   // the stiff arm
    else if (pose === 'hand') { RU(k.shirt, -6, -13, 1, 2); RU(k.shirt, 5, -13, 1, 2); RD0S(1, -12, 6, 2); RD0S(-3, -11, 3, 2); }   // the handoff: the ball arm out to the back's belly
    else if (hasBall) { RD0(k.shirt, -1, -13, 3, 2); RD0S(1, -12, 3, 2); RD0S(-4, -11 + (running ? a1 : 0), 1, 3); }   // the ball tucked high and tight, the free arm pumping
    else { RU(k.shirt, -6, -13 + lo, 1, 2); RU(k.shirt, 5, -13 + lo, 1, 2); RS(-6, -11 + lo + a1, 1, 3); RS(5, -11 + lo + a2, 1, 3); }
    // helmet: rounded, with a shine, a centre stripe, the team logo and a face mask on the side he faces; a dash of eye black
    RU(k.helmet, -2, -19 + lo, 4, 1); RU(k.helmet, -3, -18 + lo, 6, 4); RU(shade(k.helmet, .65), -3, -14 + lo, 6, 1); RU(shade(k.helmet, .8), dir > 0 ? -3 : 1, -18 + lo, 2, 4); RU(shade(k.helmet, 1.7), dir > 0 ? -1 : 0, -18 + lo, 1, 1);
    RU(k.stripe, -1, -19 + lo, 1, 4);
    if (k.logo && k.logo.ok) { g.drawImage(k.logo.small, x + lx + (dir > 0 ? -1 : -3), y - 17 + lo + bob, 4, 4); }
    RU(k.skin, dir > 0 ? 2 : -3, -16 + lo, 1, 2); RU('#2a2a30', dir > 0 ? 2 : -3, -16 + lo, 1, 1); RU('#d4d8e0', dir > 0 ? 3 : -4, -17 + lo, 1, 4); RU('#9ba1ad', dir > 0 ? 2 : -3, -14 + lo, 2, 1);
    // hair out the back of the helmet, a beard at the chin, a visor, a towel, a headband
    var bk = dir > 0 ? -4 : 3, hc = lk.hc || '#2d2420', sw = running ? (f4 % 2 ? 1 : 0) : Math.round(Math.sin(t * 2));
    if (false) { RU(hc, bk - (dir > 0 ? 0 : 0), -17 + lo, 1, 3); RU(hc, bk + (dir > 0 ? -1 : 1) * sw, -14 + lo, 1, 4); RU(hc, bk + (dir > 0 ? 1 : -1), -15 + lo, 1, 3); }
    else if (lk.hair === 'long' || lk.hair === 'dreads') {   // the only hair that shows: long hair or dreads, out the back of the helmet, swinging with the stride
      var bkd = dir > 0 ? -1 : 1, hi = shade(hc, 1.35), lo2 = shade(hc, .72), fl = running ? bkd * (1 + (f4 % 2 ? 1 : 0)) : bkd * (sw > 0 ? 1 : 0), g2 = running ? bkd : 0;
      if (lk.hair === 'long') {   // a sheet of hair from under the helmet to the shoulders, wider at the top, the tip streaming back when he runs
        RU(hc, bk, -16 + lo, 1, 3); RU(hc, bk + bkd, -15 + lo, 1, 2); RU(hc, bk + g2, -13 + lo, 2, 2); RU(lo2, bk + g2 + bkd, -13 + lo, 1, 2); RU(hc, bk + fl, -11 + lo, 1, 2); RU(hi, bk, -15 + lo, 1, 1); RU(lo2, bk + fl + bkd, -10 + lo, 1, 1);
      } else {   // dreads: separate locks of different lengths, each with a lighter tip
        RU(hc, bk - bkd, -14 + lo, 1, 7); RU(hc, bk, -14 + lo, 1, 8); RU(hc, bk + bkd + (fl ? bkd * 0 : 0), -13 + lo + (g2 ? 0 : 0), 1, 7); RU(lo2, bk, -13 + lo, 1, 1); RU(hi, bk - bkd, -8 + lo, 1, 1); RU(hi, bk, -7 + lo, 1, 1); RU(hi, bk + bkd, -7 + lo, 1, 1);   // hanging straight down off the back of the neck
      }
    }
    if (lk.beard) { var bc = shade(lk.hc || '#2d2420', 1.1), fx = dir > 0 ? 2 : -3; RU(bc, fx, -15 + lo, 1, 1); if (lk.beard >= 2) RU(bc, dir > 0 ? 1 : -2, -14 + lo, 2, 1); if (lk.beard === 2) RU(bc, dir > 0 ? 0 : -1, -15 + lo, 1, 1); }
    if (lk.visor) { RU(lk.visor === 2 ? '#1c2f66' : '#a9d4ff', dir > 0 ? 0 : -3, -16 + lo, 3, 2); RU('#ffffff', dir > 0 ? 1 : -2, -16 + lo, 1, 1); }
    if (lk.band) RU(lk.band, -3, -17 + lo, 6, 1);
    if (lk.towel) RU('#f2f2f2', dir > 0 ? -5 : 4, -9 + lo, 2, 4);
    if (hl) { var ab = Math.floor(t * 4) % 2 ? 0 : -1; R('#ffd23f', -3, -25 + ab, 7, 1); R('#ffd23f', -2, -24 + ab, 5, 1); R('#ffd23f', -1, -23 + ab, 3, 1); R('#ffd23f', 0, -22 + ab, 1, 1); }   // our player: a blinking arrow
  }

  var STANDS = ['#c43c3c', '#e6c84a', '#3a5fc8', '#dcdcdc', '#7a3fa0', '#3a9a4a'];
  // the called play, chalked on the grass as the offense breaks the huddle and gets set, drawn over everyone (the way a video game's play art is): each skill player's route (the back's run, on a
  // handoff), smoothed and arrowed, clear at the snap; blockers get nothing. The defense's call goes up beside it, Madden-style: deep zones in blue, hook and curl zones in yellow, flats in
  // green, a pink tether from a man defender to his man, a red arrow for a blitzer. Routes stop about where the target catches it, so the art never gives the result away.
  function chaikin(pts, n) { for (var r = 0; r < n; r++) { var o = [pts[0]]; for (var i = 0; i < pts.length - 1; i++) { var a = pts[i], b = pts[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(pts[pts.length - 1]); pts = o; } return pts; }
  function chalk(g, px, col, t, wide) {   // a dashed pixel line through the points, a dark edge under it, an arrowhead on the end
    var dots = [], i, k;
    for (i = 1; i < px.length; i++) { var n = Math.max(1, Math.ceil(Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) / 2)); for (k = 0; k < n; k++) dots.push([px[i - 1][0] + (px[i][0] - px[i - 1][0]) * k / n, px[i - 1][1] + (px[i][1] - px[i - 1][1]) * k / n]); }
    var ph = Math.floor(t * 12), w = wide ? 3 : 2;
    dots.forEach(function (d, j) { if ((j + ph) % 4 < 3) { g.fillStyle = '#0a0a12'; g.fillRect(Math.round(d[0]) - 1, Math.round(d[1]), w + 1, w + 1); } });
    dots.forEach(function (d, j) { if ((j + ph) % 4 < 3) { g.fillStyle = col; g.fillRect(Math.round(d[0]), Math.round(d[1]), w, w); } });
    var e1 = px[px.length - 1], e0 = px[Math.max(0, px.length - 6)], ax = e1[0] - e0[0], ay = e1[1] - e0[1], al2 = Math.hypot(ax, ay) || 1; ax /= al2; ay /= al2;
    for (var h = 0; h < (wide ? 6 : 5); h++) for (var sd = -1; sd <= 1; sd += 2) { var hx = e1[0] - ax * h * 1.5 - ay * sd * h * 0.95, hy = e1[1] - ay * h * 1.5 + ax * sd * h * 0.95; g.fillStyle = '#0a0a12'; g.fillRect(Math.round(hx) - 1, Math.round(hy), w + 1, w + 1); g.fillStyle = col; g.fillRect(Math.round(hx), Math.round(hy), w, w); }
  }
  function zoneArt(g, cx, cy, rx, ry, col) {   // a translucent oval, filled in scanlines with a crisp edge
    for (var dy = -ry; dy <= ry; dy += 2) { var hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) * (dy / ry)))); g.fillStyle = col + '1a'; g.fillRect(cx - hw, cy + dy, hw * 2, 2); g.fillStyle = col + '90'; g.fillRect(cx - hw, cy + dy, 2, 2); g.fillRect(cx + hw - 2, cy + dy, 2, 2); }
    var hw2 = Math.round(rx * .45); g.fillStyle = col + '90'; g.fillRect(cx - hw2, cy - ry, hw2 * 2, 2); g.fillRect(cx - hw2, cy + ry - 1, hw2 * 2, 2);
  }
  // which players have a route to chalk: the skill players on a pass, the carrier on a run; how long (seconds after the snap) each one's art runs
  function routeEnd(a, sn) { var pz = at(a.p, sn), e = 1.2; for (var u = 0.1; u <= 6.5; u += 0.1) { var z = at(a.p, sn + u); if (Math.hypot(z.x - pz.x, z.y - pz.y) > 0.1) e = u; pz = z; } return e; }   // when a receiver stops moving: the end of his route
  function dropDone(a, sn) { var p0 = at(a.p, sn), moved = false; for (var u = 0.1; u <= 3.5; u += 0.1) { var z = at(a.p, sn + u), y = at(a.p, sn + u + 0.1), d0 = Math.hypot(z.x - p0.x, z.y - p0.y); if (d0 >= 1.5) moved = true; if (moved && Math.hypot(y.x - z.x, y.y - z.y) < 0.1) return sn + u; } return sn + (moved ? 1.8 : 0.3); }   // when the passer's drop is over: he has gone back and stopped
  function artRoutes(S, sn) {
    var tf = S.thr ? (S.ball.fly || []).filter(function (f) { return f[5] === RELEASE; })[0] : null, tcat = tf ? tf[1] : null, out = [];
    S.actors.filter(function (a) { return a.o && !a.chase && a.p.length > 1 && (S.thr ? /^(wr|te|rb)$/.test(a.pos || '') : a === S.key && /^(rb|qb|wr|te)$/.test(a.pos || '')); }).forEach(function (a) {
      if (S.poses.some(function (e) { return e.a === a && /block/.test(e.p) && e.t0 < sn + 1.2 && e.t1 > sn + 0.25; })) return;   // blocking: nothing
      var cut = S.thr ? (a === S.key && tcat != null ? Math.min(4.6, tcat - sn) : Math.min(6, routeEnd(a, sn))) : 1.9, len = 0   // the whole route shows, breaks and all (a crossing or a stack of levels is the point), up to the catch for the target, a little past the throw for everyone else
      , pz = at(a.p, sn);
      for (var u = 0.1; u <= cut + 1e-6; u += 0.1) { var z = at(a.p, sn + u); len += Math.hypot(z.x - pz.x, z.y - pz.y); pz = z; }
      if (len >= 2.5) out.push({ a: a, cut: cut });
    });
    return out;
  }
  // a solid pixel trail along a path of screen points: a dark edge under the colour
  function trailLine(g, px, col) {
    var dots = [], i, k;
    for (i = 1; i < px.length; i++) { var n = Math.max(1, Math.ceil(Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]))); for (k = 0; k < n; k++) dots.push([px[i - 1][0] + (px[i][0] - px[i - 1][0]) * k / n, px[i - 1][1] + (px[i][1] - px[i - 1][1]) * k / n]); }
    g.fillStyle = '#00000050'; dots.forEach(function (d) { g.fillRect(Math.round(d[0]) - 1, Math.round(d[1]) - 1, 4, 4); });
    g.fillStyle = col; dots.forEach(function (d) { g.fillRect(Math.round(d[0]), Math.round(d[1]), 2, 2); });
  }
  // once the ball is snapped the chalk is revealed as the players run it, and stays behind them: a white trail for a route runner, a blue one for whoever has the ball (from the moment he
  // gets it), a red one for a blitzer. Where a player leaves his design the trail simply stops.
  // whose route tells this play's story: on a pass the man it was thrown to, on a run the ball carrier
  function artKey(S) {
    if (S._artKey !== undefined) return S._artKey;
    var k = null, B = S.ball || {}; if (S.thr) { var tf = (B.fly || []).filter(function (f) { return f[5] === RELEASE; })[0]; if (tf) k = holdAt(B, tf[1] + 1e-3); } if (!k) k = S.key || null;
    return (S._artKey = k);
  }
  // the throw, drawn as it goes: a dotted line follows the ball from the passer's hand along its arc and stays, and a ring pops where it is caught (or picked off)
  function throwArt(g, S, t, X, Y) {
    var B = S.ball || {}; (B.fly || []).forEach(function (f) {
      if (f[5] !== RELEASE || t < f[0]) return;
      var e = Math.min(t, f[1]), ga = g.globalAlpha, n = 0;
      for (var u = f[0]; u <= e + 1e-6; u += 0.025) { var b = ballAt(S, u); if (!b.air) continue; if (n++ % 2) continue; var bx = Math.round(X(b.x)), by = Math.round(Y(b.y) - b.h * SY); g.fillStyle = '#0a0a1270'; g.fillRect(bx - 1, by - 1, 4, 4); g.fillStyle = '#fff4d6'; g.fillRect(bx, by, 2, 2); }
      if (t >= f[1]) {
        var c = ballAt(S, f[1] + 1e-3), cx = Math.round(X(c.x)), cy = Math.round(Y(c.y)), k = (t - f[1]) / 0.4, rcv = holdAt(B, f[1] + 1e-3), pick = rcv && !rcv.o, col = pick ? '#ff5a5a' : '#ffd23f';
        if (k < 1) for (var q = 0; q < 20; q++) { var an = q / 20 * Math.PI * 2, rr = 2 + k * 9; g.globalAlpha = ga * (1 - k); g.fillStyle = col; g.fillRect(Math.round(cx + Math.cos(an) * rr), Math.round(cy + Math.sin(an) * rr * .55), 2, 1); }
        g.globalAlpha = ga; g.fillStyle = '#0a0a12'; g.fillRect(cx - 2, cy - 2, 5, 5); g.fillStyle = col; g.fillRect(cx - 1, cy - 1, 3, 3);   // where it was caught stays marked
      }
      g.globalAlpha = ga;
    });
  }
  function trailArt(g, S, t, X, Y) {
    var sn = S.snap || 0, ga = g.globalAlpha, ends = S.end + 0.2, k;
    g.globalAlpha = ga * 0.6;
    var kA = artKey(S);
    artRoutes(S, sn).forEach(function (r) {
      var key = r.a === kA; if (!key && RP.art < 2) return;   // the TV view keeps only the route that matters
      var up = Math.min(r.cut, t - sn), pts = []; if (up < 0.15) return;
      for (var u = 0; u <= up + 1e-6; u += 0.1) { var z = at(r.a.p, sn + u); pts.push([z.x, z.y]); }
      trailLine(g, chaikin(pts, 1).map(function (q) { return [X(q[0]), Y(q[1])]; }), key ? '#d9b851' : '#aeb3ba');
    });
    throwArt(g, S, t, X, Y);
    (S.ball.hold || []).forEach(function (h) {   // the ball carrier: blue from the point he received it
      var a = h[2]; if (!a || !a.o || !a.p || a.p.length < 2) return;
      if (!(h[0] > sn + 0.05 || (a === S.key && !S.thr && a.pos !== 'k'))) return;
      var t0 = Math.max(h[0], sn), up = Math.min(t, h[1], ends); if (a.pos === 'qb') t0 = Math.max(t0, dropDone(a, sn)); if (up - t0 < 0.15) return;   // a quarterback's trail starts once he has dropped back, never while he backpedals
      var pts = []; for (var u = t0; u <= up + 1e-6; u += 0.1) { var z = at(a.p, u); pts.push([z.x, z.y]); }
      trailLine(g, chaikin(pts, 1).map(function (q) { return [X(q[0]), Y(q[1])]; }), '#c4cad3');
    });
    var qbA = S.actors.filter(function (a) { return a.o && a.pos === 'qb'; })[0];
    (S.dart || []).forEach(function (e) {   // on defense only the blitzer gets a trail, until he arrives
      if (!e.a.blz || !qbA || RP.art < 2 && S.kind !== 'sack') return;
      var pts = [];
      for (var u = sn; u <= Math.min(t, sn + 3) + 1e-6; u += 0.1) { var z = at(e.a.p, u), qz = at(qbA.p, u); pts.push([z.x, z.y]); if (Math.hypot(z.x - qz.x, z.y - qz.y) < 1.1) break; }
      if (pts.length > 2) trailLine(g, chaikin(pts, 1).map(function (q) { return [X(q[0]), Y(q[1])]; }), '#8c9096');
    });
    g.globalAlpha = ga;
  }
  function routeArt(g, S, t, X, Y) {
    var sn = S.snap || 0; if (!sn || S.posts || S.los == null) return;
    if (t < sn * 0.3 || t > sn + 0.12) return;
    var al = clamp((t - sn * 0.3) / 0.25, 0, 1) * clamp((sn + 0.12 - t) / 0.12, 0, 1); if (al <= 0) return;
    var ga = g.globalAlpha; g.globalAlpha = ga * al * 0.92;
    var pre = t <= sn;   // the routes and the blitz arrow are the plan: they give way to the trail at the snap
    // the defense: zones, tethers and blitzes
    var qbA = S.actors.filter(function (a) { return a.o && a.pos === 'qb'; })[0], DA = S.dart || [], nbz = 0;
    if (RP.art >= 2) (S.zart || []).forEach(function (z) { var zx = X(z.x), zy = Y(z.y); zoneArt(g, zx, zy, Math.abs(X(z.x + z.hx) - zx), Math.abs(Y(z.y + z.hy) - zy), z.col); });   // zones: the assignment the defender runs to, not where he lines up
    DA.forEach(function (e) {
      var a = e.a, cv = e.cv, p0 = at(a.p, sn);
      if (cv.t === 'man' && cv.tgt && RP.art >= 2) {
        var q0 = at(cv.tgt.p, sn), px = [[X(p0.x), Y(p0.y)], [X(q0.x), Y(q0.y)]], n = Math.max(2, Math.ceil(Math.hypot(px[1][0] - px[0][0], px[1][1] - px[0][1]) / 3));
        for (var k = 0; k < n; k++) if (k % 2 === 0) { g.fillStyle = '#ff9de2'; g.fillRect(Math.round(px[0][0] + (px[1][0] - px[0][0]) * k / n), Math.round(px[0][1] + (px[1][1] - px[0][1]) * k / n), 2, 2); }
      } else if (a.blz && qbA && pre) {   // the blitz is drawn along the path he really takes after the snap, as far as the passer
        var bpts = [[X(p0.x), Y(p0.y)]]; nbz++;
        for (var ub = sn + 0.1; ub <= sn + 2.2; ub += 0.1) { var zb = at(a.p, ub), qzb = at(qbA.p, ub); bpts.push([X(zb.x), Y(zb.y)]); if (Math.hypot(zb.x - qzb.x, zb.y - qzb.y) < 1.4) break; }
        if (bpts.length < 3) { var qp = at(qbA.p, sn); bpts.push([X(qp.x + 0.8), Y(qp.y)]); }
        chalk(g, chaikin(bpts, 2), '#ff3b3b', t, true);
        g.fillStyle = '#ff3b3b'; g.fillRect(Math.round(X(p0.x)) - 2, Math.round(Y(p0.y)) - 3, 5, 5); g.fillStyle = '#fff'; g.fillRect(Math.round(X(p0.x)) - 1, Math.round(Y(p0.y)) - 2, 3, 3);   // a red dot on the man who is coming
      }
    });
    if (nbz) { var bt = 'BLITZ ' + nbz, bx = Math.round(X(S.los)) - 4 * 6 - 4, by = Math.round(Y(26.5)) - 32; textOutlined(g, bt, clamp(bx, 24, W - 24), clamp(by, 12, H - 40), 1, '#ff6b6b'); }
    // the offense: skill-player routes
    if (pre) {   // the routes are drawn on one after another, telestrator style, the target's last and in gold; in the TV view the others stay faint
      var kA = artKey(S), rs = artRoutes(S, sn).sort(function (a, b) { return (a.a === kA) - (b.a === kA); }), a0 = sn * 0.3;
      rs.forEach(function (r, ri) {
        var rv = clamp((t - a0 - ri * 0.12) / 0.5, 0, 1); if (rv <= 0) return; rv = 1 - (1 - rv) * (1 - rv);
        var pts = []; for (var u = 0; u <= r.cut * rv + 1e-6; u += 0.1) { var z = at(r.a.p, sn + u); pts.push([z.x, z.y]); } if (pts.length < 2) return;
        var key = r.a === kA, ga1 = g.globalAlpha; if (!key && RP.art < 2) g.globalAlpha = ga1 * .45;
        chalk(g, chaikin(pts, 2).map(function (q) { return [X(q[0]), Y(q[1])]; }), key ? '#ffd23f' : '#ffffff', t, key); g.globalAlpha = ga1;
      });
    }
    g.globalAlpha = ga;
  }
  // THE WITCHING HOUR: the two-minute warning of the 2nd or the 4th quarter, when the scoring comes all at once. Night falls on the card: a moon, bats, green fire on the letters
  function drawWHCard(g, S, t) {
    var HH = S.hud && S.hud.sc ? 22 : 12, u = t + S.intro, top = HH, bot = H - 11, fb = S.hud.fb, f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
    var gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, '#12062a'); gr.addColorStop(1, '#2a0d3d'); g.fillStyle = gr; g.fillRect(0, top, W, bot - top);
    for (var i = 0; i < 40; i++) { g.fillStyle = (Math.floor(u * 3 + i) % 4) ? '#ffffff40' : '#ffffffb0'; g.fillRect((i * 53 + 17) % W, top + (i * 29 + 7) % (bot - top - 40), 1, 1); }
    var mx = W - 70, my = top + 40; g.fillStyle = '#f4f0c8'; for (var yy = -16; yy <= 16; yy++) { var hw = Math.round(Math.sqrt(256 - yy * yy)); g.fillRect(mx - hw, my + yy, hw * 2, 1); } g.fillStyle = '#12062a'; for (yy = -16; yy <= 16; yy++) { var hw2 = Math.round(Math.sqrt(256 - yy * yy)); g.fillRect(mx - hw2 + 9, my + yy - 3, hw2 * 2, 1); }   // a crescent
    for (var bt = 0; bt < 5; bt++) { var bx = Math.round(((u * 70 + bt * 97) % (W + 40)) - 20), by = top + 26 + bt * 13 + Math.round(Math.sin(u * 6 + bt) * 4), fl = Math.floor(u * 10 + bt) % 2; g.fillStyle = '#05010c'; g.fillRect(bx - 1, by, 3, 2); g.fillRect(bx - 4, by - (fl ? 1 : -1), 3, 1); g.fillRect(bx + 2, by - (fl ? 1 : -1), 3, 1); }   // bats
    if (u < 1.2) {
      var k = Math.min(1, u / .25); text(g, 'TWO-MINUTE', W / 2, top + Math.round(60 - 20 * (1 - k)), 3, '#ffffff', true); text(g, 'WARNING', W / 2, top + 86, 3, '#ffd23f', true);
      text(g, (S.hud.wh && S.hud.wh.half ? 'BEFORE THE HALF' : 'IN THE GAME') + ' - ' + String(fb.a[0]).toUpperCase() + ' ' + f1(fb.s0[0]) + '  ' + String(fb.b[0]).toUpperCase() + ' ' + f1(fb.s0[1]), W / 2, top + 120, 1, '#c8b6ff', true);
    } else {
      var v = u - 1.2, fl2 = Math.sin(v * 30) > .6 ? 1 : 0, col = fl2 ? '#c8ff6a' : '#7dff3a';
      [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(function (d) { text(g, 'THE WITCHING', W / 2 + d[0], top + 50 + d[1], 3, '#3b0a5e', true); text(g, 'HOUR', W / 2 + d[0], top + 78 + d[1], 4, '#3b0a5e', true); });
      text(g, 'THE WITCHING', W / 2, top + 50, 3, col, true); text(g, 'HOUR', W / 2, top + 78, 4, col, true);
      if (v > .4) text(g, 'THE SCORING COMES ALL AT ONCE', W / 2, top + 122, 1, '#e8dcff', true);
      if (v > .7) text(g, 'EVERY POINT IN THE LAST TWO MINUTES', W / 2, top + 134, 1, '#9fd0ff', true);
    }
    if (u < .15) { g.fillStyle = '#c8ff6a'; g.globalAlpha = 1 - u / .15; g.fillRect(0, top, W, bot - top); g.globalAlpha = 1; }   // lightning on the cut in
  }
  // the possession screen: how the ball changed hands (the real end of a series: the punt, the miss, the pick, the fumble, the downs) laid over the field the
  // other side is lining up on, then whose ball it is. The two-minute warning uses the same band.
  // confetti: n pieces falling from the top of the picture, each its own colour, size, flutter and speed (the same every replay: hashed, not random)
  function confetti(g, u, cols, n, top) {
    var ga = g.globalAlpha;
    for (var i = 0; i < n; i++) {
      var h1 = ((i * 2654435761) >>> 0) / 4294967296, h2 = ((i * 40503 + 7) % 1000) / 1000, h3 = ((i * 9301 + 49297) % 233280) / 233280, d0 = h3 * 0.8;
      if (u < d0) continue; var k = u - d0, sp = 28 + h2 * 40, x = h1 * W + Math.sin(k * (2 + h3 * 3) + i) * 8, y = top - 6 + k * sp; if (y > H) continue;
      var fl = Math.floor((k * 8 + i) % 4); g.globalAlpha = ga * Math.min(1, (H - y) / 40); g.fillStyle = cols[i % cols.length]; g.fillRect(Math.round(x), Math.round(y), fl % 2 ? 1 : 3, fl % 2 ? 3 : 2);
    }
    g.globalAlpha = ga;
  }
  // the end of a playoff game. The final: the field darkens, confetti in the champion's colours and gold, the trophy rises, "CHAMPIONS". Another round: the winner moves on.
  function drawPres(g, S, u, HH) {
    var P = S.hud.poEnd, cc = colors(P.code || 'X'), c1 = P.c || cc[0], c2 = cc[1] || '#ffffff', ga = g.globalAlpha, f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
    if (P.k !== 'champ') {
      var a0 = Math.min(1, u / 0.3), lab = P.n + (P.k === 'semi' ? ' IS GOING TO THE FINAL' : P.k === 'third' ? ' TAKES THIRD' : ' ADVANCES'), bw = Math.min(W - 20, lab.length * 12 + 30), by = Math.round(H / 2) - 18;
      g.globalAlpha = ga * a0 * 0.85; g.fillStyle = '#060814'; g.fillRect(W / 2 - bw / 2, by, bw, 36); g.globalAlpha = ga * a0; g.fillStyle = c1; g.fillRect(W / 2 - bw / 2, by, bw, 3); g.fillRect(W / 2 - bw / 2, by + 33, bw, 3);
      text(g, lab.slice(0, 34), W / 2, by + 8, lab.length > 24 ? 1 : 2, '#ffffff', true); text(g, String(P.a).toUpperCase() + ' ' + f1(P.s[0]) + '  ' + String(P.b).toUpperCase() + ' ' + f1(P.s[1]), W / 2, by + 24, 1, '#ffd23f', true);
      g.globalAlpha = ga; return;
    }
    var dk = Math.min(1, u / 0.8); g.globalAlpha = ga * dk * 0.72; g.fillStyle = '#04050c'; g.fillRect(0, HH, W, H - HH - 11); g.globalAlpha = ga;
    var sp = g.createRadialGradient ? g.createRadialGradient(W / 2, H / 2 + 10, 4, W / 2, H / 2 + 10, 120) : null; if (sp) { sp.addColorStop(0, 'rgba(255,240,190,' + (0.35 * dk) + ')'); sp.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = sp; g.fillRect(0, HH, W, H - HH - 11); }   // a spotlight on the stage
    var TR = P.nit ? cookie() : trophy(); if (TR && TR.ok) { var rise = Math.min(1, Math.max(0, (u - 0.4) / 0.9)), th = 92, tw = Math.round(th * TR.img.width / Math.max(1, TR.img.height)), ty = Math.round(H / 2 + 6 - th / 2 + (1 - rise) * 30); g.imageSmoothingEnabled = false; g.globalAlpha = ga * rise;
      g.fillStyle = 'rgba(255,226,122,.25)'; g.fillRect(W / 2 - tw / 2 - 6, ty + th - 4, tw + 12, 5); g.drawImage(TR.img, Math.round(W / 2 - tw / 2), ty, tw, th);
      if (Math.floor(u * 3) % 2 === 0) { g.fillStyle = '#ffffff'; g.fillRect(Math.round(W / 2 + tw / 4), ty + 10, 1, 5); g.fillRect(Math.round(W / 2 + tw / 4) - 2, ty + 12, 5, 1); }   // a glint
      g.globalAlpha = ga; }
    if (u > 0.9) { var k1 = Math.min(1, (u - 0.9) / 0.3); g.globalAlpha = ga * k1;
      textOutlined(g, P.nit ? 'NIT CHAMPIONS' : (P.yr ? P.yr + ' ' : '') + 'DTF CLUB CHAMPIONS', W / 2, HH + 26, 2, '#ffe27a'); textOutlined(g, P.n.slice(0, 12), W / 2, HH + 44, 4, '#ffffff');
      text(g, String(P.a).toUpperCase() + ' ' + f1(P.s[0]) + '   ' + String(P.b).toUpperCase() + ' ' + f1(P.s[1]), W / 2, H - 34, 2, '#ffffff', true, true); g.globalAlpha = ga; }
    confetti(g, u, [c1, c2, '#e8c14a', '#ffffff', c1, '#e8c14a'], 140, HH);
  }
  function drawPCard(g, S, t) {
    var HH = S.hud && S.hud.sc ? 22 : 12, u = t + S.intro, D = S.intro, c = S.hud.chg, fb = S.hud.fb, fx = S.hud.fbx || {}, a = Math.min(1, u / 0.2, (D - u) / 0.3), cy = Math.round((HH + H - 11) / 2) + 4, bh = 92, y0 = cy - bh / 2;
    var ga = g.globalAlpha; g.globalAlpha = ga * a * 0.9; g.fillStyle = '#060814'; g.fillRect(0, y0, W, bh); g.globalAlpha = ga * a;
    g.fillStyle = '#ffffff0d'; for (var sl = y0 + 1; sl < y0 + bh; sl += 2) g.fillRect(0, sl, W, 1);
    var f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
    if (!c) {   // the two-minute warning
      g.fillStyle = '#ffd23f'; g.fillRect(0, y0, W, 2); g.fillRect(0, y0 + bh - 2, W, 2);
      text(g, 'TWO-MINUTE WARNING', W / 2, y0 + 14, 3, '#ffd23f', true);
      if (fb && u > .35) { var sa = fb.s0[0], sb = fb.s0[1]; text(g, String(fb.a[0]) + ' ' + f1(sa) + '   ' + String(fb.b[0]) + ' ' + f1(sb), W / 2, y0 + 46, 2, '#ffffff', true);
        if (u > .7) text(g, Math.abs(sa - sb) <= 8.5 ? (Math.abs(sa - sb) < .05 ? 'ALL SQUARE' : 'A ONE-SCORE GAME') : (sa > sb ? fb.a[0] : fb.b[0]) + ' IN CONTROL', W / 2, y0 + 70, 1, Math.abs(sa - sb) <= 8.5 ? '#ff8a80' : '#9fd0ff', true); }
      g.globalAlpha = ga; return;
    }
    g.fillStyle = c.c || '#ffd23f'; g.fillRect(0, y0, 6, bh); g.fillRect(0, y0, W, 2);
    var T0 = { punt: 'PUNT', fgx: 'NO GOOD!', 'int': 'INTERCEPTED!', fum: 'FUMBLE!', downs: 'TURNOVER ON DOWNS', hold: 'DEFENSE HOLDS' }[c.k] || 'CHANGE OF POSSESSION', lead = c.third ? 0.55 : 0;
    if (c.third) {   // first, the third down that killed it
      var th = c.third, l3 = '3RD & ' + (th.tg || '?') + ' \u00b7 ' + (th.res || 'SHORT') + (th.who ? ' \u00b7 ' + String(th.who).toUpperCase().slice(0, 12) : '');
      text(g, c.n + ' STALLS', W / 2, y0 + 8, 1, '#9fd0ff', true); text(g, l3, W / 2, y0 + 18, 1, '#ffffff', true);
    }
    if (u > lead) {
      var k = Math.min(1, (u - lead) / 0.18), ty = y0 + (c.third ? 30 : 14);
      text(g, T0, W / 2, ty + Math.round((1 - k) * 6), T0.length > 12 ? 2 : 3, c.k === 'punt' || c.k === 'hold' ? '#ffffff' : '#ff8a80', true);
      var det = c.k === 'punt' ? [String(c.pu || '').toUpperCase(), c.y ? c.y + ' YDS' : '', c.res || ''].filter(Boolean).join(' \u00b7 ') : c.k === 'fgx' ? [String(c.kk || '').toUpperCase(), c.y ? c.y + ' YDS' : '', c.res || ''].filter(Boolean).join(' \u00b7 ') :
        c.k === 'int' ? (c.by ? (c.thr ? String(c.thr).toUpperCase() + ' PICKED OFF BY ' : 'PICKED OFF BY ') + String(c.by).toUpperCase() : '') : c.k === 'fum' ? [c.fbn ? String(c.fbn).toUpperCase() + ' COUGHS IT UP' : '', c.ff ? 'FORCED BY ' + String(c.ff).toUpperCase() : '', !c.ff && c.by ? 'RECOVERED BY ' + String(c.by).toUpperCase() : ''].filter(Boolean).join(' \u00b7 ') : c.k === 'downs' ? '4TH & ' + (c.tg || '?') + ' \u00b7 STOPPED' : c.n + ' GOES NOWHERE';
      if (det && u > lead + .25) text(g, det.slice(0, 44), W / 2, ty + (T0.length > 12 ? 20 : 26), 1, '#ffd23f', true);
      if (S.pcA && S.pcA.kit) {   // the moment itself, at the left of the band: the pick, the man on the loose ball, the punter's drop and kick, the kick that misses
        var v = u - lead, fx = 78, fy = y0 + bh - 8, dv = S.flip ? -1 : 1, A0 = S.pcA;
        if (c.k === 'int') {   // the throw comes in, he goes up and takes it away, and he is off the other way
          var ci = 0.42; if (v < ci) cardBall(g, fx + dv * (70 - 70 * v / ci), fy - 34 - Math.sin(v / ci * Math.PI) * 10, v * 14, 1);
          bigDude(g, A0, fx + (v > ci + .2 ? dv * Math.min(18, (v - ci - .2) * 30) : 0), fy, -dv, v < ci - .12 ? 'ready' : v < ci + .2 ? 'catch' : 'run', u * 2.2, clamp((v - ci + .12) / .3, 0, 1), v >= ci);
        } else if (c.k === 'fum') {   // the ball bouncing free, and he lays out on it
          fx = 112; var bt = clamp(v / 0.6, 0, 1), bxf = fx + dv * (30 - 22 * bt), byf = fy - 3 - Math.abs(Math.sin(bt * Math.PI * 3)) * 12 * (1 - bt);
          if (v < 0.7) cardBall(g, bxf, byf, v * 18, 1);
          bigDude(g, A0, fx - dv * 26 + dv * clamp((v - .2) / .5, 0, 1) * 22, fy, dv, v < .2 ? 'ready' : v < .75 ? 'dive' : 'pile', u * 2, clamp((v - .2) / .55, 0, 1), v >= .7);
        } else {   // a punt or a missed kick: the ball held out in front of him, dropped, and away; a missed kick drifts wide
          var pt = c.k === 'punt', d0 = 0.35, d1 = 0.55, kt = 0.5, kd = -dv;
          if (v < d0) cardBall(g, fx + kd * 18, fy - 30, 1, 1);   // in his outstretched hands
          else if (v < d1) { var df = (v - d0) / (d1 - d0); cardBall(g, fx + kd * (18 - df * 4), fy - 30 + df * df * 22, 1 + df * 2, 1); }   // dropped to his foot
          else { var ff = clamp((v - d1) / 0.9, 0, 1); cardBall(g, fx + kd * (14 + ff * 150) + (pt ? 0 : ff * ff * 40 * dv), fy - 10 - Math.sin(ff * Math.PI * .85) * (pt ? 62 : 46) - ff * 8, v * 16, 1 - ff * .6); }
          bigDude(g, A0, fx, fy, kd, v < kt ? (pt ? 'hand' : 'ready') : 'kick', u * 2, clamp((v - kt) / 0.4, 0, 1), false);
        }
      }
    }
    if (u > lead + 1.0) {   // whose ball it is now
      var k2 = Math.min(1, (u - lead - 1.0) / 0.2), lab = c.to + ' BALL', lw = lab.length * 12 + 20, lx = W / 2 - lw / 2, ly = y0 + bh - 22;
      g.fillStyle = c.tc || '#ffd23f'; g.fillRect(lx, ly, Math.round(lw * k2), 16); g.fillStyle = '#060814'; g.fillRect(lx + 2, ly + 2, Math.max(0, Math.round(lw * k2) - 4), 12);
      if (k2 >= 1) text(g, lab, W / 2, ly + 3, 2, '#ffffff', true);
      if (k2 >= 1 && c.st != null) { var sp9 = c.st > 50 ? 'OWN ' + (100 - c.st) : c.st === 50 ? 'MIDFIELD' : 'OPP ' + c.st; text(g, 'BALL ON THE ' + sp9, W / 2, ly + 20, 1, '#ffd23f', true); }   // where the drive starts
      g.fillStyle = c.tc || '#ffd23f'; g.fillRect(W - 6, y0, 6, bh);
    }
    if (fx.two) text(g, 'TWO-MINUTE WARNING', W / 2, y0 - 10, 1, '#ffd23f', true);
    g.globalAlpha = ga;
  }
  function drawQCard(g, S, t) {   // the break between Fantasy Bowl quarters: where it stands, then the next window and whose men play in it
    var HH = S.hud && S.hud.sc ? 22 : 12, u = t + S.intro, q = S.hud.fbq, fb = S.hud.fb, QN = ['', '1ST', '2ND', '3RD', '4TH'], top = HH, bot = H - 11;
    var gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, '#0b0f2a'); gr.addColorStop(1, '#1a1240'); g.fillStyle = gr; g.fillRect(0, top, W, bot - top);
    g.fillStyle = '#ffffff10'; for (var sl = top + 1; sl < bot; sl += 2) g.fillRect(0, sl, W, 1);
    var wipe = u < 0.18 ? 1 - u / 0.18 : 0; if (wipe) { g.fillStyle = '#ffd23f'; g.fillRect(0, top, Math.round(W * wipe), bot - top); }
    if (S.hud.poT) { var pl0 = S.hud.poT.nit ? 'NIT CHAMPIONSHIP PLAYOFFS' : (S.hud.poT.yr ? S.hud.poT.yr + ' ' : '') + 'DTF CLUB ' + S.hud.poT.label; g.fillStyle = S.hud.poT.k === 'champ' ? '#e8c14a' : '#c8d0f0'; g.fillRect(0, top + 3, W, 1); g.fillRect(0, top + 15, W, 1); text(g, pl0, W / 2, top + 6, 1, S.hud.poT.k === 'champ' ? '#ffe27a' : '#ffffff', true); }   // the playoffs: the round across the top of every break
    var swc = q.pq >= 1 && q.pq <= 3 && !(S.hud && S.hud.q45) ? 1.7 : 0, T1 = swc ? 1.2 : 1.35;   // the change of ends gets a screen of its own between the score and the next window
    if (u < T1) {   // the quarter that just ended, and the score
      var a = fb.a, b = fb.b, sa = (fb.s0 || [0, 0])[0], sb = (fb.s0 || [0, 0])[1], f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, k = Math.min(1, u / .3);
      text(g, q.pq === 2 ? 'HALFTIME' : 'END OF THE ' + (QN[q.pq] || '') + ' QUARTER', W / 2, top + 30, 2, '#9fd0ff', true);
      [[a, sa, -1], [b, sb, 1]].forEach(function (r) { var x = W / 2 + r[2] * Math.round(120 * k); g.fillStyle = r[0][1] || '#ffd23f'; g.fillRect(x - 60, top + 70, 120, 3);
        text(g, String(r[0][0] || ''), x, top + 82, 2, '#ffffff', true); text(g, f1(r[1]), x, top + 106, 3, (r[1] > (r[2] < 0 ? sb : sa) + .05 ? '#ffd23f' : '#c8d0f0'), true); });
      if (u > .5) { var ld = Math.abs(sa - sb) < .05 ? 'ALL SQUARE' : (sa > sb ? a[0] : b[0]) + ' BY ' + f1(Math.abs(sa - sb)); text(g, String(ld).toUpperCase(), W / 2, top + 146, 2, '#ffffff', true); }
    } else if (u < T1 + swc) {   // the change of ends: each manager's name, and a big arrow for the end he attacks from here
      var u2 = u - T1, e9 = Math.min(1, u2 / .25), e9e = 1 - (1 - e9) * (1 - e9), bw8 = Math.round(380 * e9e), by8 = top + 22, a = fb.a, b = fb.b, o8 = fb.poss === a[0] ? -1 : 1, d8 = S.flip ? -1 : 1, ga8 = g.globalAlpha;   // (o8: the side with the ball; d8: the way it goes)
      g.fillStyle = '#0a0a12'; g.fillRect(W / 2 - bw8 / 2 - 2, by8 - 2, bw8 + 4, 40); g.fillStyle = '#ffd23f'; g.fillRect(W / 2 - bw8 / 2, by8, bw8, 36);
      if (e9 >= 1) {
        text(g, 'SWITCHING SIDES', W / 2, by8 + 9, 3, '#0a0a12', true, true);   // (flat: a black drop shadow would smear dark text on the gold)
        var pk = Math.min(1, (u2 - .3) / .25); g.globalAlpha = ga8 * Math.max(0, pk);
        [-1, 1].forEach(function (sd) {
          var dd = sd === o8 ? d8 : -d8, cx = W / 2 + sd * 118, py = by8 + 56, cc = (sd < 0 ? a : b)[1] || '#ffd23f'; if (lum(cc) < .3) cc = '#ffffff';
          g.fillStyle = '#0a0a12'; g.fillRect(cx - 86, py - 2, 172, 104); g.fillStyle = '#1b2250'; g.fillRect(cx - 84, py, 168, 100); g.fillStyle = cc; g.fillRect(cx - 84, py, 168, 4);
          text(g, String((sd < 0 ? a : b)[0] || '').toUpperCase().slice(0, 10), cx, py + 14, 2, '#ffffff', true);
          var ax = cx - 40, ay = py + 52; g.fillStyle = cc; g.fillRect(ax, ay + 6, 66, 8);   // the shaft, then a head of a few columns narrowing to the tip
          for (var k8 = 0; k8 < 14; k8++) g.fillRect(dd > 0 ? ax + 66 + k8 : ax - 1 - k8 + 0, ay + 10 - Math.round((14 - k8) * .9), 1, Math.round((14 - k8) * 1.8) || 1);
          if (dd < 0) { g.fillStyle = '#1b2250'; }
          text(g, dd > 0 ? 'ATTACKING RIGHT' : 'ATTACKING LEFT', cx, py + 84, 1, '#9fd0ff', true);
        });
        g.globalAlpha = ga8;
      }
    } else {   // the next window
      var v = u - T1 - swc, dr = Math.min(1, v / .25);
      text(g, 'THE ' + (QN[q.q] || '') + ' QUARTER', W / 2, Math.round(top + 20 - 20 * (1 - dr)), 3, '#ffffff', true);
      text(g, String(q.name || ''), W / 2, top + 48, 1, '#ffd23f', true); g.fillStyle = '#ffd23f'; g.fillRect(W / 2 - 110, top + 58, 220, 1);
      var MN = q.men || { a: [], b: [] };   // whose men play this quarter: one column per manager, the NFL games only a line at the foot
      drawMen(g, W / 4 + 4, top + 64, 236, MN.a, fb.a[1], fb.a[0], v, 2); drawMen(g, W * 3 / 4 - 4, top + 64, 236, MN.b, fb.b[1], fb.b[0], v, 2);
      g.fillStyle = '#ffffff22'; g.fillRect(W / 2, top + 66, 1, 170); text(g, 'VS', W / 2, top + 70, 1, '#ffd23f', true);
      if (v > .5 && fb.s0) {   // the score each carries in, at the foot of his column
        var f1q = function (x) { return (Math.round(x * 10) / 10).toFixed(1); }, ka2 = Math.min(1, (v - .5) / .25), ga2 = g.globalAlpha; g.globalAlpha = ga2 * ka2;
        [[W / 4 + 4, fb.s0[0], fb.s0[1], fb.a[1]], [W * 3 / 4 - 4, fb.s0[1], fb.s0[0], fb.b[1]]].forEach(function (c) { var yq = bot - 34; g.fillStyle = c[3] || '#ffd23f'; g.fillRect(c[0] - 40, yq - 4, 80, 1);
          text(g, f1q(c[1]), c[0], yq + 2, 2, c[1] > c[2] + .05 ? '#ffd23f' : '#c8d0f0', true); text(g, c[1] > c[2] + .05 ? 'LEADS BY ' + f1q(c[1] - c[2]) : Math.abs(c[1] - c[2]) < .05 ? 'ALL SQUARE' : 'TRAILS', c[0], yq + 18, 1, '#8a90b0', true); });
        g.globalAlpha = ga2; }
    }
  }
  function drawMen(g, cx, y0, w, L, col, name, u, z) {   // a manager's men in one window: his name over his colour, then each man with his team's helmet, his position and his name, by position
    L = L || []; var x0 = Math.round(cx - w / 2), rh = z > 1 ? 17 : 10, mx = z > 1 ? 8 : 8, hs = z > 1 ? .55 : .28, cc = col || '#ffd23f';
    g.fillStyle = cc; g.fillRect(x0, y0 + (z > 1 ? 15 : 9), w, z > 1 ? 2 : 1); text(g, String(name || '').toUpperCase().slice(0, z > 1 ? 16 : 18), cx, y0, z, '#ffffff', true);
    var yr = y0 + (z > 1 ? 24 : 14);
    if (!L.length) { if (u > .2) text(g, 'NOBODY THIS QUARTER', cx, yr + 2, 1, '#8a90b0', true); return; }
    L.slice(0, mx).forEach(function (m, i) {
      if (u < .2 + i * .09) return; var y = yr + i * rh, k = Math.min(1, (u - .2 - i * .09) / .12), xo = Math.round((1 - k) * (cx < g.canvas.width / 2 ? -20 : 20));
      g.fillStyle = '#0a0a12b8'; g.fillRect(x0 + xo, y - (z > 1 ? 3 : 2), w, rh - 2); g.fillStyle = cc; g.fillRect(x0 + xo, y - (z > 1 ? 3 : 2), z, rh - 2);
      var hI = m.tm ? helmetIcon(m.tm) : null, hw = 0; if (hI && hI.width) { hw = Math.round(hI.width * hs); var hh = Math.round(hI.height * hs); g.imageSmoothingEnabled = false; g.drawImage(hI, x0 + xo + 4, y + (z > 1 ? 4 : 2) - hh / 2, hw, hh); }
      var px = x0 + xo + 4 + hw + 4; text(g, String(m.ps || '').slice(0, 3), px, y + (z > 1 ? 2 : 0), 1, '#9fd0ff');
      text(g, String(m.n || '').slice(0, 14), px + (z > 1 ? 22 : 18), y, z > 1 ? 2 : 1, '#ffffff');
    });
    if (L.length > mx && u > .2 + mx * .09) text(g, '+ ' + (L.length - mx) + ' MORE', cx, yr + mx * rh, 1, '#9fd0ff', true);
  }
  var BIGC = null;
  function bigDude(g, a, fx, fy, dir, pose, t, ph, ball) {   // a man at twice the size for the cards, his feet at (fx, fy)
    if (!a || !a.kit) return; var cv = BIGC || (BIGC = document.createElement('canvas')); cv.width = 48; cv.height = 40; var g2 = cv.getContext('2d'); g2.clearRect(0, 0, 48, 40);
    player(g2, 24, 36, a.kit, dir, pose, t, false, 0, ph, ball); g.imageSmoothingEnabled = false; g.drawImage(cv, Math.round(fx - 48), Math.round(fy - 72), 96, 80);
  }
  function cardBall(g, x, y, sp, k) {   // the ball, turning over; k: its size (it shrinks as it flies off)
    k = k || 1; var s4 = Math.floor(sp) % 4, w = Math.max(2, Math.round((s4 % 2 ? 4 : 9) * k)), h = Math.max(2, Math.round((s4 % 2 ? 7 : 5) * k));
    g.fillStyle = '#000000aa'; g.fillRect(Math.round(x - w / 2) - 1, Math.round(y - h / 2) - 1, w + 2, h + 2); g.fillStyle = '#7a4a22'; g.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    if (k > .6) { g.fillStyle = '#ffffff'; g.fillRect(Math.round(x - (s4 % 2 ? 0 : 2)), Math.round(y - (s4 % 2 ? 2 : 0)), s4 % 2 ? 1 : 4, s4 % 2 ? 4 : 1); }
  }
  function drawKO(g, S, u) {   // the kickoff card: KICKOFF and the real kick's details over the kicker alone, stepping up to his tee and sending it away, then whose ball and where
    var K = S.hud.ko, D = K.d || null, HH = S.hud && S.hud.sc ? 22 : 12, dr = S.flip ? -1 : 1, bh = 150, y0 = Math.round((HH + H - 11) / 2) - bh / 2 + 2;
    var dk = Math.min(1, u / 0.2, (S.koT - u) / 0.3), c0 = colors((S.fkz || S.cardTm)[0]) || ['#ffd23f'], tc = lum(c0[0]) > .2 ? c0[0] : c0[1] || '#ffd23f';
    var ga = g.globalAlpha; g.globalAlpha = ga * dk * 0.92; g.fillStyle = '#060814'; g.fillRect(0, y0, W, bh); g.globalAlpha = ga * dk;
    g.fillStyle = '#ffffff0d'; for (var sl = y0 + 1; sl < y0 + bh; sl += 2) g.fillRect(0, sl, W, 1);
    g.fillStyle = tc; g.fillRect(0, y0, 6, bh); g.fillRect(0, y0, W, 2);
    var k0 = Math.min(1, u / 0.18); text(g, 'KICKOFF', W / 2, y0 + 8 + Math.round((1 - k0) * 6), 3, '#ffffff', true);
    var det = D ? (D.tb ? [D.kk ? String(D.kk).toUpperCase() + (D.y ? ' ' + D.y + ' YDS' : '') : '', 'TOUCHBACK'] : [D.kk ? String(D.kk).toUpperCase() + (D.y ? ' ' + D.y + ' YDS' : '') : '', D.rt ? String(D.rt).toUpperCase() + (D.ry != null ? ' ' + D.ry + '-YD RETURN' : '') : '']).filter(Boolean).join(' \u00b7 ') : K.kn + ' KICKS OFF TO ' + K.rn;
    if (u > .25) text(g, det.slice(0, 44), W / 2, y0 + 32, 1, '#ffd23f', true);
    var gy = y0 + bh - 32, kd = -dr, tx = W / 2 - kd * 40, kk = (S.koA || [])[3];   // the turf strip and the tee; the kicking side goes the other way from the side receiving
    g.fillStyle = '#2a7a3c'; g.fillRect(40, gy - 4, W - 80, 8); g.fillStyle = '#ffffff40'; for (var yl = 0; yl < 8; yl++) g.fillRect(Math.round(60 + yl * (W - 120) / 7), gy - 4, 1, 8);
    var ta = 0.25, tk = 0.62, tf = 0.95, run = clamp((u - ta) / (tk - ta), 0, 1), kx = tx - kd * (14 + 46 * (1 - run));   // a measured approach, then the swing
    g.fillStyle = '#ff8a1e'; g.fillRect(tx - 2, gy - 3, 5, 3);   // the tee
    if (u < tk + 0.06) cardBall(g, tx, gy - 7, 1, 1);   // the ball standing on it
    else { var f = clamp((u - tk - 0.06) / 0.9, 0, 1); cardBall(g, tx + kd * f * 220, gy - 7 - Math.sin(f * Math.PI * .9) * 70 - f * 10, u * 16, 1 - f * .6); }   // end over end, away down the field
    bigDude(g, kk, kx, gy + 2, kd, u < ta ? 'ready' : u < tk ? 'run' : 'kick', u * 2.4, u < tk ? .5 : clamp((u - tk) / (tf - tk), 0, 1), false);
    var t3 = 1.7;
    if (u > t3) {   // whose ball it is now, and where
      var k2 = Math.min(1, (u - t3) / 0.2), sp = K.st > 50 ? 'OWN ' + (100 - K.st) : K.st === 50 ? 'MIDFIELD' : 'OPP ' + K.st, lab = K.rn + ' BALL \u00b7 ON THE ' + sp, lw = lab.length * 6 + 16, lx = W / 2 - lw / 2, ly = y0 + bh - 20;
      g.fillStyle = tc; g.fillRect(lx, ly, Math.round(lw * k2), 14); g.fillStyle = '#060814'; g.fillRect(lx + 2, ly + 2, Math.max(0, Math.round(lw * k2) - 4), 10);
      if (k2 >= 1) text(g, lab, W / 2, ly + 4, 1, '#ffffff', true);
    }
    g.globalAlpha = ga;
  }
  function drawReel(g, S, u) {   // the drive so far: a narrow box over the field, his men scrolling slowly up through it one after another, each his big pixel self
    // doing his thing with his name, what he added on this drive beside it and his line under it; then the drive's yards and points as it hands over to the snap
    var L = S.hud.reel.list, HH = S.hud && S.hud.sc ? 22 : 12, cy = Math.round((HH + H - 12) / 2), j;
    var dk = Math.min(1, u / 0.15, (S.reelT - u) / 0.2); g.globalAlpha = dk * 0.55; g.fillStyle = '#04050c'; g.fillRect(0, HH, W, H - HH - 12); g.globalAlpha = 1;
    var c0 = L[0], mc = c0.mc || '#ffd23f', hc = lum(mc) > .25 ? mc : '#ffd23f', BW = 288, BX0 = Math.round(W / 2 - BW / 2), top = cy - 70, bot = cy + 70, RH = 76, mid = Math.round((top + 18 + bot) / 2);
    g.globalAlpha = dk; g.fillStyle = '#0a0a12f2'; g.fillRect(BX0, top, BW, bot - top); g.fillStyle = mc; g.fillRect(BX0, top, BW, 2); g.fillRect(BX0, bot - 2, BW, 2);
    text(g, String(c0.mg || '') + ' \u00b7 ' + (c0.hd || 'ON THIS DRIVE'), W / 2, top + 6, 1, hc, true);
    // where the list stands: row j is centred halfway through its turn, and the list moves at an even pace between rows (a slow, steady scroll)
    var sAt = function (uu) { var k = 0; for (var q = 0; q < L.length; q++) if (uu >= L[q].t0) k = q; var f = (uu - L[k].t0) / L[k].d; return k + f - 0.5; }, sc = sAt(u);
    g.save(); g.beginPath(); g.rect(BX0, top + 16, BW, bot - top - 18); g.clip();
    for (j = 0; j < L.length; j++) {
      var r = L[j], y = Math.round(mid + (j - sc) * RH), dd = Math.abs(j - sc), al = Math.max(0, 1 - Math.max(0, dd - 0.35) * 1.4) * dk; if (al <= 0.02) continue; g.globalAlpha = al;
      if (r.lock) {   // the drive so far, summed up: the field it covered and what it added
        var dl = (r.yds ? r.yds + ' YDS \u00b7 ' : '') + '+' + (r.gain || 0).toFixed(2) + ' PTS';
        text(g, r.hd === 'ON THIS DRIVE' ? 'THE DRIVE SO FAR' : 'SINCE LAST DRIVE', W / 2, y - 10, 1, hc, true); text(g, dl, W / 2, y + 2, 2, '#ffd23f', true);
        continue;
      }
      var a = S.reelA && S.reelA[j], lu = u - r.t0;
      if (a && a.kit) {   // his sprite at twice the size, doing what he did
        var pz = r.k === 'qb' ? 'throw' : r.k === 'k' ? 'kick' : r.k === 'run' ? 'run' : (lu > 0 && lu < .45 ? 'catch' : 'run'), cv = REELC || (REELC = document.createElement('canvas')); cv.width = 48; cv.height = 40;
        var g2 = cv.getContext('2d'); g2.clearRect(0, 0, 48, 40); player(g2, 24, 36, a.kit, 1, pz, u * 1.2 + j, false, 0, clamp((lu + 0.2) / (r.d * .8), 0, 1), r.k === 'run' || r.k === 'rec' && lu >= .45);
        g.imageSmoothingEnabled = false; g.drawImage(cv, BX0 + 2, y - 46, 96, 80);
      }
      var nx = BX0 + 100, gn = '+' + (r.gain != null ? r.gain : r.pts).toFixed(2);
      var nk = r.n.length * 12 + 6 + gn.length * 12 <= BW - 106 ? 2 : 1; text(g, r.n, nx, y - 8 + (nk === 1 ? 3 : 0), nk, '#ffffff'); text(g, gn, nx + r.n.length * 6 * nk + 6, y - 8, 2, '#ffd23f');   // (a long name drops a size so his points stay beside it)
      var ln = String(r.line || '').split(' \u00b7 '); ln.slice(0, 2).forEach(function (s9, k9) { text(g, s9, nx, y + 10 + k9 * 9, 1, '#9fd0ff'); });
    }
    g.restore(); g.globalAlpha = 1;
  }
  var REELC = null; function pick0(a, i) { return a[i % a.length]; }
  function drawBoard(g, S, t) {   // the play-call board, Tecmo Bowl style: the formation in Xs and Os and the route chalked in as the play is called
    var HH = S.hud && S.hud.sc ? 22 : 12, bx = 6, by = HH + 24, bw = W - 12, bh = H - 11 - by - 14;
    g.fillStyle = '#0b2f1d'; g.fillRect(0, HH, W, H - HH - 11); g.fillStyle = '#12432a'; for (var i = 0; i < W; i += 16) g.fillRect(i, HH, 8, H - HH - 11);
    text(g, S.name || 'PLAY', W / 2, HH + 4, 1, '#ffffff', true);
    if (S.offT && S.defT) { var hb = Math.round((S.intro + t) < 0.3 ? 0 : 0); g.imageSmoothingEnabled = false; [[hT(S, 1), 4, 1], [hT(S, 0), W - 4, -1]].forEach(function (hq) { var hi = helmetIcon(hq[0]); g.save(); if (hq[2] < 0 && hi.lf) g.drawImage(hi.lf, hq[1] - hi.width, HH + 5); else if (hq[2] < 0) { g.translate(hq[1], 0); g.scale(-1, 1); g.drawImage(hi, 0, HH + 5); } else g.drawImage(hi, hq[1], HH + 5); g.restore(); }); }   // both teams' helmets, big, either side of the call
    if (S.formation) text(g, S.formation, W / 2, HH + 13, 1, '#9fd0ff', true, true);
    if (S.note) text(g, S.note, W / 2, by + bh + 4, 1, '#ffd23f', true, true);
    g.fillStyle = '#e8f3e8'; g.fillRect(bx, by, bw, 1); g.fillRect(bx, by + bh, bw, 1); g.fillRect(bx, by, 1, bh); g.fillRect(bx + bw, by, 1, bh + 1);
    var pts = S.actors.map(function (a) { var p = at(a.p, 0); return { x: p.x, y: p.y, o: a.o }; }), key = S.key, kp = key ? key.p.filter(function (q) { return q[0] <= (S.keyEnd || 9); }) : [];
    var x0 = 1e9, x1 = -1e9; pts.forEach(function (q) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); }); kp.forEach(function (q) { x0 = Math.min(x0, q[1]); x1 = Math.max(x1, q[1]); });
    x0 -= 3; x1 += 3; var sc = Math.min((bw - 10) / (x1 - x0), (bh - 6) / 40), cx = bx + bw / 2 - (x0 + x1) / 2 * sc, cy = by + bh / 2 - 26.5 * sc;
    var BX = function (x) { return Math.round(cx + x * sc); }, BY = function (y) { return Math.round(cy + y * sc); };
    if (S.los != null) { g.fillStyle = '#9fd0ff'; g.fillRect(BX(S.los), by + 1, 1, bh - 1); }
    pts.forEach(function (q) {
      var ox = BX(q.x), oy = BY(q.y);
      if (q.o) { g.fillStyle = '#ffffff'; g.fillRect(ox - 1, oy - 2, 3, 1); g.fillRect(ox - 2, oy - 1, 1, 3); g.fillRect(ox + 2, oy - 1, 1, 3); g.fillRect(ox - 1, oy + 2, 3, 1); }   // an O
      else { g.fillStyle = '#ffd23f'; g.fillRect(ox - 2, oy - 2, 1, 1); g.fillRect(ox + 2, oy - 2, 1, 1); g.fillRect(ox - 1, oy - 1, 3, 3); g.fillRect(ox - 2, oy + 2, 1, 1); g.fillRect(ox + 2, oy + 2, 1, 1); }   // an X
    });
    if (kp.length > 1) {   // the route, chalked in over most of the intro
      var prog = clamp((t + S.intro) / (S.intro * 0.75), 0, 1), tot = 0, segs = [], j;
      for (j = 1; j < kp.length; j++) { var l = Math.sqrt(Math.pow(kp[j][1] - kp[j - 1][1], 2) + Math.pow(kp[j][2] - kp[j - 1][2], 2)); segs.push(l); tot += l; }
      var want = tot * prog, px = kp[0][1], py = kp[0][2], dn = 0;
      for (j = 1; j < kp.length && dn < want; j++) {
        var take = Math.min(segs[j - 1], want - dn), f = segs[j - 1] ? take / segs[j - 1] : 1, nx = kp[j - 1][1] + (kp[j][1] - kp[j - 1][1]) * f, ny = kp[j - 1][2] + (kp[j][2] - kp[j - 1][2]) * f;
        var steps = Math.max(1, Math.ceil(Math.sqrt(Math.pow((nx - px) * sc, 2) + Math.pow((ny - py) * sc, 2))));
        for (var q2 = 0; q2 < steps; q2++) if (q2 % 4 < 3) { g.fillStyle = '#ffffff'; g.fillRect(BX(px + (nx - px) * q2 / steps), BY(py + (ny - py) * q2 / steps), 2, 2); }
        px = nx; py = ny; dn += take;
      }
      if (prog >= 1) { g.fillStyle = '#ffffff'; g.fillRect(BX(px) - 2, BY(py) - 2, 5, 5); }
    }
    if (S.intro + t < 0.12) { g.fillStyle = 'rgba(0,0,0,' + (0.7 * (1 - (S.intro + t) / 0.12)).toFixed(2) + ')'; g.fillRect(0, HH, W, H - HH - 11); }   // the board fades up out of black (a chalkboard, not a white flash)
    if (t > -0.4) text(g, 'HUT!', W - 30, by + bh - 12, 2, Math.floor(t * 10) % 2 ? '#ffffff' : '#ffd23f', true);
  }

  // the weather and the building: night lights, a roof overhead, rain, snow, fog, wind, all from the real conditions at kickoff (hud.wx)
  function weather(g, S, t, HH) {
    var wx = S.hud && S.hud.wx; if (!wx) return;
    var y0 = HH, y1 = H - 11, h = y1 - y0, k = wx.k || 'clear', i, x, y, u;
    if (wx.dome) { g.fillStyle = 'rgba(255,248,225,0.05)'; g.fillRect(0, y0, W, h); }
    else if (k === 'clear' && !wx.n) { g.fillStyle = 'rgba(255,226,150,0.06)'; g.fillRect(0, y0, W, h); }
    else if (k === 'cloud' || k === 'rain' || k === 'storm' || k === 'snow') { g.fillStyle = wx.n ? 'rgba(0,0,0,0)' : 'rgba(110,122,146,0.15)'; g.fillRect(0, y0, W, h); }
    if (wx.n && !wx.dome) {   // under the lights: the field dims and a pool of light stays over the action
      if (!S.nightImg) { var nc = document.createElement('canvas'); nc.width = W; nc.height = h; var ng = nc.getContext('2d'); ng.fillStyle = 'rgba(6,12,44,0.42)'; ng.fillRect(0, 0, W, h);
        ng.globalCompositeOperation = 'destination-out'; var gr = ng.createRadialGradient(W / 2, h / 2, 14, W / 2, h / 2, W * 0.62); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); ng.fillStyle = gr; ng.fillRect(0, 0, W, h); S.nightImg = nc; }
      g.drawImage(S.nightImg, 0, y0);
      [[6, y0 + 2], [W - 6, y0 + 2], [6, y1 - 3], [W - 6, y1 - 3]].forEach(function (L, li) { var fl = 0.5 + 0.5 * Math.sin(t * 1.3 + li * 1.7); g.fillStyle = 'rgba(255,255,230,' + (0.55 + 0.25 * fl).toFixed(2) + ')'; g.fillRect(L[0] - 1, L[1] - 1, 3, 3); g.fillStyle = 'rgba(255,255,235,0.16)'; g.fillRect(L[0] - 3, L[1] - 3, 7, 7); });   // the light towers
    }
    var sl = Math.max(-1.6, Math.min(1.6, (wx.w || 0) / 22)) * (wx.dir || 1);
    if (k === 'rain' || k === 'storm') {
      g.fillStyle = 'rgba(14,24,48,0.16)'; g.fillRect(0, y0, W, h);
      [[.5, 52, 1.7, 'rgba(176,196,238,0.38)', 3], [.8, 30, 2.4, 'rgba(214,228,255,0.55)', 5]].forEach(function (L, li) {   // three depths of rain: far, middle, near streaks
        g.fillStyle = L[3]; for (i = 0; i < L[1] * (k === 'storm' ? 1.5 : 1); i++) { u = (t * L[2] * .5 + i * 0.6180339 + li * .31) % 1; var run = L[4], sx2 = sl * run * .5; x = ((i * (53 + li * 17)) % (W + 60)) - 30 + u * h * sl * .55; y = y0 + u * (h + 10) - 6; for (var rs = 0; rs < run; rs++) g.fillRect(Math.round(x + sx2 * rs / run), Math.round(y + rs), 1, 1); }
      });
      g.fillStyle = 'rgba(220,235,255,0.55)';
      for (i = 0; i < 12; i++) { u = (t * 2.2 + i * 0.381966) % 1; x = (i * 97 + 13) % W; y = y0 + 8 + (i * 61) % (h - 12); if (u < .5) { var rr = Math.round(u * 6) + 1; g.fillRect(x - rr, y, 1, 1); g.fillRect(x + rr, y, 1, 1); g.fillRect(x - rr + 1, y - 1, rr * 2 - 1, 1); } }   // splashes ringing out on the turf
         // a wet sheen
      if (k === 'storm') { var fl2 = (t * 0.4) % 1; if (fl2 < 0.04 || (fl2 > 0.09 && fl2 < 0.11)) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, W, H); if (fl2 < .04) { g.fillStyle = '#f4f4ff'; var bx3 = 40 + Math.floor(t * 7) % 170; for (y = 0; y < 22; y++) g.fillRect(bx3 + Math.round(Math.sin(y * 1.7) * 3), y0 + y, 1, 1); } } }
    } else if (k === 'snow') {
      g.fillStyle = 'rgba(214,226,255,0.1)'; g.fillRect(0, y0, W, h);
      [[.22, 60, 1, 'rgba(210,222,250,0.7)', 5], [.34, 46, 1, '#ffffff', 7], [.5, 26, 2, '#ffffff', 9]].forEach(function (L, li) {   // flakes in three depths, drifting and swaying
        g.fillStyle = L[3]; for (i = 0; i < L[1]; i++) { u = (t * L[0] + i * 0.381966 + li * .27) % 1; x = (i * (71 + li * 13)) % W + Math.sin(t * (1.3 + li * .4) + i) * L[4] * .5 + u * 34 * sl; y = y0 + u * (h + 6) - 3; g.fillRect(((Math.round(x) % W) + W) % W, Math.round(y), L[2], L[2]); if (L[2] === 2 && i % 3 === 0) { g.fillRect(((Math.round(x) % W) + W) % W - 1, Math.round(y) + 1, 4, 1); } }
      });
    } else if (k === 'fog') {
      g.fillStyle = 'rgba(205,212,220,0.32)'; g.fillRect(0, y0, W, h);
      for (i = 0; i < 5; i++) { x = ((t * (4 + i) + i * 61) % (W + 120)) - 60; g.fillStyle = 'rgba(225,230,236,0.18)'; g.fillRect(Math.round(x), y0 + i * (h / 5), 120, 12); }
    }
    if ((wx.w || 0) >= 28 && k !== 'snow') { g.fillStyle = 'rgba(240,240,240,0.4)'; for (i = 0; i < 14; i++) { u = (t * 1.6 + i * 0.37) % 1; x = (u * (W + 60) - 30) * (sl >= 0 ? 1 : -1) + (sl >= 0 ? 0 : W); y = y0 + (i * 37) % h; g.fillRect(Math.round(x), y, 5 + i % 4, 1); } }   // gusts: streaks and flying bits
    if (k === 'clear' && !wx.n && !wx.dome) { g.fillStyle = 'rgba(255,240,170,0.07)'; g.beginPath(); g.moveTo(W - 70, y0); g.lineTo(W - 30, y0); g.lineTo(W - 120, y1); g.lineTo(W - 190, y1); g.closePath(); g.fill(); }
    // a small tag with the conditions
    var tag = (wx.dome ? 'INDOORS' : (({ clear: wx.n ? 'CLEAR NIGHT' : 'SUNNY', cloud: 'OVERCAST', rain: 'RAIN', storm: 'STORM', snow: 'SNOW', fog: 'FOG' })[k] || '')) + (wx.t != null && !wx.dome ? ' ' + Math.round(wx.t * 9 / 5 + 32) + 'F' : '') + ((wx.w || 0) >= 20 && !wx.dome ? ' WIND ' + Math.round(wx.w * 0.621) : '') + (wx.turf ? '' : '');
    S._wxTag = !!tag; if (tag) { var tw = tag.length * 6 + 4; var hw0 = S.hud && S.hud.sc ? 22 : 12; g.fillStyle = '#0a0a12b0'; g.fillRect(3, hw0 + 3, tw, 9); text(g, tag, 5, hw0 + 5, 1, wx.dome ? '#ffd23f' : '#bfe0ff', false, true); }   // top left, under the bar
  }

  // the football: pointed ends, white bands, a lace that rolls with the spin. Thrown balls follow their flight path, tight or wobbling by how good the throw was;
  // kicks and fumbles tumble end over end; a ball on the grass bounces up on its tip and rolls
  function ballSprite(g, bx, by, th, ph, sq, zm) {   // zm: how much bigger it is drawn (it swells as it climbs, the way the eye reads the height of a ball in the air)
    var c = Math.cos(th), s = Math.sin(th), u, v, hw, lacey = Math.sin(ph), lace = Math.cos(ph) > 0, z = zm || 1, st = 0.5 / Math.max(1, z);
    for (u = -3.5; u <= 3.5; u += st) {
      hw = Math.max(0.4, 2.1 * Math.sqrt(Math.max(0, 1 - (u * u) / 12.5)) * sq);
      for (v = -hw; v <= hw; v += st) {
        var px = Math.round(bx + (u * c - v * s) * z), py = Math.round(by + (u * s + v * c) * z);
        g.fillStyle = Math.abs(u) > 1.9 && Math.abs(u) < 2.7 ? '#f4e9d8' : v > hw * 0.45 ? '#5a2a0d' : v < -hw * 0.5 ? '#a05a2a' : '#7a3f17';
        g.fillRect(px, py, 1, 1);
      }
    }
    if (lace) for (u = -1; u <= 1; u += 1) g.fillStyle = '#f4e9d8', g.fillRect(Math.round(bx + (u * c - lacey * 1.2 * s) * z), Math.round(by + (u * s + lacey * 1.2 * c) * z), 1, 1);
  }
  function drawBall(g, S, t, b, X, Y, bx, by, flat) {
    var f = null, i; for (i = 0; i < S.ball.fly.length; i++) if (t >= S.ball.fly[i][0] && t < S.ball.fly[i][1]) f = S.ball.fly[i];
    if (S.spq == null) { var rq = Math.random(); S.spq = rq < .5 ? .85 : rq < .8 ? .6 : rq < .94 ? .32 : .1; if (/interception|pick|incomplete|deep/i.test(S.name || '')) S.spq = Math.min(S.spq, .45); }   // how good this throw is
    var b0 = ballAt(S, Math.max(0, t - 0.03)), b1 = ballAt(S, t + 0.03);
    var vx = X(b1.x) - X(b0.x), vy = (Y(b1.y) - Y(b0.y)) - (b1.h - b0.h) * SY, sp = Math.sqrt(vx * vx + vy * vy), th = 0, ph = t * 30, sq = 1, kick = /punt|kick|field goal/i.test(S.name || '');
    if (flat) { ballSprite(g, bx, by + 1, 0.15, 0, 1); return; }
    if (f && f[8] === 'fum') {   // loose: pops out spinning, bounces unevenly, ends lying on its side
      var fk = (t - f[0]) / (f[1] - f[0]), grd = f[6] === 0 && f[5] === 0;
      th = grd ? (f[0] * 7 + fk * (2.4 + (f[0] * 3) % 2)) * 2.2 + Math.sin(t * 17) * .5 : t * 13 * (1 - fk * .3) + f[0] * 5; sq = grd && fk > .8 ? 1 : 1;
      if (grd && (fk < .12 || fk > .88)) { th = 1.35 + (f[0] % 1) * .4; sq = .9; }   // landing on a tip, upright for a frame
      ballSprite(g, bx, by, th, t * 21, sq); if (!grd) { g.fillStyle = '#ffffff40'; g.fillRect(Math.round(bx - vx * .3), Math.round(by - vy * .3), 1, 1); } return;
    }
    if (f && b.air && sp > 0.6 && f[1] - f[0] > 0.3) {
      if (kick) { th = t * 12; ballSprite(g, bx, by, th, ph, 1, 1 + Math.min(0.6, Math.max(0, b.h - HELD) * 0.06)); return; }   // end over end, a little bigger as it climbs
      var q = S.spq, amp = q > .75 ? .05 : q > .45 ? .22 : q > .2 ? .6 : 1.0, fr = q > .45 ? 17 : q > .2 ? 9 : 5;
      th = Math.atan2(vy, vx) + Math.sin(t * fr) * amp + (q <= .2 ? Math.sin(t * 3.1) * .5 : 0);
      if (q > .75) { g.fillStyle = '#ffffff26'; g.fillRect(Math.round(bx - vx / sp * 5), Math.round(by - vy / sp * 5), 2, 1); g.fillRect(Math.round(bx - vx / sp * 8), Math.round(by - vy / sp * 8), 1, 1); }   // a tight spiral leaves a streak
      var zm = 1 + Math.min(0.75, Math.max(0, b.h - HELD) * 0.05);   // up to three quarters bigger at the top of a deep arc, back to normal as it comes down: a short bullet barely changes
      ballSprite(g, bx, by, th, ph, q <= .2 ? .85 : 1, zm);
      return;
    }
    if (b.snap) { ballSprite(g, bx, by, 0, 0.6, 1); return; }   // lying flat, laces up, waiting for the snap
    if (b.held) { var hd = holdAt(S.ball, t); ballSprite(g, bx, by, hd && !hd.o ? 0.35 : -0.35, 0.6, 1); return; }   // tucked away: tipped up a little, nose forward, laces still (it only spins in the air)
    ballSprite(g, bx, by, 0.2 + (f && sp > 0.3 ? Math.atan2(vy, vx) - 0.2 : 0), 0.6, 1);
  }

  // the caption tells the play only as it happens: the passer once he lets it go, the receiver once he has it, the defender once he picks it off, the kicker once it is kicked; the whole line (and the points) once the play is over
  function revealCap(S, t) {
    var B = S.ball || {}, hs = (B.hold || []).slice().sort(function (u, v) { return u[0] - v[0]; }), fl = B.fly || [], ppl = (S.hud && S.hud.ppl) || {}, out = '', lab = String(S.hud.cap || '');
    var nm = function (a) { var p = a && a.role && ppl[a.role]; return p && p.name ? String(p.name).replace(/[^A-Za-z0-9'\-. ]+/g, ' ').replace(/\s+(Jr|Sr|II|III|IV|V)\.?$/i, '').trim().toUpperCase() : ''; };
    var flyFrom = function (t1) { for (var j = 0; j < fl.length; j++) if (Math.abs(fl[j][0] - t1) < 0.05) return fl[j]; return null; };
    if (S.posts) { var k0 = fl[0]; if (!k0 || t < k0[0]) return ''; var km = S.actors.filter(function (a) { return a.role === 'main'; })[0]; return (nm(km) || 'THE KICK') + ' ... IT IS UP'; }
    var isRun = /\brun|rush|scramble/i.test(lab) && !/catch|pass|recep|intercept/i.test(lab);   // a toss or option pitch on a run is never a pass
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i], a = h[2]; if (!a || t < h[0]) break; if (a.pos === 'ol') continue;   // the center's snap tells nothing
      var n = nm(a), first = hs.slice(0, i).every(function (e) { return e[2] && e[2].pos === 'ol'; }) && (i > 0 || !fl.some(function (f) { return f[1] <= h[0] + 0.01; })), thrown = t >= h[1] && flyFrom(h[1]);
      if (!a.o) { out = /intercept|pick/i.test(lab) ? (n ? 'PICKED OFF BY ' + n : 'INTERCEPTED!') : /fumble/i.test(lab) ? (n ? 'RECOVERED BY ' + n : 'FUMBLE!') : (n || out); continue; }
      if (first) {   // the man who takes the snap: only named once he throws it, or once he takes off past the line himself
        if (thrown) out = thrown[8] === 'fum' ? (n ? n + ' ' : '') + 'LOSES IT!' : isRun ? '' : (n ? n + ' ' : '') + 'PASS...';
        else if (h[1] - h[0] > 0.6 && S.los != null && ballAt(S, t).x > S.los + 0.5 && t < h[1]) out = n ? n + ' KEEPS IT' : '';
        continue;
      }
      var pv = hs[i - 1], pf = pv && flyFrom(pv[1]);
      if (!pv) out = n ? n + ' HAS IT' : out;   // a return: named once he fields it
      else if (!pv[2] || !pv[2].o) out = n || out;
      else if (pf && pf[8] === 'fum') out = n ? 'RECOVERED BY ' + n : out;
      else if (pf && isRun) out = n ? 'PITCH TO ' + n : out;
      else if (pf && h[0] - pv[1] > 0.3) out = (nm(pv[2]) ? nm(pv[2]) + ' TO ' : 'CAUGHT BY ') + (n || 'THE RECEIVER');
      else out = n ? 'HANDOFF TO ' + n : out;
      if (thrown) out = (n ? n + ' ' : '') + (thrown[8] === 'fum' ? 'LOSES IT!' : 'PITCHES IT');
    }
    return out;
  }
  // the end-of-play card, Tecmo style, in the lower third: the player's photo (pixelated) with his sprite in its corner, his name, what he did, who with, and the points
  var PHOTO = {};
  function photoOf(url) { if (!url) return null; var p = PHOTO[url]; if (!p) { p = PHOTO[url] = { im: new Image(), ok: false }; p.im.onload = function () { var c = document.createElement('canvas'); c.width = c.height = 34; var cg = c.getContext('2d'); var iw = p.im.naturalWidth, ih = p.im.naturalHeight, sq = Math.min(iw, ih); cg.drawImage(p.im, (iw - sq) / 2, 0, sq, sq, 0, 0, 34, 34); p.px = c; p.ok = true; }; p.im.src = url; } return p.ok ? p.px : null; }
  // the card's sprite does his position's thing on a loop (a throw, a catch and run, a kick), or celebrates a touchdown
  var CARDCEL = { qb: ['point', 'heart', 'cradle', 'salute', 'guns', 'bowc', 'pump'], rb: ['griddy', 'flex', 'flip', 'chest', 'salute', 'dance', 'bowc'], wr: ['griddy', 'archer', 'dab', 'flip', 'guns', 'heart', 'shush', 'cradle'], te: ['flex', 'griddy', 'chest', 'archer', 'salute', 'clap'], k: ['cheer', 'guns', 'point', 'pump'], def: ['chop', 'nono', 'belt', 'wings', 'shush', 'flip', 'flex'] };
  function cardPose(E, t, pos, kit) {
    var c = (t % 2.2) / 2.2, nh = 0, nm = String(E.name || ''); for (var i = 0; i < nm.length; i++) nh = (nh * 31 + nm.charCodeAt(i)) % 9973;
    if (E.td) { var bs0 = kit && kit.bs, small = /^(wr|rb|def)$/.test(pos) && (!bs0 || (bs0.bulk || 0) < .25) && (E.wt ? E.wt <= 215 : pos !== 'rb'), cl = (CARDCEL[pos] || CARDCEL.def).filter(function (z) { return z !== 'flip' || small; }), k = Math.floor(t / 2.4), pk = cl[(nh + k) % cl.length]; return { p: pk, ph: (t % 2.4) / 2.4, ball: pk === 'cradle' || pk === 'plane' }; }
    if (pos === 'qb') return c < .55 ? { p: 'throw', ph: c / .55, ball: c < .35 } : { p: 'stand', ph: 0 };
    if (pos === 'k') return c < .5 ? { p: 'kick', ph: c / .5 } : { p: 'cheer', ph: (c - .5) / .5 };
    if (pos === 'rb') return { p: c < .65 ? 'run' : 'stiff', ph: 0, ball: true, run: true };
    if (pos === 'wr' || pos === 'te') return c < .3 ? { p: 'catch', ph: c / .3, ball: c > .2 } : { p: 'run', ph: 0, ball: true, run: true };
    if (/intercept|pick|fumble|recover/i.test(E.lab || '')) return c < .3 ? { p: 'catch', ph: c / .3, ball: c > .2 } : { p: 'run', ph: 0, ball: true, run: true };
    return { p: /sack/i.test(E.lab || '') ? 'flex' : 'cheer', ph: c };
  }
  var CARDSPR = null;
  function cardT(S) { return S.cardT != null ? S.cardT : S.scoreT != null ? S.scoreT + 0.5 : S.end * .75; }   // when the end-of-play card comes up (after an injury, once the backup is on)
  var RETSPR = null;
  function retKind(lab) { lab = String(lab || ''); return /kick(off)?\s*return|kickoff/i.test(lab) ? 'ko' : /punt/i.test(lab) ? 'punt' : /fumble/i.test(lab) ? 'fum' : null; }
  // the card's loop for a return touchdown (84 x 50, drawn at twice the size): the kicker's boot (or the fumble), the ball in the air (or bouncing loose), the returner (or the defender who scoops it up) and his run for the end zone
  function drawRetLoop(g, kind, kit, foeKit, t) {
    var c = (t % 3.6) / 3.6, cl = function (v) { return Math.max(0, Math.min(1, v)); }, ground = 46, run = function (x, dir, ph, ball) { GAIT = { d: t * 7.5, v: 7.5, acc: 0, far: false, two: false }; player(g, Math.round(x), ground, kit, dir, 'run', t, false, 0, 0, !!ball); GAIT = null; };
    g.fillStyle = '#ffffff22'; g.fillRect(0, ground + 1, 84, 1);
    if (kind === 'fum') {   // the ball carrier is hit and it pops out; the defender scoops it on the move and runs it back the other way
      var hx = 50;
      if (c < .22) { GAIT = { d: t * 7.5, v: 7.5, acc: 0, far: false, two: false }; player(g, hx - c * 40, ground, foeKit, -1, 'run', t, false, 0, 0, true); GAIT = null; }
      else if (c < .5) { player(g, hx - 9, ground, foeKit, -1, c < .34 ? 'stiff' : 'fall', t, false, 0, cl((c - .22) / .2), false); }
      else player(g, hx - 9, ground, foeKit, -1, 'laid', t, false, 0, 0, false);
      var dx = c < .1 ? 90 : 90 - cl((c - .1) / .32) * 56;   // the defender closes in from the right, scoops at the spot, then runs it out to the left
      if (c < .42) run(dx, -1, 0, false); else if (c < .52) player(g, 34, ground, kit, -1, 'catch', t, false, 0, cl((c - .42) / .1), c > .46); else run(34 - cl((c - .52) / .42) * 44, -1, 0, true);
      if (c < .46) { var bt = cl((c - .2) / .26), bx = hx - 12 - bt * 14, by = ground - 14 + Math.sin(bt * Math.PI * 3) * 3 * (1 - bt) + bt * 8; if (c > .18) cardBall(g, bx, by, t * 14, .9); }
      return;
    }
    // a kickoff or a punt: the kicker swings, the ball goes up and across, the returner takes it and goes
    if (c < .22) player(g, 10, ground, foeKit, 1, c < .1 ? 'ready' : 'kick', t, false, 0, cl((c - .08) / .12), false); else if (c < .5) player(g, 10, ground, foeKit, 1, 'stand', t, false, 0, 0, false);
    if (c >= .2 && c < .5) { var bf = cl((c - .2) / .26); cardBall(g, 16 + bf * 44, ground - 12 - Math.sin(bf * Math.PI) * (kind === 'punt' ? 34 : 26), t * 14, 1 - bf * .1); }
    if (c < .44) player(g, 62, ground, kit, -1, c > .3 ? 'ready' : 'stand', t, false, 0, 0, false);
    else if (c < .52) player(g, 62, ground, kit, -1, 'catch', t, false, 0, cl((c - .44) / .08), c > .48);
    else run(62 - cl((c - .52) / .42) * 74, -1, 0, true);   // up the field, out of the picture on the far side
  }
  function endCard(g, S, t) {
    var E = S.hud && S.hud.endc, t0 = cardT(S); if (!E || !S.endCard || t < t0) return false; if (S.pres != null && S.hud.poEnd && t > S.pres - 0.1) return false;   // (the playoff ending has the stage)
    if (S.vf && S.hud.fbEnd && t > S.vf.cut) return false;   // (and the final whistle: the last play's card gives way to FINAL and the celebration)
    var HHc = S.hud && S.hud.sc ? 22 : 12, k = clamp((t - t0) / 0.22 + (S.postT || 0) * 5, 0, 1), ph = 86, pw = W - 24, py = Math.round(HHc + (H - 11 - HHc - ph) / 2) + 6, px = Math.round(12 - W * (1 - k) * (1 - k)), at = t + (S.postT || 0);
    g.fillStyle = '#000000aa'; g.fillRect(px + 3, py + 3, pw, ph);
    g.fillStyle = '#0c1a3ef2'; g.fillRect(px, py, pw, ph); g.fillStyle = '#ffffff'; g.fillRect(px, py, pw, 2); g.fillRect(px, py + ph - 2, pw, 2); g.fillRect(px, py, 2, ph); g.fillRect(px + pw - 2, py, 2, ph);
    g.fillStyle = E.col || '#ffd23f'; g.fillRect(px + 4, py + 4, pw - 8, 1); g.fillRect(px + 4, py + ph - 5, pw - 8, 1);   // the side's colour inside the white frame
    var fx = px + 8, fy = py + 8, fs = 70; g.fillStyle = '#1b2a52'; g.fillRect(fx, fy, fs, fs); var pim = photoOf(E.photo);
    if (pim) { g.imageSmoothingEnabled = false; g.drawImage(pim, fx, fy, fs, fs); }
    g.fillStyle = '#ffffff'; g.fillRect(fx - 1, fy - 1, fs + 2, 1); g.fillRect(fx - 1, fy + fs, fs + 2, 1); g.fillRect(fx - 1, fy, 1, fs); g.fillRect(fx + fs, fy, 1, fs);
    var me = S.actors.filter(function (a) { return a.role === 'main' && a.kit && !(E.def && (a.o || a.pos === 'qb')); })[0];
    if (!me && E.def) {   // a defensive play is celebrated by a defender (the man who made it), never the quarterback in the other colours
      var wantP = /sack/i.test(E.lab || '') ? /^(dl|lb)$/ : /intercept|pick/i.test(E.lab || '') ? /^(db|cb|sf|lb)$/ : /^(dl|lb|db|sf|cb)$/;
      me = S.actors.filter(function (a) { return !a.o && a.kit && (a === S.key || a.role === 'tk'); })[0] || S.actors.filter(function (a) { return !a.o && a.kit && wantP.test(a.pos || ''); })[0] || S.actors.filter(function (a) { return !a.o && a.kit; })[0];
    }
    if (!me && !E.def) me = S.actors.filter(function (a) { return a.role === 'main' && a.kit; })[0];
    var rk = me && E.td ? retKind(E.lab) : null, SPW = me ? (rk ? 168 : 84) : 0;
    if (me && rk) {   // a return touchdown: no play to show, so a little loop of it on the card: the kick (or the fumble), then the man who takes it running it back
      if (!RETSPR) { RETSPR = document.createElement('canvas'); RETSPR.width = 84; RETSPR.height = 50; }
      var rg = RETSPR.getContext('2d'); rg.clearRect(0, 0, 84, 50); rg.imageSmoothingEnabled = false;
      var foe = S.actors.filter(function (a) { return a.kit && a.o !== me.o; })[0] || me;
      drawRetLoop(rg, rk, me.kit, foe.kit, at);
      g.imageSmoothingEnabled = false; g.drawImage(RETSPR, px + pw - 8 - 168, py + ph - 4 - 100, 168, 100);
    } else if (me) {   // his own sprite, twice size, in the space at the card's right, standing on its bottom edge and popping out over the top
      if (!CARDSPR) { CARDSPR = document.createElement('canvas'); CARDSPR.width = 44; CARDSPR.height = 50; }
      var sg = CARDSPR.getContext('2d'); sg.clearRect(0, 0, 44, 50); sg.imageSmoothingEnabled = false;
      var pos = String(E.pos || me.pos || '').toLowerCase(); pos = me.noFant ? 'def' : /^(qb|rb|wr|te|k)$/.test(pos) ? pos : E.def ? 'def' : pos === 'fb' ? 'rb' : pos;
      var cp = cardPose(E, at, pos, me.kit);
      GAIT = cp.run ? { d: at * 7.5, v: 7.5, acc: 0, far: false, two: false } : null;
      player(sg, 22, 46, me.kit, -1, cp.p, at, false, 0, cp.ph, !!cp.ball);
      GAIT = null;
      g.imageSmoothingEnabled = false; g.drawImage(CARDSPR, px + pw - 8 - 88, py + ph - 4 - 100, 88, 100);
    }
    var tx = fx + fs + 10, tw = px + pw - 10 - SPW - tx, fit = function (str, k0) { str = String(str || '').toUpperCase(); return str.length * 6 * k0 <= tw ? k0 : 1; }, ly = py + 8;
    if (E.who) { text(g, E.who, tx, ly, 1, E.col || '#9fd0ff', false, true); } ly += 9;
    var nk = fit(E.name, 2); text(g, E.name, tx, ly, nk, '#ffffff', false, false); ly += nk * 5 + 5;
    var lab = String(E.lab || '').toUpperCase(), lk = fit(lab + (E.td ? '  TD' : ''), 2), lab2 = '';
    if (rk && (lab.length + 4) * 6 > tw) {   // a long line next to the return loop wraps onto a second line (small) rather than running under it
      var cut = lab.lastIndexOf(' ', Math.floor(tw / 6) - 1); if (cut < 8) cut = Math.floor(tw / 6); lab2 = lab.slice(cut).trim(); lab = lab.slice(0, cut).trim(); lk = 1; text(g, lab, tx, ly, 1, '#e8eefc', false, false); ly += 9; lab = lab2;
    }
    text(g, lab, tx, ly, lk, '#e8eefc', false, false);
    if (E.td) { var bx = tx + (lab.length + 1) * 6 * lk, bw = 2 * 6 * lk + 4; if (Math.floor(at * 4) % 2 || k < 1) { g.fillStyle = '#ffd23f'; g.fillRect(bx - 2, ly - 2, bw, lk * 5 + 4); text(g, 'TD', bx, ly, lk, '#0c1a3e', false, true); } else text(g, 'TD', bx, ly, lk, '#ffd23f', false, false); }
    ly += lk * 5 + 5;
    if (E.link) { var kl = fit(E.link, 2); text(g, E.link, tx, ly, kl, '#ffb15c', false, false); ly += kl * 5 + 5; }
    var pts = String(E.pts || ''), pk = 2, pbw = pts.length * 6 * pk + 8, pby = Math.min(ly + 1, py + ph - 8 - pk * 5 - 2), ag = at - t0;
    if (E.fa != null) {   // the fantasy points, in three beats: his total coming in, the points this play earned popping in, then the new total
      var popT = 0.75, upT = 1.35;
      if (ag >= popT) { var sk = ag < popT + 0.22 ? (Math.floor(ag * 40) % 2 ? 1 : -1) : 0; g.fillStyle = E.neg ? '#ef4444' : '#ffd23f'; g.fillRect(tx - 2, pby - 2 + sk, pbw, pk * 5 + 4); text(g, pts, tx + 2, pby + sk, pk, '#0c1a3e', false, true); }
      else { g.fillStyle = '#ffffff18'; g.fillRect(tx - 2, pby - 2, pbw, pk * 5 + 4); text(g, pts, tx + 2, pby, pk, '#ffffff40', false, false); }   // the points, dim, waiting to pop (never an empty box)
      var up = ag >= upT, fv = up ? E.fa : E.fb, fs0 = 'TOTAL ' + fv, fk = 2, fx0 = tx + pbw + 8; if (fx0 + fs0.length * 12 > tx + tw) fk = 1;
      var hot = up && ag < upT + 0.5 && Math.floor(ag * 8) % 2 === 0; text(g, fs0, fx0, pby + (fk === 2 ? 0 : 3), fk, hot ? (E.neg ? '#ff8a8a' : '#ffd23f') : '#ffffff', false, false);
    } else {
      g.fillStyle = E.neg ? '#ef4444' : '#ffd23f'; g.fillRect(tx - 2, pby - 2, pbw, pk * 5 + 4); text(g, pts, tx + 2, pby, pk, '#0c1a3e', false, true);
      if (E.cum) { var cx0 = tx + pbw + 8, ck = cx0 + String(E.cum).length * 12 <= tx + tw ? 2 : 1; text(g, E.cum, cx0, pby + (ck === 2 ? 0 : 3), ck, '#ffffff', false, false); }
    }
    if (E.stat) { var st0 = E.who ? String(E.who).length * 6 + 10 : 0; text(g, E.stat, tx + st0, py + 8, 1, '#ffb15c', false, true); }   // his running game line, small, up beside the team and clock
    return true;
  }
  function drawBallAt(g, S, t, b, X, Y) {   // the ball: a shadow on the grass that shrinks and fades as it climbs, a short trail in flight, the ball above it by its height
    var flat = b.held && S.down && t >= S.down.t && !(S.down.up && t >= S.down.up) && holdAt(S.ball, t) === S.down.a, bx = X(b.x), by = Y(b.y) - Math.round(b.h * SY);
    var hand = function (a) { return a && a._hand && a._hand.t === t ? a._hand : null; };
    if (b.held && !b.snap) { var hh = hand(holdAt(S.ball, t)); if (hh) { bx = Math.round(hh.x); by = Math.round(hh.y); } }   // in his hands, exactly: it moves with the arm that carries it
    else if (b.air) {   // out of one pair of hands and into the next: the flight is eased off the thrower's hand and onto the catcher's, so the ball never jumps
      var fl = flyAt(S.ball, t); if (fl) { var k0 = (t - fl[0]) / Math.max(.01, fl[1] - fl[0]), from = !fl[3] ? hand(holdAt(S.ball, fl[0] - 1e-3)) : null, to = !fl[4] ? hand(holdAt(S.ball, fl[1] + 1e-3)) : null;
        if (from && k0 < .3) { var w0 = 1 - k0 / .3; w0 = w0 * w0; bx = Math.round(bx + (from.x - bx) * w0); by = Math.round(by + (from.y - by) * w0); }
        if (to && k0 > .7) { var w1 = (k0 - .7) / .3; w1 = w1 * w1; bx = Math.round(bx + (to.x - bx) * w1); by = Math.round(by + (to.y - by) * w1); } }
    }
    var shw = b.held || flat ? 4 : Math.max(2, 5 - Math.round(b.h / 2.5)); g.fillStyle = b.h > 6 ? '#00000033' : '#00000055'; g.fillRect(bx - (shw >> 1), Y(b.y), shw, 1);
    if (b.air) for (var tr = 3; tr >= 1; tr--) { var bp = ballAt(S, t - tr * 0.035); if (!bp.air) continue; g.fillStyle = 'rgba(255,244,214,' + (0.16 * (4 - tr)).toFixed(2) + ')'; g.fillRect(Math.round(X(bp.x)) - 1, Math.round(Y(bp.y) - bp.h * SY), 2, 2); }
    var bf = S.ball.fly.filter(function (f) { return f[9] && t >= f[0] && t < f[1]; })[0];
    if (bf && b.air) {   // a bullet (a quick, hard throw to a receiver in the open) gets the readability a projectile gets in a fighting game: a launch pop, a hot tracer that stretches behind it, and a dark halo so it never loses the grass
      var bk = (t - bf[0]) / (bf[1] - bf[0]), ga = g.globalAlpha;
      for (var tq = 13; tq >= 1; tq--) { var bp2 = ballAt(S, t - tq * 0.02); if (!bp2.air) continue; var th2 = tq <= 3 ? 3 : tq <= 8 ? 2 : 1; g.fillStyle = 'rgba(' + (tq > 7 ? '90,190,255' : '232,252,255') + ',' + (0.95 - tq * 0.06).toFixed(2) + ')'; g.fillRect(Math.round(X(bp2.x)) - 1, Math.round(Y(bp2.y) - bp2.h * SY) - Math.floor(th2 / 2), 3, th2); }
      g.fillStyle = 'rgba(6,10,28,.62)'; g.fillRect(bx - 6, by - 3, 13, 7); g.fillRect(bx - 5, by - 4, 11, 9);
      var lk = (t - bf[0]) / 0.16; if (lk >= 0 && lk < 1) { for (var rq = 0; rq < 16; rq++) { var ra2 = rq / 16 * Math.PI * 2, rr3 = 2 + lk * 11; g.fillStyle = 'rgba(255,255,255,' + (1 - lk).toFixed(2) + ')'; g.fillRect(Math.round(bx + Math.cos(ra2) * rr3), Math.round(by + Math.sin(ra2) * rr3 * .7), 2, 2); } }
      g.globalAlpha = ga;
    }
    S._bpx = [bx, by]; drawBall(g, S, t, b, X, Y, bx, by, flat);
  }
  // impact screens, each one fitted to the football: a pick is a turnover, so the screen flashes the defense's colour and a shockwave rings out
  // from the catch; a fumble pops like a balloon with bits flying; a truck is a big comic-book collision star with a white flash; a stiff arm is
  // a few strike lines at the hand; a juke leaves a skid and speed streaks; a spin leaves swoosh arcs. All short (a quarter to half a second).
  // a big moment leaves a mark in three places: the subject (the pose, the burst), the light (a flash of it on the turf) and the ground (torn-up turf that stays for the rest of the play).
  // This is the ground and the light: every impact, hit and planted cut is turned into a scuff of dirt and torn blades under the players, bigger for a bigger moment, and the turf
  // it lands on lights up for a moment. Drawn under the players, so they stand in what they did.
  var MARKK = { boom: 1, sack: 1, qbhit: .9, land: .75, fum: .8, int: .8, tkl: .7, truck: .8, dive: .7, stiff: .5, shove: .5, press: .4, cut: .45, cutk: .5, juke: .3, spin: .35, toe: .3, td: .95, kick: .55 };
  function markGround(g, S, t, X, Y) {
    var mk = [];
    (S.imp || []).forEach(function (e) { var z = MARKK[e.k]; if (z) mk.push({ t: e.t, x: e.x, y: e.y, z: z, k: e.k }); });
    (S.hits || []).forEach(function (e) { mk.push({ t: e.t, x: e.x, y: e.y, z: .6, k: 'hit' }); });
    (S.fx || []).forEach(function (e) { if (e.x != null) mk.push({ t: e.t, x: e.x, y: e.y, z: e.s ? .45 : .7, k: e.s ? 'plant' : 'dust' }); });
    mk.forEach(function (e) {
      var dt = t - e.t; if (dt < 0) return;
      var cx = Math.round(X(e.x)), cy = Math.round(Y(e.y)) + 1, seed = Math.floor(e.x * 7 + e.y * 13 + e.t * 11) & 255, rn = function () { seed = (seed * 73 + 41) & 255; return seed / 255; };
      if (dt < (e.k === 'td' ? 0.55 : 0.32) && e.z >= .6) {   // the light: the grass under it flares for a moment, a warm white that fades (gold for a score)
        var lk = dt / (e.k === 'td' ? 0.55 : 0.32), rw = Math.round(5 + e.z * 9), rh = Math.round(2 + e.z * 3);
        g.fillStyle = e.k === 'td' ? '#ffe27a' : '#fff6c4'; g.globalAlpha = (e.k === 'boom' ? .42 : e.k === 'td' ? .38 : .26) * (1 - lk) * e.z;
        for (var yy = -rh; yy <= rh; yy++) { var ww = Math.round(rw * Math.sqrt(1 - yy * yy / (rh * rh + .01))); g.fillRect(cx - ww, cy + yy, ww * 2, 1); }
        g.globalAlpha = 1;
      }
      if (e.k === 'boom' && dt < 0.1) { g.fillStyle = '#ffffff'; g.globalAlpha = .1 * (1 - dt / 0.1); g.fillRect(0, 0, W, H); g.globalAlpha = 1; }   // the world flinches
      var ap = clamp(dt / 0.1, 0, 1), w = Math.round(3 + e.z * 6), h = Math.round(1 + e.z * 2.4);
      g.globalAlpha = (e.k === 'plant' || e.k === 'dust' ? .5 : .62) * ap;
      g.fillStyle = '#34401d'; for (var ry = -h; ry <= h; ry++) { var wd = Math.round(w * Math.sqrt(1 - ry * ry / (h * h + .01))); g.fillRect(cx - wd, cy + ry, wd * 2, 1); }   // the bare patch
      g.globalAlpha = .75 * ap; var nf = Math.round(3 + e.z * 6);
      for (var q = 0; q < nf; q++) { var ax = (rn() - .5) * (w * 2.4), ay = (rn() - .5) * (h * 2.6); g.fillStyle = q % 3 === 0 ? '#7a6638' : q % 3 === 1 ? '#a8d46c' : '#5d4a26'; g.fillRect(cx + Math.round(ax), cy + Math.round(ay), q % 4 === 0 ? 2 : 1, 1); }   // flecks of dirt and torn blades thrown round it
      g.globalAlpha = 1;
    });
  }
  function impactFX(g, S, t, X, Y) {
    var px = function (x, y, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    var star = function (cx, cy, n, r0, r1, rot, fill, edge) {   // a jagged comic-book burst
      g.beginPath(); for (var i = 0; i < n * 2; i++) { var a = rot + i * Math.PI / n, r = i % 2 ? r0 : r1 * (0.85 + 0.15 * ((i * 7) % 3) / 2); g.lineTo(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.8)); } g.closePath();
      g.fillStyle = edge; g.fill(); g.save(); g.translate(cx, cy); g.scale(0.72, 0.72); g.translate(-cx, -cy); g.fillStyle = fill; g.fill(); g.restore();
    };
    (S.imp || []).forEach(function (e) {
      var dt = t - e.t, cx = X(e.x), cy = Y(e.y) - 10, a0 = e.acts[0], col = a0 && a0.kit ? (lum(a0.kit.helmet) > .82 ? a0.kit.stripe : a0.kit.helmet) : '#ffd23f';
      if (e.k === 'int') {
        if (dt >= 0 && dt < 0.12) { g.fillStyle = col; g.globalAlpha = .15 * (1 - dt / 0.12); g.fillRect(0, 0, W, H); g.globalAlpha = 1; }   // the screen flashes the defense's colour
        var k = dt / 0.5; if (k < 0 || k > 1) return;
        var r = 5 + k * 30, n = Math.round(r * 3); for (var i = 0; i < n; i++) { var an = i / n * Math.PI * 2; if ((i + Math.floor(k * 9)) % 3 === 2) continue; px(cx + Math.cos(an) * r, cy + 6 + Math.sin(an) * r * 0.45, k < .5 ? '#ffffff' : col); }   // a shockwave ring on the grass
        if (k < .4) for (var j = 0; j < 8; j++) { var aj = j * Math.PI / 4 + .2, rr0 = 26 - k * 40, rr1 = rr0 + 7; for (var q = rr0; q < rr1; q++) if (q > 4) px(cx + Math.cos(aj) * q, cy + Math.sin(aj) * q * 0.7, '#ffffff'); }   // speed lines rushing in to the ball
      } else if (e.k === 'fum') {
        var kf = dt / 0.32; if (kf < 0 || kf > 1) return;
        if (kf < .55) star(cx, cy, 7, 3 + kf * 6, 7 + kf * 12, kf * .6, '#ffffff', '#ffd23f');   // POP
        for (var m = 0; m < 6; m++) { var am = m * 1.05 + .5, dm = 4 + kf * 16; px(cx + Math.cos(am) * dm, cy + Math.sin(am) * dm * .7 - kf * 3, m % 2 ? '#ffd23f' : '#ffffff'); px(cx + Math.cos(am) * dm + 1, cy + Math.sin(am) * dm * .7 - kf * 3, m % 2 ? '#ffd23f' : '#ffffff'); }
      } else if (e.k === 'shove') {   // a short, hard burst where his hands land: a small star, the pads' shock lines and a puff of turf, no screen flash
        var kv = dt / 0.3; if (kv < 0 || kv > 1) return;
        star(cx, cy, 7, 3 + kv * 4, 7 + kv * 10, .5, kv < .3 ? '#ffffff' : '#ffe680', '#e8402a');
        for (var l2 = 0; l2 < 6; l2++) { var al2 = l2 * 1.05 + .3, r1 = 9 + kv * 8; px(cx + Math.cos(al2) * r1, cy + Math.sin(al2) * r1 * .7, '#ffffff'); px(cx + Math.cos(al2) * (r1 + 2), cy + Math.sin(al2) * (r1 + 2) * .7, '#ffd23f'); }
      } else if (e.k === 'tkl') {   // an ordinary tackle: a small collision star and a puff of turf, no flash
        var kl = dt / 0.28; if (kl < 0 || kl > 1) return;
        if (kl < .5) star(cx, cy, 7, 3 + kl * 5, 7 + kl * 9, .4, kl < .25 ? '#ffffff' : '#ffe680', '#e8402a');
        for (var b3 = 0; b3 < 7; b3++) { var ab3 = b3 * .9, db3 = 5 + kl * 13; px(cx + Math.cos(ab3) * db3, cy + 8 + Math.sin(ab3) * db3 * .35, '#e9e2c6'); }
      } else if (e.k === 'land') {   // the bodies hit the turf: a low spray of grass and dirt both ways along the ground
        var kd = dt / 0.4; if (kd < 0 || kd > 1) return;
        for (var b4 = 0; b4 < 12; b4++) { var sd4 = b4 % 2 ? 1 : -1, dd4 = 3 + kd * (8 + (b4 % 4) * 3), hh4 = Math.sin(Math.PI * kd) * (2 + b4 % 3); px(cx + sd4 * dd4, cy + 10 - hh4, b4 % 3 ? '#e9e2c6' : '#6a8f3a'); }
      } else if (e.k === 'truck' || e.k === 'sack' || e.k === 'qbhit' || e.k === 'boom') {
        if (dt >= 0 && dt < 0.07) { g.fillStyle = '#ffffff'; g.globalAlpha = .11; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
        var kt = dt / 0.34; if (kt < 0 || kt > 1) return;
        if (kt < .6) star(cx, cy, 9, 5 + kt * 7, 11 + kt * 14, .3, kt < .25 ? '#ffffff' : '#ffe680', '#e8402a');   // the collision star
        for (var b2 = 0; b2 < 10; b2++) { var ab = b2 * .63, db = 6 + kt * 20; px(cx + Math.cos(ab) * db, cy + 8 + Math.sin(ab) * db * .35, '#e9e2c6'); }   // turf kicked up in a ring
      } else if (e.k === 'stiff') {
        var ks = dt / 0.22; if (ks < 0 || ks > 1) return; var sd = (X(e.x + 1) - X(e.x)) > 0 ? 1 : -1;
        for (var l = 0; l < 5; l++) { var al = (l - 2) * .38, l0 = 3 + ks * 4, l1 = l0 + 4 - ks * 2; for (var u = l0; u < l1; u++) px(cx + sd * Math.cos(al) * u, cy - 1 + Math.sin(al) * u, ks < .5 ? '#ffffff' : '#ffd23f'); }   // strike lines off the palm
      } else if (e.k === 'get' || e.k === 'aura' || e.k === 'fake') {   // the ball reaches a man (a glow and a ring that follow him), or a back who only fakes it (a dashed grey ring and a question mark)
        var fake = e.k === 'fake', dur = fake ? 0.95 : 1.25; if (dt < 0 || dt > dur || !a0) return;
        if (S.poses.some(function (q) { return q.a === a0 && t >= q.t0 && t < q.t1 && /^(dive|pile)$/.test(q.p); })) return;   // laid out on the turf: the upright glow would float off his body
        var pp = where(S, a0, t), fx = Math.round(X(pp.x)), fy2 = Math.round(Y(pp.y)), kg = dt / dur, fade = kg < .6 ? 1 : 1 - (kg - .6) / .4, gc = fake ? '#9fb4d8' : '#ffd23f';
        g.globalAlpha = (fake ? .22 : .38) * fade; g.fillStyle = gc;   // the glow round his body, built row by row so it stays pixel-hard
        for (var gy = -24; gy <= 1; gy++) { var hw = Math.round(8 * Math.sqrt(Math.max(0, 1 - Math.pow((gy + 11.5) / 13.5, 2)))); g.fillRect(fx - hw, fy2 + gy, hw * 2 + 1, 1); }
        g.globalAlpha = fade;
        var rr = fake ? 12 + Math.sin(kg * 12) * 1 : 11 + Math.min(1, dt / 0.25) * 5 + Math.sin(kg * 9) * .8, nr = 56;
        for (var ri = 0; ri < nr; ri++) { if (fake && ri % 4 > 1) continue; var ar2 = ri / nr * Math.PI * 2; px(fx + Math.cos(ar2) * rr, fy2 - 1 + Math.sin(ar2) * rr * 0.4, ri % 2 && !fake ? '#ffffff' : gc); px(fx + Math.cos(ar2) * (rr - 1), fy2 - 1 + Math.sin(ar2) * (rr - 1) * 0.4, gc); }
        if (!fake && dt < 0.3) star(fx, fy2 - 13, 7, 3 + dt * 10, 7 + dt * 24, dt * 1.2, '#ffffff', '#ffd23f');   // a pop where the ball lands in his hands
        if (!fake && dt >= 0.2 && dt < 0.9) { var ay2 = fy2 - 33 - Math.round(Math.abs(Math.sin(dt * 9)) * 2); g.fillStyle = '#ffd23f'; g.fillRect(fx - 3, ay2, 7, 1); g.fillRect(fx - 2, ay2 + 1, 5, 1); g.fillRect(fx - 1, ay2 + 2, 3, 1); g.fillRect(fx, ay2 + 3, 1, 1); }   // and the arrow comes in over him
        if (fake && dt < 0.8) { var by2 = fy2 - 36 - Math.round(Math.sin(dt * 10)); g.fillStyle = '#10131c'; g.fillRect(fx - 6, by2 - 1, 13, 12); g.fillStyle = '#ffffff'; g.fillRect(fx - 5, by2, 11, 10); g.fillRect(fx - 1, by2 + 10, 3, 2); [' ### ', '#   #', '    #', '   # ', '  #  ', '     ', '  #  '].forEach(function (rw, ry) { for (var rx = 0; rx < 5; rx++) if (rw.charAt(rx) === '#') { g.fillStyle = '#10131c'; g.fillRect(fx - 3 + rx * 1, by2 + 1 + ry, 1, 1); } }); text(g, 'FAKE', fx - 12, by2 - 10, 1, '#9fd0ff', false, true); }
        g.globalAlpha = 1;
      } else if (e.k === 'cut' || e.k === 'cutk') {   // a hard cut: turf sprays off the plant foot and burst lines streak off him the way he goes
        var kc = dt / 0.42; if (kc < 0 || kc > 1 || !a0) return;
        var c0 = where(S, a0, e.t), c1 = where(S, a0, e.t + 0.15), vx = X(c1.x) - X(c0.x), vy = Y(c1.y) - Y(c0.y), vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
        var fx0 = X(c0.x), fy0 = Y(c0.y), ab0 = Math.atan2(-vy, -vx);
        for (var sp = 0; sp < 8; sp++) { var as = ab0 + (sp - 3.5) * .3, ds2 = 2 + kc * (6 + (sp % 3) * 2.5); px(fx0 + Math.cos(as) * ds2, fy0 + Math.sin(as) * ds2 * .5 - Math.sin(kc * Math.PI) * 3, sp % 2 ? '#e9e2c6' : '#6fae4a'); }   // the turf he tore up
        if (kc < .6) { var cn = where(S, a0, t), cx2 = X(cn.x), cy2 = Y(cn.y) - 10; for (var bl = 0; bl < 3; bl++) { var off = (bl - 1) * 4, ln2 = bl === 1 ? 8 : 5; for (var u2 = 0; u2 < ln2; u2++) px(cx2 - vx * (7 + u2 + kc * 6) - vy * off, cy2 - vy * (7 + u2) * .6 + vx * off * .5, e.k === 'cutk' ? '#ffffff' : '#ffffffaa'); } }   // burst lines trailing him
        if (e.k === 'cutk' && kc < .32) star(fx0, fy0 - 2, 5, 1.5 + kc * 4, 3 + kc * 10, .4, '#ffffff', '#ffd23f');
      } else if (e.k === 'toe') {   // toes in: chalk kicked up off the line and sparks off both cleats
        var kt2 = dt / 0.6; if (kt2 < 0 || kt2 > 1 || !a0) return; var pt2 = where(S, a0, e.t), tx2 = X(pt2.x), ty3 = Y(pt2.y);
        for (var sp2 = 0; sp2 < 12; sp2++) { var a5 = -Math.PI / 2 + (sp2 - 5.5) * .28, r5 = 2 + kt2 * (6 + (sp2 % 3) * 3); px(tx2 + Math.cos(a5) * r5, ty3 + Math.sin(a5) * r5 * .7 + kt2 * kt2 * 7, kt2 < .45 ? '#ffffff' : '#dcdcdc'); }
        if (kt2 < .36) { star(tx2 - 4, ty3 - 1, 4, 1, 3 + kt2 * 9, .2, '#ffffff', '#ffd23f'); star(tx2 + 3, ty3, 4, 1, 3 + kt2 * 9, .9, '#ffffff', '#ffd23f'); }
      } else if (e.k === 'dive') {   // laid out: a spray of turf where he lands, and the skid
        var kd = dt / 0.5; if (kd < 0 || kd > 1 || !a0) return; var pd0 = where(S, a0, e.t - 0.15), pd2 = where(S, a0, Math.max(e.t, t - 0.1)), dx2 = X(pd2.x), dy2 = Y(pd2.y), sd3 = X(pd2.x) >= X(pd0.x) ? 1 : -1;
        for (var k3 = 0; k3 < 12; k3++) { var ak = -Math.PI / 2 + (k3 - 5.5) * .22, rk = 3 + kd * (8 + (k3 % 4) * 3); px(dx2 + sd3 * 7 + Math.cos(ak) * rk * .9, dy2 + Math.sin(ak) * rk * .55 + kd * kd * 7, k3 % 3 ? '#6fae4a' : '#e9e2c6'); }
        g.fillStyle = '#00000026'; g.fillRect(Math.round(dx2 - (sd3 > 0 ? 12 : -2)), Math.round(dy2), 12, 1);
      } else if (e.k === 'press') {   // the passer feels it: an alarm over his helmet and pressure rings closing in on him
        var kp = dt / 0.75; if (kp < 0 || kp > 1 || !a0) return; var pq = where(S, a0, t), qx3 = X(pq.x), qy3 = Y(pq.y), cyq = qy3 - 33 - Math.round(Math.abs(Math.sin(dt * 18)) * 2);
        for (var wv = 0; wv < 2; wv++) { var rw = 17 - ((kp * 2.4 + wv * .5) % 1) * 10; for (var aw = 0; aw < 6.28; aw += .2) px(qx3 + Math.cos(aw) * rw, qy3 - 9 + Math.sin(aw) * rw * .5, '#ff5a46'); }
        star(qx3, cyq, 6, 3, 6.5, kp * 2, '#ffffff', '#e8402a'); g.fillStyle = '#c42a18'; g.fillRect(qx3, cyq - 3, 1, 4); g.fillRect(qx3, cyq + 2, 1, 1);
      } else if (e.k === 'act') {   // the action frame: letterbox bars close in, comic focus lines rush at him from the edges and everything but him goes still for a beat
        var ka = dt / 0.6; if (ka < 0 || ka > 1 || !a0) return; var pa = where(S, a0, t), ax = X(pa.x), ay = Y(pa.y) - 12, fa = ka < .12 ? ka / .12 : ka > .65 ? (1 - ka) / .35 : 1, bh = Math.round(16 * fa);
        g.globalAlpha = .7; g.fillStyle = '#05060a'; g.fillRect(0, 0, W, bh); g.fillRect(0, H - 11 - bh, W, bh); g.globalAlpha = .75 * fa;
        for (var li2 = 0; li2 < 44; li2++) { var an2 = li2 / 44 * 6.2832 + ((li2 * 37) % 11) * .03, rIn = 44 + ((li2 * 53) % 17) * 2 + ((Math.floor(t * 24) + li2) % 3) * 4, c2 = Math.cos(an2), s2 = Math.sin(an2);
          for (var r3 = rIn; r3 < 320; r3 += 1.2) { var lx = ax + c2 * r3, ly = ay + s2 * r3 * .62; if (lx < 0 || lx >= W || ly < bh || ly >= H - 11 - bh) { if (lx < -2 || lx > W + 2) break; continue; } if (li2 % 3 === 1 && r3 < rIn + 24) continue; px(lx, ly, '#ffffff'); } }
        g.globalAlpha = 1;
      } else if (e.k === 'juke' || e.k === 'spin') {
        var kj = dt / 0.45; if (kj < 0 || kj > 1) return; var fy = Y(e.y);
        if (e.k === 'juke') {
          for (var d2 = 0; d2 < 7; d2++) px(cx - 4 + d2 + Math.round(kj * 2), fy + (d2 % 3 === 0 ? 0 : 1), kj < .5 ? '#e9e2c6' : '#c9bf9c');   // the skid where he planted
          if (kj < .7) for (var sl = 0; sl < 3; sl++) { var sdj = (X(e.x + 1) - X(e.x)) > 0 ? 1 : -1, sy = fy - 6 - sl * 5, sx = cx - sdj * (10 + kj * 10 - sl * 2); g.fillStyle = '#ffffffaa'; g.fillRect(Math.round(sx - (6 - sl) / 2), Math.round(sy), 6 - sl, 1); }   // speed streaks
        } else for (var sw = 0; sw < 2; sw++) { var base = kj * 7 + sw * Math.PI; for (var a3 = 0; a3 < 1.6; a3 += .12) px(cx + Math.cos(base + a3) * 8, fy - 9 + Math.sin(base + a3) * 4, kj < .5 ? '#ffffff' : '#c8d8ff'); }   // swoosh arcs round him
      }
    });
  }
  // ---- THE BOOTH: live commentary, written from what the replay knows about the play. Two voices: SAL calls it (play-by-play), DOC colours it.
  // Each line is timed to the moment it describes (the snap, the pressure, the cut, the catch, the move, the score), never repeats the last thing
  // either of them said, and carries on from the plays before it (the same man again, an answer from the other side, a matchup swinging late).
  var TEAMN = { ARI: 'Cardinals', ATL: 'Falcons', BAL: 'Ravens', BUF: 'Bills', CAR: 'Panthers', CHI: 'Bears', CIN: 'Bengals', CLE: 'Browns', DAL: 'Cowboys', DEN: 'Broncos', DET: 'Lions', GB: 'Packers', HOU: 'Texans', IND: 'Colts', JAX: 'Jaguars', KC: 'Chiefs', LV: 'Raiders', LAC: 'Chargers', LAR: 'Rams', LA: 'Rams', MIA: 'Dolphins', MIN: 'Vikings', NE: 'Patriots', NO: 'Saints', NYG: 'Giants', NYJ: 'Jets', PHI: 'Eagles', PIT: 'Steelers', SF: '49ers', SEA: 'Seahawks', TB: 'Buccaneers', TEN: 'Titans', WAS: 'Commanders', OAK: 'Raiders', SD: 'Chargers', STL: 'Rams' };
  var BOOTH = { n: 0, last: null, used: {}, said: {}, lead: null, voices: null };   // what the booth remembers between plays on this page
  function surname(n) { n = String(n || '').replace(/^[A-Z][a-z]?\.\s?/, '').trim(); var p = n.split(/\s+/); if (/^(jr|sr|ii|iii|iv|v)\.?$/i.test(p[p.length - 1] || '') && p.length > 1) p.pop(); var l = p[p.length - 1] || ''; if (p.length > 2 && /^(st\.?|van|von|de|del|da|di|le|la|mc)$/i.test(p[p.length - 2])) l = p[p.length - 2] + ' ' + l; return l; }
  function ordn(d) { return ['', 'First', 'Second', 'Third', 'Fourth'][d] || ''; }
  function cap1(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  // ---- the booth's voices: every line rendered ahead of time by tools/build_vo.py (Kokoro, a play-by-play voice and a colour voice) and served
  // from /data/vo/<key>.mp3; data/vo/index.json lists each clip's length so the lines are laid out to their real durations: nobody is cut off
  // and nobody talks over anyone. A line with no clip is read by the device's own best two voices. Music ducks under the voices (onVo).
  var VO = { idx: null, ver: 0, base: '/data/vo/', voice: { p: 'am_michael', c: 'am_fenrir' }, cache: {}, keys: [], cur: null, duck: [], on: false, gen: 0 };
  function voKey(who, s) {   // FNV-1a over the UTF-16 code units, twice with two seeds: 16 hex characters (tools/build_vo.py does the same)
    var src = VO.voice[who] + '|' + s, h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
    for (var i = 0; i < src.length; i++) { var c = src.charCodeAt(i); h1 ^= c; h1 = Math.imul(h1, 16777619) >>> 0; h2 ^= c; h2 = Math.imul(h2, 16777619) >>> 0; h2 = (h2 ^ (h2 >>> 13)) >>> 0; }
    return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8);
  }
  function voLoad() { if (VO.idx || VO.loading || !window.fetch) return; VO.loading = 1; fetch(VO.base + 'index.json').then(function (r) { return r.ok ? r.json() : {}; }).then(function (d) { VO.idx = d && d.clips || {}; if (d && d.voice) VO.voice = d.voice; VO.gen++; }).catch(function () { VO.idx = {}; }); }
  function voRate() { return clamp(RP.speed, 1, 1.15); }   // the voices speed up a touch with the replay, never into chipmunks
  function voDur(l) { var k = voKey(l.who, l.s), d = VO.idx && VO.idx[k]; return d ? d * RP.speed / voRate() : 0; }   // in replay seconds
  function voDuck(on) { if (VO.on === on) return; VO.on = on; VO.duck.forEach(function (f) { try { f(on); } catch (e) { /* page gone */ } }); }
  function voStop() { var a = VO.cur; VO.cur = null; if (a) { try { a.pause(); } catch (e) { /* gone */ } } try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* none */ } voDuck(false); }
  function voClip(k) { var a = VO.cache[k]; if (!a) { a = new Audio(VO.base + k + '.mp3'); a.preload = 'auto'; VO.cache[k] = a; VO.keys.push(k); if (VO.keys.length > 80) { var o = VO.keys.shift(); if (VO.cache[o] !== VO.cur) delete VO.cache[o]; } } return a; }
  function voPrefetch(lines) { if (!RP.voice || !VO.idx) return; lines.forEach(function (l) { var k = voKey(l.who, l.s); if (VO.idx[k]) voClip(k); }); }
  function voSay(l) {
    var k = voKey(l.who, l.s);
    if (VO.idx && VO.idx[k]) {
      var a = voClip(k), prev = VO.cur;
      if (prev && prev !== a && !prev.paused && !prev.ended) { if (l.pri >= 3) prev.pause(); }   // a big moment cuts in; otherwise the layout already gave the last line its time
      try { a.currentTime = 0; a.playbackRate = voRate(); a.preservesPitch = true; a.volume = 1; } catch (e) { /* not ready */ }
      VO.cur = a; voDuck(true); a.onended = function () { if (VO.cur === a) { VO.cur = null; voDuck(false); } };
      var pr = a.play(); if (pr && pr.catch) pr.catch(function () { if (VO.cur === a) VO.cur = null; boothSpeech(l); });
      return;
    }
    boothSpeech(l);
  }
  function voBusy() { var a = VO.cur; return !!(a && !a.paused && !a.ended) || (function () { try { return !!(window.speechSynthesis && speechSynthesis.speaking); } catch (e) { return false; } })(); }
  function voPause(p) { var a = VO.cur; if (!a) return; try { if (p) a.pause(); else if (a.currentTime > 0 && !a.ended) a.play(); } catch (e) { /* gone */ } }
  function callOf(S) {
    voLoad();
    var hud = S.hud || {}, RL = S.real || {}, P = hud.ppl || {}, mu = hud.mu || null, rn = rng(hash((S.offT || '') + (S.defT || '') + (S.name || '') + (RL.n || '') + 'booth')), out = [];
    var pk = function (cat, arr) { var u = BOOTH.used[cat] = BOOTH.used[cat] || [], c = arr.filter(function (x, i) { return u.indexOf(i) < 0; }); if (!c.length) { u.length = 0; c = arr; } var v = c[Math.floor(rn() * c.length)]; u.push(arr.indexOf(v)); if (u.length > Math.max(1, arr.length - 2)) u.shift(); return v; };
    var say = function (t, who, txt, pri) { if (txt) out.push({ t: t, who: who, s: txt.replace(/\s+/g, ' ').trim(), pri: pri || 1 }); };
    var key = S.key, mainN = surname(P.main && P.main.name), mateN = surname(P.mate && P.mate.name), qbN = surname(P.qb && P.qb.name || RL.qn || (hud.pos === 'QB' ? P.main && P.main.name : ''));
    var dfn = /^(DL|DE|DT|NT|LB|ILB|OLB|MLB|CB|S|SS|FS|DB|DEF|IDL|EDGE)$/.test(hud.pos || ''), rcN = surname(RL.rc && RL.rc[1]);
    var who = mainN || rcN || 'him', tgt = hud.pos === 'QB' || dfn ? (rcN || (dfn ? '' : mateN) || 'his man') : who, carrier = dfn ? (rcN || 'the runner') : who, pkN = surname(RL.ip && RL.ip[1]) || (dfn ? mainN : '');
    var oA = RL.o || S.offT, dA = RL.o ? (RL.o === S.offT ? S.defT : S.offT) : S.defT, OT = TEAMN[oA] || oA || 'the offense', DT = TEAMN[dA] || dA || 'the defense';
    var imps0 = function (S) { return S.imp || []; }, tk = S.tkName ? surname(S.tkName.split(' & ')[0].toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); })) : '';
    var y = RL.y != null ? RL.y : (/(-?\d+)\s*yd/.exec(S.name || hud.cap || '') || [0, 0])[1] * 1, K = S.kind || '', pass = !!(S.pv && !S.pv.sack) || /pass|catch/i.test(hud.cap || '') && !/run/i.test(hud.cap || ''), td = S.tdT != null && S.texts.some(function (x) { return Math.abs(x.t - S.tdT) < 0.06 && /TOUCHDOWN|SIX|TD!|2-POINT|SCORES/.test(x.s); }), fumb = S.fum || (/FUMBLE/.test(S.name || '') ? { t: (imps0(S).filter(function (e) { return e.k === 'fum'; })[0] || {}).t, rec: S.tdT } : null), sack = !!(S.pv && S.pv.sack) || /sack/i.test(hud.cap || ''), pick = !!S.pick, inc = /incomplete/i.test(hud.cap || '');
    var snap = S.snap || 2.5, rel = S.pv ? S.pv.rel : (S.ball.fly.filter(function (f) { return f[0] > snap; })[0] || [snap + 1.2])[0];
    var cat = (S.ball.fly.filter(function (f) { return f[0] >= rel - 0.05; })[0] || [null, null])[1];   // the moment the throw arrives
    var big = RL.dn >= 3 || RL.ydl != null && RL.ydl <= 20 || RL.q >= 4 && RL.sc1 && Math.abs(RL.sc1[0] - RL.sc1[1]) <= 8, imps = S.imp || [];
    var fpos = RL.ydl == null ? '' : RL.ydl === 50 ? 'midfield' : RL.ydl > 50 ? 'their own ' + (100 - RL.ydl) : 'the ' + (S.defT || '') + ' ' + RL.ydl;
    // ---- before the snap: the situation, and who to watch
    var t0 = snap - 2.1;
    if (RL.dn) say(t0, 'p', pk('sit', [ordn(RL.dn) + ' and ' + (RL.ydl != null && RL.tg >= RL.ydl ? 'goal' : RL.tg) + (fpos ? ' from ' + fpos : '') + '.', OT + ' with it, ' + ordn(RL.dn).toLowerCase() + ' and ' + RL.tg + (fpos ? ' at ' + fpos : '') + '.', ordn(RL.dn) + ' down, ' + RL.tg + ' to go' + (RL.q ? ', ' + (RL.q > 4 ? 'overtime' : 'Q' + RL.q + ' ' + String(RL.c || '').replace(/^0/, '')) : '') + '.']), 2);
    else say(t0, 'p', pk('sit0', ['Here come the ' + OT + '.', OT + ' break the huddle.', 'Ball on the hash, ' + OT + ' set.']));
    var lastM = BOOTH.last, again = lastM && lastM.who === who && who !== 'him';
    var watch = again ? pk('again', [who + ' again. He\u2019s got a taste for it tonight.', 'Same guy. ' + who + ' keeps finding the ball.', 'Back to ' + who + '. If it ain\u2019t broke...']) :
      big && RL.dn >= 3 ? pk('money', ['Money down. Keep your eyes on ' + who + '.', 'Big spot. If I\u2019m the defense, I know where ' + who + ' is.', 'This is where you want the ball in ' + who + '\u2019s hands.']) :
      RL.ydl != null && RL.ydl <= 20 ? pk('rz', ['Red zone. ' + who + ' smells it.', 'Inside the twenty \u2014 nowhere to hide for ' + DT + '.']) : null;
    if (mu && BOOTH.n >= 2 && Math.abs((mu.pa || 50) - 50) < 18) watch = pk('fant', ['And this matchup? ' + mu.a + ' ' + (+mu.sa).toFixed(1) + ', ' + mu.b + ' ' + (+mu.sb).toFixed(1) + '. Coin flip.', 'Every point matters now between ' + mu.a + ' and ' + mu.b + '. Watch ' + who + '.', mu.a + ' and ' + mu.b + ' are both staring at ' + who + ' right now.']);
    if (watch) say(snap - 1.15, 'c', watch);
    if (S.blitzN) say(snap - 0.5, 'p', pk('blz', ['They\u2019re showing blitz \u2014 ' + (S.blitzN + 4) + ' coming!', 'Here comes the pressure, ' + DT + ' sending extra!', 'Linebacker walks down. That\u2019s a blitz look.']), 2);
    // ---- the play
    if (pass || pick) {
      var press = imps.filter(function (e) { return e.k === 'press'; })[0], hitE = imps.filter(function (e) { return e.k === 'qbhit'; })[0];
      say(snap + 0.25, 'p', pk('drop', [qbN ? qbN + ' takes the snap' + (S.pa ? ', play fake' : '') + '...' : 'Snap' + (S.pa ? ', play action' : '') + '...', (S.formation && /gun/i.test(S.formation) ? 'Out of the gun, ' : 'Under center, ') + (qbN || 'the quarterback') + ' drops...', qbN ? qbN + ' sets up...' : 'He sets up...']));
      if (hitE) say(hitE.t - 0.35, 'p', pk('hit', ['Here comes the rush \u2014 he gets HAMMERED as he lets it go!', 'Pressure, and he takes a shot!', 'Oh, he paid for that one!']), 3);
      else if (press) say(press.t, 'p', pk('press', S.scram ? ['Pressure! ' + (qbN || 'He') + ' is flushed, scrambling!', 'Pocket collapses \u2014 he\u2019s on the move!', 'Here they come! ' + (qbN || 'He') + ' escapes to his left... still looking!'] : ['Pressure in his face!', 'Edge is getting home \u2014 hurry up!', 'He\u2019s got company!']), 3);
      else if (rel - snap > 1.8) say(snap + 1.0, 'c', pk('clean', ['Clean pocket. You could set up a lawn chair back there.', 'All day. The line is giving him a beautiful house.', 'Nobody within five yards of him. That\u2019s a gift.']));
      var RD = S.pv ? S.pv.reads : [], rs = function (a) { return a && RTSAY[a.rt] || ''; }, r1s = rs(RD[0] && RD[0].a), rLs = rs(RD.length && RD[RD.length - 1].a);
      if (S.pv && S.pv.prog && CONCSAY[S.concept] && !hitE && rel - snap > 1.1 && rn() < .75) say(snap + 0.45, 'c', CONCSAY[S.concept]);
      if (S.pv && RD.length > 1 && !hitE && !press) { var r2 = RD[RD.length - 1]; say(r2.t0, 'p', r1s && rLs && r1s !== rLs ? pk('readr', [cap1(r1s.replace('the ', '')) + '\u2019s taken away... comes down to ' + rLs + ', ' + tgt + '...', 'Nothing on ' + r1s + '... he works to ' + rLs + '...', 'Eyes on ' + r1s + ', it\u2019s covered \u2014 ' + rLs + '! ' + tgt + '!']) : pk('read', ['Looks off the first read... comes back to ' + tgt + '...', 'Working through it... ' + tgt + ' coming open...', 'Progression: one, two... ' + tgt + '!'])); }
      else if (S.pv && RD.length === 1 && rLs && !hitE && !press && rel - snap > 0.9 && S.pv.prog) say(RD[0].t0 + 0.1, 'p', pk('read1', ['First read is ' + rLs + ' \u2014 and it\u2019s there!', 'He likes ' + rLs + ' right away...']));
      else if (S.pv && S.pv.q < .35 && S.pv.reads.length === 1) say(snap + 0.9, 'c', pk('stare', ['He\u2019s staring that one down the whole way.', 'Locked on from the snap.']));
      var cut = imps.filter(function (e) { return e.k === 'cutk'; })[0];
      if (cut && !pick) say(cut.t, 'c', pk('cut', S.rrq > .6 ? ['Look at ' + tgt + ' snap that route off. Filthy.', 'Ankle-breaker at the top of the route by ' + tgt + '!', 'That\u2019s a route-running clinic from ' + tgt + '.'] : ['Nice break by ' + tgt + '.', tgt + ' plants and cuts.']));
      var air = RL.ay != null ? RL.ay : y;
      if (!pick) say(rel, 'p', pk('throw', air >= 20 ? ['Lets it fly deep for ' + tgt + '!', 'Launches it downfield!', 'Here\u2019s the shot \u2014 ' + tgt + ' going long!'] : air <= 2 ? ['Quick dump to ' + tgt + '.', 'Underneath to ' + tgt + '.'] : ['Fires for ' + tgt + '...', 'Throws to ' + tgt + '...', 'Puts it on ' + tgt + '...']), 2);
      else say(rel, 'p', pk('throwi', ['Throws for ' + tgt + '... and that\u2019s dangerous!', 'Lets it go into traffic...', 'Tries to fit it in to ' + tgt + '...']), 2);
      if (inc) say(rel + 0.9, 'p', pk('inc', ['Incomplete.', 'Off the hands. Incomplete.', 'Nobody home. Incomplete.']), 2);
      else if (pick) say(rel + 0.7, 'p', pk('int', { line: ['BATTED at the line \u2014 and PICKED!', 'Knocked up... and the big fella catches it!'], drop: ['The lineman drops into coverage and it\u2019s thrown right to him!'], tip: ['Tipped... INTERCEPTED!'], dive: ['Diving... INTERCEPTION!'], toe: ['Toes in \u2014 PICKED OFF!'], high: ['Goes up and takes it away! Interception!'], deep: ['Center field... PICKED!'], under: ['Jumps the route! INTERCEPTED!'] }[S.pick] || ['PICKED OFF!']).replace(/!$/, pkN && rn() < .7 ? ' \u2014 ' + pkN + '!' : '!'), 3);
      else if (cat != null) {
        var ct = S.ctyp;
        say(cat - 0.05, 'p', pk('c_' + ct, { toe: ['TOE TAP! Both feet in!', 'Gets the feet down on the sideline \u2014 what control!'], dive: ['He LAYS OUT for it \u2014 what a grab!', 'DIVING CATCH! Full extension!'], one: ['ONE HAND! Are you kidding me?!', 'One-handed! Get that on a poster!'], leap: ['Goes up and gets it!', 'Highpoints it over the defender!'], osc: ['Over the shoulder \u2014 in stride!', 'Drops right in the bucket!'] }[ct] || ['Caught by ' + tgt + '.', tgt + ' hauls it in.', 'Complete to ' + tgt + '.']), 2);
      }
      if (sack) say((S.tkT || snap + 2) - 0.2, 'p', pk('sack', ['SACKED! ' + (tk ? tk + ' gets home!' : 'Nowhere to go!'), 'Down goes ' + (qbN || 'the quarterback') + '!', 'Brought down in the backfield!']), 3);
    } else if (!sack) {
      say(snap + 0.35, 'p', pk('hand', [(qbN ? qbN + ' hands it to ' : 'Handoff to ') + carrier + '...', carrier + ' takes the handoff' + (RL.loc === 'L' ? ', heading left' : RL.loc === 'R' ? ', bouncing right' : ' up the gut') + '...', 'Give to ' + carrier + '...']), 2);
    } else say((S.tkT || snap + 2) - 0.2, 'p', pk('sack', ['SACKED!', 'Down he goes!']), 3);
    // the moves after the catch or the handoff
    var MV = { juke: ['Juke! He left him grasping at air!', 'A little shake and he\u2019s gone!', 'Oh, the ankles!'], spin: ['Spin move! Pirouette in traffic!', 'Spins out of it!'], stiff: ['STIFF ARM! Get off me!', 'Plants a hand in his facemask!'], truck: ['He runs RIGHT THROUGH him!', 'Bowling ball! Somebody get the license plate!'], leap: ['HURDLES the defender!', 'Up and over!'], cut: ['Cuts it back...', 'Sticks the foot in the ground...'] }, mvn = 0;
    if (!sack && !pick && !inc) imps.forEach(function (e) { if (mvn >= 2 || !MV[e.k] || (S.misses || []).some(function (m) { return Math.abs(m.t - e.t) < 0.2; }) || e.t <= snap + 0.4 || (e.a && e.a[0] && e.a[0] !== key && e.k !== 'truck')) return; if (e.k === 'cut' && pass) return; mvn++; say(e.t, mvn === 1 ? 'p' : 'c', pk('mv_' + e.k, MV[e.k]), 2); });
    // the men who missed him, by name (the ones PFR charted, where it charted them)
    var lastN = function (d) { var n = d && d.who && (d.who.short || d.who.name) || ''; return n.replace(/^[A-Z]\.\s*/, '').split(' ').slice(-1)[0] === 'Jr' ? n : n.replace(/^[A-Z]\.\s*/, ''); }, mn = mvn;
    if (!sack && !inc && !pick && !fumb) (S.misses || []).forEach(function (m) { var nm = lastN(m.d); if (mn >= 2 || m.k === 'shed') return; mn++;
      say(m.t, mn === 1 || m.k === 'broke' ? 'p' : 'c', m.k === 'broke' ? pk('brk', [nm ? 'Breaks the tackle of ' + nm + '!' : 'Breaks a tackle!', nm ? nm + ' bounces right off him!' : 'Bounces off the hit!', 'Shakes ' + (nm || 'him') + ' off!']) : pk('mis', [nm ? nm + ' whiffs!' : 'Missed tackle!', nm ? nm + ' had him \u2014 and didn\u2019t!' : 'He slips the tackle!', nm ? 'Right past ' + nm + '!' : 'Grabbed nothing but air!']), 2); });
    if (!sack && !inc && !pick && !fumb && y >= 15 && !td) say((cat || snap + 1.2) + 1.0, 'p', pk('open', [carrier + ' has room! ' + (y >= 30 ? 'Still going!' : ''), 'He\u2019s loose! Twenty, fifteen...', 'Daylight for ' + carrier + '!']), 2);
    if (fumb && fumb.t != null) {
      say(fumb.t, 'p', pk('fum', fumb.v === 'punch' ? ['PUNCHED OUT! The ball is LOOSE!', 'He rips at it \u2014 FUMBLE!'] : fumb.v === 'gang' ? ['They gang up on him \u2014 and it\u2019s OUT!', 'Two of them on him... FUMBLE!'] : ['FUMBLE! It\u2019s on the ground!', 'STRIPPED! The ball is out!', 'He coughs it up!']), 4);
      if (fumb.rec != null && !td) say(fumb.rec + 0.1, 'p', pk('frec', ['And ' + DT + ' have it!', 'Recovered \u2014 ' + DT + ' ball!', 'Somebody fell on it... it\u2019s ' + DT + '!']), 4);
    }
    // ---- the result
    if (td) say(S.tdT - 0.05, 'p', pk('td', ['TOUCHDOWN ' + OT.toUpperCase() + '!', 'HE\u2019S IN! ' + (pass ? tgt : carrier) + ' SCORES!', 'TOUCHDOWN! ' + (y >= 40 ? 'From ' + y + ' yards out!' : 'Paydirt!'), 'Into the end zone \u2014 TOUCHDOWN!']), 4);
    else if (S.tkT && !sack && !inc && !pick && !fumb) say(S.tkT, 'p', pk('tk', [(tk ? 'Brought down by ' + tk : 'Brought down') + (y ? ' after ' + y + (y === 1 ? ' yard.' : '.') : '.'), (y > 0 ? 'Gain of ' + y : 'No gain') + (tk ? ', ' + tk + ' with the stop.' : '.'), (y >= (RL.tg || 99) ? 'And that\u2019s a first down!' : (tk ? tk + ' makes the tackle.' : 'Tackled.'))]), 2);
    // ---- the colour after: the fantasy side, and what came before
    var aft = (S.scoreT != null ? S.scoreT : S.end * .62) + 0.35, gain = mu ? [mu.sa2 - mu.sa, mu.sb2 - mu.sb] : null, side = gain ? (Math.abs(gain[0]) >= Math.abs(gain[1]) ? 0 : 1) : -1;
    var line = null;
    if (mu && gain && Math.abs(gain[side]) > 0.04) {
      var mg = side ? mu.b : mu.a, op = side ? mu.a : mu.b, pts = gain[side], wp0 = side ? mu.pb : mu.pa, wp1 = side ? mu.pb2 : mu.pa2, flip = (wp0 - 50) * (wp1 - 50) < 0;
      line = flip ? pk('flip', ['And THAT flips the matchup! ' + mg + ' is now the favorite, ' + Math.round(wp1) + ' percent.', 'Lead change in the win column! ' + op + ' is sweating.']) :
        pts < 0 ? pk('neg', ['That one costs ' + mg + ' ' + Math.abs(pts).toFixed(1) + '. Ouch.', mg + ' felt that. Minus ' + Math.abs(pts).toFixed(1) + '.']) :
        BOOTH.lead != null && BOOTH.lead !== side && BOOTH.n > 0 ? pk('answer', ['And ' + mg + ' answers right back! ' + (+(side ? mu.sb2 : mu.sa2)).toFixed(1) + ' now.', mg + ' fires back. This thing\u2019s a heavyweight bout.']) :
        pk('fpts', ['That\u2019s ' + pts.toFixed(1) + ' for ' + mg + '. Win chance up to ' + Math.round(wp1) + '.', mg + ' banks ' + pts.toFixed(1) + '. ' + op + ' won\u2019t like that.', 'Cha-ching. ' + pts.toFixed(1) + ' for ' + mg + ', ' + Math.round(wp1) + ' percent to win.']);
      BOOTH.lead = side;
    }
    if (!line && td) line = pk('tdc', ['You love to see it. Pure joy.', 'The crowd is ON its feet!', 'That\u2019s a grown man\u2019s touchdown.', again ? who + ' is cooking tonight.' : 'Just a beautiful football play.']);
    if (!line && fumb && !td) line = pk('fumc', ['Ball security, ball security. You can\u2019t do that.', 'That\u2019s the kind of mistake that loses games.', 'The ' + DT + ' defense got exactly what it wanted.']);
    if (!line && (pick || sack)) line = pk('def', ['Defense came to PLAY.', 'That\u2019s a momentum swing right there.', 'The ' + DT + ' sideline is going nuts!']);
    if (!line && S.pv && S.pv.prog && RD && RD.length > 1 && !inc && !pick && !sack && r1s && rLs && r1s !== rLs) line = pk('anal', ['Watch it again: ' + r1s + ' pulls the defender, and that opens ' + rLs + '. Textbook.', 'He didn\u2019t force ' + r1s + '. Took ' + rLs + ' like he\u2019s supposed to. That\u2019s a veteran read.', 'That\u2019s why you call it. ' + cap1(r1s) + ' holds the coverage, ' + rLs + ' is wide open.']);
    if (!line && y >= 20) line = pk('bigc', ['Explosive play. That\u2019s what you pay for.', 'Chunk play! The defense has to regroup.', 'Somebody missed an assignment on that one.']);
    if (line) say(aft, 'c', line, 2);
    BOOTH.n++; BOOTH.last = { who: who, td: td };
    if (window.__voCollect) out.forEach(function (l) { window.__voCollect.push([l.who, l.s]); });   // tools/vo_collect.js: every line this play could say
    // lay the lines out: each holds long enough to read (or, voiced, as long as its clip runs) and the next waits its turn (a bigger moment cuts in)
    out.sort(function (a, b) { return a.t - b.t; }); var lay = [], vd = RP.voice && VO.idx;
    out.forEach(function (l) {
      var dv = vd ? voDur(l) : 0, d = dv ? Math.max(1.0, dv + 0.25) : clamp(0.7 + l.s.length * 0.042, 1.1, 3.0), pv = lay[lay.length - 1];
      if (pv && l.t < pv.u) {
        if (l.pri >= pv.pri || pv.u - l.t > 1.0) { if (l.t - pv.t < 1.0 && l.pri < pv.pri) return; pv.u = Math.max(pv.t + 1.0, l.t); l.t = pv.u; }   // the bigger moment (or a line that cannot wait) cuts in
        else { if (pv.u - l.t > (dv ? 1.4 : 0.6) && l.pri <= 1) return; l.t = pv.u; }   // otherwise it waits its turn (a small remark that would come late is left unsaid)
      }
      l.u = l.t + d; lay.push(l);
    });
    var fin = lay.filter(function (l, i) { var nx = lay[i + 1]; if (nx && nx.t < l.u && !(vd && voDur(l) && nx.pri < 3)) l.u = nx.t; return l.u - l.t >= 0.95 && l.t < S.end + (vd ? 3 : 1.5); });
    S.callEnd = fin.length ? fin[fin.length - 1].u : 0; voPrefetch(fin); return fin;
  }
  function boothSpeech(l) {   // no clip: the device reads it, with its two most natural voices that are not the same voice (neural/Natural/Online first)
    try { var ss = window.speechSynthesis; if (!ss) return;
      if (!BOOTH.voices) { var vs = ss.getVoices().filter(function (v) { return /^en/i.test(v.lang); }); if (!vs.length) return;
        var sc = function (v) { var n = v.name; return (/natural|neural|online|premium|enhanced/i.test(n) ? 10 : 0) + (/google us english|aaron|daniel|guy|davis|tony|ryan|christopher|eric|male/i.test(n) ? 4 : 0) + (/en-us/i.test(v.lang) ? 2 : /en-gb/i.test(v.lang) ? 1 : 0) - (/compact|novelty|whisper|bells|zarvox|bad news|fred|albert|bahh|jester|organ|trinoids|cellos/i.test(n) ? 20 : 0); };
        vs.sort(function (a, b) { return sc(b) - sc(a); }); var a0 = vs[0], b0 = vs.filter(function (v) { return v.name !== a0.name; })[0] || a0; BOOTH.voices = [a0, b0]; }
      if (l.pri >= 3) ss.cancel(); else if (ss.speaking && ss.pending) return;
      var u = new SpeechSynthesisUtterance(l.s.replace(/\u2014/g, ', ')); u.voice = BOOTH.voices[l.who === 'p' ? 0 : 1]; u.rate = (l.who === 'p' ? 1.1 : 0.98) * voRate(); u.pitch = l.who === 'p' ? 1.0 : 0.8;
      u.onstart = function () { voDuck(true); }; u.onend = function () { if (!ss.pending) voDuck(false); }; ss.speak(u); } catch (e) { /* no speech */ }
  }
  function boothVoice(l) { voSay(l); }
  function booth(g, S, t) {
    if (t >= S.end && S.postT) t = S.end + S.postT * RP.speed;   // the booth keeps talking after the whistle
    var cg = (RP.voice ? 1 : 0) + ':' + RP.speed + ':' + VO.gen; if (!S.call || S.callGen !== cg) { if (S.call && S.callBooth) { BOOTH.used = JSON.parse(S.callBooth.u); BOOTH.n = S.callBooth.n; BOOTH.last = S.callBooth.l; BOOTH.lead = S.callBooth.d; } else S.callBooth = { u: JSON.stringify(BOOTH.used), n: BOOTH.n, l: BOOTH.last, d: BOOTH.lead }; var sp0 = S.call; S.call = callOf(S); S.callGen = cg; if (sp0) S.call.forEach(function (l) { if (l.t < t - 0.4) l.spoke = true; }); }
    var cur = null; S.call.forEach(function (l) { if (t >= l.t && t < l.u) cur = l; }); if (!cur) return;
    if (RP.voice && !cur.spoke && t - cur.t < 0.4) { cur.spoke = true; boothVoice(cur); }
    if (S.hud && S.hud.otf) return;   // the Fantasy Bowl: the booth is heard, and its line on screen gives way to the ON THE FIELD boards
    var k = Math.min(1, (t - cur.t) / 0.12), shown = cur.s.slice(0, Math.max(1, Math.floor((t - cur.t) * 70))), tag = cur.who === 'p' ? 'SAL' : 'DOC', tc = cur.who === 'p' ? '#ffd23f' : '#6fd6ff';
    var mx = Math.floor((W - 64) / 6), words = shown.toUpperCase().replace(/[\u2018\u2019]/g, "'").replace(/\s*\u2014\s*/g, ' - ').split(' '), rows = [''];
    words.forEach(function (w) { if ((rows[rows.length - 1] + ' ' + w).trim().length > mx) rows.push(w); else rows[rows.length - 1] = (rows[rows.length - 1] + ' ' + w).trim(); }); rows = rows.slice(0, 2);
    var full = cur.s.toUpperCase().length > mx ? 2 : 1, bh = 6 + full * 9, by = H - 34 - bh, bw = W - 24;
    var ga = g.globalAlpha; g.globalAlpha = ga * k; g.fillStyle = '#05060cd0'; g.fillRect(12, by, bw, bh); g.fillStyle = tc; g.fillRect(12, by, 2, bh);
    text(g, tag, 18, by + 4, 1, tc, false, true); rows.forEach(function (r, i) { text(g, r, 46, by + 4 + i * 9, 1, '#ffffff', false, true); }); g.globalAlpha = ga;
  }
  // ---- PRIME VISION
  // a filled polygon in whole pixels (scanline spans), so the beam and the pocket stay as crisp as the sprites
  function fillPoly(g, pts) {
    var y0 = Infinity, y1 = -Infinity; pts.forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    for (var y = Math.ceil(y0); y <= Math.floor(y1); y++) {
      var xs = []; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort(function (u, v) { return u - v; }); for (var j = 0; j + 1 < xs.length; j += 2) { var xa = Math.round(xs[j]), xb = Math.round(xs[j + 1]); if (xb > xa) g.fillRect(xa, y, xb - xa, 1); }
    }
  }
  function mixc(a, b, k) { var p = function (c, i) { return parseInt(c.substr(1 + i * 2, 2), 16); }, h = function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }; return '#' + h(p(a, 0) + (p(b, 0) - p(a, 0)) * k) + h(p(a, 1) + (p(b, 1) - p(a, 1)) * k) + h(p(a, 2) + (p(b, 2) - p(a, 2)) * k); }
  // the pocket: a pulsing ring on the grass under the passer, green while nobody is near him, going amber and then red (and pulsing faster) as the rush closes in;
  // his eyes: a beam of light from where he stands down the field toward the man he is reading, sweeping smoothly from read to read. A sharper passer's beam
  // reaches further and fans wider (the best see two thirds of the field 25 yards out; a backup sees a narrow strip), moves on quicker and holds steadier.
  function primeVision(g, S, t, X, Y) {
    var V = S.pv, qb = V.qb, t0 = (S.snap || 0) + 0.2, hq = holdAt(S.ball, t), has = hq === qb;
    if (t < t0 || t > V.rel + 0.7) return;
    var qp = where(S, qb, t), fin = Math.min(1, (t - t0) / 0.3), fout = t > V.rel ? clamp(1 - (t - V.rel - 0.25) / 0.45, 0, 1) : 1, fa = fin * fout; if (fa <= 0) return;
    var ga = g.globalAlpha, qx = X(qp.x), qy = Y(qp.y);
    // the pocket
    var dmin = 99; S.actors.forEach(function (a) { if (a.o || a.p.length < 2) return; var w = where(S, a, t); dmin = Math.min(dmin, Math.hypot(w.x - qp.x, (w.y - qp.y) * 1.15)); });
    var ringC = function (k) { return k < .5 ? mixc('#38e86a', '#ffc933', k * 2) : mixc('#ffc933', '#ff3b2f', (k - .5) * 2); }, kp = clamp((4.2 - dmin) / 2.9, 0, 1), col = ringC(kp), pr = 10 + Math.sin(t * (7 + 10 * kp)) * (1 + kp);
    if (has || t < V.rel + 0.3) {
      var pts = []; for (var i = 0; i < 28; i++) { var an = i / 28 * Math.PI * 2; pts.push([qx + Math.cos(an) * (pr + 10), qy + 1 + Math.sin(an) * (pr + 10) * 0.4]); }
      g.globalAlpha = ga * fa * .16; g.fillStyle = col; fillPoly(g, pts);
      [[0, 2.0, 6.8], [1, 1.6, 5.4], [2, 1.2, 4.0]].forEach(function (rg) {   // outer to inner: each turns amber, then red, as the nearest rusher crosses its own distance
        var k = clamp((rg[2] - dmin) / (rg[2] - rg[1]), 0, 1), rr = pr + (2 - rg[0]) * 5, n = 30 + (2 - rg[0]) * 12;
        g.globalAlpha = ga * fa * (rg[0] === 2 ? .95 : rg[0] === 1 ? .75 : .55); g.fillStyle = ringC(k);
        for (var r = 0; r < n; r++) { var a2 = r / n * Math.PI * 2; g.fillRect(Math.round(qx + Math.cos(a2) * rr), Math.round(qy + 1 + Math.sin(a2) * rr * 0.4), 2, rg[0] === 2 ? 2 : 1); }
      });
    }
    // the eyes
    var q = V.q, L = 16 + 10 * q, half = (15 + 19 * q) * Math.PI / 180, ang = function (a, tt) { var w = where(S, a, tt); return Math.atan2(w.y - qp.y, w.x - qp.x); };
    var lerpA = function (a, b, k) { var d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
    var tr = 0.55 - 0.3 * q, dir = 0, rd = V.reads, i0 = -1; for (var k = 0; k < rd.length; k++) if (t >= rd[k].t0) i0 = k;
    if (t > V.rel) { var bb = ballAt(S, t); dir = Math.atan2(bb.y - qp.y, Math.max(0.5, bb.x - qp.x)); var pd = i0 >= 0 ? ang(rd[i0].a, t) : 0; dir = lerpA(pd, dir, Math.min(1, (t - V.rel) / 0.15)); }   // after the throw his eyes ride the ball
    else if (i0 < 0) dir = 0; else { var cur = ang(rd[i0].a, t), prv = i0 ? ang(rd[i0 - 1].a, t) : 0, e = clamp((t - rd[i0].t0) / tr, 0, 1); e = e * e * (3 - 2 * e); dir = lerpA(prv, cur, e); }
    dir = clamp(dir + Math.sin(t * 6.3) * 0.07 * (1 - q), -1.45, 1.45);   // a backup's eyes wander
    var cone = [[qx, qy - 1]], arc = function (r0, h0) { var out = []; for (var j = 0; j <= 14; j++) { var aj = dir - h0 + 2 * h0 * j / 14, fx = clamp(qp.x + Math.cos(aj) * r0, -2, 122), fy = clamp(qp.y + Math.sin(aj) * r0, -1, 54.3); out.push([X(fx), Y(fy)]); } return out; };
    g.globalAlpha = ga * fa * .24; g.fillStyle = '#fff4c2'; fillPoly(g, cone.concat(arc(L, half)));
    g.globalAlpha = ga * fa * .2; g.fillStyle = '#ffffff'; fillPoly(g, cone.concat(arc(L * .92, half * .4)));   // the hot core of the beam
    g.globalAlpha = ga * fa * .7; g.fillStyle = '#fff8dc'; var ed = arc(L, half); for (var m = 0; m < ed.length; m += 1) g.fillRect(Math.round(ed[m][0]), Math.round(ed[m][1]), 1, 1);
    [ed[0], ed[ed.length - 1]].forEach(function (p) { for (var u = 0; u <= 1; u += 0.04) if (Math.round(u * 25) % 2) g.fillRect(Math.round(qx + (p[0] - qx) * u), Math.round(qy - 1 + (p[1] - qy + 1) * u), 1, 1); });
    if (i0 >= 0 && t <= V.rel) { var ta = where(S, rd[i0].a, t), tx2 = Math.round(X(ta.x)), ty2 = Math.round(Y(ta.y)); g.globalAlpha = ga * fa * .9; g.fillStyle = '#fff4c2'; for (var c2 = 0; c2 < 24; c2++) { var a3 = c2 / 24 * Math.PI * 2; g.fillRect(Math.round(tx2 + Math.cos(a3) * 7), Math.round(ty2 + 1 + Math.sin(a3) * 2.8), 1, 1); } }   // the man he is on
    g.globalAlpha = ga;
  }
  function blitzGlow(g, x, y, t, pre) {   // a red glow round a blitzer (built row by row so it stays pixel-hard), throbbing; brighter before the snap, when he is showing it
    var ga = g.globalAlpha, k = .5 + .5 * Math.sin(t * 11), fx = Math.round(x), fy = Math.round(y);
    g.globalAlpha = ga * (pre ? .28 + .3 * k : .2 + .18 * k); g.fillStyle = '#ff2a1f';
    for (var gy = -25; gy <= 2; gy++) { var hw = Math.round(9 * Math.sqrt(Math.max(0, 1 - Math.pow((gy + 11.5) / 14, 2)))); g.fillRect(fx - hw, fy + gy, hw * 2 + 1, 1); }
    g.globalAlpha = ga;
  }
  function ghostOf(S, q, t, pose, hq0) {   // how many afterimages trail him (0, 1 or 2)
    if (hq0 !== q.a || t < (S.snap || 0) + 0.3) return 0;
    for (var i = 0; i < (S.imp || []).length; i++) { var e = S.imp[i]; if (/^(juke|spin|truck)$/.test(e.k) && t > e.t - 0.15 && t < e.t + 0.3) return 2; }
    return q.v > 8.8 && pose === 'run' ? 1 : 0;
  }
  function flashOf(S, a, t) {   // a man who takes the hit goes white for a frame or two, then fades back over a tenth of a second
    for (var i = 0; i < (S.imp || []).length; i++) { var e = S.imp[i]; if (e.acts.indexOf(a) >= 0 && t >= e.t && t < e.t + 0.14) return t < e.t + 0.04 ? .7 : .7 * (1 - (t - e.t - 0.04) / 0.1); }
    return 0;
  }
  // the crowd is alive: camera flashes twinkle in the far stands all game and burst on a big moment, and on a score or a turnover the fans jump,
  // the stands bouncing in ragged sections (each a column of seats lifted a pixel or two, out of step with its neighbours) for a few seconds
  var SIGNF = {"A":[2,5,7,5,5],"B":[6,5,6,5,6],"C":[3,4,4,4,3],"D":[6,5,5,5,6],"E":[7,4,6,4,7],"F":[7,4,6,4,4],"G":[3,4,5,5,3],"H":[5,5,7,5,5],"I":[7,2,2,2,7],"J":[1,1,1,5,2],"K":[5,5,6,5,5],"L":[4,4,4,4,7],"M":[5,7,7,5,5],"N":[6,5,5,5,5],"O":[2,5,5,5,2],"P":[6,5,6,4,4],"Q":[2,5,5,6,3],"R":[6,5,6,5,5],"S":[3,4,2,1,6],"T":[7,2,2,2,2],"U":[5,5,5,5,7],"V":[5,5,5,5,2],"W":[5,5,7,7,5],"X":[5,5,2,5,5],"Y":[5,5,2,2,2],"Z":[7,1,2,4,7],"0":[7,5,5,5,7],"1":[2,6,2,2,7],"2":[6,1,2,4,7],"3":[6,1,2,1,6],"4":[5,5,7,1,1],"5":[7,4,6,1,6],"6":[3,4,7,5,7],"7":[7,1,1,2,2],"8":[7,5,7,5,7],"9":[7,5,7,1,6],"!":[2,2,2,0,2],"#":[5,7,5,7,5],"'":[2,2,0,0,0],".":[0,0,0,0,2],"-":[0,0,7,0,0]," ":[0,0,0,0,0]};   // a 3x5 font for signs in the stands
  function mini(g, s, x, y, col) { g.fillStyle = col; String(s).toUpperCase().split('').forEach(function (c, i) { var r = SIGNF[c] || SIGNF[' ']; for (var yy = 0; yy < 5; yy++) for (var xx = 0; xx < 3; xx++) if (r[yy] & (4 >> xx)) g.fillRect(x + i * 4 + xx, y + yy, 1, 1); }); }
  // signs in the far stands, about this game: the managers' names, the man on the ball, the Content Boy Coin, D-FENCE. On a score or a takeaway more go up and they wave
  function signsOf(S) {
    if (S._signs) return S._signs; var h = S.hud || {}, L = [], nm = function (w) { return w && w.name ? String(w.name).split(' ').slice(-1)[0].replace(/[^A-Za-z'.-]/g, '').toUpperCase() : ''; };
    var mainN = nm(h.ppl && h.ppl.main), qbN = nm(h.ppl && h.ppl.qb), oc = (TEAMC[hT(S, 1)] || TEAMC[S.offT] || ['#ffd23f'])[0], dc = (TEAMC[hT(S, 0)] || TEAMC[S.defT] || ['#ffffff'])[0];
    if (h.fkn) {   // the Fantasy Bowl: the stands are the home manager's, so the signs are about his team (never the NFL teams in the real game)
      var hn = String(h.fkhn || '').toUpperCase(), hcs = h.fkh ? colors(h.fkh) : null, hc0 = hcs && lum(hcs[0]) > .12 ? hcs[0] : hcs && hcs[1] || '#ffd23f', hc1 = hcs && hcs[1] && lum(hcs[1]) > .12 ? hcs[1] : '#ffffff';
      if (hn) L.push({ s: 'GO ' + hn.slice(0, 7), c: hc0 }, { s: hn.slice(0, 9) + '!', c: hc1 }, { s: hn.slice(0, 8) + ' NATION', c: hc0 }, { s: 'WE ARE ' + hn.slice(0, 6), c: hc1 });
      var tn = String(h.fkht || ''), an = String(h.fkat || '');   // and each team's own name, as its manager named it on Sleeper: the whole name when it fits on a sign, else its core (a parenthesis dropped, the strongest word or two), riffed on
      var core = function (x) { x = x.replace(/\([^)]*\)/g, ' ').toUpperCase().replace(/[^A-Z0-9 '.&!-]/g, ' ').replace(/\s+/g, ' ').trim(); if (x.length <= 12) return x; var w = x.split(' '), STOP = { THE: 1, OF: 1, A: 1, AN: 1, AND: 1, MY: 1, IN: 1, ON: 1, TO: 1 }, best = '';
        for (var i0 = 0; i0 < w.length; i0++) for (var j0 = i0; j0 < w.length; j0++) { var ph = w.slice(i0, j0 + 1).join(' '); if (ph.length > 12 || STOP[w[i0]] || STOP[w[j0]]) continue; if (ph.length > best.length) best = ph; }
        return best || w.sort(function (p, q) { return q.length - p.length; })[0].slice(0, 12); };
      var fanS = function (full, c0, c1) { var cr = core(full); if (!cr) return; var all = full.replace(/\([^)]*\)/g, ' ').toUpperCase().replace(/[^A-Z0-9 '.&!-]/g, ' ').replace(/\s+/g, ' ').trim();
        L.push({ s: cr, c: c0 }, { s: cr + '!', c: c1 }, { s: cr, c: c1 }); if (all.length <= 16 && all !== cr) L.push({ s: all, c: c0 });
        if (cr.length <= 9) L.push({ s: 'GO ' + cr, c: c0 }, { s: cr + ' 4 LIFE', c: c1 }); if (cr.length <= 8) L.push({ s: 'I LOVE ' + cr, c: c0 }); if (cr.length <= 10) L.push({ s: cr + ' #1', c: c1 }); };
      fanS(tn, hc0, hc1); fanS(tn, hc1, hc0);   // (the home crowd's team is the sign you see most)
      if (an) fanS(an, '#ffffff', '#c8d0f0');   // (and the visitors' block came too)
      L.push({ s: 'RUM BOWL', c: '#ffd23f' }, { s: 'DTF', c: '#ffffff' });
    }
    else { if (S.offT) L.push({ s: 'GO ' + S.offT, c: oc }); if (S.defT) L.push({ s: S.defT, c: dc }); }
    if (mainN && mainN.length <= 10) L.push({ s: mainN, c: '#ffffff' }); if (mainN && mainN.length <= 7) L.push({ s: mainN + ' MVP', c: oc });
    if (qbN && qbN !== mainN && qbN.length <= 10) L.push({ s: qbN, c: '#ffffff' });
    L.push({ s: 'D', fence: 1, c: dc }, { coin: 1 }, { coin: 1 }, { s: '#1', c: '#ffd23f' });
    var rr = rng(hash((S.name || '') + (S.offT || '') + (mainN || '') + (h.cap || ''))), out = [], fw = S.fieldImg ? S.fieldImg.cv.width : 900;
    for (var x = 20 + rr() * 40; x < fw - 20; x += 46 + rr() * 60) out.push({ x: Math.round(x), k: L[Math.floor(rr() * L.length)], ph: rr() * 6, big: rr() < .35 });
    return (S._signs = out);
  }
  function crowd(g, S, t, F, ox, oy) {
    var y1 = Math.round(F.Y(-1.4)) - oy; if (y1 <= 2) return;
    var hot = 0, moments = (S.imp || []).filter(function (e) { return /pick|fum|truck|block/.test(e.k); }).map(function (e) { return e.t; });
    if (S.tdT != null) moments.push(S.tdT);
    if (S.hud && S.hud.fbx && (S.hud.fbx.close || S.hud.fbx.drill)) hot = 0.35 + 0.15 * Math.abs(Math.sin(t * 3));
    if (S.hud && S.hud.poT) hot = Math.max(hot, (S.hud.poT.k === 'champ' ? 0.3 : 0.18) + 0.08 * Math.abs(Math.sin(t * 2.3)));   // a playoff crowd: the cameras never stop   // a close one late: the stands never sit down
    moments.forEach(function (m) { var d = t - m; if (d >= 0 && d < 3.2) hot = Math.max(hot, d < 0.4 ? 1 : 1 - (d - 0.4) / 2.8); });
    // whose moment it is: the home sections go up for their side and sit on their hands for the other; the visitors' block the other way round
    var fk = S.hud && S.hud.fk, homeO = fk ? fk.o === S.hud.fkh : S.home ? S.offT === S.home : true, hotH = hot, hotA = hot * 0.5, base = hot;
    (S.imp || []).filter(function (e) { return /pick|fum|truck|block/.test(e.k); }).map(function (e) { return { t: e.t, o: e.k === 'truck' }; }).concat(S.tdT != null ? [{ t: S.tdT, o: !S.toRet || !!S.toRet.o }] : []).forEach(function (m) {
      var d = t - m.t; if (d < 0 || d >= 3.2) return; var v = d < 0.4 ? 1 : 1 - (d - 0.4) / 2.8, mine = m.o === homeO;
      hotH = Math.max(base, mine ? v : v * 0.12); hotA = Math.max(base * .5, mine ? v * 0.1 : v); });
    if (hotH > 0 || hotA > 0) {
      var sw = 12, h0 = Math.min(y1, Math.round(F.Y(-1.4)) - 2) - Math.max(0, -oy), AW = F.away || [0, 0];
      for (var cx = 0; cx < W; cx += sw) { var inA = cx + ox + sw / 2 >= AW[0] && cx + ox + sw / 2 < AW[1], hh = inA ? hotA : hotH, ph = Math.sin(t * 17 + (cx + ox) * 0.9) * hh; if (ph > 0.25) g.drawImage(F.cv, cx + ox, Math.max(0, -oy) + oy + 2, sw, h0 - 2, cx, Math.max(0, -oy) + 2 - (ph > .7 ? 2 : 1), sw, h0 - 2); }
    }
    if (S.tdT != null && t >= S.tdT && t < S.tdT + 3 && F.ry != null) {   // the ribbon board lights up on a score: chevrons racing along it in the scoring side's colours
      var rY = F.ry - oy, scH = !S.toRet || !!S.toRet.o ? homeO : !homeO, rc = colors(fk ? (scH ? S.hud.fkh : (fk.o === S.hud.fkh ? fk.d : fk.o)) : scH ? (S.home || S.offT) : (S.vis || S.defT)), rk = Math.min(1, (S.tdT + 3 - t) / 0.4), ga = g.globalAlpha;
      if (rY > 0 && rY < H) { g.globalAlpha = ga * rk; for (var rx = 0; rx < W; rx += 2) { var on = ((rx + ox + Math.floor(t * 90)) >> 3) % 2; g.fillStyle = on ? rc[0] : (lum(rc[1] || '#fff') > .3 ? rc[1] : '#ffffff'); g.fillRect(rx, rY, 2, 1); } g.globalAlpha = ga; }
    }
    var FBw = S.hud && S.hud.fb, wave = FBw && FBw.s0 && /Q[34]/.test(FBw.q || '') && Math.abs(FBw.s0[0] - FBw.s0[1]) > 25 && hot < 0.5;
    if (wave) {   // a rout late: the crowd starts a wave, a lift rolling round the stands every few seconds
      var sw2 = 6, h2 = Math.min(y1, Math.round(F.Y(-1.4)) - 2) - Math.max(0, -oy), per = W * 1.8, head = (t * 150) % per;
      for (var cx2 = 0; cx2 < W; cx2 += sw2) { var dd2 = head - (cx2 + 30), lift = dd2 > 0 && dd2 < 60 ? Math.sin(dd2 / 60 * Math.PI) : 0; if (lift > 0.15) { g.drawImage(F.cv, cx2 + ox, Math.max(0, -oy) + oy + 2, sw2, h2 - 2, cx2, Math.max(0, -oy) + 2 - Math.round(lift * 3), sw2, h2 - 2);
          if (lift > 0.45) { var ay2 = Math.max(0, -oy) + 1 - Math.round(lift * 3); for (var ar = 0; ar < sw2; ar += 2) { g.fillStyle = (cx2 + ar + ox) % 6 < 2 ? '#ffe0c0' : (cx2 + ar + ox) % 6 < 4 ? '#ffffff' : '#f0b890'; g.fillRect(cx2 + ar, ay2, 1, 2); } } } }   // (arms up)
    }
    if (y1 >= 11) {   // the signs: held up, bobbing a little; the 'big moment' ones only go up on a score or a takeaway, then everybody waves
      var CO = tileImg('cbc', function () { S._cbcSign = null; });
      signsOf(S).forEach(function (sg) {
        if (sg.big && hot < .15) return; var sx = sg.x - ox; if (sx < -40 || sx > W + 40) return;
        var bob = Math.round(Math.sin(t * (hot > .15 ? 9 : 2.2) + sg.ph) * (hot > .15 ? 1.5 : .6)), sy = y1 - 10 + bob;
        g.fillStyle = '#3a2a20'; g.fillRect(sx, sy + 7, 1, 3);   // the stick
        if (sg.k.coin) {
          if (!CO.ok) return; if (!S._cbcSign) S._cbcSign = chunky(CO, 10, 1); g.drawImage(S._cbcSign, sx - 5, sy - 2); return;
        }
        var s2 = sg.k.s, tw = s2.length * 4 + 3 + (sg.k.fence ? 10 : 0), lc = lum(sg.k.c) > .55;
        g.fillStyle = '#0a0a12'; g.fillRect(sx - Math.floor(tw / 2) - 1, sy - 1, tw + 2, 9); g.fillStyle = sg.k.c; g.fillRect(sx - Math.floor(tw / 2), sy, tw, 7);
        mini(g, s2, sx - Math.floor(tw / 2) + 2, sy + 1, lc ? '#0a0a12' : '#ffffff');
        if (sg.k.fence) { g.fillStyle = lc ? '#0a0a12' : '#ffffff'; var fx0 = sx - Math.floor(tw / 2) + 2 + s2.length * 4 + 1; for (var fi = 0; fi < 3; fi++) g.fillRect(fx0 + fi * 3, sy + 1, 1, 5); g.fillRect(fx0 - 1, sy + 2, 9, 1); g.fillRect(fx0 - 1, sy + 4, 9, 1); }
      });
    }
    var b = Math.floor(t * 12), n = Math.round(2 + 16 * hot);
    for (var i = 0; i < n; i++) { var r = ((b * 7919 + i * 104729) % 2147483647) * 16807 % 2147483647 / 2147483647, r2 = ((b * 131 + i * 7877) * 48271) % 2147483647 / 2147483647; var fx = Math.floor(r * W), fy = Math.floor(r2 * (y1 - 3)) + 1; g.fillStyle = r2 > .5 ? '#ffffff' : '#fff4c8'; g.fillRect(fx, fy, 1, 1); if (hot > .5 && r > .6) { g.fillStyle = '#ffffff60'; g.fillRect(fx - 1, fy, 3, 1); g.fillRect(fx, fy - 1, 1, 3); } }
  }
  // autumn leaves blowing across the field in October and November, breath hanging in the air on a cold day, a warm haze in September
  function seasonFx(g, S, t, X, Y, list) {
    var se = S.hud.season, ss = se.s, cold = se.t != null ? se.t <= 42 : ss === 'winter', wd = (S.hud.wx && S.hud.wx.dir) || 1, ga = g.globalAlpha;
    if (ss === 'fall' || ss === 'late') {
      var nL = ss === 'fall' ? 9 : 4, LC = ['#d2691e', '#e0a030', '#b8452a', '#c98a2b'];
      for (var i = 0; i < nL; i++) { var sp = 2.2 + (i * 37 % 10) / 4, ph = (i * 0.618) % 1, fx = ((ph * 140 + t * sp * wd) % 140 + 140) % 140 - 10, fy = 4 + (i * 53 % 46) + Math.sin(t * 1.7 + i) * 1.6, fl = Math.floor(t * 6 + i) % 2;
        g.fillStyle = LC[i % LC.length]; g.globalAlpha = ga * 0.85; g.fillRect(Math.round(X(fx)), Math.round(Y(fy)), fl ? 2 : 1, fl ? 1 : 2); }
    }
    if (cold) {   // each man's breath: a small cloud in front of his face every second or so, drifting up and fading
      list.forEach(function (q, i) { if (q.a.bench) return; var ph = (t * 0.8 + i * 0.37) % 1.3; if (ph > 0.7) return;
        var dir = (q.a.o ? 1 : -1) * (S.flip ? -1 : 1), bx = Math.round(X(q.x)) + dir * (4 + ph * 4), by = Math.round(Y(q.y)) - 17 - ph * 5;
        g.fillStyle = '#f4f8ff'; g.globalAlpha = ga * 0.42 * (1 - ph / 0.7); g.fillRect(bx, by, 2 + Math.round(ph * 3), 1 + Math.round(ph * 2)); });
    }
    if (ss === 'summer' && !(S.hud.wx && S.hud.wx.n)) { g.globalAlpha = ga * 0.05; g.fillStyle = '#ffd890'; g.fillRect(0, 0, W, H); }   // the September sun
    g.globalAlpha = ga;
  }
  var THD = 1;   // which way a man lying on his back has his head, relative to the way he faces (checked against the sprite)
  var SPRC = true;   // sprite reuse between frames (off for still frames: DTFRetro.frame)
  function passFly(S) {   // the pass itself (the snap is a flight of the ball too): the first one after the snap, once worked out
    if (S._pf === undefined) { var sn = S.snap || 0; S._pf = S.thr && S.ball && S.ball.fly ? S.ball.fly.filter(function (f) { return f[0] > sn + 0.25 && !(f[3] && f[4] && Math.hypot(f[4][0] - f[3][0], f[4][1] - f[3][1]) < 4); })[0] || null : null; }
    return S._pf;
  }
  function camLead(S, t, b) {   // the camera leads the play: it looks a few yards ahead of a ball on the move, and settles back when it stops
    if (S.hud && S.hud.live0) return 0; var b0 = ballAt(S, Math.max(0, t - 0.35)); if (!b0 || !b) return 0; var v = (b.x - b0.x) / 0.35; return clamp(v * 0.42, -2.5, 5);
  }
  function draw(g, S, t) {
    FID++;
    if (S.fe && S.postT && t >= S.end) t = S.end + Math.min(4, S.postT * RP.speed);   // (the handshakes after the game: they keep mingling while the closing picture holds)
    var HH = S.hud && S.hud.sc ? 22 : 12, F, b, X, Y;
    if (t < 0 && S.reelT && t >= -S.reelT) { draw(g, S, 0); drawReel(g, S, t + S.reelT); }   // the drive so far, just before its next snap
    else if (t < 0 && S.koT && t >= -S.koT - (S.reelT || 0)) { draw(g, S, 0); drawKO(g, S, t + S.koT + (S.reelT || 0)); }   // the kickoff that started the drive, before that
    else if (t < 0) { var I0 = S.intro, RT = (S.reelT || 0) + (S.koT || 0); S.intro = I0 - RT; t += RT; if (S.qcard) drawQCard(g, S, t); else if (S.whcard) drawWHCard(g, S, t); else if (S.pcard || S.twocard) { draw(g, S, 0); drawPCard(g, S, t); } else drawBoard(g, S, t); t -= RT; S.intro = I0; }
    else {
    if (!S.fieldImg) S.fieldImg = field(S);
    F = S.fieldImg; b = ballAt(S, t);
    var FX = !!S.flip, vw = W / SX, vh = (H - HH - 11) / SY, tx = clamp(b.x + 5 + camLead(S, t, b), vw / 2 - (S.posts && FX ? 8 : 4), (S.posts && !FX ? 128 : 124) - vw / 2), ty = clamp(vh / 2 - 4.6, 0, 53.3 + M - 1 - vh / 2);   // the broadcast angle, held steady: sideline to sideline always in view, a strip of the far stands up top; it only follows the ball along the field
    // the camera eases toward the ball instead of snapping to it
    if (!S.cam || t < S.cam.t || t - S.cam.t > 0.25) S.cam = { x: tx, y: ty, t: t }; else { var kk0 = 1 - Math.exp(-(t - S.cam.t) * 7); S.cam.x += (tx - S.cam.x) * kk0; S.cam.y += (ty - S.cam.y) * kk0; S.cam.t = t; }
    var ox = Math.round(F.X(FX ? 120 - S.cam.x : S.cam.x) - W / 2), oy = Math.round(F.Y(S.cam.y) - (HH + H - 11) / 2);
    (S.shake || []).forEach(function (e) { var k = (t - e.t) / 0.35; if (k >= 0 && k < 1) { ox += Math.round(Math.sin(k * 40) * e.a * (1 - k)); oy += Math.round(Math.cos(k * 33) * e.a * (1 - k)); } });   // the camera jolts on a big hit
    g.drawImage(F.cv, -ox, -oy);
    crowd(g, S, t, F, ox, oy);
    X = function (x) { return F.X(FX ? 120 - x : x) - ox; }; Y = function (y) { return F.Y(FX ? 53.3 - y : y) - oy; }; if (typeof window !== "undefined") window.__XY = [X, Y];   // turned round when the offense goes right to left
    S.bsh = S.bspan != null && S.cam ? (S.bspan >= 30 ? 60 : clamp(S.cam.x, 30 + S.bspan, 90 - S.bspan)) - 60 : 0; var BSH = S.bsh;   // where the sideline sits this frame
    (S.benchX || []).forEach(function (bx) {   // the benches: one sideline, each team on its own half, hockey style
      var xa = Math.min(X(bx[0] + BSH), X(bx[1] + BSH)), xb = Math.max(X(bx[0] + BSH), X(bx[1] + BSH)), yy = Y(-0.3), up = Y(1) < yy ? -1 : 1;
      g.fillStyle = '#5b4a3a'; g.fillRect(xa, yy - (up < 0 ? 6 : -1), xb - xa, 2); g.fillStyle = '#3b2f25'; g.fillRect(xa, yy - (up < 0 ? 4 : -3), xb - xa, 1);
    });
    if (S.hud && S.hud.wh && t >= 0) {   // inside the Witching Hour: night creeps in at the edges, a green flicker on the big moments, the badge by the clock
      var HHw = S.hud && S.hud.sc ? 22 : 12, pul = .5 + .5 * Math.sin(t * 3.2), ew = 26;
      for (var vi = 0; vi < ew; vi += 2) { g.fillStyle = 'rgba(40,6,70,' + ((1 - vi / ew) * (.30 + .1 * pul)).toFixed(3) + ')'; g.fillRect(vi, HHw, 2, H - 11 - HHw); g.fillRect(W - vi - 2, HHw, 2, H - 11 - HHw); }
      if (S.tdT != null && t > S.tdT && t < S.tdT + 0.5 && Math.floor(t * 20) % 3 === 0) { g.fillStyle = 'rgba(160,255,90,.16)'; g.fillRect(0, HHw, W, H - 11 - HHw); }
      var bw = 92, bx2 = W - bw - 6, by2 = H - 11 - 30; g.fillStyle = '#1a0630e6'; g.fillRect(bx2, by2, bw, 12); g.fillStyle = Math.floor(t * 4) % 2 ? '#7dff3a' : '#b07dff'; g.fillRect(bx2, by2, 2, 12); g.fillRect(bx2 + bw - 2, by2, 2, 12);
      text(g, 'WITCHING HOUR', bx2 + bw / 2, by2 + 3, 1, Math.floor(t * 4) % 2 ? '#c8ff6a' : '#e8dcff', true, true);
    }
    if (S.hud && S.hud.poT && !S.pcard) {   // the playoffs: light towers throwing beams down from the rim of the stadium
      var gb = g.globalAlpha, bs = S.hud.poT.k === 'champ' ? 0.07 : 0.045; g.globalAlpha = gb * bs;
      [[W * 0.12, 1], [W * 0.88, -1], [W * 0.5, 0]].forEach(function (b0, bi) { var sw0 = Math.sin(t * 0.6 + bi * 2) * 30; g.fillStyle = '#fff6d0'; g.beginPath(); g.moveTo(b0[0] - 6, HH + 2); g.lineTo(b0[0] + 6, HH + 2); g.lineTo(b0[0] + b0[1] * 90 + sw0 + 40, H - 14); g.lineTo(b0[0] + b0[1] * 90 + sw0 - 40, H - 14); g.closePath(); g.fill(); });
      g.globalAlpha = gb;
      if (S.hud.poT.k === 'champ' && S.tdT != null && t > S.tdT && t < S.tdT + 3.5) confetti(g, t - S.tdT, [S.hud.fb ? (S.hud.fbx && S.hud.fbx.lead ? '#e8c14a' : '#ffffff') : '#ffffff', '#e8c14a', '#ffffff', '#ff3b30', '#3b82f6'], 50, HH);   // a touchdown in the final: streamers from the stands
    }
    if (S.hud && S.hud.fbPoss && t > 0.05 && t < 1.9) {   // the ball changed hands since the last play: whose it is now
      var pls = (S.hud.fbPoss.k ? S.hud.fbPoss.k + ' - ' : '') + S.hud.fbPoss.n + ' BALL', pa = Math.min(1, t / .2, (1.9 - t) / .3), pw = pls.length * 6 + 26, py = Math.round(HH + (H - 12 - HH) * 0.38); g.globalAlpha = Math.max(0, pa);   // (in the middle, with the other calls)
      g.fillStyle = 'rgba(10,14,30,.88)'; g.fillRect(W / 2 - pw / 2, py, pw, 13); g.fillStyle = S.hud.fbPoss.c || '#ffd23f'; g.fillRect(W / 2 - pw / 2, py, 4, 13); g.fillRect(W / 2 + pw / 2 - 4, py, 4, 13);
      text(g, pls, W / 2, py + 4, 1, '#ffffff', true, true); g.globalAlpha = 1;
    }
    if (S.hud && S.hud.fbq && !S.qcard && t < 2.4) {   // the start of a Fantasy Bowl quarter, in every view (Clean too): which quarter, and which window of real games it is
      var QN = ['', '1ST', '2ND', '3RD', '4TH'][S.hud.fbq.q] || '', qa = Math.min(1, t / 0.2, (2.4 - t) / 0.35), qy = Math.round(H * .36);
      g.globalAlpha = Math.max(0, qa); g.fillStyle = 'rgba(10,14,30,.88)'; g.fillRect(W / 2 - 104, qy, 208, 25); g.fillStyle = '#ffd23f'; g.fillRect(W / 2 - 104, qy, 208, 2); g.fillRect(W / 2 - 104, qy + 23, 208, 2);
      text(g, 'START OF THE ' + QN + ' QUARTER', W / 2, qy + 5, 1, '#ffffff', true); text(g, S.hud.fbq.name, W / 2, qy + 14, 1, '#ffd23f', true); g.globalAlpha = 1;
    }
    if (S.inj && t >= S.inj.t && !(S.inj.u && t > S.inj.u)) { if (typeof window !== 'undefined') window.__injT = (window.__injT || 0) + 1; var ib = Math.min(1, (t - S.inj.t) / 0.25); g.globalAlpha = ib; g.fillStyle = 'rgba(10,14,30,.85)'; var iy = HH + 62; g.fillRect(W / 2 - 120, iy, 240, 24); g.globalAlpha = 1;
      text(g, S.inj.out + ' IS DOWN', W / 2, iy + 3, 1, '#ff5a5a', true); text(g, 'NEW QB IN TOWN: ' + S.inj.inn, W / 2, iy + 13, 1, '#ffd23f', true); }
    (S.tents || []).forEach(function (TT) {   // the Fantasy Bowl's medical tent: blue, open to the camera, so you see the cots inside
      var gy = Y(TT.y), cx = X(TT.x + BSH), w = Math.max(40, Math.round(Math.abs(X(TT.sp || 3.4) - X(0)) * TT.n + 26)), x0 = Math.round(cx - w / 2), top = Math.min(gy - 25, Y(TT.y + TT.inw * 3.3) - 10);   /* low: no taller than the top bunk and the man on it */
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0 + 2, gy - 1, w, 3);
      g.fillStyle = '#16305e'; g.fillRect(x0 + 2, top + 6, w - 4, gy - top - 6);   // the shade inside
      g.fillStyle = '#1d3f7a'; g.fillRect(x0 + 2, top + 6, w - 4, 3);
      g.fillStyle = '#2f6fd6'; g.fillRect(x0, top + 4, 3, gy - top - 4); g.fillRect(x0 + w - 3, top + 4, 3, gy - top - 4);   // the side walls, rolled back
      g.fillStyle = '#4a8ef0'; g.fillRect(x0 - 2, top + 1, w + 4, 4); g.fillRect(x0 + 2, top - 1, w - 4, 2); g.fillStyle = '#2a5fb8'; g.fillRect(x0 - 2, top + 5, w + 4, 1);   // the roof
      g.fillStyle = '#ffffff'; g.fillRect(cx - 4, top - 1, 8, 6); g.fillStyle = '#d7263d'; g.fillRect(cx - 1, top, 2, 4); g.fillRect(cx - 3, top + 1, 6, 2);   // a red cross on white
      TT.bunks.forEach(function (bx, bi) { var px = X(bx + BSH); if (TT.bcol && TT.bcol[bi]) { g.fillStyle = TT.bcol[bi]; g.fillRect(px - 12, gy - 2, 25, 2); }   // a strip of his team's colour along the frame: whose men these are
        var lo = Y(TT.y + TT.inw * 0.6), hi = Y(TT.y + TT.inw * 3.3);   // a bunk bed: two cots on one frame
        g.fillStyle = '#5c604e'; g.fillRect(px - 12, hi - 4, 1, gy - hi + 4); g.fillRect(px + 12, hi - 4, 1, gy - hi + 4);
        g.fillStyle = '#8b9078'; g.fillRect(px - 12, lo - 3, 25, 2); g.fillRect(px - 12, hi - 3, 25, 2); g.fillStyle = '#e8e8e0'; g.fillRect(px - 11, lo - 4, 4, 1); g.fillRect(px - 11, hi - 4, 4, 1); });
    });
    (S.benchT || []).forEach(function (B0) {   // whose bench is whose: a banner in his colours along the back of his team area, with his name on it
      var xa = Math.min(X(B0.a + BSH), X(B0.b + BSH)), xb = Math.max(X(B0.a + BSH), X(B0.b + BSH)),   /* (in the picture: the camera can be turned round) */ near = B0.y > 26, by = Math.round(Y(B0.y)) + 3,   /* just under the bench's feet (the benches are always on the near sideline) */ bw = Math.round(xb - xa), c0 = colors(B0.code), cc = B0.col || c0[0];
      if (bw < 20) return; B0.sx = [Math.round(xa), bw, Math.round(Y(B0.y)), cc, c0[1] || '#ffffff'];   // (the bench itself is drawn over his men's legs, after them)
    });
    if (S.hud && S.hud.drv0 && S.fkz && S.los != null && !S.posts && !(S.vf && t > S.vf.cut)) {   // the drive so far: his colour shaded from where it started up to the line, with how far it has come
      var dv = S.hud.drv0, xs = S.los - (dv.s - dv.y);
      if (dv.s - dv.y >= 3 && xs > 8) {
        var dc = (colors(S.fkz[0]) || ['#ffd23f'])[0], xa9 = Math.min(X(xs), X(S.los)), xb9 = Math.max(X(xs), X(S.los)), y0 = Y(0), y1 = Y(53.3);
        g.globalAlpha = .24; g.fillStyle = dc; g.fillRect(xa9, y0, xb9 - xa9, y1 - y0); g.globalAlpha = .5;
        for (var dy = y0; dy < y1; dy += 6) { g.fillStyle = '#ffffff'; g.fillRect(X(xs), dy, 1, 3); }   // where it started: a dashed white line
        g.globalAlpha = 1; var dl = '+' + Math.round(dv.s - dv.y) + ' YDS THIS DRIVE', dlw = dl.length * 6 + 6, dlx = clamp(Math.round((xa9 + xb9) / 2 - dlw / 2), xa9 + 1, Math.max(xa9 + 1, xb9 - dlw - 1));
        var yb9 = Math.max(y0, y1); if (xb9 - xa9 > dlw + 2) { g.fillStyle = '#0a0a12b0'; g.fillRect(dlx, yb9 - 11, dlw, 9); text(g, dl, dlx + 3, yb9 - 9, 1, '#ffffff'); }
      }
    }
    // the line of scrimmage (blue) and the line to gain (yellow)
    if (S.los != null && !S.posts) { g.fillStyle = '#2f5bff'; g.fillRect(X(S.los), Y(0), 2, Y(53.3) - Y(0)); var RLd = S.real, tgl = RLd ? RLd.tg : 10; if ((!S.td || RLd) && tgl && S.los + tgl < 110) { var fx9 = (S.texts || []).filter(function (x) { return x.s === 'FIRST DOWN!'; })[0], lx9 = X(S.los + tgl), ly0 = Y(0), lh9 = Y(53.3) - Y(0);
      var gm = S.fdMargin, glG = fx9 && gm != null && gm >= 0 && gm <= 2, glR = !fx9 && gm === -1 && S.real && S.real.dn >= 3, tg9 = glG ? fx9.t : glR ? S.fdAt : null;   // only the close ones: a first down by a yard or two lights up green, a third or fourth down stopped a yard short glows red
      if ((glG || glR) && t >= tg9) { var gp = .5 + .5 * Math.sin((t - tg9) * 9), ga9 = Math.min(1, (t - tg9) / .25), c9 = glG ? [57, 255, 106] : [255, 70, 60], k9 = glG ? [170, 255, 190] : [255, 170, 160], d9 = glG ? 'rgba(2,30,10,.6)' : 'rgba(40,2,2,.6)'; g.save(); g.globalAlpha = ga9;   // ringed in dark so it stands out on the grass
        g.fillStyle = d9; g.fillRect(lx9 - 7, ly0, 16, lh9); g.fillStyle = 'rgba(' + c9.join(',') + ',' + (.45 + .25 * gp).toFixed(2) + ')'; g.fillRect(lx9 - 5, ly0, 12, lh9); g.fillStyle = 'rgba(' + k9.join(',') + ',' + (.65 + .3 * gp).toFixed(2) + ')'; g.fillRect(lx9 - 3, ly0, 8, lh9); g.restore(); }
      g.fillStyle = '#ffe14d'; g.fillRect(lx9, ly0, 2, lh9); } }
    // goal posts (for field goals): a broadcast-style fork facing the kicker on the end line, the crossbar ten feet up, so a good kick is seen to clear
    // the bar between the uprights at the height it really crossed; padded base, curved gooseneck, wind streamers on top, and a shadow on the grass
    var posts = function () {
      var fx = S.fgX, px = X(120), c0 = Y(26.5), HC = Math.round(3.33 * SY) + 2, HU = 34, HW = 14, ga0 = g.globalAlpha, cb0 = c0 - HC;
      var res = fx && t >= fx.t ? t - fx.t : -1, good = S.fgGood;
      var yel = '#ffd21f', dk = '#a8860c', hi = '#fff3a0';
      if (res >= 0) { var fl = res < 1.4 && Math.floor(res * 9) % 2 === 0; if (good) { yel = fl ? '#d8ffe2' : '#7dff9a'; dk = '#2f9b55'; hi = '#ffffff'; } else { yel = '#ff6b6b'; dk = '#9b2f2f'; hi = '#ffc0c0'; } }
      g.fillStyle = '#00000040'; g.fillRect(px - HW, c0 + 1, HW * 2 + 6, 2); g.fillRect(px - 3, c0, 8, 2);   // its shadow on the grass
      var bar = function (x, y, w, h) { g.fillStyle = '#000000'; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = dk; g.fillRect(x, y, w, h); g.fillStyle = yel; g.fillRect(x, y, w, Math.max(1, h - 1)); };
      // the gooseneck: up from the base, bending back toward the end line under the middle of the bar
      bar(px + 3, cb0 + 6, 2, c0 - 6 - cb0 - 6); bar(px, cb0 + 2, 2, 5); g.fillStyle = '#000000'; g.fillRect(px + 1, cb0 + 5, 4, 2); g.fillStyle = yel; g.fillRect(px + 2, cb0 + 5, 2, 1);
      g.fillStyle = '#0d1840'; g.fillRect(px + 1, c0 - 8, 6, 9); g.fillStyle = '#2f4fae'; g.fillRect(px + 2, c0 - 7, 4, 7); g.fillStyle = '#5a78d8'; g.fillRect(px + 2, c0 - 7, 1, 7);   // the pad
      bar(px - HW, cb0, HW * 2 + 2, 3);   // the crossbar
      [px - HW, px + HW].forEach(function (ux) { bar(ux, cb0 - HU, 2, HU + 1); g.fillStyle = hi; g.fillRect(ux, cb0 - HU, 1, HU - 2); });   // the uprights, lit down one edge
      var wnd = S.hud && S.hud.wx && S.hud.wx.wind || 6, fl2 = Math.sin(t * (6 + wnd * .3)), dr = FX ? -1 : 1;   // the streamers, blowing with the weather
      [px - HW, px + HW].forEach(function (ux) { var ty = cb0 - HU - 1; g.fillStyle = '#ff7a1a'; g.fillRect(ux + (dr > 0 ? 2 : -3), ty, 3, 2); g.fillStyle = '#ffb066'; g.fillRect(ux + (dr > 0 ? 5 : -5), ty + 1 + Math.round(fl2), 2, 1); });
      if (!fx) return;
      // the kick's arc, dotted in the air behind the ball as it goes
      var b0 = S.ball.fly[1], tk = b0 ? b0[0] : 0;
      if (t > tk) for (var u = tk; u <= Math.min(t, fx.t + 0.6); u += 0.03) { var bq = ballAt(S, u); if (!bq || !bq.air) continue; if (Math.round(u / 0.03) % 2) continue; g.fillStyle = 'rgba(255,255,255,' + (u > t - 0.5 ? .55 : .3) + ')'; g.fillRect(Math.round(X(bq.x)), Math.round(Y(bq.y) - bq.h * SY), 1, 1); }
      // where it crossed: a burst at the ball's own height, between the uprights (or off to the side, red)
      if (res >= 0 && res < 0.9) {
        var cb = ballAt(S, fx.t), wd = fx.y - 26.5, gx = px + (Math.abs(wd) > 3 ? Math.sign(Y(fx.y) - c0) * (HW + 6) : Math.round((Y(fx.y) - c0) * 0.3)), gy = Math.round(Y(fx.y) - (cb ? cb.h : 4) * SY), rk = res / 0.9, col = good ? '125,255,154' : '255,107,107';
        for (var an = 0; an < 16; an++) { var aa = an / 16 * 6.2832, rr = 3 + rk * 16; g.fillStyle = 'rgba(' + col + ',' + (1 - rk).toFixed(2) + ')'; g.fillRect(Math.round(gx + Math.cos(aa) * rr), Math.round(gy + Math.sin(aa) * rr * .7), 2, 2); }
        if (res < 0.12) { g.fillStyle = '#ffffff'; g.fillRect(gx - 3, gy - 3, 7, 7); }
      }
      g.globalAlpha = ga0;
    };
    // players, back to front
    var list = S.actors.filter(function (a) { return !(a.tIn > t) && !(a.tOut <= t) && !(S.vf && S.vf.wipe != null && !a.tIn && t >= S.vf.cut); }).concat(S.bench || []).map(function (a, i) {   // (a cut at the end of the game swaps the men on the field)
      var p = where(S, a, t); if (a.bench && !a.fixed && S.bsh) p = Object.assign({}, p, { x: p.x + S.bsh });   // the sideline moves with the picture
      if (!a.kit) {
        var FK = S.hud && S.hud.fk, tm = a.fbCode ? a.fbCode : FK ? FK[a.o ? 'o' : 'd'] : a.o ? S.offT : S.defT, pc = FK || (a.fbCode && a.reel) ? colors(tm) : a.o ? S.off : S.def, home = HELM[tm] || pc[0], pants = lum(pc[1]) > .5 ? pc[1] : a.o ? '#e6e6e6' : pc[0];
        if (!S.rn) S.rn = rng(hash(S.offT + S.defT + 'k')), S.used = { t: {}, f: {} };
        var who = a.noFant ? (a.who || {}) : (S.swap && a.o && a.who && a.who.wt) ? a.who : a.role && S.hud && S.hud.ppl && S.hud.ppl[a.role] || (a.o && a.pos === 'qb' && S.hud && S.hud.ppl && S.hud.ppl.qb) || a.who || {}, rr = S.rn;
        if (FK && a.o && !who.name && !a.tIn && /^(wr|te|rb)$/.test(a.pos || '') && S.hud.fill) {   // the Fantasy Bowl: the open skill spots go to the manager's own starters on the field this quarter, by position where it can
          if (!S._fq) S._fq = S.hud.fill.slice(); var fx = -1; S._fq.forEach(function (f, j) { if (fx < 0 && f.pos === a.pos) fx = j; }); if (fx < 0 && S._fq.length) fx = 0;
          if (fx >= 0) { who = S._fq.splice(fx, 1)[0]; a.who = who; }
        }
        if (FK && who.opp) a.opp = 1;   // the other side's man: drawn with a red aura
        if (FK && a.bench) a.opp = 0;   // the red glow is for the other manager's starters in the play only: not his sideline, not the men in his colours around them
        var sideC = a.fbCode || (FK && FK[a.o ? 'o' : 'd']), TK = FK && sideC && FBKIT[sideC], isDef = !!(FK && !a.o && !a.bench && S.hud.fkDef && TEAMC[S.hud.fkDef]), realN = !!(FK && !isDef && (who.own || a.bench) && who.tm && TEAMC[who.tm]);
        if (realN) { tm = who.tm; pc = colors(tm); home = HELM[tm] || pc[0]; pants = lum(pc[1]) > .5 ? pc[1] : a.o ? '#e6e6e6' : pc[0]; }   // (a real player, a starter or a man on the bench, always wears his NFL team's kit and helmet; the manager's kit, themed or not, is for the men filling out the roster, and for the defense) a real player wears his own team's uniform; the men filling out the roster wear the manager's
        var skin = who.skin != null ? SKIN[who.skin] : SKIN[[0, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5][Math.floor(rr() * 11)]];
        var no = who.no != null ? who.no : numFor(a.pos || (a.o ? 'wr' : 'db'), a.o, S.used[a.o ? 't' : 'f'], rr);
        if (who.no != null) S.used[a.o ? 't' : 'f'][who.no] = 1;
        if (S._alt === undefined && FK) S._alt = { o: null, d: null };   // the Fantasy Bowl: each side in its manager's kit, no NFL alternates
        if (S._alt === undefined) { var ao = altFor(S.offT, S.hud), ad = altFor(S.defT, S.hud); S._alt = { o: ao, d: ad }; }
        var akey = a.o ? S._alt.o : S._alt.d, AL = akey ? ALTS[akey] : null, oth = a.o ? S._alt.d : S._alt.o, OA = oth ? ALTS[oth] : null;
        a.kit = { sock: pc[0], snow: S.hud && S.hud.wx && S.hud.wx.k === 'snow' && !S.hud.wx.dome, tm: tm, shirt: a.o ? pc[0] : '#f2f2f2', helmet: home, stripe: lum(home) > .6 ? pc[0] : pc[1], pants: pants, num: a.o ? (lum(pc[0]) > .7 ? '#111111' : '#ffffff') : pc[0], skin: skin, no: no, logo: LOGOS[tm], bs: buildScale(who, a.pos), look: lookOf(who, tm, a.pos || (a.o ? 'wr' : 'db'), no, who.skin != null ? who.skin : 2, pc) , realNo: who.no != null};
        dressAlt(a.kit, a.o, AL, OA, pc);
        if (TK && !realN) {   // a themed Fantasy Bowl team (data/fbkit_themes.json): the men who are no one's real player, and the defense, in the team's own home or away kit
          var oppC = FK.o === sideC ? FK.d : FK.o, ocol = colors(oppC)[0], rd = function (x, y) { var p = [1, 3, 5].map(function (i) { return parseInt(String(x).substr(i, 2), 16) || 0; }), q = [1, 3, 5].map(function (i) { return parseInt(String(y).substr(i, 2), 16) || 0; }); return Math.sqrt(Math.pow(p[0] - q[0], 2) + Math.pow(p[1] - q[1], 2) + Math.pow(p[2] - q[2], 2)); };
          var atHome = S.hud.fkh === sideC, kv = atHome ? TK.home : TK.away, ko = atHome ? TK.away : TK.home; if (rd(kv.shirt, ocol) < 110 && rd(ko.shirt, ocol) >= 110) kv = ko;
          a.kit.shirt = kv.shirt; a.kit.num = kv.num; a.kit.pants = kv.pants; a.kit.sock = kv.sock; if (kv.helmet) a.kit.helmet = kv.helmet; if (kv.stripe) a.kit.stripe = kv.stripe; a.kit.alt = null;
        }
        if (isDef) {   // the Fantasy Bowl defense: the manager's kit (his home or away, or white), under the helmet of the NFL defense he started
          var DT = S.hud.fkDef; a.kit.tm = DT; a.kit.helmet = HELM[DT] || colors(DT)[0]; a.kit.logo = LOGOS[DT]; if (!TK) { var dc = colors(DT); a.kit.stripe = lum(a.kit.helmet) > .6 ? dc[1] || dc[0] : dc[1] || a.kit.stripe; }
        }
      }
      return { a: a, x: p.x, y: p.y, mv: p.mv, d: p.d || 0, v: p.v || 0 };
    });
    list = list.filter(function (q) { return !q.a.reel; });   // (the catch-up reel's men get their kits here, and are drawn by the reel, not on the field)
    var hq0 = holdAt(S.ball, t);
    // y-sorting: back to front by where the feet meet the grass on screen (whichever way the camera faces), ties kept in a fixed order so two men side by side never flicker over each other
    list.forEach(function (q, i) { q.i = i; q.sy = Y(q.y); });
    list.sort(function (u, v) { return (u.sy - v.sy) || (u.i - v.i); });
    try { markGround(g, S, t, X, Y); } catch (e) { /* no marks this frame */ }   // the turf torn up by the big moments so far, and the flare of light on it as they land
    if (RP.art && t > (S.snap || 0)) trailArt(g, S, t, X, Y);   // the trails run along the grass, under the players, never over them
    if (RP.pv && S.pv && !S.posts) primeVision(g, S, t, X, Y);   // the passer's pocket and his eyes, laid on the grass under everyone
    var relB = (function () { var h = S.ball.hold.filter(function (z) { return z[2] && z[2].pos === 'qb' && z[2].o; })[0]; return h ? h[1] : S.end; })();
    list.forEach(function (q) { var r0 = poseAt(S, q.a, t); if (!(r0 && /^(down|dive|pile|pile2|rise|rise2|risef|riseb|riseh|fall|fallf|laid|laidf|laidh)$/.test(r0.p))) shadowAt(g, X(q.x), Y(q.y)); });   // every standing man's shadow first
    var REF = refAt(S, t), listD = list; if (REF) { var rq = { ref: REF, x: REF.x, y: REF.y, sy: Y(REF.y), i: -1 }; shadowAt(g, X(REF.x), Y(REF.y)); listD = list.slice(); var ri = 0; while (ri < listD.length && listD[ri].sy <= rq.sy) ri++; listD.splice(ri, 0, rq); }
    NOSH = true;
    listD.forEach(function (q) {
      if (q.ref) { drawRef(g, X(q.x), Y(q.y), FX ? -q.ref.dir : q.ref.dir, q.ref, t); return; }
      var vx = q.mv ? where(S, q.a, t + 0.06).x - where(S, q.a, t - 0.06).x : 0, turned = !q.a.o && vx > 0.6, pose = t < (S.snap || 0) + 0.25 && !S.posts && !q.mv ? (/^(ol|dl|te)$/.test(q.a.pos || '') ? (t < S.snap * .72 ? 'ready' : q.a.pos === 'dl' ? (edgeOf(S, q.a) ? 'edgeset' : 'four') : 'crouch') : q.a.pos === 'qb' && q.a.o ? 'stand' : q.a.o && q.a.pos === 'wr' && t >= S.snap * .72 ? 'wrset' : 'ready') : q.mv ? (turned ? 'run' : vx * (q.a.o ? 1 : -1) < -0.25 ? 'back' : 'run') : 'stand';
      var lift = 0, ph = 0;
      var pd = 0, toeF = false, pfc = null; S.poses.forEach(function (e) { if (e.a === q.a && t >= e.t0 && t < e.t1) { if (/^rise/.test(e.p)) riseFix(S, e); toeF = !!e.toe; pfc = e.fc || null; pose = e._rp || e.p; pd = e._rd != null ? e._rd : e.d; ph = (t - e.t0) / Math.max(.01, e.t1 - e.t0); if (pose === 'leap') lift = Math.round(Math.sin(Math.PI * (t - e.t0) / (e.t1 - e.t0)) * 6 * (e.hi || 1)); if (pose === 'down') ph = Math.max(.001, (t - e.t0) / 0.3); } });
      if (q.a.pos === 'qb' && q.a.o && !S.posts && S.los != null && t > (S.snap || 0) + 0.1 && q.x < S.los - 0.5 && holdAt(S.ball, t) === q.a) { if (pose === 'back') pose = 'drop'; else if (pose === 'stand') pose = 'qbset'; }   // his drop and his set, not a backpedal and a stand
      if (S.down && S.down.a === q.a && t >= S.down.t && !(S.down.up && t >= S.down.up)) { pose = 'down'; ph = (S.down.fwd ? -1 : 1) * Math.max(.001, (t - S.down.t) / (S.down.dur || 0.3)); }
      var fd = q.a.o || turned ? 1 : -1, hq = holdAt(S.ball, t);
      if (t > (S.snap || 0) + 0.25 && hq !== q.a && (pose === 'run' || pose === 'back' || pose === 'stand') && (hq ? hq.o !== q.a.o : !q.a.o)) {   // anyone chasing the ball keeps his eyes on it: he faces the carrier (or the ball in the air), backpedals if he is drifting away from it, and only turns his back to run flat out
        var bxd = b.x - q.x; if (Math.abs(bxd) > 0.5) fd = bxd > 0 ? 1 : -1;
        if (q.mv && vx * fd < -0.25) { if (Math.abs(vx) < 0.75) pose = 'back'; else fd = -fd; } else if (q.mv) pose = 'run';
      }
      var w0 = where(S, q.a, t - 0.06), w1 = where(S, q.a, t + 0.06); GAIT = { toe: toeF, sf: (function (a) { var pp = a.role && S.hud && S.hud.ppl && S.hud.ppl[a.role], rs = pp && pp.rt && pp.rt.rs || ''; return /Long/.test(rs) ? .88 : /Short/.test(rs) ? 1.14 : 1; })(q.a), d: q.d, v: q.v, acc: ((w1.v || 0) - (w0.v || 0)) / 0.12, far: false, two: false };
      if (hq0 === q.a && q.a.pos === 'qb' && (S.los == null || q.x < S.los)) GAIT.qb = true;
      if (hq0 === q.a && t > (S.snap || 0) + 0.3) {   // the carrier: which arm the ball goes in, and whether he wraps it up with both
        var nd = null; list.forEach(function (o) { if (o.a.o !== q.a.o) { var dd = Math.hypot(o.x - q.x, (o.y - q.y) * 1.2); if (!nd || dd < nd.d) nd = { d: dd, dy: o.y - q.y }; } });
        if (nd && nd.d < 3.6 && Math.abs(nd.dy) > 0.35) GAIT.far = (FX ? -nd.dy : nd.dy) > 0;   // the tackler is on the camera side: the ball goes to the far arm, out of his reach (switching as he crosses)
        var crd = q.a.role && S.hud && S.hud.ppl && S.hud.ppl[q.a.role] && S.hud.ppl[q.a.role].rt, car = crd && crd.car || 72;   // his ball security: a sure-handed back covers it up early in traffic and keeps it high and tight; a loose carrier lets it swing
        GAIT.two = !!nd && nd.d < 1.7 * clamp(0.7 + (car - 60) / 60, .75, 1.35) || !!(S.down && S.down.a === q.a && t > S.down.t - 0.25); GAIT.loose = car < 70 && !GAIT.two && q.a.pos !== 'qb';
      }
      if (pd && !(S.down && S.down.a === q.a && t >= S.down.t)) fd = pd;
      if (S.down && S.down.a === q.a && t >= S.down.t && !(S.down.up && t >= S.down.up)) q.a._dnD = fd;   // (remembered for when he gets up)
      q.a._ht = null; var b0w = null; if (t > (S.snap || 0) + 0.3 && !q.a.bench && !(S.hud && S.hud.live0)) {
        if (!q.mv && /^(stand|ready|qbset)$/.test(pose)) { var wb0 = where(S, q.a, t - 0.24), wb1 = where(S, q.a, t - 0.06), vb = Math.hypot(wb1.x - wb0.x, wb1.y - wb0.y) / 0.18;   // weight on every stop: a man who was going full speed a moment ago skids to a halt, leaning back
          if (vb > 4.2) { ph = clamp(1 - (vb - 4.2) / 4, 0, 1); pose = 'skid'; if (Math.abs(wb1.x - wb0.x) > 0.04) fd = wb1.x > wb0.x ? 1 : -1; } }
        var fl0 = passFly(S);
        if (fl0 && q.a.pos === 'dl' && t >= fl0[0] - 0.08 && t < fl0[0] + 0.45 && /^(run|stand|ready|bull|swim|block|rush|four|edgeset)$/.test(pose)) { var qbz = S.actors.filter(function (z) { return z.o && z.pos === 'qb'; })[0], qw0 = qbz && where(S, qbz, fl0[0]); if (qw0 && Math.hypot(q.x - qw0.x, q.y - qw0.y) < 4) pose = 'swat'; }   // the pass goes up: the rushers nearest the passer get their hands up into the lane
        if (fl0 && q.a.o && /^(wr|te)$/.test(q.a.pos || '') && t > (S.snap || 0) + 0.9 && t < fl0[0] && (pose === 'run' || pose === 'stand' || pose === 'ready')) { var vr = Math.hypot(where(S, q.a, t + 0.08).x - where(S, q.a, t - 0.08).x, where(S, q.a, t + 0.08).y - where(S, q.a, t - 0.08).y) / 0.16;   // settled into a hole in the zone with nobody near him: the hand goes up
          if (vr < 2.6) { var nd5 = 99; list.forEach(function (o2) { if (!o2.a.o && !o2.a.bench) nd5 = Math.min(nd5, Math.hypot(o2.x - q.x, o2.y - q.y)); }); if (nd5 > 3.2) { pose = 'open'; fd = 1; } } }
        if (q.mv && /^(wr|te|rb|qb)$/.test(q.a.pos || '') && pose === 'run') { var cu1 = where(S, q.a, t - 0.12), cu2 = where(S, q.a, t + 0.12), vxa = q.x - cu1.x, vya = q.y - cu1.y, vxb = cu2.x - q.x, vyb = cu2.y - q.y, lca = Math.hypot(vxa, vya), lcb = Math.hypot(vxb, vyb);   // a hard cut throws up turf
          if (lca > 0.6 && lcb > 0.6 && (vxa * vxb + vya * vyb) / (lca * lcb) < 0.55) { var dpx = Math.round(X(q.x)), dpy = Math.round(Y(q.y)); g.fillStyle = '#c9bf9c'; g.fillRect(dpx - 5, dpy, 2, 1); g.fillRect(dpx + 4, dpy - 1, 1, 1); g.fillStyle = '#7a6a3a'; g.fillRect(dpx - 3, dpy + 1, 2, 1); g.fillRect(dpx + 2, dpy + 1, 1, 1); } }
        var HT = null, hr9 = hash(q.a.pos + (q.a.no || '') + (q.a.role || '')) % 97 / 97;
        if (hq0 === q.a && q.mv && pose === 'run' && !(S.down && t > S.down.t - 0.3)) {   // the ball carrier checks over his shoulder for the chase, or glances across the field for help
          var chB = 99, chF = 99; list.forEach(function (o2) { if (o2.a.o === q.a.o || o2.a.bench) return; var dx2 = (o2.x - q.x) * fd, dd2 = Math.hypot(o2.x - q.x, o2.y - q.y); if (dx2 < 0.3) chB = Math.min(chB, dd2); else chF = Math.min(chF, dd2); });
          var cyc = (t * 0.9 + hr9) % 1, lw0 = chB < 6 && chF > 4 && cyc < 0.22 ? 1 : chF > 7 && chB > 6 && cyc > 0.55 && cyc < 0.68 ? 2 : 0;   // the look over his shoulder, or the glance across the field for help
          if (lw0) { var lid = Math.floor(t * 0.9 + hr9) * 2 + lw0; if (q.a._lkId !== lid) { q.a._lkId = lid; q.a._lkSh = q.a._lkSh == null ? hr9 > .5 : !q.a._lkSh; } HT = q.a._lkSh ? 'k' : 'f'; }   // every look takes the other shoulder: the near one (his face toward us), then the far one (the back of his helmet)
        }
        if (fl0 && q.a === S.key && q.mv && t > fl0[0] + 0.15 && t < fl0[1] - 0.1 && (fl0[1] - fl0[0]) > 0.9 && pose === 'run' && (t - fl0[0]) / (fl0[1] - fl0[0]) > 0.45) HT = 'f';   // a deep ball: the receiver running under it looks back over his shoulder for it
        if (!q.mv && hq0 !== q.a && S.down && t > S.down.t + 0.5 && /^(stand|akimbo)$/.test(pose) && !pd) { var bw9 = ballAt(S, t); if (bw9 && Math.abs(bw9.x - q.x) > 0.6) fd = bw9.x > q.x ? 1 : -1;   // after the whistle the men standing around turn to watch the pile, and some put their hands on their hips
          if (pose === 'stand' && hr9 < 0.4 && t > S.down.t + 1.0 && q.a.pos !== 'qb') pose = 'akimbo'; }
        if (!q.mv && pose === 'stand' && Math.hypot(q.x - (b0w || (b0w = ballAt(S, t))).x, q.y - b0w.y) > 3 && hr9 > 0.6) HT = (Math.floor(t * 0.5 + hr9 * 7) % 5 === 0) ? 'f' : null;   // a man out of the play now and then looks up at the crowd or across at the camera
        q.a._ht = HT;
      }   // a pose that fixes which way he faces (a defensive back opening his hips, a man diving onto the pile)
      var vy0 = (Y(w1.y) - Y(w0.y)) / 6, vx0 = (X(w1.x) - X(w0.x)) / 6, fc = q.a._face || null, ay = Math.abs(vy0), ax0 = Math.abs(vx0);   // which way he shows: front coming down the screen, back going up it, else his profile (with a margin so he does not flicker)
      if (!q.mv || ay < (fc ? 0.18 : 0.28) || ay < ax0 * (fc ? 0.9 : 2.2)) fc = null; else fc = (vy0 > 0) !== (pose === 'back') ? 'f' : 'b';   // a backpedal shows his front while he drifts away up the screen
      var A9 = q.a, prevF = A9._face || null; if (fc !== prevF) { if (A9._fcW !== fc) { A9._fcW = fc; A9._fcWt = t; } if (t - A9._fcWt < 0.2 && t >= (A9._fcLt != null ? A9._fcLt : t) && t - (A9._fcLt != null ? A9._fcLt : t) < 0.4) fc = prevF; } else A9._fcW = fc; A9._fcLt = t;   // a new facing has to hold for a fifth of a second before he turns (no flicker between profile and front or back); a jump in time takes it at once
      if (pd || /^(throw|catch|hand|drop|qbset|stiff)$/.test(pose)) fc = null; if (q.a.bench && pfc && !q.mv) fc = pfc; q.a._face = fc; FACE = FACING ? fc : null;   // (the bench: his back to us while he watches the field)
      var gh = ghostOf(S, q, t, pose, hq0);   // afterimages: the carrier through a juke, a spin or a truck, and anyone flat out on a breakaway
      if (gh) for (var gk = gh; gk >= 1; gk--) { var gt = t - gk * 0.07, gp = where(S, q.a, gt), ga0 = g.globalAlpha; g.globalAlpha = gk === 1 ? .32 : .15; player(g, X(gp.x), Y(gp.y), q.a.kit, FX ? -fd : fd, pose, gt / (S.tempo || 1), false, lift, ph, hq0 === q.a); g.globalAlpha = ga0; }
      if (q.a.blz && !S.posts && t > (S.snap || 0) - 0.9 && t < relB + 0.15) blitzGlow(g, X(q.x), Y(q.y), t, t < (S.snap || 0));   // a blitzer glows red from just before the snap until the ball is gone
      FLASH = flashOf(S, q.a, t);
      GLOW = null; if (S.pressG) S.pressG.forEach(function (e) { if (e.a === q.a && t >= e.t0 && t <= e.t1 + 0.25) { var fo = t > e.t1 ? 1 - (t - e.t1) / 0.25 : Math.min(1, (t - e.t0) / 0.2); GLOW = { c: '#ff2a1a', a: fo * (0.45 + 0.45 * Math.abs(Math.sin(t * 9))) }; } });   // a rusher bearing down on the passer pulses red
      if (!GLOW && S.abil && S.abil.a === q.a && t >= S.abil.t - 0.15 && t <= S.abil.until) { GLOW = { c: '#ffc21a', a: Math.min(1, (t - S.abil.t + 0.15) / 0.15, (S.abil.until - t) / 0.3) * (0.5 + 0.35 * Math.abs(Math.sin(t * 7))) }; S.abil._p = [X(q.x), Y(q.y)]; }   // his ability kicks in: a gold glow on him
      if (!GLOW && q.a.opp) GLOW = { c: '#ff3b30', a: q.a.oppD ? 0.42 : 0.62 };   // a player whose points go to the other side
      // the eye goes to the ball: once it is in a runner's hands (past the line, or handed off), a pool of light under him, and the men away from the play a shade quieter
      var spA = hq0 && !S.posts && t > (S.snap || 0) + 0.3 && !(hq0.pos === 'qb' && S.los != null && where(S, hq0, t).x < S.los + 0.5) ? hq0 : null, dimA = 0;
      if (spA === q.a) { var hx = X(q.x), hy = Y(q.y), pul = .42 + .1 * Math.sin(t * 8); g.fillStyle = 'rgba(255,236,140,' + pul.toFixed(2) + ')'; for (var hr = -4; hr <= 4; hr++) { var hw = Math.round(11 * Math.sqrt(1 - (hr * hr) / 20.25)); g.fillRect(hx - hw, hy + hr, hw * 2, 1); } }
      else if (spA) { var sp0 = where(S, spA, t); if (Math.hypot(q.x - sp0.x, (q.y - sp0.y) * 1.2) > 7) { dimA = g.globalAlpha; g.globalAlpha = dimA * .7; } }
      if (q.a.ir) q.a._dS = FX ? -fd : fd; CURA = SPRC ? q.a : null; HEADT = q.a._ht || null; if (HEADT && FACE) HEADT = null; player(g, X(q.x) + (q.a.ir ? (FX ? -fd : fd) * 9 : 0), Y(q.y), q.a.kit, FX ? -fd : fd, pose, t / (S.tempo || 1), q.a.hl && t >= hlFrom(S, q.a), lift, ph, hq0 === q.a); CURA = null; GLOW = null; if (dimA) g.globalAlpha = dimA; q.a._hand = LASTHAND ? { t: t, x: LASTHAND[0], y: LASTHAND[1] } : null; FACE = null; HEADT = null;
      FLASH = 0;
    });
    if (S.abil && S.abil._p && t >= S.abil.t && t <= S.abil.until && !(S.sting != null && t > S.sting)) {   // the ability's name over his head, Madden style: a gold tag with a diamond
      var ab = S.abil, ak = Math.min(1, (t - ab.t) / 0.12, (ab.until - t) / 0.25), aw = ab.s.length * 6 + 15, ax = clamp(Math.round(ab._p[0] - aw / 2), 2, W - aw - 2), ay = Math.round(ab._p[1] - 44 - Math.min(1, (t - ab.t) / 0.2) * 3), ga = g.globalAlpha;
      g.globalAlpha = ga * ak; g.fillStyle = '#1a1204'; g.fillRect(ax - 1, ay - 1, aw + 2, 12); g.fillStyle = '#ffc21a'; g.fillRect(ax, ay, aw, 10); g.fillStyle = '#fff2b0'; g.fillRect(ax, ay, aw, 1);
      g.fillStyle = '#1a1204'; [[2, 0, 1], [1, 1, 3], [0, 2, 5], [1, 3, 3], [2, 4, 1]].forEach(function (r) { g.fillRect(ax + 3 + r[0], ay + 3 + r[1] - 1, r[2], 1); });
      text(g, ab.s, ax + 11, ay + 2, 1, '#1a1204', false, true); g.globalAlpha = ga; ab._p = null;
    }
    (S.benchT || []).forEach(function (B0) {   // the benches: a long seat in his colours between his men and the camera; they stand just behind it, so it hides their shins and feet
      var b = B0.sx; if (!b) return; var x0 = b[0], w = b[1], gy = b[2], ft = gy - 4, top = ft - 6;   /* ft: where their feet are (they stand a yard on the field side of it) */
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x0 + 1, ft + 2, w, 2);
      g.fillStyle = '#2a2a30'; for (var lx = x0 + 3; lx < x0 + w - 2; lx += 18) { g.fillRect(lx, top + 6, 1, ft + 2 - top - 6); g.fillRect(lx + 1, top + 6, 1, 1); }   // legs
      g.fillStyle = shade(b[3], 1.25); g.fillRect(x0, top, w, 1); g.fillStyle = b[3]; g.fillRect(x0, top + 1, w, 2);   // the seat, lit along its top
      g.fillStyle = shade(b[3], .72); g.fillRect(x0, top + 3, w, 3); g.fillStyle = b[4]; g.fillRect(x0, top + 4, w, 1);   // its front, with a stripe of his second colour
    });
    (S.tents || []).forEach(function (TT) { var gy = Y(TT.y), hi = Y(TT.y + TT.inw * 3.3); TT.bunks.forEach(function (bx) { var px = X(bx + BSH); g.fillStyle = '#6e7360'; g.fillRect(px - 12, hi - 4, 1, gy - hi + 4); g.fillRect(px + 12, hi - 4, 1, gy - hi + 4); g.fillStyle = '#9aa088'; g.fillRect(px - 12, hi - 4, 1, 1); g.fillRect(px + 12, hi - 4, 1, 1); }); });   // the bunk beds' front posts, in front of the men lying on them
    list.forEach(function (q) {   // the injured, on their bunks: every so often one of them gives a thumbs-up (the elbow bends and the forearm comes up, then the thumb)
      if (!q.a.ir) return; var hh = hash((q.a.who && q.a.who.name || '') + 'th') % 1000 / 1000, ph = (t * 0.3 + hh * 3) % 9; if (typeof window !== 'undefined' && window.__thAll) ph = 0.8; if (ph > 1.5 || hh > 0.6) return;   // (now and then, and not every man)
      var dS = q.a._dS || 1, hd = -THD * dS, cx = Math.round(X(q.x) + dS * 9), sx = cx + hd * 18, sy = Math.round(Y(q.y)) - 6,   /* (the sprite lies from his feet at cx back to his helmet: the arm comes off his chest, just below the shoulder pads) */ sk = (q.a.kit && q.a.kit.skin) || '#c68642', sh = q.a.kit ? q.a.kit.shirt : '#888888';
      var k1 = clamp(ph / 0.3, 0, 1) * clamp((1.5 - ph) / 0.25, 0, 1), k2 = clamp((ph - 0.35) / 0.15, 0, 1) * clamp((1.3 - ph) / 0.15, 0, 1);   // k1: the arm up (and back down), k2: the thumb
      if (k1 <= 0) return; g.globalAlpha = 1; g.filter = 'none'; var ua = Math.round(4 * k1), ex = sx, ey = sy - ua, fl = Math.round(3 * k1), fx = ex + hd * fl, fy = ey - fl;   // the upper arm straight up off his chest, the elbow bent, the forearm angled up and toward his head
      var px = function (c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }, OL = '#0a0a12';
      px(OL, sx - 1, ey - 1, 3, ua + 2); for (var fi = 0; fi <= fl; fi++) px(OL, ex + hd * fi - 1, ey - fi - 1, 3, 3);   // a dark outline round the whole arm
      var tx = hd > 0 ? fx - 2 : fx + 2, tl = Math.round(2 * k2);   // the thumb comes up off the back edge of a sideways fist (not the middle of it: that reads as the wrong finger)
      px(OL, fx - 3, fy - 3, 7, 5); if (k2 > 0) px(OL, tx - 1, fy - 3 - tl, 3, tl + 1);
      px(sh, sx, ey, 1, ua + 1); for (fi = 0; fi < fl; fi++) px(sh, ex + hd * fi, ey - fi, 1, 1);   // the sleeve, then the bare forearm
      px(sk, fx - 2, fy - 2, 5, 3); px(shade(sk, .7), fx - 2, fy - 1, 5, 1); px(shade(sk, .7), fx - 2, fy, 5, 1); px(shade(sk, .55), hd > 0 ? fx + 2 : fx - 2, fy - 1, 1, 2);   // the fist, side on: the curled fingers in rows
      if (k2 > 0) px(sk, tx, fy - 2 - tl, 1, tl + 1);   // the thumb, up
    });
    GAIT = null; NOSH = false;
    if (hq0 && t > (S.snap || 0) + 0.15 && !S.vf) {   // the man with the ball, by his card and his day: a burner (93+ speed) in the open trails speed lines; a man ON FIRE (his third touchdown of the game coming) trails flames
      var hqF = list.filter(function (q) { return q.a === hq0; })[0], HT = S.hud && S.hud.hot, hp1 = S.hud && S.hud.ppl, hw1 = hq0.noFant ? hq0.who : hp1 && hq0.role && hp1[hq0.role], rt1 = (hw1 && hw1.rt) || hq0.rt || {};
      if (hqF) { var pa1 = where(S, hq0, t - 0.1), pb1 = where(S, hq0, t), vx1 = (X(pb1.x) - X(pa1.x)), vy1 = (Y(pb1.y) - Y(pa1.y)), vr = Math.sqrt((pb1.x - pa1.x) * (pb1.x - pa1.x) + (pb1.y - pa1.y) * (pb1.y - pa1.y)) / 0.1 * (S.tempo || 1), dl = Math.sqrt(vx1 * vx1 + vy1 * vy1) || 1, ux1 = -vx1 / dl, uy1 = -vy1 / dl, sx1 = Math.round(X(hqF.x)), sy1 = Math.round(Y(hqF.y)), ga1 = g.globalAlpha;
        var fire = HT && HT.n >= 2 && hw1 && hw1.name && String(hw1.name).toLowerCase() === String(HT.name || '').toLowerCase();
        if (fire && vr > 1.5) { for (var fz = 0; fz < 9; fz++) { var fk = (fz + (t * 30 % 1)) / 9, fl = 3 + fk * 16, jit = Math.sin(t * 40 + fz * 2.1) * 2; g.globalAlpha = ga1 * (1 - fk) * 0.85; g.fillStyle = fk < .3 ? '#fff3a0' : fk < .6 ? '#ffb21e' : '#ff4a1a';
            g.fillRect(Math.round(sx1 + ux1 * fl - uy1 * jit) - 1, Math.round(sy1 - 7 + uy1 * fl + ux1 * jit - fk * 4), fk < .5 ? 3 : 2, fk < .5 ? 3 : 2); } }
        else if ((rt1.spd || 0) >= 93 && vr > 8.2) { g.fillStyle = '#ffffff'; for (var sl1 = 0; sl1 < 3; sl1++) { var off = (sl1 - 1) * 4, ln1 = 8 + ((Math.floor(t * 20) + sl1) % 3) * 3; g.globalAlpha = ga1 * 0.55; for (var sp1 = 0; sp1 < ln1; sp1 += 1) g.fillRect(Math.round(sx1 + ux1 * (8 + sp1) - uy1 * off), Math.round(sy1 - 6 + uy1 * (8 + sp1) + ux1 * off), 1, 1); } }
        g.globalAlpha = ga1; }
    }
    if (hq0 && t > (S.snap || 0) + 0.05 && !(S.sting != null && t > S.sting && !(S.vf && t > S.vf.cut))) {   // (not while the score sting is up: it names him already, and the chip would sit on it) whoever has the ball wears his name: first initial and surname, in white, under his feet
      var hp0 = S.hud && S.hud.ppl, hw = hq0.noFant ? (hq0.who || null) : hp0 && (hq0.role && hp0[hq0.role] || (hq0.o && hq0.pos === 'qb' && hp0.qb)), hn = hw && initName(hw.name), hqq = list.filter(function (q) { return q.a === hq0; })[0];
      if (hn && hqq && RP.tag) {   // on a dark chip, at the size picked in the settings (small by default); red if his points go to the other side
        var nk2 = Math.max(1, RP.tag - (hn.length > 10 && RP.tag > 1 ? 1 : 0)), lw = hn.length * 6 * nk2, lx0 = clamp(Math.round(X(hqq.x)), lw / 2 + 4, W - lw / 2 - 4), ly0 = Math.min(Math.round(Y(hqq.y)) + 6, H - 26 - 5 * nk2), ga0 = g.globalAlpha;
        g.globalAlpha = ga0 * 0.62; g.fillStyle = '#05060f'; g.fillRect(lx0 - lw / 2 - 3, ly0 - 2, lw + 5, 5 * nk2 + 4); g.globalAlpha = ga0;
        textOutlined(g, hn, lx0, ly0, nk2, hq0.opp ? '#ff8a80' : '#ffffff');
      }
    }
    if (RP.view !== 'clean' && !S.posts && S.snap != null && (LEGS === S || !LEGS && t > S.snap && list.some(function (q) { return q.a.opp; }))) {   // once a visit: what the red glow means, on the first play that has one
      LEGS = S; var lk = t - S.snap; if (lk >= 0 && lk < 4.5) { var la = Math.min(1, lk / 0.3, (4.5 - lk) / 0.5), ga1 = g.globalAlpha; g.globalAlpha = ga1 * la; g.fillStyle = '#05060f'; g.globalAlpha = ga1 * la * 0.7; g.fillRect(W / 2 - 112, 41, 224, 10); g.globalAlpha = ga1 * la; textOutlined(g, 'RED GLOW = POINTS FOR THE OTHER SIDE', W / 2, 43, 1, '#ff8a80'); g.globalAlpha = ga1; }
    }
    if (S.hud && S.hud.season && !(S.hud.wx && S.hud.wx.dome)) seasonFx(g, S, t, X, Y, list);   // the time of year, in the air
    if (RP.art) routeArt(g, S, t, X, Y);   // the play art, over everyone (the viewer's ART switch)
    if (S.posts) posts();
    sideline(g, S, t, X, Y);
    // the ball: a shadow on the grass and the ball above it by its height
    var tf0 = S.thr ? S.ball.fly.filter(function (f) { return f[5] === RELEASE; })[0] : null, thr = tf0 ? { t0: Math.max(0, tf0[0] - 0.55), t1: tf0[0] + 0.35, a: holdAt(S.ball, tf0[0] - 1e-3) } : null;   // the throw is the flight that leaves the hand at release height
    if (thr && thr.a && t >= thr.t0 && t <= thr.t1 && !(RP.pv && S.pv)) {   // the passer, marked from his set to just after the release: a pulsing ring on the grass and a bobbing arrow over his head
      var tw = where(S, thr.a, t), tk0 = (t - thr.t0) / (thr.t1 - thr.t0), tx = Math.round(X(tw.x)), ty = Math.round(Y(tw.y)), pr = 9 + Math.round(Math.sin(t * 14) * 1.5), ta0 = tk0 > .8 ? (1 - tk0) / .2 : 1, ga = g.globalAlpha;
      g.globalAlpha = ga * ta0; g.fillStyle = '#ffd23f';
      for (var ra = 0; ra < 40; ra++) { var an2 = ra / 40 * Math.PI * 2; g.fillRect(Math.round(tx + Math.cos(an2) * pr), Math.round(ty + 1 + Math.sin(an2) * pr * 0.38), 2, 2); }
      var ay0 = ty - 44 + Math.round(Math.sin(t * 12) * 2); g.fillStyle = '#000'; g.fillRect(tx - 6, ay0 - 1, 13, 2); g.fillRect(tx - 5, ay0 + 1, 11, 1); g.fillRect(tx - 4, ay0 + 2, 9, 1); g.fillRect(tx - 3, ay0 + 3, 7, 1); g.fillRect(tx - 2, ay0 + 4, 5, 1); g.fillRect(tx - 1, ay0 + 5, 3, 1); g.fillRect(tx, ay0 + 6, 1, 1);
      g.fillStyle = '#ffd23f'; g.fillRect(tx - 5, ay0, 11, 1); g.fillRect(tx - 4, ay0 + 1, 9, 1); g.fillRect(tx - 3, ay0 + 2, 7, 1); g.fillRect(tx - 2, ay0 + 3, 5, 1); g.fillRect(tx - 1, ay0 + 4, 3, 1); g.fillRect(tx, ay0 + 5, 1, 1);
      g.globalAlpha = ga;
    }
    drawBallAt(g, S, t, b, X, Y);   // (still drawn over him when it is in the far arm: the ball is the one thing the eye must never lose)
    impactFX(g, S, t, X, Y);
    (S.hits || []).forEach(function (e) {   // the impact: a starburst at the pads
      var k = (t - e.t) / 0.28; if (k < 0 || k > 1) return; var cx = Math.round(X(e.x)), cy = Math.round(Y(e.y)) - 9;
      g.fillStyle = k < 0.5 ? '#fffbe0' : '#ffd23f'; for (var q = 0; q < 8; q++) { var an = q * Math.PI / 4, r0 = 2 + k * 3, r1 = 4 + k * 8; for (var rr2 = r0; rr2 < r1; rr2 += 1) g.fillRect(Math.round(cx + Math.cos(an) * rr2), Math.round(cy + Math.sin(an) * rr2 * 0.8), 1, 1); }
    });
    // dust puffs where a tackle lands
    S.fx.forEach(function (e) {
      var k = (t - e.t) / (e.s ? 0.4 : 0.55); if (k < 0 || k > 1) return;
      if (e.s) { for (var q2 = 0; q2 < 6; q2++) { var a2 = q2 * 1.05 + 0.4, r2 = 0.3 + k * 1.3; g.fillStyle = q2 % 2 ? '#c9bf9c' : '#7a6a3a'; g.fillRect(Math.round(X(e.x + Math.cos(a2) * r2)), Math.round(Y(e.y) - 1 - Math.abs(Math.sin(a2)) * (2 + k * 5) * (1 - k * .6)), k < .5 ? 2 : 1, k < .5 ? 2 : 1); } return; }   // a plant foot tearing up turf on a hard cut
      for (var q = 0; q < 9; q++) { var an = q * 0.7 + 0.3, r = k * 4.2 * (0.6 + (q % 3) * 0.25); g.fillStyle = k < 0.5 ? '#e9e2c6' : '#c9bf9c'; g.fillRect(Math.round(X(e.x + Math.cos(an) * r)), Math.round(Y(e.y) - 4 - Math.abs(Math.sin(an)) * r * SY * 0.9), k < 0.6 ? 3 : 2, k < 0.6 ? 3 : 2); }
    });
    }
    var oe = [S.tkT, S.down && S.down.t, S.tdT, S.scoreT].filter(function (v) { return typeof v === 'number' && v > (S.snap || 0); }).reduce(function (a, v) { return Math.min(a, v); }, S.end) + 0.35; oe = S.end + 0.3;   // the call stays up for the whole play (and its closing hold)
    var crY = H - 12 - 7;
    var barOnly = RP.speed >= 1.5 || RP.view !== 'coach';   // (fast, or any view but coach (the big panel is Coach's alone): the call only as the slim bar along the bottom, never the big panel in the middle)
    if ((RP.desc || RP.view === 'clean') && t >= 0 && t <= oe && (!S.posts || S.real) && !(S.vf && t > S.vf.cut)) {   // the situation, as a broadcast would put it: down and distance, the spot, the look
      var RLo = S.real, dd = '';
      if (RLo && RLo.dn) { var ON = ['', '1ST', '2ND', '3RD', '4TH'][RLo.dn], sp = RLo.ydl > 50 ? 'OWN ' + (100 - RLo.ydl) : RLo.ydl === 50 ? 'MIDFIELD' : 'OPP ' + RLo.ydl; dd = ON + ' & ' + (RLo.ydl <= RLo.tg ? 'GOAL' : RLo.tg) + ' - ' + sp; }
      var al = t > oe - 0.3 ? clamp((oe - t) / 0.3, 0, 1) : 1;
      if (S.hud && S.hud.otf && S.hud.cap !== false && (S.snap || 0) > 0.4 && t > (S.snap || 0) + 0.5) { var bk9 = S.sting != null ? S.sting - 0.2 : S.scoreT != null ? S.scoreT : S.end - 1; al *= 1 - clamp((t - bk9) / 0.3, 0, 1); }   // (the call's bar steps aside when the ON FIELD boards come back up over it)
      g.globalAlpha = al;
      var sm = false, nl = (dd ? 1 : 0) + (S.formation ? 1 : 0) + (S.shell ? 1 : 0) + (S.hud && S.hud.drv ? 1 : 0), lh = sm ? 15 : 9;   // a small screen: the down and distance alone, twice the size (the play-call lines would be a smudge)
      var sh0 = nl ? 14 : 0, by0 = H - 12 - sh0;   // in play it is one slim line along the bottom (the call), small helmets at its ends: the field stays the picture   // tall enough for the helmets at each end to show whole   // along the bottom, just above the score bug, so the play itself has the screen
      // while the offense gets set the whole call sits big across the top of the field (over the far sideline, clear of the formation and its play art), so the eye starts in one place; at the snap it settles into the bar along the bottom
      var sn9 = S.snap || 0, kk = sn9 > 0.4 && nl && !barOnly ? clamp((t - sn9) / 0.35, 0, 1) : 1; kk = kk * kk * (3 - 2 * kk);
      // in the middle the panel hugs its words (narrower, helmets close in) and the words are big; as it drops to the bar they shrink and it spreads edge to edge
      var big = kk < 0.5, MX = 300, ln = [], hwA = S.offT && S.defT ? Math.round((helmetIcon(hT(S, 1)).width || 46) * 1.6) + 14 : 6, avail = W - 42 - 2 * hwA, fit = function (str, mx) { for (var z = mx; z > 1; z--) if (str.length * 6 * z <= avail) return z; return 1; };   // each line as big as fits between the helmets, never under them
      var MD = RLo && (RLo.dn === 3 || RLo.dn === 4) && S.snap && t < S.snap + 0.45 ? RLo.dn : 0;   // a money down: the call panel itself becomes the third-down plate (amber) or the fourth-down one (red, hazard stripes), one plate instead of two stacked
      if (dd) ln.push([dd, MD === 4 ? (Math.floor(t * 7) % 2 ? '#ffffff' : '#ff6a5a') : MD === 3 ? '#ffb21e' : '#ffffff', fit(dd, 2)]); if (S.formation && !sm) { var fm = S.formation.slice(0, Math.max(42, Math.floor(avail / 6))); ln.push([fm, '#9fd0ff', 1]); /* (one size every play: down and distance is the headline) */ } if (S.shell && !sm) ln.push([('D: ' + S.shell).slice(0, 42), '#ffd27a', 1]); if (S.hud && S.hud.drv && !sm) ln.push([String(S.hud.drv).slice(0, 42), '#9fe8b0', 1]);   // where this snap sits in its drive
      if (!big) ln = ln.filter(function (l) { return l[1] === '#9fd0ff'; }).concat(ln.length && !ln.some(function (l) { return l[1] === '#9fd0ff'; }) ? [ln[0]] : []).slice(0, 1);   // in the bar: the call alone (down and distance are in the score bug below it)   // the offence's call is the biggest line; down and distance next, the defence's look small
      var midH = ln.reduce(function (a, l) { return a + 7 * l[2] + 4; }, 0) + 6, tw = ln.reduce(function (a, l) { return Math.max(a, l[0].length * 6 * l[2]); }, 0), hs = 1.6 - 1.18 * kk;
      var hO0 = S.offT && S.defT && nl ? helmetIcon(hT(S, 1)) : null, hwM = hO0 ? Math.round(hO0.width * 1.6) : 0, wMid = Math.min(W - 40, Math.max(230, tw + 2 * (hwM + 12)));
      var shP = Math.max(midH, S.offT && S.defT ? Math.round(24 * 1.6) + 8 : 0), PY0 = Math.round(HH + (H - 12 - HH) * 0.72 - shP),   /* (low on the field, just above the ON FIELD boards, where the eye already is) */ shC = Math.round(shP + (sh0 - shP) * kk), byC = Math.round(PY0 + (by0 - PY0) * kk), wC = Math.round(wMid + (W - wMid) * kk), px0 = (W - wC) >> 1;
      if (nl) { g.fillStyle = MD === 4 && kk < .5 ? '#3a0a0ad0' : '#0a0a12b0'; g.fillRect(px0, byC, wC, shC); if (kk > .5) crY = byC - 7;
        if (MD && kk < .5) { S._mdPanel = t; if (MD === 4) { for (var hz = 0; hz < wC; hz += 6) { g.fillStyle = (Math.floor((hz + t * 30) / 6)) % 2 ? '#ffd23f' : '#161616'; g.fillRect(px0 + hz, byC, Math.min(6, wC - hz), 2); g.fillRect(px0 + hz, byC + shC - 2, Math.min(6, wC - hz), 2); } } else { g.fillStyle = '#ffb21e'; g.fillRect(px0, byC, wC, 2); g.fillRect(px0, byC + shC - 2, wC, 2); g.fillRect(px0, byC, 2, shC); g.fillRect(px0 + wC - 2, byC, 2, shC); } } }
      var lyc = byC + Math.max(3, (shC - (big ? midH - 6 : ln.length * lh)) >> 1);
      ln.forEach(function (l) { var sc9 = big ? l[2] : 1; text(g, l[0], W / 2, lyc, sc9, l[1], true, true); lyc += big ? 7 * sc9 + 4 : lh; });
      if (S.offT && S.defT && nl) { var hO = helmetIcon(hT(S, 1)), hD = helmetIcon(hT(S, 0)), hw = Math.round(hO.width * hs), hh = Math.round(hO.height * hs), hy0 = byC + Math.max(1, (shC - hh) >> 1); g.imageSmoothingEnabled = false; g.drawImage(hO, px0 + 3, hy0, hw, hh); if (hD.lf) g.drawImage(hD.lf, px0 + wC - 3 - hw, hy0, hw, hh); else { g.save(); g.translate(px0 + wC - 3, hy0); g.scale(-1, 1); g.drawImage(hD, 0, 0, hw, hh); g.restore(); } }   // both teams' helmets at the ends of the call
      g.globalAlpha = 1;
    }
    if (RP.desc && S.tkName && t >= S.tkT && t < S.end) { var tl = 'TACKLE: ' + S.tkName; g.fillStyle = '#0a0a12b0'; g.fillRect(0, H - 23, W, 10); text(g, tl.slice(0, 40), W / 2, H - 21, 1, '#ffffff', true, true); }   // who made it, for real
    // the broadcast bars: the game up top, then the fantasy matchup, with this play's points counting up when it scores
    // the manager's bar and the matchup up top; the game's score bug (score, clock, down and distance) along the bottom
    g.fillStyle = '#0a0a12e8'; g.fillRect(0, 0, W, 12); g.fillStyle = '#ffd23f'; g.fillRect(0, HH, W, 1);
    g.fillStyle = '#0a0a12e8'; g.fillRect(0, H - 12, W, 12); g.fillStyle = '#ffd23f'; g.fillRect(0, H - 12, W, 1);
    g.save(); g.translate(0, H - 11);
    var RB0 = S.real, tg = Math.max(0, t);
    if (RB0 && RB0.sc && RB0.ho) {   // the real game, as a broadcast bug: both scores (the play's own points land when it scores), the clock, down and distance
      var after = RB0.sc1 && tg >= (S.scoreT != null ? S.scoreT : S.end) , scn = after ? RB0.sc1 : RB0.sc, chg = after && tg < S.scoreT + 1.6;
      var tcol = function (tm) { var c = colors(tm); return c && c[0] || '#888'; }, TMS = [[RB0.aw, scn[1], RB0.sc[1]], [RB0.ho, scn[0], RB0.sc[0]]];
      var ORD = ['', '1ST', '2ND', '3RD', '4TH'][RB0.dn] || '', dd2 = RB0.fg ? (RB0.y + ' YD FG') : RB0.dn ? ORD + ' & ' + (RB0.ydl <= RB0.tg ? 'GOAL' : RB0.tg) : '';
      var clk = 'Q' + RB0.q + ' ' + String(RB0.c || '').replace(/^0/, ''), possT = RB0.o, FBG = S.hud && S.hud.fb;
      if (FBG) {   // the Fantasy Bowl: the two managers and their fantasy points, the Fantasy Bowl's own quarter and clock, the arrow on whoever has the ball
        var f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); }, sA = after ? FBG.s1 : FBG.s0;
        TMS = [[FBG.a[0], f1(sA[0]), f1(FBG.s0[0])], [FBG.b[0], f1(sA[1]), f1(FBG.s0[1])]];   // (the same order as every card: the first manager on the left)
        tcol = function (nm) { return nm === FBG.a[0] ? FBG.a[1] : FBG.b[1]; }; clk = FBG.q + ' ' + FBG.c; possT = FBG.poss;
        if (S.vf && tg >= S.vf.t0) { var vs = Math.max(0, Math.ceil(S.vf.from * (1 - clamp((tg - S.vf.t0) / Math.max(.1, S.vf.t1 - S.vf.t0), 0, 1)))); clk = (vs ? 'Q4 ' : 'FINAL ') + Math.floor(vs / 60) + ':' + ('0' + vs % 60).slice(-2); dd2 = ''; }   // the clock running out
      }
      // all of it centred, where the eye is: the score, then the clock, then down and distance
      var sw0 = TMS.reduce(function (w, z) { return w + 5 + String(z[0]).length * 6 + 2 + String(z[1]).length * 6 + 2 + 7; }, 0) - 7;
      var tot = sw0 + 10 + clk.length * 6 - 1 + (dd2 ? 10 + dd2.length * 6 - 1 : 0), x0 = Math.round((W - tot) / 2);
      if (FBG) S._barX = {};
      TMS.forEach(function (z, zi) {
        if (FBG) S._barX[z[0] === FBG.a[0] ? 'a' : 'b'] = [x0, 5 + String(z[0]).length * 6 + 2 + String(z[1]).length * 6];   // where each manager sits in the bar: his ON FIELD board goes right above him
        g.fillStyle = tcol(z[0]); g.fillRect(x0, 2, 3, 8); var poss = possT === z[0];
        text(g, z[0], x0 + 5, 3, 1, '#ffffff', false, true); x0 += 5 + String(z[0]).length * 6 + 2;
        var flash = chg && z[1] !== z[2] && Math.floor(tg * 6) % 2 === 0;
        if (flash) { g.fillStyle = '#ffd23f'; g.fillRect(x0 - 1, 1, String(z[1]).length * 6 + 1, 10); }
        text(g, String(z[1]), x0, 3, 1, flash ? '#0a0a12' : '#ffffff', false, true); x0 += String(z[1]).length * 6 + 2;
        if (poss) { g.fillStyle = '#ffd23f'; g.fillRect(x0, 5, 1, 3); g.fillRect(x0 + 1, 6, 1, 1); } if (!zi) x0 += 7;
      });
      g.fillStyle = '#ffffff44'; g.fillRect(x0 + 4, 3, 1, 7); x0 += 10;
      text(g, clk, x0, 3, 1, '#ffd23f', false, true); x0 += clk.length * 6 - 1;
      if (dd2) { g.fillStyle = '#ffffff44'; g.fillRect(x0 + 4, 3, 1, 7); x0 += 10; g.fillStyle = RB0.dn >= 3 && !RB0.fg ? '#c43c3c' : '#2a3a5a'; g.fillRect(x0 - 2, 1, dd2.length * 6 + 3, 10); text(g, dd2, x0, 3, 1, '#ffffff', false, true); }   // third and fourth down in red
    } else if (S.hud) {   // no real play behind it: the game and the clock, centred like the full bug
      var hl = String(S.hud.l || ''), hr = String(S.hud.r || ''), tw2 = hl.length * 6 - 1 + (hr ? 10 + hr.length * 6 - 1 : 0), x1 = Math.round((W - tw2) / 2);
      text(g, hl, x1, 3, 1, '#ffffff', false, true); if (hr) { g.fillStyle = '#ffffff44'; g.fillRect(x1 + hl.length * 6 + 3, 3, 1, 7); text(g, hr, x1 + hl.length * 6 + 9, 3, 1, '#ffd23f', false, true); }
    }
    g.restore();
    var sc = S.hud && S.hud.sc;
    if (sc) {
      var kS = clamp((tg - S.scoreT) / 0.6, 0, 1), va = sc.a0 + (sc.a1 - sc.a0) * kS, vb = sc.b0 + (sc.b1 - sc.b0) * kS, na = String(sc.an).toUpperCase().slice(0, 8), nb = String(sc.bn).toUpperCase().slice(0, 8);
      g.fillStyle = sc.ac; g.fillRect(0, 12, W / 2, 10); g.fillStyle = sc.bc; g.fillRect(W / 2, 12, W / 2, 10);
      var ta = na + ' ' + va.toFixed(2), tb = nb + ' ' + vb.toFixed(2);
      text(g, ta, 4, 15, 1, '#0a0a12', false, true); text(g, tb, W - 4 - (tb.length * 6 - 1), 15, 1, '#0a0a12', false, true);
      var dl = (sc.a1 - sc.a0) || (sc.b1 - sc.b0), onA = Math.abs(sc.a1 - sc.a0) >= Math.abs(sc.b1 - sc.b0);
      if (tg >= S.scoreT && Math.abs(dl) > 0.004) {   // the points, floating off the scorer's score
        var rise = Math.min(1, (tg - S.scoreT) / 0.5), lab = (dl > 0 ? '+' : '') + dl.toFixed(2);
        if (tg < S.scoreT + 2.2) text(g, lab, onA ? 4 + ta.length * 6 + 4 : W - 4 - tb.length * 6 - 4 - lab.length * 6, 15, 1, Math.floor(tg * 6) % 2 && rise < 1 ? '#ffffff' : dl > 0 ? '#14532d' : '#7f1d1d', false, true);
      }
      var d0 = sc.a0 - sc.b0, d1 = sc.a1 - sc.b1;   // a lead change gets its own banner
      if (tg >= S.scoreT + 0.35 && tg < S.scoreT + 1.9 && (d0 > 0.004 && d1 < -0.004 || d0 < -0.004 && d1 > 0.004)) {
        var nm = (d1 > 0 ? na : nb) + ' TAKES THE LEAD!'; g.fillStyle = '#0a0a12d8'; g.fillRect(0, H - 24, W, 12); text(g, nm, W / 2, H - 21, 1, Math.floor(tg * 5) % 2 ? '#ffffff' : '#ffd23f', true);
      } else if (tg >= S.scoreT + 0.35 && tg < S.scoreT + 1.9 && Math.abs(d1) <= 0.004 && Math.abs(d0) > 0.004) { g.fillStyle = '#0a0a12d8'; g.fillRect(0, H - 24, W, 12); text(g, 'ALL TIED UP!', W / 2, H - 21, 1, '#ffd23f', true); }
    }
    if (S.tdT != null && t >= S.tdT) {   // a score: a white flash, then confetti in both teams' colours (a turnover that isn't a score: the flash alone)
      var ct = t - S.tdT, pal = [S.off[0], S.off[1], '#ffd23f', '#ffffff', '#e84a4a'];
      for (var ci = 0; ci < (S.noConf ? 0 : 90); ci++) {
        var cpy = -((ci * 29) % 60) + ct * (45 + (ci % 5) * 12), cpx = (ci * 61 + (ci * ci * 13) % 29) % W + Math.sin(ct * 4 + ci) * 4;
        if (cpy > HH + 2 && cpy < H - 12) { g.fillStyle = pal[ci % pal.length]; g.fillRect(Math.round(cpx), Math.round(cpy), 3, 3); }
      }
      if (ct < 0.15) { g.fillStyle = 'rgba(255,255,255,' + (0.6 * (1 - ct / 0.15)).toFixed(2) + ')'; g.fillRect(0, 0, W, H); }
    }
    downPop(g, S, t, W, HH);
    var tx0 = null, PRS = S.pres != null && S.hud && S.hud.poEnd && t > S.pres; if (RP.desc && !PRS) S.texts.forEach(function (x) { if (t >= x.t && t <= (x.until || 99) && (!tx0 || x.t >= tx0.t)) tx0 = x; });   // one call at a time: the newest replaces the last
    if (tx0) {
      var col = tx0.flash && Math.floor(t * 6) % 2 ? '#ffffff' : tx0.col || '#ffd23f', kx = Math.max(1, Math.min(2, Math.floor((W - 10) / (tx0.s.length * 6)))), age = t - tx0.t;
      if (age < 0.08 && kx > 1) kx--;   // it pops in
      var tw = tx0.s.length * 6 * kx - kx, ty0 = Math.round(HH + (H - 12 - HH) * 0.5), pn = tx0.nmA ? (tx0.nmA.who && tx0.nmA.who.name ? String(tx0.nmA.who.name).replace(/[^A-Za-z0-9'\-. ]+/g, ' ').replace(/\s+(Jr|Sr|II|III|IV|V)\.?$/i, '').trim().toUpperCase().slice(0, 26) : '') : S.hud && S.hud.nm && tx0.big && !tx0.noNm && !/IN THE AIR/.test(tx0.s) ? String(S.hud.nm).toUpperCase().slice(0, 26) : '';
      if (pn) {   // whose play it is, in white above the result: "CAM SKATTEBO" over "4 YD CATCH"
        var kn = 1, nw = pn.length * 6 * kn - kn, bw = Math.max(tw, nw) + 12, nh = kn * 5 + 4;
        g.fillStyle = '#0a0a1299'; g.fillRect(Math.round(W / 2 - bw / 2), ty0 - 4, bw, 5 * kx + 8 + nh); textOutlined(g, pn, W / 2, ty0, kn, '#ffffff'); ty0 += nh;
      } else { g.fillStyle = '#0a0a1299'; g.fillRect(Math.round(W / 2 - tw / 2) - 6, ty0 - 4, tw + 12, 5 * kx + 8); }
      textOutlined(g, tx0.s, W / 2, ty0, kx, col);
      var sl = S.hud && S.hud.sl; if (tx0.res && sl && sl.length) {   // his numbers for the game so far, under the result
        var sw = sl.reduce(function (m, z) { return Math.max(m, z.length); }, 0) * 6, sy0 = ty0 + 5 * kx + 4;
        g.fillStyle = '#0a0a1299'; g.fillRect(Math.round(W / 2 - sw / 2) - 6, sy0 - 1, sw + 12, sl.length * 8 + 3);
        sl.forEach(function (z, i) { textOutlined(g, z, W / 2, sy0 + 2 + i * 8, 1, '#cfe8ff'); });
      }
    }
    var epi = S.vf && t > S.vf.cut && S.hud && S.hud.fbEnd;   // the epilogue: the top line is the result, not the last play
    if (S.hud && S.hud.cap) { g.fillStyle = '#0a0a12'; g.fillRect(0, 0, W, 12); var wh = epi ? 'FINAL' : S.hud.who ? String(S.hud.who).toUpperCase().slice(0, 9) : '', ww = wh ? wh.length * 6 + 7 : 0;
      if (wh) { g.fillStyle = epi ? '#ffd23f' : S.hud.col || '#ffd23f'; g.fillRect(0, 1, ww, 10); text(g, wh, 4, 3, 1, epi ? '#0a0a12' : '#ffffff', false, false); }
      var capS = epi ? S.hud.fbEnd.n + ' WINS THE ' + (S.hud.poT && S.hud.poT.k === 'champ' ? 'CHAMPIONSHIP' : 'RUM BOWL') + ' BY ' + (Math.round(S.hud.fbEnd.mg * 100) / 100).toFixed(2) : S.endCard && S.hud.endc && t >= cardT(S) ? '' : t < (S.scoreT != null ? S.scoreT : S.end * .6) ? revealCap(S, t) : S.hud.cap; text(g, capS.slice(0, Math.floor((W - ww - 8) / 6)), ww + 4, 3, 1, '#ffffff', false, true); }   // the player only until the play ends, then what he did
    if (t >= 0) weather(g, S, t, HH);
    if (RP.call && !S.posts && !S.endCard2) booth(g, S, t);   // the commentary: play-by-play and colour, in a lower third
    if (S.hud && S.hud.mu && S.hud.cap && !S.hud.mu.off && !S.hud.otf) {   // the fantasy scoreboard (Rumble Replay): both managers with their score and win chance as the play starts, updated once it has resulted
      var mu = S.hud.mu, done = t >= (S.scoreT != null ? S.scoreT : S.end * 0.6), my0 = (S.hud.sc ? 22 : 12) + 3 + (S._wxTag ? 11 : 0), rows = [[mu.a, mu.ca, done ? mu.sa2 : mu.sa, done ? mu.pa2 : mu.pa, mu.sa2 - mu.sa, mu.pa2 - mu.pa], [mu.b, mu.cb, done ? mu.sb2 : mu.sb, done ? mu.pb2 : mu.pb, mu.sb2 - mu.sb, mu.pb2 - mu.pb]];
      if (mu.pa != null) {
        var nmW = 0; rows.forEach(function (r) { r[0] = String(r[0] || '').toUpperCase().slice(0, 10); nmW = Math.max(nmW, r[0].length); });
        var bw0 = 4 + nmW * 6 + 6 + 6 * 6 + 5 + 4 * 6 + 5;
        g.fillStyle = '#0a0a12d8'; g.fillRect(3, my0, bw0, 22);
        rows.forEach(function (r, i) {
          var y0 = my0 + 2 + i * 10, sc = (Math.round(r[2] * 10) / 10).toFixed(1), pc = Math.round(r[3]) + '%', gain = done && r[4] > 0.04, wgain = done ? r[5] : 0;
          g.fillStyle = r[1] || '#ffd23f'; g.fillRect(3, my0 + i * 11, 2, 11);
          text(g, r[0], 8, y0, 1, '#ffffff', false, true);
          text(g, sc, 8 + nmW * 6 + 6 + (6 - sc.length) * 6, y0, 1, gain && Math.floor(t * 8) % 2 ? '#ffffff' : '#ffd23f', false, true);
          text(g, pc, 8 + nmW * 6 + 6 + 36 + 5 + (4 - pc.length) * 6, y0, 1, wgain > 0 ? '#6fe39a' : wgain < 0 ? '#ff7a6a' : '#9fd0ff', false, true);
        });
      }
    }
    if (S.fkz && S.hud && S.hud.fb && t >= 0 && !(S.vf && t > S.vf.cut) && !(S.pres != null && S.hud.poEnd && t > S.pres)) {   // who has the ball, always: his helmet, his name, and an arrow the way he is going (it changes each quarter)
      var ga9 = g.globalAlpha, sn9 = S.snap != null ? S.snap : 0.6, fd9 = t < sn9 ? 1 : Math.max(S.hud.q45 || S.hud.quick ? 0.75 : 0.3, 1 - (t - sn9) / 0.4);   // the tag dims once the ball is snapped, and gets out of the way of anyone coming into that corner
      var nr9 = S.actors && S.actors.some(function (a) { if (a.bench || a.reel || (a.tIn != null && t < a.tIn) || (a.tOut != null && t > a.tOut)) return false; var p9 = where(S, a, t); if (!p9) return false; var sx = X(p9.x), sy = Y(p9.y); return sx > W - 150 && sy < HH + 62; });
      S.tagA = Math.max(nr9 ? 0 : fd9, Math.min(fd9, (S.tagA != null ? S.tagA : 1) - 0.08)); if (nr9) S.tagA = Math.max(0, (S.tagA || 0) - 0.12); g.globalAlpha = ga9 * S.tagA;
      var pn9 = String(S.fkn && S.fkn[0] || '').toUpperCase().slice(0, 8) + ' BALL' + (S.hud.drv0 && S.hud.drv0.n ? ' \u00b7 DRIVE ' + S.hud.drv0.n : ''), hI = helmetIcon(S.fkz[0]), hw9 = hI && hI.width ? Math.round(hI.width * .5) : 0, hh9 = hI && hI.height ? Math.round(hI.height * .5) : 0, aw = 14, bw9 = hw9 + 6 + pn9.length * 6 + 6 + aw + 6, bx9 = W - 4 - bw9, by9 = HH + 3, oc9 = (colors(S.fkz[0]) || ['#ffd23f'])[0], dr9 = S.flip ? -1 : 1;
      g.fillStyle = '#0a0a12d0'; g.fillRect(bx9, by9, bw9, 14); g.fillStyle = oc9; g.fillRect(bx9, by9, 2, 14); g.fillRect(bx9, by9 + 13, bw9, 1);
      if (hw9) { g.imageSmoothingEnabled = false; g.drawImage(hI, bx9 + 4, by9 + 7 - hh9 / 2, hw9, hh9); }   // (never mirrored: the letters on it must read)
      text(g, pn9, bx9 + hw9 + 8, by9 + 5, 1, '#ffffff', false, true);
      if (S.hud.drv0 && S.hud.drv0.y != null) {   // the drive tracker: the whole field in miniature, his drive shaded from where it started to where the ball is, pointing his way
        var DV = S.hud.drv0, fw = bw9 - 4, fx0 = bx9 + 2, fy0 = by9 + 15, ez = 5, pyd = (fw - ez * 2) / 100, gx = dr9 > 0 ? fx0 + fw - ez : fx0 + ez, YX = function (yd) { return Math.round(gx - dr9 * yd * pyd); };
        g.fillStyle = '#0a0a12d0'; g.fillRect(bx9, fy0 - 1, bw9, 10); g.fillStyle = '#1f6b34'; g.fillRect(fx0, fy0, fw, 8); g.fillStyle = '#ffffff55'; g.fillRect(fx0, fy0, ez, 8); g.fillRect(fx0 + fw - ez, fy0, ez, 8);
        g.fillStyle = '#ffffff40'; for (var yt = 10; yt < 100; yt += 10) g.fillRect(YX(yt), fy0 + (yt === 50 ? 0 : 2), 1, yt === 50 ? 8 : 4);
        var sx9 = YX(DV.s != null ? DV.s : DV.y), cx9 = YX(DV.y); var cz9 = colors(S.fkz[0]) || []; g.fillStyle = lum(oc9) > .22 ? oc9 : lum(cz9[1] || '#000') > .22 ? cz9[1] : '#ffffff'; g.fillRect(Math.min(sx9, cx9), fy0 + 2, Math.max(1, Math.abs(cx9 - sx9)), 4);
        g.fillStyle = '#ffffff'; g.fillRect(sx9, fy0, 1, 8); g.fillStyle = '#ffd23f'; g.fillRect(cx9 - 1, fy0 - 1, 3, 10); g.fillStyle = '#7a4a22'; g.fillRect(cx9 - 1 + dr9, fy0 + 3, 2, 2);   // start (white), the ball (gold)
      }
      var ax = bx9 + bw9 - aw - 4, ay = by9 + 7; g.fillStyle = '#ffd23f'; g.fillRect(ax, ay - 1, aw - 4, 3); for (var ai = 0; ai < 4; ai++) g.fillRect(dr9 > 0 ? ax + aw - 5 + ai : ax - 4 + 3 - ai + 4 - 4, ay - 3 + ai, 1, 7 - ai * 2);   // the arrow
      g.globalAlpha = ga9;
    }
    // (the score sting and the banners go over the players, not under them)
    if (S.hud && S.hud.hot && S.hud.hot.n >= 1 && S.tdT != null && t > S.tdT + 0.25 && t < S.tdT + 2.2 && !(S.sting != null && t > S.sting)) {   // momentum: his second touchdown of the game is HEATING UP, a third or more is ON FIRE
      var hn5 = S.hud.hot.n >= 2, hl5 = (hn5 ? 'ON FIRE' : 'HEATING UP'), hk5 = Math.min(1, (t - S.tdT - 0.25) / 0.15, (S.tdT + 2.2 - t) / 0.3), hy5 = HH + 48, ga5 = g.globalAlpha;
      g.globalAlpha = ga5 * hk5; var hw5 = hl5.length * 12 + 16; g.fillStyle = hn5 ? '#3a0a04e6' : '#2a1a04e6'; g.fillRect(W / 2 - hw5 / 2, hy5, hw5, 20); g.fillStyle = hn5 ? (Math.floor(t * 10) % 2 ? '#ff4a1a' : '#ffb21e') : '#ffb21e'; g.fillRect(W / 2 - hw5 / 2, hy5, hw5, 2); g.fillRect(W / 2 - hw5 / 2, hy5 + 18, hw5, 2);
      text(g, hl5, W / 2, hy5 + 4, 2, hn5 ? '#ffe27a' : '#ffd23f', true, true); text(g, String(S.hud.hot.name || '').toUpperCase() + ' \u00b7 TD #' + (S.hud.hot.n + 1) + ' TODAY', W / 2, hy5 + 24, 1, '#ffffff', true, true); g.globalAlpha = ga5;
    }
    if (S.sting != null && t > S.sting && !(S.pres != null && S.hud.poEnd && t > S.pres) && !(S.vf && t > S.vf.cut)) {   // the score sting: the points going up, the new score, and what it means (the lead, a tie, how far behind)
      var fbS = S.hud.fb, u = t - S.sting, ka = Math.min(1, u / .18, (S.end - t) / .2), f1s = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
      var dA = fbS.s1[0] - fbS.s0[0], dB = fbS.s1[1] - fbS.s0[1], who = Math.abs(dA) >= Math.abs(dB) ? 0 : 1, d = who ? dB : dA, nm = String((who ? fbS.b : fbS.a)[0]).toUpperCase(), col = (who ? fbS.b : fbS.a)[1];
      var lead0 = fbS.s0[0] - fbS.s0[1], lead1 = fbS.s1[0] - fbS.s1[1], sgn = who ? -1 : 1;
      var msg = Math.abs(lead1) < .05 ? 'ALL TIED UP' : sgn * lead1 > 0 && sgn * lead0 <= 0 ? nm + ' TAKES THE LEAD' : sgn * lead1 > 0 ? nm + ' LEADS BY ' + f1s(Math.abs(lead1)) : nm + ' WITHIN ' + f1s(Math.abs(lead1));
      var sw = 300, sx = W / 2 - sw / 2, sy = (H >> 1) - 34, slide = Math.round((1 - Math.min(1, u / .18)) * 20);
      g.globalAlpha = Math.max(0, ka); g.fillStyle = '#0a0a12ee'; g.fillRect(sx, sy + slide, sw, 62); g.fillStyle = col || '#ffd23f'; g.fillRect(sx, sy + slide, sw, 3); g.fillRect(sx, sy + slide + 59, sw, 3);
      text(g, '+' + f1s(d) + ' ' + nm, W / 2, sy + slide + 8, 2, '#ffd23f', true);
      text(g, String(fbS.a[0]).toUpperCase() + ' ' + f1s(fbS.s1[0]) + '   ' + String(fbS.b[0]).toUpperCase() + ' ' + f1s(fbS.s1[1]), W / 2, sy + slide + 28, 1, '#ffffff', true, true);
      text(g, msg, W / 2, sy + slide + 44, 1, /LEAD|TIED/.test(msg) && !/LEADS BY/.test(msg) ? (Math.floor(u * 6) % 2 ? '#ffffff' : '#ffd23f') : '#9fd0ff', true, true);
      g.globalAlpha = 1;
    }
    if (S.hud && S.hud.fbx && S.hud.fb && !S.pcard && !S.twocard && !S.qcard && S.hud.fbx.close && t > 0.05 && t < (S.snap || 2.5) - 0.15) {   // late and close: the banner says so before the snap
      var fbc = S.hud.fb, mg = Math.abs(fbc.s0[0] - fbc.s0[1]), cl = (mg < .05 ? 'ALL SQUARE' : 'ONE-SCORE GAME') + (fbc.c ? ' \u00b7 ' + fbc.c + ' LEFT' : ''), cw = cl.length * 6 + 20, ca = Math.min(1, t / .2, ((S.snap || 2.5) - 0.15 - t) / .25), cyy = HH + 66, gac = g.globalAlpha;
      g.globalAlpha = gac * ca; g.fillStyle = 'rgba(40,6,10,.9)'; g.fillRect(W / 2 - cw / 2, cyy, cw, 13); g.fillStyle = Math.floor(t * 4) % 2 ? '#ff3b30' : '#ff8a80'; g.fillRect(W / 2 - cw / 2, cyy, 3, 13); g.fillRect(W / 2 + cw / 2 - 3, cyy, 3, 13);
      text(g, cl, W / 2, cyy + 4, 1, '#ffffff', true, true); g.globalAlpha = gac;
    }
    if (S.hud && S.hud.fbx && S.hud.fb && (S.hud.fbx.lch || S.hud.fbx.tie) && S.scoreT != null && t > S.scoreT + 0.15 && t < S.scoreT + 2.0) {   // the score that flips it
      var fx2 = S.hud.fbx, ll = fx2.tie ? 'ALL SQUARE!' : fx2.win ? String(fx2.lead).toUpperCase() + ' GOES AHEAD!' : String(fx2.lead).toUpperCase() + ' TAKES THE LEAD!', la = Math.min(1, (t - S.scoreT - .15) / .15, (S.scoreT + 2.0 - t) / .3), gal = g.globalAlpha;
      g.globalAlpha = gal * la; textOutlined(g, ll.slice(0, 30), W / 2, HH + 44, 2, fx2.tie ? '#ffffff' : '#ffd23f'); g.globalAlpha = gal;
    }
    if (S.hud && S.hud.otf && S.hud.cap !== false && t >= 0) {   // the ON FIELD boards are for between snaps: up while they line up, out of the way once the ball is live, back when the points land (never over a card)
      var sn0 = S.snap || 0, back0 = S.sting != null ? S.sting - 0.2 : S.scoreT != null ? S.scoreT : S.end - 1, oa = t < sn0 + 0.4 ? clamp((sn0 + 0.05 - t) / 0.3, 0, 1) : clamp((t - back0) / 0.3, 0, 1);   // (gone by the snap, before the call drops into its bar)
      if (oa > 0.02 && !(S.pres != null && S.hud.poEnd && t > S.pres) && !(S.vf && t > S.vf.cut)) { g.globalAlpha = oa; otfPanels(g, S, t); g.globalAlpha = 1; }
    }
    if (S.vf && S.vf.wipe != null && t > S.vf.wipe && t < S.vf.wipe + 0.75) { var wk = 1 - Math.abs(t - S.vf.wipe - 0.375) / 0.375; g.fillStyle = 'rgba(6,8,16,' + clamp(wk * 1.6, 0, 1).toFixed(2) + ')'; g.fillRect(0, 0, W, H); }   // the cut to the last snap
    if (t >= 0) endCard(g, S, t);
    if (S.hud && S.hud.poEnd && S.pres != null && t > S.pres) drawPres(g, S, t - S.pres, S.hud && S.hud.sc ? 22 : 12);   // the playoff ending, over everything
    // scanlines and a vignette: the old arcade look
    g.fillStyle = '#00000012'; for (var sl = 1; sl < H; sl += 2) g.fillRect(0, sl, W, 1);   // light scanlines: the look without the murk
    if (!S.vig) { var vc = document.createElement('canvas'); vc.width = W; vc.height = H; var vg = vc.getContext('2d'), gr = vg.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.38)'); vg.fillStyle = gr; vg.fillRect(0, 0, W, H); S.vig = vc; }
    g.drawImage(S.vig, 0, 0);
    credit(g, crY);
  }
  // the sprite credit, tiny in the bottom right corner: the players and uniforms take their cue from JORDANTAS's football sprite sheets
  // the chain crew on the far sideline (the down box at the line of scrimmage, the stakes and chain to the line to gain) and, on the near sideline at the goal line,
  // an official in stripes who throws both arms up when it is a touchdown or the kick is good
  // third and fourth down get their own pop before the snap: third is the amber money-down plate, fourth is a red hazard-striped one that shakes and says what they are doing about it
  function downPop(g, S, t, W, HH) {
    var RL = S.real; if (!RL || (RL.dn !== 3 && RL.dn !== 4) || !S.snap) return;
    var t0 = 0.1, t1 = S.snap + 0.45, age = t - t0; if (t < t0 || t > t1) return;
    var four = RL.dn === 4, goal = RL.ydl != null && RL.tg != null && RL.ydl <= RL.tg, lab = (four ? '4TH' : '3RD') + ' & ' + (goal ? 'GOAL' : RL.tg), kx = age < 0.1 ? 2 : 3,
        out = t > t1 - 0.2 ? (t1 - t) / 0.2 : 1, tw = lab.length * 6 * kx - kx, bw = tw + 26, bh = 5 * kx + 14, bx0 = Math.round(W / 2 - bw / 2), by0 = HH + 7,
        sh = four && age < 0.5 ? (Math.floor(age * 40) % 2 ? 1 : -1) * Math.round((0.5 - age) * 6) : 0, slide = Math.round((1 - Math.min(1, age / 0.18)) * -60);
    g.save(); g.globalAlpha = Math.max(0, out);
    if (S._mdPanel === t) { if (four) { var pu0 = 0.1 + 0.08 * (1 + Math.sin(t * 9)); g.fillStyle = 'rgba(200,30,30,' + pu0.toFixed(3) + ')'; g.fillRect(0, HH, 5, 400); g.fillRect(W - 5, HH, 5, 400); } g.restore(); return; }   // the call panel already wears the money-down plate: only the red edge stays
    if (four) { var pu = 0.1 + 0.08 * (1 + Math.sin(t * 9)); g.fillStyle = 'rgba(200,30,30,' + pu.toFixed(3) + ')'; g.fillRect(0, HH, 5, 400); g.fillRect(W - 5, HH, 5, 400); g.fillRect(0, HH, W, 3); }   // a red tint round the edge of the picture
    bx0 += sh + slide;
    g.fillStyle = four ? '#3a0a0aee' : '#0a0a12ee'; g.fillRect(bx0, by0, bw, bh);
    if (four) { for (var i = 0; i < bw; i += 6) { g.fillStyle = (Math.floor((i + t * 30) / 6)) % 2 ? '#ffd23f' : '#161616'; g.fillRect(bx0 + i, by0, Math.min(6, bw - i), 3); g.fillRect(bx0 + i, by0 + bh - 3, Math.min(6, bw - i), 3); } }   // hazard stripes, crawling
    else { g.fillStyle = '#ffb21e'; g.fillRect(bx0, by0, bw, 2); g.fillRect(bx0, by0 + bh - 2, bw, 2); g.fillRect(bx0, by0, 3, bh); g.fillRect(bx0 + bw - 3, by0, 3, bh); }   // an amber frame
    textOutlined(g, lab, bx0 + bw / 2, by0 + 7, kx, four ? (Math.floor(t * 7) % 2 ? '#ffffff' : '#ff6a5a') : '#ffb21e');
    g.restore();
  }
  var DIG = { 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1] };
  function sideline(g, S, t, X, Y) {
    var RL = S.real, tg = RL && RL.tg || 10, dn = RL && RL.dn, fy = Y(S.flip ? 54.4 : -1.1);
    if (S.los != null && !S.posts && S.los > 0 && S.los < 110) {
      var bx = Math.round(X(S.los)), sx2 = Math.round(X(Math.min(110, S.los + tg)));
      if (S.los + tg < 110) { g.fillStyle = '#d9d9d0'; g.fillRect(Math.round(X(S.los + .2)), fy - 3, sx2 - Math.round(X(S.los + .2)), 1); [Math.round(X(S.los + .2)), sx2].forEach(function (px) { g.fillStyle = '#0a0a12'; g.fillRect(px - 1, fy - 9, 3, 10); g.fillStyle = '#f0731a'; g.fillRect(px, fy - 8, 1, 8); g.fillRect(px - 1, fy - 9, 3, 2); }); }   // the stakes and the chain
      g.fillStyle = '#0a0a12'; g.fillRect(bx - 3, fy - 15, 7, 16); g.fillStyle = '#f0731a'; g.fillRect(bx - 2, fy - 14, 5, 6); g.fillStyle = '#d0d0c8'; g.fillRect(bx, fy - 8, 1, 8);   // the down box on its pole
      var gl = DIG[dn]; g.fillStyle = '#0a0a12'; if (gl) for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) if (gl[r] & (4 >> c)) g.fillRect(bx - 1 + c, fy - 13 + r, 1, 1);
    }
    var ox = Math.round(X(S.posts ? 121.5 : 110)), oy = Math.round(Y(S.flip ? (S.posts ? 22.3 : 0.9) : S.posts ? 31 : 52.4)), up = S.td && S.tdT != null && t >= S.tdT + 0.15 && !S.miss;   // the official at the goal line
    g.fillStyle = '#00000040'; g.fillRect(ox - 4, oy, 9, 2);
    g.fillStyle = '#0a0a12'; g.fillRect(ox - 3, oy - 16, 7, 16); if (up) { g.fillRect(ox - 5, oy - 23, 3, 9); g.fillRect(ox + 3, oy - 23, 3, 9); } else { g.fillRect(ox - 5, oy - 12, 3, 7); g.fillRect(ox + 3, oy - 12, 3, 7); }   // outline
    g.fillStyle = '#1a1a1a'; g.fillRect(ox - 2, oy - 6, 2, 5); g.fillRect(ox + 1, oy - 6, 2, 5);   // black pants
    for (var sc = 0; sc < 5; sc++) { g.fillStyle = sc % 2 ? '#111111' : '#f4f4f4'; g.fillRect(ox - 2 + sc, oy - 12, 1, 6); }   // the striped shirt
    var SKN = '#c08a5a'; g.fillStyle = SKN; g.fillRect(ox - 1, oy - 15, 3, 3); g.fillStyle = '#f4f4f4'; g.fillRect(ox - 2, oy - 16, 5, 1);   // face and white cap
    g.fillStyle = '#f4f4f4'; if (up) { g.fillRect(ox - 4, oy - 22, 1, 9); g.fillRect(ox + 4, oy - 22, 1, 9); g.fillStyle = SKN; g.fillRect(ox - 4, oy - 22, 1, 1); g.fillRect(ox + 4, oy - 22, 1, 1); }
    else { g.fillRect(ox - 4, oy - 11, 1, 5); g.fillRect(ox + 4, oy - 11, 1, 5); }
  }
  var MINI = { A: [2, 5, 7, 5, 5], R: [6, 5, 6, 5, 5], T: [7, 2, 2, 2, 2], J: [1, 1, 1, 5, 2], O: [2, 5, 5, 5, 2], D: [6, 5, 5, 5, 6], N: [6, 5, 5, 5, 5], S: [3, 4, 2, 1, 6], I: [7, 2, 2, 2, 7], P: [6, 5, 6, 4, 4] };
  function credit(g, y) {
    var s = 'ART INSPO JORDANTAS', w = s.length * 4 - 1, x0 = W - 3 - w;
    [['#0a0a12aa', 1], ['#ffffffb0', 0]].forEach(function (pass) {
      g.fillStyle = pass[0];
      for (var i = 0; i < s.length; i++) { var gl = MINI[s[i]]; if (!gl) continue; for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) if (gl[r] & (4 >> c)) g.fillRect(x0 + i * 4 + c + pass[1], y + r + pass[1], 1, 1); }
    });
  }

  // time dilation: hit-stop on a collision (the game all but freezes for a few frames so the hit lands), a slow beat through a juke or spin
  // so the eye can follow the cut, on top of the play's own slow motion. [scene seconds affected, speed]
  var HSTOP = { get: [0.1, 0.2], fake: [0.2, 0.3], int: [0.05, 0.14], fum: [0.05, 0.14], truck: [0.05, 0.12], sack: [0.015, 0.1], stiff: [0.03, 0.22], juke: [0.22, 0.45], spin: [0.16, 0.5], cutk: [0.05, 0.4], toe: [0.14, 0.22], dive: [0.08, 0.3], act: [0.18, 0.3], qbhit: [0.04, 0.12], boom: [0.05, 0.1], tkl: [0.03, 0.25] };
  function rateAt(S, t) {
    return 1;   // no slow motion and no hit-stops anywhere: the game always moves at its one speed
    if (S.hud && S.hud.live) return 1;   // a full-game replay runs at normal speed: no slow motion, no hit-stops
    var f = S.slow && t >= S.slow.a && t < S.slow.b ? S.slow.f : 1;
    if (!S.noStop) (S.imp || []).forEach(function (e) { var h = HSTOP[e.k]; if (h && t >= e.t && t < e.t + h[0]) f = Math.min(f, h[1]); });
    return f;
  }
  // viewer switches, shared by every page that plays a pixel replay and remembered between visits: speed and the view. Read on every frame, so a change takes effect
  // at once, mid-play, with no restart. Three views, so one tap gets you what you want to see:
  //   CLEAN  the game alone: no call, no callouts, no art
  //   TV     a broadcast: the call and down and distance, the big callouts, and only the art that tells this play's story (the target's route, the throw, the run)
  //   COACH  everything: every route, the defense's zones, man tethers and blitzes, trails for everyone
  var RP = { speed: 1.25, desc: false, art: 0, view: 'clean', call: false, voice: false }, SPEEDS = [0.5, 1, 1.25, 1.5, 2, 4], VIEWS = ['clean', 'tv', 'coach'], VIEWN = { clean: 'CLEAN', tv: 'TV', coach: 'COACH' };
  RP.pv = true;   // PRIME VISION: the passer's pocket and his eyes, over whichever view is on
  function rpView(v) { RP.view = VIEWS.indexOf(v) >= 0 ? v : 'tv'; RP.desc = RP.view !== 'clean'; RP.art = RP.view === 'coach' ? 2 : RP.view === 'tv' ? 1 : 0; }
  var SPMIN = 0.5, SPMAX = 3, spdOk = function (v) { return typeof v === 'number' && v >= SPMIN && v <= SPMAX; };
  try { var rp0 = JSON.parse(localStorage.getItem('dtf.rp') || '{}'); if (rp0.v !== 6) { if (rp0.v == null || rp0.v < 4) rp0 = { v: 6 }; else { delete rp0.speed; rp0.v = 6; } }   // the default speed is 1.25x, once for everyone (a speed you pick afterwards is kept)
    if (spdOk(rp0.speed)) RP.speed = rp0.speed; RP.pv = rp0.pv !== false; RP.tag = [0, 1, 2, 3].indexOf(rp0.tag) >= 0 ? rp0.tag : 1; RP.call = false; RP.voice = false; rpView(rp0.view || 'clean'); } catch (e) { rpView('clean'); RP.tag = 1; }   // a first-time viewer starts at 1.25x on the clean picture; TV and Coach are one tap away
  function rpSave() { try { localStorage.setItem('dtf.rp', JSON.stringify({ v: 6, speed: RP.speed, view: RP.view, pv: RP.pv, tag: RP.tag, call: RP.call, voice: RP.voice })); } catch (e) { /* private mode */ } try { window.dispatchEvent(new Event('dtf-rp')); } catch (e) { /* old browser */ } }
  var RPACT = null, RPW = { n: 0, t: 0 };   // the replay on screen that the keyboard drives; (RPW: when the overlay strip was last woken)
  function rpKey(e) {
    var a = RPACT; if (!a || !a.bar.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
    var tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
    var k = e.key, did = true;
    if (k === 'r' || k === 'R') a.replay();
    else if (k === ']' || k === '+' || k === '=') a.speed(0.25); else if (k === '[' || k === '-') a.speed(-0.25);
    else if (k === 'v' || k === 'V') a.view(VIEWS[(VIEWS.indexOf(RP.view) + 1) % VIEWS.length]);
    else if (k === '1' || k === '2' || k === '3') a.view(VIEWS[+k - 1]);
    else if (k === 'p' || k === 'P') a.pv();
    else if ((k === 's' || k === 'S') && a.settings) a.settings();
    else if (k === 'Escape' && a.settings && a.setOpen && a.setOpen()) a.settings(false);
    else did = false;
    if (did) e.preventDefault();
  }
  try { window.addEventListener('keydown', rpKey); } catch (e) { /* no window */ }
  // the control strip over every full-size replay: replay, speed, the three views, and a seeker under the picture. Every change flashes a short confirmation on the picture.
  function rpPill(canvas, hk) {
    var par = canvas.parentNode; if (!par) return null;
    [].forEach.call(par.querySelectorAll('.dtf-rp,.dtf-rpsk,.dtf-rpt'), function (n) { n.remove(); });
    if (getComputedStyle(par).position === 'static') par.style.position = 'relative';
    var narrow = canvas.clientWidth < 460, bar = document.createElement('div'); bar.className = 'dtf-rp';
    bar.className = 'dtf-rpbar'; bar.style.cssText = 'position:absolute;top:6px;right:6px;z-index:7;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;align-items:stretch;max-width:calc(100% - 12px);opacity:.8;transition:opacity .15s';
    var toast = document.createElement('div'); toast.className = 'dtf-rpt';
    toast.style.cssText = 'position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);z-index:8;pointer-events:none;padding:8px 12px;background:#0b0f2ae8;border:2px solid #000;box-shadow:inset 2px 2px 0 #ffffff1f,3px 3px 0 #000;opacity:0;transition:opacity .25s';
    var tTm = 0, say = function (m) { toast.innerHTML = ''; toast.appendChild(pxLab(String(m).replace(/[\u21ba\u00d7\u00b7\u266a]/g, function (c) { return { '\u00d7': 'X', '\u00b7': '-' }[c] || ''; }).trim(), '#ffd23f', narrow ? 2 : 3)); toast.style.transition = 'none'; toast.style.opacity = 1; void toast.offsetWidth; toast.style.transition = 'opacity .35s'; clearTimeout(tTm); tTm = setTimeout(function () { toast.style.opacity = 0; }, 650); };
    var BTN = PXBTN, lab = function (b, s, on, icon) { b.innerHTML = ''; b.appendChild(pxLab(s, on ? '#0b0f2a' : '#c8d0f0', 2, icon, on)); b.style.background = on ? (b._on || '#ffd23f') : '#0b0f2a'; };
    var mk = function (lab, title, fn, css) { var b = document.createElement('button'); b.type = 'button'; b.textContent = lab; b.title = title; b.setAttribute('aria-label', title); b.style.cssText = BTN + (css || ''); b.onclick = function (e) { e.stopPropagation(); e.preventDefault(); fn(); }; ['pointerdown', 'touchstart', 'mousedown', 'dblclick'].forEach(function (ev) { b.addEventListener(ev, function (e2) { e2.stopPropagation(); }, { passive: true }); }); return b; };
    var api = {
      bar: bar,
      replay: function () { if (hk && hk.replay) { hk.replay(); say('\u21ba REPLAY'); } },
      speed: function (d, abs) { RP.speed = abs != null ? clamp(Math.round(abs * 4) / 4, SPMIN, SPMAX) : clamp(Math.round((RP.speed + (d || 0.25) * 1) * 4) / 4, SPMIN, SPMAX); rpSave(); say('SPEED ' + RP.speed + '\u00d7'); },
      pv: function () { RP.pv = !RP.pv; rpSave(); say(RP.pv ? 'PRIME VISION \u00b7 POCKET + EYES' : 'PRIME VISION OFF'); },
      view: function (v) { rpView(v); rpSave(); say(VIEWN[RP.view] + (RP.view === 'clean' ? ' \u00b7 NO OVERLAYS' : RP.view === 'tv' ? ' \u00b7 BROADCAST' : ' \u00b7 ALL THE ART')); }
    };
    var SPC = [0.75, 1, 1.25, 1.5, 2, 3], chip = document.createElement('button'); chip.type = 'button'; chip.title = 'Game speed: tap to change'; chip.setAttribute('aria-label', 'Game speed, tap to change');   // the speed, always on screen (the rest of the options fade while it plays)
    chip.style.cssText = PXBTN + ';position:absolute;left:6px;bottom:calc(4.04% + 16px);z-index:6;opacity:.7;min-height:0;padding:2px 6px';
    chip.onclick = function (e) { e.stopPropagation(); var nx = SPC.filter(function (v) { return v > RP.speed + 0.001; })[0]; api.speed(0, nx != null ? nx : SPC[0]); }; ['pointerdown', 'touchstart', 'mousedown', 'dblclick'].forEach(function (ev) { chip.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    par.appendChild(chip);
    var br = mk('\u21ba', 'Replay this play (R)', api.replay);
    var bs = document.createElement('label'); bs.style.cssText = PXBTN + ';cursor:default;gap:6px;padding:3px 7px'; bs.title = 'Game speed ([ and ])';   // the game speed: a slider, 0.5x to 3x in quarter steps
    var bsl = document.createElement('span'), bsr = document.createElement('input'); bsr.type = 'range'; bsr.min = SPMIN; bsr.max = SPMAX; bsr.step = 0.25; bsr.value = RP.speed; bsr.setAttribute('aria-label', 'Game speed');
    bsr.style.cssText = 'width:' + (narrow ? 56 : 84) + 'px;height:14px;margin:0;accent-color:#6fd6ff;cursor:pointer';
    bsr.oninput = function () { api.speed(0, +bsr.value); }; ['pointerdown', 'touchstart', 'mousedown', 'click', 'dblclick'].forEach(function (ev) { bsr.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    bs.appendChild(bsl); bs.appendChild(bsr);
    var seg = document.createElement('div'); seg.style.cssText = 'display:flex;gap:0;box-shadow:2px 2px 0 #000';
    var vb = VIEWS.map(function (v, i) { var b = mk(narrow && v === 'coach' ? 'PRO' : VIEWN[v], { clean: 'Clean: the game alone', tv: 'TV: the call and the key art', coach: 'Coach: every route and the defense' }[v] + ' (' + (i + 1) + ')', function () { api.view(v); }, ';box-shadow:inset 2px 2px 0 #ffffff1f,inset -2px -2px 0 #00000066' + (i ? ';border-left:0;border-left:1px solid #ffffff33' : '')); seg.appendChild(b); return b; });
    var bp = mk(narrow ? 'PV' : 'PRIME', 'Prime Vision: the pocket and the passer\'s eyes (P)', function () { api.pv(); });
    var bg9 = mk('', 'Settings: every option, with a live preview (S)', function () { api.settings(); });
    if (hk && hk.replay) bar.appendChild(br); bar.appendChild(bs); bar.appendChild(seg); bar.appendChild(bp); if (hk && hk.scene) bar.appendChild(bg9);
    // ---- the settings screen: every option in one place, each a row of taps, and the play itself looping in a preview at the top showing exactly what the picks look like
    var SET = null;
    var SROWS = [
      { k: 'speed', n: 'SPEED', o: [[.75, '.75X'], [1, '1X'], [1.25, '1.25X'], [1.5, '1.5X'], [2, '2X'], [3, '3X']], get: function () { return RP.speed; }, set: function (v) { api.speed(0, v); },
        say: function (v) { return v === 1 ? 'REAL TIME' : v < 1 ? 'SLOWED DOWN: EVERY STEP' : v >= 2 ? 'QUICK: A 6-SECOND PLAY IN ' + (6 / v).toFixed(1) + ' S' : 'A LITTLE QUICKER THAN REAL TIME'; } },
      { k: 'view', n: 'VIEW', o: [['clean', 'CLEAN'], ['tv', 'TV'], ['coach', 'COACH']], get: function () { return RP.view; }, set: function (v) { api.view(v); },
        say: function (v) { return { clean: 'JUST THE GAME: THE CALL STAYS SMALL UP TOP', tv: 'BROADCAST: THE CALL AND THE KEY ART', coach: 'ALL THE ART: EVERY ROUTE AND THE DEFENSE' }[v]; } },
      { k: 'pv', n: 'PRIME VISION', o: [[true, 'ON'], [false, 'OFF']], get: function () { return RP.pv; }, set: function (v) { if (RP.pv !== v) api.pv(); },
        say: function (v) { return v ? 'THE POCKET RING AND THE PASSER\'S EYES' : 'NO POCKET RING OR SIGHT LINE'; } },
      { k: 'tag', n: 'NAME TAG', o: [[0, 'OFF'], [1, 'S'], [2, 'M'], [3, 'L']], get: function () { return RP.tag; }, set: function (v) { RP.tag = v; rpSave(); say('NAME TAG ' + ['OFF', 'SMALL', 'MEDIUM', 'LARGE'][v]); },
        say: function (v) { return v ? 'THE BALL CARRIER\'S NAME UNDER HIS FEET, ' + ['', 'SMALL', 'MEDIUM', 'LARGE'][v] : 'NO NAME UNDER THE BALL CARRIER'; } }
    ];
    function setOpen() {
      if (SET || !hk || !hk.scene) return; var S0 = hk.scene(); if (!S0) return; if (hk.hold) hk.hold(1);
      var ov = document.createElement('div'); ov.className = 'dtf-rpset'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Replay settings');
      ov.style.cssText = 'position:absolute;inset:0;z-index:9;background:#060814f0;display:flex;align-items:center;justify-content:center;overflow:auto;padding:8px;box-sizing:border-box';
      ['pointerdown', 'touchstart', 'mousedown', 'click', 'dblclick'].forEach(function (ev) { ov.addEventListener(ev, function (e) { e.stopPropagation(); if (ev === 'click' && e.target === ov) setClose(); }, { passive: ev !== 'click' }); });
      var box = document.createElement('div'), wide = par.clientWidth >= 560; box.style.cssText = 'display:flex;flex-direction:' + (wide ? 'row' : 'column') + ';gap:12px;align-items:' + (wide ? 'center' : 'stretch') + ';max-width:100%;background:#0b0f2a;border:2px solid #000;box-shadow:inset 2px 2px 0 #ffffff1f,3px 3px 0 #000;padding:10px';
      var left = document.createElement('div'); left.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:center;min-width:0';
      var pv = document.createElement('canvas'); pv.width = W; pv.height = H; pv.className = 'pxl'; pv.style.cssText = 'display:block;width:' + (wide ? Math.min(330, par.clientWidth * .48) : Math.min(300, par.clientWidth - 40)) + 'px;aspect-ratio:' + W + '/' + H + ';image-rendering:pixelated;border:2px solid #000;background:#0b0f2a';
      var cap = document.createElement('div'); cap.style.cssText = 'min-height:12px;display:flex;justify-content:center;max-width:' + pv.style.width;
      left.appendChild(pv); left.appendChild(cap);
      var right = document.createElement('div'); right.style.cssText = 'display:flex;flex-direction:column;gap:8px';
      var hd = document.createElement('div'); hd.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px'; hd.appendChild(pxLab('SETTINGS', '#ffd23f', 2));
      var bx = mk('X', 'Close settings (Esc)', setClose); lab(bx, 'X', false); hd.appendChild(bx); right.appendChild(hd);
      var focus = 'tag', btns = [];
      var caption = function () { var r = SROWS.filter(function (z) { return z.k === focus; })[0]; cap.innerHTML = ''; cap.appendChild(pxLab(r.n + ': ' + r.say(r.get()), '#c8d0f0', 1)); };
      SROWS.forEach(function (r) {
        var row = document.createElement('div'); row.style.cssText = 'display:flex;flex-direction:column;gap:3px'; row.appendChild(pxLab(r.n, '#9fd0ff', 1));
        var sg = document.createElement('div'); sg.style.cssText = 'display:inline-flex;align-self:flex-start;flex-wrap:wrap;gap:0;box-shadow:2px 2px 0 #000';
        r.o.forEach(function (o, i) { var b2 = mk(o[1], r.n + ' ' + o[1], function () { focus = r.k; r.set(o[0]); paintSet(); }, ';padding:4px 6px' + (i ? ';border-left:1px solid #ffffff33' : '')); b2._r = r; b2._v = o[0]; b2._l = o[1];
          b2.addEventListener('pointerenter', function () { focus = r.k; caption(); }); sg.appendChild(b2); btns.push(b2); });
        row.appendChild(sg); right.appendChild(row);
      });
      right.appendChild(pxLab('S OPENS THIS - ESC CLOSES', '#ffffff55', 1));
      box.appendChild(left); box.appendChild(right); ov.appendChild(box);
      function paintSet() { btns.forEach(function (b2) { var on = b2._r.get() === b2._v; lab(b2, b2._l, on); b2.setAttribute('aria-pressed', on ? 'true' : 'false'); }); caption(); }
      var pg = pv.getContext('2d'); pg.imageSmoothingEnabled = false; var S1 = hk.scene(), p0 = Math.max(0, (S1.snap || 0) - 0.5), pt = p0, lt = performance.now(), live9 = true;
      (function loop(now) { if (!live9) return; var S2 = hk.scene() || S1; if (S2 !== S1) { S1 = S2; pt = p0 = Math.max(0, (S1.snap || 0) - 0.5); }
        var dt = Math.min(0.1, ((now || performance.now()) - lt) / 1000); lt = now || performance.now(); pt += dt * (S1.tempo || 1) * rateAt(S1, pt) * RP.speed; if (pt > S1.end + 0.7) { pt = p0; S1.cam = null; }
        try { pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, W, H); draw(pg, S1, Math.min(pt, S1.end)); } catch (e) { /* a frame it cannot draw: skip it */ }
        requestAnimationFrame(loop); })();
      SET = { ov: ov, off: function () { live9 = false; } }; paintSet(); par.appendChild(ov); try { btns[0].focus({ preventScroll: true }); } catch (e) { /* old browser */ }
      window.addEventListener('dtf-rp', paintSet); SET.unp = function () { window.removeEventListener('dtf-rp', paintSet); };
    }
    function setClose() { if (!SET) return; SET.off(); SET.unp(); SET.ov.remove(); SET = null; var S3 = hk.scene && hk.scene(); if (S3) S3.cam = null; if (hk.hold) hk.hold(0); }
    api.settings = function (on) { if (on === false || (on == null && SET)) setClose(); else setOpen(); }; api.setOpen = function () { return !!SET; };
    function paint() {
      lab(br, '', false, 'replay'); bsl.innerHTML = ''; bsl.appendChild(pxLab(String(RP.speed) + 'X', RP.speed !== 1 ? '#6fd6ff' : '#c8d0f0', 2)); chip.innerHTML = ''; chip.appendChild(pxLab(String(RP.speed) + 'X', RP.speed !== 1 ? '#6fd6ff' : '#c8d0f0', 2)); if (document.activeElement !== bsr) bsr.value = RP.speed; bsr.setAttribute('aria-valuetext', RP.speed + ' times');
      lab(bg9, '', false, 'gear'); bp._on = '#6fd6ff'; lab(bp, narrow ? 'PV' : 'PRIME', RP.pv); bp.setAttribute('aria-pressed', RP.pv ? 'true' : 'false');
      vb.forEach(function (b, i) { var on = VIEWS[i] === RP.view; lab(b, narrow && VIEWS[i] === 'coach' ? 'PRO' : VIEWN[VIEWS[i]], on); });
    }
    var fTm = 0, fOn = true, fade0 = RPW.n++ > 0 && Date.now() - RPW.t > 2400, fade = function (on) { fOn = on; bar.style.transition = 'opacity ' + (on ? '.15s' : '.6s'); bar.style.opacity = on ? 1 : 0; bar.style.pointerEvents = on ? '' : 'none'; if (bar._sk) { bar._sk.style.opacity = on ? .35 : 0; bar._sk.style.pointerEvents = on ? '' : 'none'; } };
    var wake = function () { RPW.t = Date.now(); if (!fOn) fade(true); clearTimeout(fTm); fTm = setTimeout(function () { if ((hk && hk.paused && hk.paused()) || SET || bar.matches(':hover') || (bar._sk && bar._sk.matches(':active'))) return wake(); fade(false); }, 2400); };   // the overlay options fade while the replay plays; a touch or a mouse move brings them back (paused: they stay)
    ['pointermove', 'pointerdown', 'touchstart'].forEach(function (k) { par.addEventListener(k, wake, { passive: true }); }); bar._wake = wake;
    window.addEventListener('dtf-rp', paint); bar._off = function () { setClose(); chip.remove(); window.removeEventListener('dtf-rp', paint); clearTimeout(tTm); clearTimeout(fTm); ['pointermove', 'pointerdown', 'touchstart'].forEach(function (k) { par.removeEventListener(k, wake); }); bar.remove(); toast.remove(); if (RPACT === api) RPACT = null; };
    paint(); par.appendChild(bar); par.appendChild(toast); RPACT = api; bar._api = api;
    if (hk && hk.seek) {   // the seeker: drag along the play to rewind or skip ahead inside it
      var sk = document.createElement('input'); sk.type = 'range'; sk.min = 0; sk.max = 1000; sk.step = 1; sk.value = 0; sk.className = 'dtf-rpsk'; sk.setAttribute('aria-label', 'Seek within the play');
      sk.style.cssText = 'position:absolute;left:3%;right:3%;bottom:calc(4.04% - 6px);width:94%;z-index:7;margin:0;height:12px;opacity:.35;cursor:pointer;accent-color:#ffd23f;transition:opacity .15s';
      ['pointerdown', 'touchstart', 'mousedown', 'click', 'dblclick'].forEach(function (ev) { sk.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
      sk.onpointerenter = function () { sk.style.opacity = .9; }; sk.onpointerleave = function () { if (!sk.matches(':active')) sk.style.opacity = .35; };
      sk.onpointerdown = function () { hk.hold(1); sk.style.opacity = 1; }; sk.onchange = sk.onpointerup = sk.onpointercancel = function () { hk.hold(0); sk.style.opacity = .35; try { window.dispatchEvent(new CustomEvent('dtf-seek', { detail: { t: hk.get() } })); } catch (e) { /* old browser */ } };
      sk.oninput = function () { hk.seek(sk.value / 1000 * hk.max()); };
      par.appendChild(sk); bar._sk = sk; bar._sync = function (tt) { if (document.activeElement !== sk && !sk.matches(':active')) sk.value = Math.round(clamp(tt / hk.max(), 0, 1) * 1000); };
      var off0 = bar._off; bar._off = function () { off0(); sk.remove(); };
    }
    if (fade0) fade(false); else wake();
    return bar;
  }
  var PIC = null, PICG = null;   // the one offscreen picture every replay draws into
  function play(canvas, S, isPaused, loop, opts) {   // loop: run again after a short hold (the little replays on the matchup card)
    var g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
    var t = -(S.intro || 0), last = performance.now(), raf = 0, live = true, hold = 0, tempo = S.tempo || 1, ss = 0, ssN = 0, small = false; S.postT = 0;
    // Crisp, even pixels at any size: the game is drawn at a whole-number multiple of its 528 x 297 grid (as many as the screen can show),
    // then the browser only has to shrink it a little. Scaling 528 px by 1.5 with nearest-neighbour makes some pixels wider than others, which reads as mush.
    function fit() {
      var cw = canvas.clientWidth, d = window.devicePixelRatio || 1, k = cw > 0 && canvas.width % W === 0 ? Math.max(1, Math.min(4, Math.ceil(cw * d / W - 0.02))) : 1;
      if (k !== ss) { ss = k; canvas.width = W * k; canvas.height = H * k; g = canvas.getContext('2d'); }
      small = cw > 0 && cw < 460;
      if (ss > 1) canvas.style.imageRendering = Math.abs(cw * d - W * ss) < 1 ? 'pixelated' : 'auto'; else if (canvas.style.imageRendering) canvas.style.imageRendering = '';
    }
    // opts: seek (false to leave the seeker off), onDone (called once the play and its card have had their time: the page moves on then, whatever the speed or
    // however long it was paused, rewound or replayed), hold (seconds the finished picture stays up before onDone), onReplay (the page restarts its own timers and sounds)
    opts = opts || {}; var doneF = false, hold0 = opts.hold != null ? opts.hold : (S.endCard ? 1.85 : 1.1);
    var restart = function (t1) { t = t1; S.postT = 0; voStop(); if (S.call) S.call.forEach(function (l) { l.spoke = l.t < t1 - 0.4; }); doneF = false; if (S.onAt) S.onAt.forEach(function (e) { if (e.t > t) e.done = 0; }); };
    var scrub = 0, pill = !loop && canvas.clientWidth >= 300 ? rpPill(canvas, {
      max: function () { return S.end; }, get: function () { return t; }, scene: function () { return S; }, paused: function () { return !!isPaused(); }, hold: function (on) { scrub = on ? 1 : 0; window.__dtfSeek = !!on; },
      seek: opts.seek === false ? null : function (v) { restart(clamp(v, 0, S.end)); },
      replay: function () { restart(Math.min(0, (S.snap || 0) - 1.6)); try { window.dispatchEvent(new CustomEvent('dtf-replay', { detail: { S: S } })); } catch (e) { /* old browser */ } if (opts.onReplay) opts.onReplay(); }
    }) : null;   // not on the little looping replays of a matchup card
    (function tick(now) {
      if (!live) return;
      if (canvas.width % W === 0 && ssN++ % 20 === 0) fit();
      var dt = Math.min(0.1, ((now || performance.now()) - last) / 1000); last = now || performance.now();
      if (pill && pill._sync) pill._sync(t);
      var pz = !!(isPaused() || scrub); if (pz !== !!S.vpz) { S.vpz = pz; voPause(pz); try { if (window.speechSynthesis) { if (pz) speechSynthesis.pause(); else speechSynthesis.resume(); } } catch (e) { /* none */ } }   // the booth pauses with the picture
      if (!isPaused() && !scrub) { var t0 = t; t = Math.min(S.end, t + dt * tempo * rateAt(S, t) * RP.speed); if (S.skip && t0 < S.skip[1] && t >= S.skip[0]) t = Math.max(t, S.skip[1]); if (S.onAt) S.onAt.forEach(function (e) { if (!e.done && t0 < e.t && t >= e.t) { e.done = 1; e.fn(); } }); if (S.onImp) (S.imp || []).forEach(function (e) { if (t0 < e.t && t >= e.t) S.onImp(e); }); if (t >= S.end) S.postT += dt; var vw = RP.call && RP.voice && S.postT < hold0 + 9 && (voBusy() || (S.callEnd && S.end + S.postT * RP.speed < S.callEnd + 0.2));   // the replay waits for the booth to finish its sentence
      if (!loop && !doneF && t >= S.end && S.postT >= hold0 && !vw && opts.onDone) { doneF = true; opts.onDone(); } if (loop && t >= S.end) { hold += dt; if (hold > 0.9) { hold = 0; t = -(S.intro || 0); var nx = S.rebuild && S.rebuild(); if (nx) { nx.fieldImg = S.fieldImg; nx.intro = S.intro; if (S.tempo) tempo = nx.tempo || 1; S = nx; } } } }
      S.small = small;
      if (ss > 1) {   // drawn once at the game's own 528 x 297 grid, then blown up in one copy: every fill costs a ninth of what it did at 3x, and the pixels come out the same
        if (!PIC || PIC.width !== W) { PIC = document.createElement('canvas'); PIC.width = W; PIC.height = H; PICG = PIC.getContext('2d'); }
        PICG.setTransform(1, 0, 0, 1, 0, 0); PICG.imageSmoothingEnabled = false; draw(PICG, S, t);
        g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(PIC, 0, 0, W * ss, H * ss);
      } else { g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; draw(g, S, t); }
      raf = requestAnimationFrame(tick);
    })();
    return function () { live = false; cancelAnimationFrame(raf); voStop(); if (pill && pill._off) pill._off(); };
  }
  // a little animated mascot of one player: his team's colours, number, skin tone and build, looping through a run, a catch and a celebration
  function sprite(cv, o) {
    // his own team's uniform for that week's game: its colour at home, white away, an alternate when one was on record (the same dressing as the replays)
    var tm = o.team || '', pc = colors(tm), hm = HELM[tm] || pc[0], off = o.home !== false, pants = lum(pc[1]) > .5 ? pc[1] : off ? '#e6e6e6' : pc[0], L = tm ? logo(tm) : null;
    var k = { sock: pc[0], tm: tm, shirt: off ? pc[0] : '#f2f2f2', helmet: hm, stripe: lum(hm) > .6 ? pc[0] : pc[1], pants: pants, num: off ? (lum(pc[0]) > .7 ? '#111111' : '#ffffff') : pc[0], skin: SKIN[o.skin != null ? o.skin : 2], no: o.no != null ? o.no : 1, realNo: o.no != null, logo: L, bs: buildScale({ ht: o.ht, wt: o.wt }, o.pos), look: lookOf({ name: o.name, look: o.look }, tm, o.pos, o.no, o.skin != null ? o.skin : 2, pc) };
    try { var hudA = o.wk ? { wk: o.wk, yr: o.yr } : null; dressAlt(k, off, altFor(tm, hudA), o.opp ? altFor(o.opp, hudA) : null, pc); } catch (e) { /* the plain uniform */ }
    var g = cv.getContext('2d'), live = true, raf = 0, t0 = performance.now(), cyc = o.td ? [['run', 1.1], ['catch', .7], ['point', 1.4], ['dance', 1.4], ['flex', 1.1]] : [['run', 1.4], ['catch', .8], ['stand', .7], ['run', 1.0], ['cheer', 1.0]];
    var tot = cyc.reduce(function (a, c) { return a + c[1]; }, 0);
    cv.width = 44; cv.height = 52; g.imageSmoothingEnabled = false;
    (function tick(now) {
      if (!live) return; var t = ((now || performance.now()) - t0) / 1000, u = t % tot, i = 0, ph = 0;
      while (u > cyc[i][1]) { u -= cyc[i][1]; i++; } ph = u / cyc[i][1];
      g.clearRect(0, 0, 44, 52); g.fillStyle = '#ffffff14'; g.fillRect(4, 49, 36, 2);
      var run = cyc[i][0] === 'run', px = run ? 12 + Math.round(ph * 20) : 22;   // he jogs across the frame, then stays put
      player(g, px, 48, k, 1, cyc[i][0], t, false, 0, ph, run);
      raf = requestAnimationFrame(tick);
    })();
    return function () { live = false; cancelAnimationFrame(raf); };
  }
  // a tiny player for a list row (Rumble Central's Matchups): lying flat while his game has not started (or is over), getting up when it kicks off, standing, and acting out each play he makes.
  // All the little players share one timer, and one that is scrolled off screen or whose canvas has left the page is not drawn.
  var ICONS = [], ICONT = 0, ICONLAST = 0, SCROLLT = 0;
  // While the page is being scrolled the idle sprites (standing, lined up, on the bench) hold still: about thirty canvases redrawing their drifting sky was most of a phone's frame budget.
  // A sprite in the middle of a play keeps going; the rest pick up again 160 ms after the scroll stops.
  try { addEventListener('scroll', function () { SCROLLT = performance.now(); }, { passive: true, capture: true }); } catch (e) { /* old browser */ }
  function iconTick(now) {
    ICONT = 0; if (!ICONS.length) return;
    if (!document.hidden && now - ICONLAST >= 40) { ICONLAST = now; var scrolling = now - SCROLLT < 160; ICONS = ICONS.filter(function (it) { if (!it.cv.isConnected) { if (it.io) it.io.disconnect(); return false; } if (it.vis && (!scrolling || /^(act|rise|benchcheer)$/.test(it.mode))) it.draw(now); return true; }); }
    ICONT = requestAnimationFrame(iconTick);
  }
  // the sky at a game: from its kickoff (epoch ms) and its stadium's clock, against a sunset that moves with the season (about 4:40 in late December, 8:30 in late June)
  var TZ = { BUF: 'America/New_York', MIA: 'America/New_York', NE: 'America/New_York', NYJ: 'America/New_York', NYG: 'America/New_York', PHI: 'America/New_York', PIT: 'America/New_York', BAL: 'America/New_York', WAS: 'America/New_York', CAR: 'America/New_York', ATL: 'America/New_York', JAX: 'America/New_York', TB: 'America/New_York', DET: 'America/New_York', CIN: 'America/New_York', CLE: 'America/New_York', IND: 'America/New_York', CHI: 'America/Chicago', GB: 'America/Chicago', MIN: 'America/Chicago', DAL: 'America/Chicago', HOU: 'America/Chicago', KC: 'America/Chicago', NO: 'America/Chicago', TEN: 'America/Chicago', DEN: 'America/Denver', ARI: 'America/Phoenix', LV: 'America/Los_Angeles', LAC: 'America/Los_Angeles', LAR: 'America/Los_Angeles', SF: 'America/Los_Angeles', SEA: 'America/Los_Angeles' };
  function todOf(ms, venue) {
    if (!ms) return 'day';
    try {
      var tz = TZ[venue] || 'America/New_York', pr = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, hour: 'numeric', minute: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(ms)).forEach(function (q) { pr[q.type] = +q.value; });
      var kick = (pr.hour % 24) + pr.minute / 60, doy = (pr.month - 1) * 30.4 + pr.day, sunset = 18.6 + 1.9 * Math.cos(2 * Math.PI * (doy - 172) / 365), mid = kick + 1.5;   // the middle of the game
      return mid < sunset - 1 ? 'day' : mid < sunset + 0.5 ? 'dusk' : 'night';
    } catch (e) { return 'day'; }
  }
  // a finished game as one still: the pose that says how his day went, from his points and the league's player-card bars (bars[pos] = { g, y }). Shared by every sprite box that shows a finished game (Matchups, My Team).
  // flat on his back on the turf if he scored nothing, a shrug on a poor day, standing on an ordinary one, then mid-play by position for a good one (a quarterback mid-throw, a receiver mid-catch, a back mid-run...)
  function dayPose(pos, pts, bars, seed) {
    var b = bars && bars[pos], k = pos === 'K' || pos === 'DEF' ? 0.55 : 1, g = b ? b.g : 12 * k, y = b ? b.y : 6 * k;
    if (pts <= 0) return 'flat';
    if (pts < y) return { p: 'shrug', ph: 0, ball: false, face: 'f' };
    if (pts < g) return 'stand';
    if (pts < g * 1.35) return 'stand';
    var h = typeof seed === 'number' ? seed : String(seed || '').split('').reduce(function (a, c) { return (a * 31 + c.charCodeAt(0)) >>> 0; }, 7), big = pts >= g * 1.6, a = h % 3;
    if (pos === 'QB') return { p: 'throw', ph: [0.3, 0.42, 0.55][a], ball: false };
    if (pos === 'K') return { p: 'kick', ph: [0.38, 0.5, 0.62][a], ball: false };
    if (pos === 'RB') return { p: 'run', ph: [0.1, 0.35, 0.6][a], ball: true };
    if (pos === 'WR' || pos === 'TE') return { p: 'catch', ph: 0.3, ball: false, lift: big ? 4 : 0 };
    if (pos === 'DEF') return { p: 'wrap', ph: 0.5, ball: false };
    return 'pump';
  }
  function icon(cv, o) {
    // his own team's uniform for that week's game: its colour at home, white away, an alternate when one was on record (the same dressing as the replays)
    var tm = o.team || '', pc = colors(tm), home = HELM[tm] || pc[0], off = o.home !== false, pants = lum(pc[1]) > .5 ? pc[1] : off ? '#e6e6e6' : pc[0], L = tm ? logo(tm) : null;
    var k = { sock: pc[0], tm: tm, shirt: off ? pc[0] : '#f2f2f2', helmet: home, stripe: lum(home) > .6 ? pc[0] : pc[1], pants: pants, num: off ? (lum(pc[0]) > .7 ? '#111111' : '#ffffff') : pc[0], skin: SKIN[o.skin != null ? o.skin : 2], no: o.no != null ? o.no : 1, realNo: o.no != null, logo: L, bs: buildScale({ ht: o.ht, wt: o.wt }, o.pos), look: lookOf({ name: o.name, look: o.look }, tm, o.pos, o.no, o.skin != null ? o.skin : 2, pc) };
    try { var hudA = o.wk ? { wk: o.wk, yr: o.yr } : null; dressAlt(k, off, altFor(tm, hudA), o.opp ? altFor(o.opp, hudA) : null, pc); } catch (e) { /* the plain uniform */ }
    var PAD = o.pad || 0, W = 44 + 2 * PAD, H = 46 + (o.padTop || 0), FY = H - 5, g = cv.getContext('2d'), D = o.dir < 0 ? -1 : 1, it = { cv: cv, mode: '', t0: 0, seq: null, reps: 1, tot: 0, vis: true, dirty: true, then: null };
    cv.width = W; cv.height = H; g.imageSmoothingEnabled = false;
    var XS = W / 2, XL = D > 0 ? 33 + PAD : W - 33 - PAD;   // where he stands, and where his feet are when he lies (the body stretches back from them)
    function put(pose, x, ph, ball, t, face, glow, lift, noturf) {
      g.clearRect(0, 0, W, H);
      if (!noturf && !o.bare) { g.fillStyle = '#2c6b34'; g.fillRect(0, FY, W, H - FY); g.fillStyle = '#3f8d49'; g.fillRect(0, FY, W, 1); g.fillStyle = '#1f4d26'; g.fillRect(0, FY + 2, W, 1); g.fillStyle = '#245a2b'; g.fillRect(0, FY + 3, W, 1); g.fillStyle = '#1f4d26'; g.fillRect(0, FY + 4, W, 1); }   // the field runs the full width of the picture and down to its bottom edge, so he is on a field, not a platform   // a thin strip of grass under his feet, so a dark cleat or a knee shows
      if (glow) { var bx = x + D * 6, by = FY - 13, pr = 0.5 + 0.5 * Math.sin((t || 0) * 5), gr = g.createRadialGradient(bx, by, 0, bx, by, 9); gr.addColorStop(0, 'rgba(255,214,64,' + (0.75 + 0.2 * pr).toFixed(2) + ')'); gr.addColorStop(0.45, 'rgba(255,200,40,' + (0.32 + 0.2 * pr).toFixed(2) + ')'); gr.addColorStop(1, 'rgba(255,200,40,0)'); g.fillStyle = gr; g.fillRect(bx - 10, by - 10, 20, 20); }
      var f0 = FACE; FACE = face || null; OUTL = true; try { if (!it.away) player(g, x, FY, k, D, pose, t || 1, false, lift || 0, ph || 0, !!ball); } finally { FACE = f0; OUTL = false; }   /* it.away: he has run out of his picture; the sky, roof, weather and ground stay */
      if (glow) { var kx = Math.round(x + D * 6) - 2, ky = FY - 14; g.fillStyle = '#7a3f17'; g.fillRect(kx, ky, 5, 3); g.fillStyle = '#a8602a'; g.fillRect(kx + 1, ky, 3, 1); g.fillStyle = '#ffffff'; g.fillRect(kx + 2, ky + 1, 1, 1); }   // the ball in his hand
    }
    // a first down: down on one knee with a fist thrown forward, flashing motion lines around it
    function firstDown(x, t) {
      put('kneel', x, 0, false, 0.1);
      var sh = [x + D * 3, FY - 12], hx = sh[0] + D * 9, hy = sh[1] - 8, fl = Math.floor(t * 8) % 2;
      g.fillStyle = k.shirt; for (var q = 0; q < 6; q++) g.fillRect(Math.round(sh[0] + D * q * 1.5) - (D < 0 ? 1 : 0), Math.round(sh[1] - q * 1.3), 2, 2);
      g.fillStyle = k.skin || '#c68642'; g.fillRect(hx - (D < 0 ? 2 : 0), hy - 1, 3, 3);
      g.fillStyle = fl ? '#ffe45c' : '#ffffff'; var ox = hx + D * 4, oy = hy;
      [[3, -4, 2, -2], [5, 0, 3, 0], [3, 4, 2, 2], [0, -6, 0, -4]].forEach(function (l) { g.fillRect(Math.round(hx + D * l[0] - (D < 0 ? 1 : 0)), hy + l[1], 2, 1); g.fillRect(Math.round(hx + D * l[2] - (D < 0 ? 1 : 0)), hy + l[3], 1, 1); });
      if (fl) { g.fillRect(ox + D * 2 - (D < 0 ? 1 : 0), oy - 1, 2, 3); }
    }
    // on the bench: a plain aluminium sideline bench (no back, two steel legs), him on it seen from behind, his whole number showing, his lower legs hanging down in front of the seat
    var SEAT = null;
    function sit(inTent, pose, tt) {
      var oc = SEAT || (SEAT = document.createElement('canvas')); oc.width = W; oc.height = H; var og = oc.getContext('2d'); og.imageSmoothingEnabled = false;
      var g0 = g; g = og; put('stand', XS, 0, false, 0, inTent ? 'f' : 'b', false, 0, true); g = g0;   // on the bench he is seen from behind; in the medical tent he faces out at us, ready to get back in
      var hTop = 3;   // the top of his helmet in the standing picture; every build is a different height, so the part of him that shows above the plank is a fixed share of it
      try { var im = og.getImageData(0, 0, W, H).data; outer: for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) if (im[(yy * W + xx) * 4 + 3] > 200) { hTop = yy; break outer; } } catch (e) { /* the default */ }
      var cr = Math.round((FY - hTop) * .62);   // head, shoulders and back down to about his belt
      if (inTent) tentBg(); else g.clearRect(0, 0, W, H);
      var top = FY - 9;
      g.fillStyle = '#2f6b34'; g.fillRect(0, FY, W, H - FY); g.fillStyle = '#3f8d49'; g.fillRect(0, FY, W, 1);   // the turf, edge to edge
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, FY + 1, W, H - FY - 1);   // its shadow
      // the two steel legs: a post with a foot bar, set in from each end
      [5, W - 9].forEach(function (lx) { g.fillStyle = '#8d96a3'; g.fillRect(lx + 1, top + 3, 3, FY - top - 3); g.fillStyle = '#c9d0da'; g.fillRect(lx + 1, top + 3, 1, FY - top - 3); g.fillStyle = '#5d6672'; g.fillRect(lx + 3, top + 3, 1, FY - top - 3); g.fillStyle = '#aab2be'; g.fillRect(lx - 1, FY - 1, 7, 2); g.fillStyle = '#5d6672'; g.fillRect(lx - 1, FY + 1, 7, 1); });
      // the plank's top surface first (a thin light band), then him sitting on it, then the plank's thin front edge over the bottom of his seat
      g.fillStyle = '#dfe5ee'; g.fillRect(1, top - 1, W - 2, 1); g.fillStyle = '#c3cad5'; g.fillRect(1, top, W - 2, 1);
      var dy = top + 1 - hTop - cr; g.drawImage(oc, 0, hTop, W, cr, 0, dy + hTop, W, cr);   // lowered so his belt is at the plank
      g.fillStyle = k.pants; g.fillRect(XS - 5, top - 1, 10, 2);   // (the seat of his pants on the plank)
      if (pose === 'cheer') {   // a teammate scored: both arms up, pumping in turn (from behind, so just the sleeves and fists)
        var sy = top + 1 - cr - 4, ph0 = Math.floor((tt || 0) * 7);
        [-1, 1].forEach(function (sd, si) { var up = (ph0 + si) % 2 ? 0 : 2, ax = XS + sd * 7 - (sd < 0 ? 1 : 0), ay = sy - 8 - up; g.fillStyle = k.shirt; g.fillRect(ax, ay + 2, 2, 10 + up); g.fillStyle = shade(k.shirt, 1.25); g.fillRect(ax, ay + 2, 1, 10 + up); g.fillStyle = k.skin; g.fillRect(ax, ay - 1, 2, 3); });
      }
      [-4, 1].forEach(function (lx) { g.fillStyle = k.sock; g.fillRect(XS + lx, top + 3, 3, FY - top - 5); g.fillStyle = shade(k.sock, .7); g.fillRect(XS + lx + 2, top + 3, 1, FY - top - 5); g.fillStyle = 'rgba(205,215,230,.6)'; g.fillRect(XS + lx - 1, FY - 3, 5, 4); g.fillStyle = (k.look && k.look.shoe) || '#111111'; g.fillRect(XS + lx, FY - 2, 3, 2); });   // his lower legs hanging below, a narrow shoe (with a faint rim) at the end of each
      g.fillStyle = '#c3cad5'; g.fillRect(1, top + 1, W - 2, 1); g.fillStyle = '#8d96a3'; g.fillRect(1, top + 2, W - 2, 1); g.fillStyle = '#5d6672'; g.fillRect(1, top + 3, W - 2, 1);   // the front edge of the plank
    }
    // the medical tent for the injured: a small blue tent with a red cross over a cot, him flat on his back on it
    function tentBg() {   // the tent's shell: roof, side walls and the dark inside
      g.clearRect(0, 0, W, H);
      var top = 12, gy = FY + 1;
      g.fillStyle = '#2f6b34'; g.fillRect(0, FY, W, H - FY); g.fillStyle = '#3f8d49'; g.fillRect(0, FY, W, 1);   // grass under the tent, with the same sky and weather behind it as his team's game
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(3, gy, W - 4, 2);
      g.fillStyle = '#16305e'; g.fillRect(3, top + 6, W - 6, gy - top - 6); g.fillStyle = '#1d3f7a'; g.fillRect(3, top + 6, W - 6, 3);
      g.fillStyle = '#2f6fd6'; g.fillRect(1, top + 4, 3, gy - top - 4); g.fillRect(W - 4, top + 4, 3, gy - top - 4);
      g.fillStyle = '#4a8ef0'; g.fillRect(0, top + 1, W, 4); g.fillRect(3, top - 1, W - 6, 2); g.fillStyle = '#2a5fb8'; g.fillRect(0, top + 5, W, 1);
      g.fillStyle = '#ffffff'; g.fillRect(W / 2 - 4, top - 1, 8, 6); g.fillStyle = '#d7263d'; g.fillRect(W / 2 - 1, top, 2, 4); g.fillRect(W / 2 - 3, top + 1, 6, 2);
    }
    function tent() {   // flat on his back on a cot inside it: the tackled picture, laid on a mattress with a pillow
      tentBg();
      var my = FY - 7;   // the mattress top
      g.fillStyle = '#5c604e'; g.fillRect(4, my + 2, 1, FY - my - 1); g.fillRect(W - 5, my + 2, 1, FY - my - 1);   // legs
      g.fillStyle = '#8b9078'; g.fillRect(3, my + 1, W - 6, 1);   // frame
      g.fillStyle = '#f1f2ee'; g.fillRect(3, my - 1, W - 6, 2); g.fillStyle = '#c9ccc4'; g.fillRect(3, my + 1, W - 6, 1);   // the mattress, with its sheet
      g.fillStyle = '#ffffff'; g.fillRect(D > 0 ? W - 12 : 4, my - 3, 8, 2);   // the pillow (his head end)
      var f0 = FACE; FACE = null; OUTL = true; g.save(); g.translate(D * 5, -9); try { player(g, XL - D * 2, FY, k, D, 'laid', 1, false, 0, 1, false); } finally { g.restore(); FACE = f0; OUTL = false; }
      g.fillStyle = '#f1f2ee'; g.fillRect(3, my + 0, W - 6, 1);   // (the sheet's edge in front of him)
    }
    function mode(m) { it.mode = m; it.t0 = performance.now(); it.dirty = true; if (!ICONS.length || ICONS.indexOf(it) < 0) ICONS.push(it); if (!ICONT) ICONT = requestAnimationFrame(iconTick); }
    var snapPose = /^(dl|de|dt|edge|lb|cb|db|s|ss|fs|sf|def|ilb|olb|mlb|nt)$/.test(String(o.pos || '').toLowerCase()) ? 'ready' : ({ qb: 'gun', wr: 'wrset', rb: 'crouch', fb: 'crouch', te: 'wrset', k: 'stand', p: 'stand' })[String(o.pos || '').toLowerCase()] || 'ready';   // defense in the safety's ready stance, a quarterback in the gun, a receiver on the line, a back crouched, a tight end in his stance
    it.draw = function (now) {
      if (it.freeze && it.mode !== 'still') now = it.t0 + 450;   // (a finished game: the same moment every time)
      var t = (now - it.t0) / 1000; if (L && !L.ok) it.dirty = true;
      if (it.mode === 'still') { if (it.dirty) { put(it.spose, XS, it.sph || 0, !!it.sball, it.stT, it.sface || null, false, it.slift || 0); it.dirty = false; } return; }   // a finished game: one frozen frame in a chosen pose
      if (it.mode === 'lie') { if (it.dirty) { tent(); it.dirty = false; } return; }   // injured: flat on his back on a cot in the medical tent
      if (it.mode === 'kneel') { if (it.dirty) { put('kneel', XS, 0, false, 0.1); it.dirty = false; } return; }
      if (it.mode === 'benchcheer') { var bt = (now - it.t0) / 1000; if (bt > it.dur) { it.mode = 'bench'; it.dirty = true; } else { sit(false, it.cpose || 'cheer', bt); return; } }   // a bench player up on his seat cheering a teammate's score
      if (it.mode === 'tentsit') { if (it.dirty) { sit(true); it.dirty = false; } return; }   // on the injured list but not ruled out: sitting on a bench inside the medical tent
      if (it.mode === 'flat') { if (it.dirty) { put('laid', XL, 1, false); it.dirty = false; } return; }   // out, on the bench: flat on his back on the turf
      if (it.mode === 'bench') { if (it.dirty) { sit(); it.dirty = false; } return; }   // on the team's bench, sitting and watching the game
      if (it.mode === 'stand') { if (it.dirty) { put('stand', XS, 0, false); it.dirty = false; } return; }
      if (it.mode === 'snap') { put(snapPose, XS, 0, false, now / 1000); return; }   // his unit is on the field: lined up for the snap in his own stance
      if (it.mode === 'field') { put('stand', XS, 0, true, now / 1000, null, true); return; }   // his team has the ball: it is in his hand, glowing
      if (it.mode === 'rise') { if (t < 0.45) put('kneel', XS, 0, false, 0.1); else if (t < 0.7) put('stagger', XS, 0.5, false, t); else { it.mode = it.then2 || 'stand'; it.dirty = true; } return; }
      if (it.mode === 'act') {
        var u = t % it.tot, n = Math.floor(t / it.tot);
        if (n >= it.reps) { it.mode = it.back || 'stand'; it.dirty = true; if (it.then) { var f = it.then; it.then = null; f(); } return; }
        var i = 0, sg; while (i < it.seq.length - 1 && u > it.seq[i][1]) { u -= it.seq[i][1]; i++; } sg = it.seq[i];
        var ph2 = Math.min(1, u / sg[1]), x0 = sg[2] != null ? sg[2] : XS, x1 = sg[3] != null ? sg[3] : x0, xx = Math.round(D * (x0 + (x1 - x0) * ph2) + (D > 0 ? 0 : W));
        if (sg[0] === 'fd') firstDown(xx, u); else put(sg[0], xx, ph2, sg[4], t);
      }
    };
    // lie: on his back (hurt, on IR); kneel: not playing; bench: on the sideline; stand: in a game; field: in a game with the ball; rise: kneeling to standing
    // ---- the game's conditions around him: the sky for the hour it is played, a roof when it is a dome, and rain, snow or wind blowing through when it is outdoors
    var E = o.env || null;
    if (E) {
      var tod = todOf(E.ms, E.venue), hs = hash(String(E.venue || '') + (E.ms || 0)), animW = !E.roof && (E.rain || E.snow || E.wind >= 15);
      var WALL = null, RSH = Math.round((o.padTop || 0) * .55), roofY = function (x) { var u = (x + .5 - W / 2) / (W / 2); return 2 + RSH + Math.round(9 * u * u); };   // (a tall picture: the roof sits lower, so more sky shows above it)   // the roof's underside: high over the middle, dropping away toward both sides (it runs on past the edges)
      var archPath = function (c) { c.moveTo(0, H); for (var x = 0; x <= W; x++) c.lineTo(x, roofY(x)); c.lineTo(W, H); c.closePath(); };   // everything under the roof (the weather shows only above it)
      var wallImg = function () {   // the roof over his head and a grey hall under it; above the roof the sky of that hour shows
        if (WALL) return WALL; var c2 = document.createElement('canvas'); c2.width = W; c2.height = H; var q = c2.getContext('2d');
        for (var xx = 0; xx < W; xx++) {
          var ry = roofY(xx), ed = Math.abs(xx + .5 - W / 2) / (W / 2);
          for (var yy = ry; yy < H; yy++) {
            var lum, rgb = null, k = yy - ry;
            if (k === 0) lum = 214; else if (k === 1) lum = 128 - ((xx % 5) === 0 ? 22 : 0); else if (k === 2) lum = 96 - ((xx % 5) === 0 ? 14 : 0); else if (k === 3) lum = 58;   // the roof: a lit top edge, panels, a dark underside
            else {
              lum = 112 + 36 * (yy / H) - 46 * ed * ed + (k < 10 ? -26 * (1 - (k - 4) / 6) : 0);   // lighter at the floor and in the middle, shadowed under the roof and toward the sides
              if (xx % 8 === 3) lum -= 9;   // wall panel joints
              if (k === 5 && xx % 11 === 5) rgb = [248, 244, 200];   // a lamp under the roof
              else if (k === 6 && xx % 11 === 5) rgb = [196, 192, 160];
            }
            lum = Math.max(36, Math.min(225, Math.round(lum)));
            q.fillStyle = rgb ? 'rgb(' + rgb.join(',') + ')' : 'rgb(' + lum + ',' + (lum + 4) + ',' + (lum + 12) + ')'; q.fillRect(xx, yy, 1, 1);
          }
        }
        return WALL = c2;
      };
      var envPaint = function (t, moving) {
        var go = g.globalCompositeOperation, i, x, y, w;
        // the ground first (only over what is already there: the grass strip)
        g.globalCompositeOperation = 'source-atop';
        if (E.roof) { g.fillStyle = 'rgba(90,210,130,.18)'; g.fillRect(0, FY, W, H - FY); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(5 + hs % 6, FY, 1, H - FY); g.fillRect(W - 8 - hs % 5, FY, 1, H - FY); }   // fake turf, bright under the lights, with the paint of a yard line
        else if (E.snow) { g.fillStyle = 'rgba(244,249,255,.93)'; g.fillRect(0, FY, W, 2); g.fillStyle = 'rgba(190,206,228,.9)'; g.fillRect(0, FY + 2, W, H - FY - 2); for (i = 0; i < 6; i++) { g.clearRect(3 + (hs >> (i + 1)) % (W - 8), FY, 1, 1); } }   // the field under snow
        else if (E.rain) { g.fillStyle = 'rgba(10,50,100,.4)'; g.fillRect(0, FY, W, H - FY); g.fillStyle = 'rgba(190,225,255,.55)'; for (i = 0; i < 3; i++) g.fillRect(4 + (hs >> (i * 3)) % (W - 12), FY + 1, 4 + i, 1); }   // wet grass, with puddle shine
        g.globalCompositeOperation = go;
        {
          g.save(); if (E.roof) { g.beginPath(); g.rect(0, 0, W, H); archPath(g); g.clip('evenodd'); }   // in a dome the weather shows only outside the arch
          if (E.rain) {   // falling streaks, slanted with the wind
            var nr = E.rain > 1 ? 15 : 7, sl = E.wind >= 15 ? 2 : 1;
            g.fillStyle = E.rain > 1 ? 'rgba(170,210,255,.85)' : 'rgba(180,215,255,.6)';
            for (i = 0; i < nr; i++) { x = (i * 37 + hs % 11) % (W + 6) - 3; y = (t * (60 + (i % 4) * 9) + i * 17) % (FY + 6) - 3; for (w = 0; w < 3; w++) g.fillRect(Math.round(x + w * sl * .5 + y * .1 * sl) % W, Math.round(y) + w, 1, 1); }
            for (i = 0; i < 3; i++) { x = 3 + Math.floor((t * 6 + i * 5 + hs % 7) * 3) % (W - 8); g.fillStyle = 'rgba(210,235,255,.8)'; g.fillRect(x, FY - 1 - (Math.floor(t * 9 + i) % 2), 1, 1); g.fillRect(x + 2, FY - 1, 1, 1); }   // drops bursting on the turf
          }
          if (E.snow) {   // drifting flakes, nearer ones larger
            var ns = E.snow > 1 ? 18 : 9;
            for (i = 0; i < ns; i++) { x = ((i * 29 + hs % 13) + Math.sin(t * 1.4 + i) * 2 + t * (E.wind >= 15 ? 14 : 3)) % W; if (x < 0) x += W; y = (t * (8 + (i % 5) * 3) + i * 11) % (FY + 3); g.fillStyle = 'rgba(255,255,255,' + (i % 3 ? .8 : .95) + ')'; var big = i % 4 === 0 ? 2 : 1; g.fillRect(Math.round(x), Math.round(y), big, big); }
          }
          if (E.wind >= 15) {   // gust ribbons racing across: each rides its own height that drifts up and down, and rolls along a gentle wave as it goes
            var ng = E.wind >= 22 ? 6 : 4;
            for (i = 0; i < ng; i++) {
              var sp = 30 + E.wind * 1.8 + i * 5, ln = 9 + i % 3 * 3, gx = (t * sp + i * 23) % (W + ln * 2) - ln, by = 8 + ((i * 53 + hs % 9) % (FY - 18)) + Math.sin(t * (.5 + i * .13) + i * 2.1) * 5 + Math.sin(t * .23 + i) * 3;
              for (var k = 0; k < ln; k++) {
                var px = Math.round(gx) + k, py = Math.round(by + Math.sin((gx + k) * .2 + t * 2.2 + i * 1.3) * 2.4 + Math.sin((gx + k) * .07 - t) * 1.6);   // (the head is brightest, the tail thins out)
                g.fillStyle = 'rgba(235,242,255,' + (.1 + .5 * k / ln).toFixed(2) + ')'; g.fillRect(px, py, 1, 1);
                if (k > ln - 4) { g.fillStyle = 'rgba(235,242,255,.25)'; g.fillRect(px + 1, py + 1, 1, 1); }
              }
            }
          }
          if (moving && !E.roof && (E.rain || E.snow)) { for (i = 0; i < 5; i++) { x = XS - 9 + ((Math.floor(t * 12) * 7 + i * 5) % 19); y = FY - 1 - ((Math.floor(t * 12) + i * 3) % 4); g.fillStyle = E.snow ? 'rgba(250,252,255,.9)' : 'rgba(190,225,255,.85)'; g.fillRect(x, y, 1, 1); } }   // spray kicked up while he moves
          if (E.sky === 'fog') { g.fillStyle = 'rgba(210,218,230,.22)'; g.fillRect(0, 0, W, H); }
          g.restore();
        }
        // behind him: the sky (or the roof), drawn last onto the see-through part of the picture
        g.globalCompositeOperation = 'destination-over';
        var gr, cl = function (cx, cy, cc, sz) { g.fillStyle = cc; var w1 = sz === 0 ? 8 : sz === 2 ? 16 : 12; g.fillRect(cx + 2, cy, w1 - 4, 2); g.fillRect(cx, cy + 1, w1, 2); g.fillRect(cx + 3, cy - 1, w1 - 8, 1); if (sz === 2) g.fillRect(cx + 7, cy - 2, 4, 1); };
        var tw = function (i2) { return Math.sin(t * (3 + (i2 * 37 % 11) / 2.2) + i2 * 5.1); };   // each star's own slow twinkle
        if (E.roof) g.drawImage(wallImg(), 0, 0);   // the grey wall over him (drawn first: nearest)
        {   // clouds drift slowly across, each at its own height, size and pace: one when part cloudy, a bank when overcast, heavy and grey when it is raining or snowing; thin ones high up even on a clear sky, and at night, edged by the moon
          var dark = E.rain || E.snow, night = tod === 'night', cc2 = night ? 'rgba(78,90,132,.8)' : dark ? 'rgba(112,124,142,.85)' : tod === 'dusk' ? 'rgba(255,190,170,.65)' : 'rgba(240,244,252,.8)', nc = dark || E.sky === 'cloud' ? 4 : E.sky === 'part' ? 2 : 1 + (night ? 1 : 0);
          for (i = nc - 1; i >= 0; i--) { var cs = 3 + (i * 29 % 7) * .8, cxp = ((hs % 40) + i * 17 + t * cs) % (W + 18) - 14; cl(Math.round(cxp), 2 + (i * 5 + hs % 3) % 9 + Math.round(Math.sin(t * .8 + i * 2) * 1.2), cc2, dark ? (i % 2 ? 2 : 1) : (i + hs) % 3); }
        }
        if (E.sky === 'fog') { g.fillStyle = 'rgba(210,218,230,' + (.16 + .08 * Math.sin(t * .7)).toFixed(2) + ')'; for (i = 0; i < 4; i++) g.fillRect(Math.round(((t * (2 + i)) + i * 13) % (W + 30)) - 20, 4 + i * 9, 26, 5); }   // banks of fog sliding by
        if (false) { var ft = (t / 8 + hs % 7 / 7) % 1; if (ft < .035 || (ft > .06 && ft < .08)) { g.fillStyle = 'rgba(235,240,255,.22)'; g.fillRect(0, 0, W, FY); } }   // an occasional flash of lightning in the heavy stuff
        if (tod === 'night') {
          for (i = 0; i < 9; i++) { var sx = (hs >> (i + 2)) % (W - 2) + 1, sy = (hs >> (i + 5)) % (FY - 18) + 1, sa = .1 + .9 * (.5 + .5 * tw(i)); g.fillStyle = 'rgba(255,255,255,' + sa.toFixed(2) + ')'; g.fillRect(sx, sy, 1, 1); if (sa > .8) { g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3); } }   // twinkling, the brightest flaring into a cross
          if (E.roof) for (i = 0; i < 8; i++) { g.fillStyle = 'rgba(255,255,255,' + (.1 + .9 * (.5 + .5 * tw(i + 9))).toFixed(2) + ')'; g.fillRect(i % 2 ? (hs >> i) % 6 : W - 6 + (hs >> i) % 6, (hs >> (i + 3)) % 5, 1, 1); }   // (a few more in the corners the roof leaves open)
          if (!E.rain && !E.snow && E.sky !== 'cloud') { var ox = E.roof ? 2 : 0, oy = E.roof ? -5 : 0; g.fillStyle = 'rgba(244,240,214,.95)'; g.fillRect(W - 10 + ox, 5 + oy, 4, 4); g.fillStyle = 'rgba(10,16,44,.9)'; g.fillRect(W - 8 + ox, 5 + oy, 3, 3); g.fillStyle = 'rgba(244,240,214,.95)'; g.fillRect(W - 11 + ox, 6 + oy, 1, 2); g.fillStyle = 'rgba(244,240,214,' + (.12 + .1 * Math.sin(t * 2)).toFixed(2) + ')'; g.fillRect(W - 13 + ox, 3 + oy, 9, 9); }   // the moon, its glow breathing
          gr = g.createLinearGradient(0, 0, 0, FY); gr.addColorStop(0, 'rgba(6,10,38,.78)'); gr.addColorStop(1, 'rgba(26,38,88,.4)');
        } else if (tod === 'dusk') {
          if (!E.rain && !E.snow) { var dsx = W - 9, dsy = FY - 6, da = .5 + .5 * Math.sin(t * 3.2); g.fillStyle = 'rgba(255,214,120,.95)'; g.fillRect(W - 12, dsy, 7, 3); g.fillRect(W - 11, dsy - 1, 5, 1);   // the sun on the horizon, rays fanning up, one set then the other
            g.fillStyle = 'rgba(255,226,150,' + (.8 * da).toFixed(2) + ')'; [[0, -4], [0, -5], [-4, -3], [4, -3], [-6, -1], [6, -1]].forEach(function (r) { g.fillRect(dsx + r[0], dsy + r[1], 1, 1); });
            g.fillStyle = 'rgba(255,226,150,' + (.8 * (1 - da)).toFixed(2) + ')'; [[-2, -4], [2, -4], [-2, -5], [2, -5], [-5, -2], [5, -2]].forEach(function (r) { g.fillRect(dsx + r[0], dsy + r[1], 1, 1); }); }
          gr = g.createLinearGradient(0, 0, 0, FY); gr.addColorStop(0, 'rgba(60,52,140,.5)'); gr.addColorStop(.6, 'rgba(238,110,90,.38)'); gr.addColorStop(1, 'rgba(255,184,96,.3)');
        } else {
          if (!E.rain && !E.snow && E.sky !== 'cloud') { var ox = E.roof ? 2 : 0, oy = E.roof ? -5 : 0, sx0 = W - 8 + ox, sy0 = 6 + oy, ra = .5 + .5 * Math.sin(t * 3.4), pu = Math.sin(t * 2.3);   // the sun: rays that alternate, the straight ones then the diagonal ones
            g.fillStyle = 'rgba(255,244,170,' + (.34 + .14 * pu).toFixed(2) + ')'; g.fillRect(W - 14 + ox, 2 + oy, 11, 9); g.fillStyle = 'rgba(255,250,200,' + (.3 + .12 * ra).toFixed(2) + ')'; g.fillRect(W - 12 + ox, 4 + oy, 7, 5);
            g.fillStyle = 'rgba(255,240,150,' + (.35 + .65 * ra).toFixed(2) + ')'; [[-6, 0], [-5, 0], [-4, 0], [5, 0], [4, 0], [6, 0], [0, -6], [0, -5], [0, -4], [0, 5], [0, 4], [0, 6]].forEach(function (r) { g.fillRect(sx0 + r[0], sy0 + r[1], 1, 1); });
            g.fillStyle = 'rgba(255,240,150,' + (.35 + .65 * (1 - ra)).toFixed(2) + ')'; [[-5, -5], [-4, -4], [-3, -3], [5, -5], [4, -4], [3, -3], [-5, 5], [-4, 4], [-3, 3], [5, 5], [4, 4], [3, 3]].forEach(function (r) { g.fillRect(sx0 + r[0], sy0 + r[1], 1, 1); });
            g.fillStyle = 'rgba(255,236,100,1)'; g.fillRect(W - 11 + ox, 4 + oy, 5, 5); g.fillRect(W - 12 + ox, 5 + oy, 7, 3); g.fillStyle = 'rgba(255,252,214,' + (.8 + .2 * pu).toFixed(2) + ')'; g.fillRect(W - 10 + ox, 5 + oy, 3, 3); }
          gr = g.createLinearGradient(0, 0, 0, FY); gr.addColorStop(0, 'rgba(70,160,255,.55)'); gr.addColorStop(1, 'rgba(200,232,255,.2)');
        }
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = go;
      };
      var draw0 = it.draw, drew = false, clr0 = g.clearRect; g.clearRect = function () { drew = true; return clr0.apply(g, arguments); };   // (every picture starts with a clear: that is how to tell the frame was redrawn)
      it.draw = function (now) {
        var m0 = it.mode, always = /^(field|act|rise|benchcheer)$/.test(m0);
        if (it.freeze && m0 !== 'still') { if (it.dirty) { drew = false; draw0(it.t0 + 450); if (drew) envPaint(1.37, false); it.dirty = false; } return; }   // a finished game: whatever he is doing, one frame, and the weather and sky stand still too
        if (m0 === 'still') { drew = false; draw0(now); if (drew) envPaint(1.37, false); return; }   // frozen: the sky, rain and snow are one frame too
        drew = false; draw0(now);
        if (drew) envPaint(1.37, false);   // the sky, weather and roof are one still picture in every sprite box: nothing drifts, falls or twinkles
      };
    }
    it.cheer = function (secs, cp) { it.cpose = cp; if (it.mode !== 'bench' && it.mode !== 'benchcheer') return; it.mode = 'benchcheer'; it.t0 = performance.now(); it.dur = secs || 2.2; if (!ICONS.length || ICONS.indexOf(it) < 0) ICONS.push(it); if (!ICONT) ICONT = requestAnimationFrame(iconTick); };
    ['lie', 'flat', 'tentsit', 'kneel', 'bench', 'stand', 'field', 'snap'].forEach(function (m) { it[m] = function () { mode(m); }; });
    it.still = function (pose, tt, ph, ball, lift, face) { it.sface = face || null; it.spose = pose || 'stand'; it.stT = tt == null ? 0.45 : tt; it.sph = ph || 0; it.sball = !!ball; it.slift = lift || 0; mode('still'); };   // (ph: how far through the motion, 0 to 1; ball: in his hand; lift: pixels off the ground)   // one frame, no motion: the pose at a fixed moment, with the weather as it was
    it.rise = function (to) { it.then2 = to || 'stand'; mode('rise'); };
    // seq: [[pose, seconds, x from, x to (0 = left edge ... 1 = right edge of his lane), ball?], ...], played reps times, then back to `back` (default: standing); 'fd' is the first-down gesture
    it.act = function (seq, reps, then, back) { it.seq = seq.map(function (sg) { return [sg[0], sg[1], sg[2] != null ? 8 + sg[2] * (W - 16) : null, sg[3] != null ? 8 + sg[3] * (W - 16) : null, sg[4]]; }); it.tot = it.seq.reduce(function (a, sg) { return a + sg[1]; }, 0); it.reps = Math.max(1, reps || 1); it.then = then || null; it.back = back || null; mode('act'); };
    it.stop = function () { var i = ICONS.indexOf(it); if (i >= 0) ICONS.splice(i, 1); if (it.io) it.io.disconnect(); };
    if (window.IntersectionObserver) { it.io = new IntersectionObserver(function (es) { es.forEach(function (e) { it.vis = e.isIntersecting; if (it.vis) it.dirty = true; }); }); it.io.observe(cv); }
    return it;
  }
  // the sound bites (audio/sfx): where in each clip its key words fall (seconds in), what moment those words are about, and how long it runs. Measured from each clip's loudness
  var BITE = { 'and_he_s_in_for_the_touchdown.mp3': [1.45, 'td', 2.4], 'everything_worked_touchdown.mp3': [2.45, 'td', 3.17], 'touchdown2.mp3': [0.3, 'td', 1.1], 'go_all_the_way.mp3': [3.8, 'td', 5.28], 'rumble_stumble.mp3': [2.6, 'td', 3.97],
    'cops_speed_breakaway.mp3': [0.3, 'yac', 3.0], 'jerry_rice.mp3': [0.55, 'catch', 2.22], 'great_play.mp3': [0, 'after', 1.46], 'cant_believe.mp3': [0.5, 'after', 3.24], 'effort_run.mp3': [0.85, 'contact', 3.03], 'huge_first_down.mp3': [0.55, 'first', 1.39],
    '3rd_down.mp3': [1.2, 'snap', 3.89], 'fumble.mp3': [0.35, 'fum', 0.89], 'fumble_2.mp3': [0.1, 'fum', 2.27], 'fumble_loose_ball.mp3': [0.05, 'fum', 1.13], 'intercepted.mp3': [0.4, 'int', 1.2], 'interception.mp3': [0.05, 'int', 4.22], 'interception2.mp3': [0.05, 'int', 0.91],
    'idea_interception.mp3': [0.5, 'int', 4.15], 'sack.mp3': [0.45, 'sack', 6.06], 'lose_a_guy_sack.mp3': [0.45, 'sack', 6.06], 'defense.mp3': [0.2, 'stop', 2.57], 'field_goal_good.mp3': [0.85, 'fg', 6.41], 'field_goal_miss.mp3': [0.05, 'fg', 1.12], 'nogood_kick.mp3': [0.3, 'fg', 3.68],
    'raiders.mp3': [0.15, 'after', 1.44], 'buffalo_bills.mp3': [0.1, 'after', 4.7], 'great_guy.mp3': [0.5, 'after', 4.13] };
  // what a scoring play from the play-by-play looks like as a short routine for a list-row player (shared by Matchups and My Team)
  var RB_CEL = { QB: ["point", "pump", "salute"], RB: ["dance", "flex", "griddy"], WR: ["dab", "griddy", "archer", "pump"], TE: ["flex", "chest", "pump"], K: ["pump", "cheer"], DEF: ["flex", "cheer", "chest"] };
  // a scoring line from the play-by-play ("34 yd TD catch", "sack (T.J. Watt)", "20 yd field goal"...) as a short routine: [[pose, seconds, from, to, ball?], ...] and how many times it loops
  function rbPlan(lb, pos, pts) {
    lb = String(lb || ""); pos = pos || "";
    var ym = /(-?\d+)\s*yd/.exec(lb), yd = ym ? +ym[1] : null, td = /\bTD\b|touchdown/i.test(lb) || /-pt (run|pass|catch)/i.test(lb);
    var cel = (RB_CEL[pos] || ["cheer", "pump"]), c1 = cel[Math.floor(Math.random() * cel.length)], c2 = cel[Math.floor(Math.random() * cel.length)];
    var big = yd != null && yd >= 20, chain = yd != null && yd >= 10, mid = yd != null && yd >= 5, fd = /1st down/i.test(lb);   // (the league pays a bonus per first down, so the play-by-play says which plays were one)
    if (pts < 0 && !/yd (run|catch|pass)/.test(lb) || /sacked/i.test(lb)) {
      if (/sacked/i.test(lb)) return { seq: [["stand", 0.3, 0.5, 0.5], ["stumble", 0.45, 0.5, 0.6], ["laid", 0.9, 0.6, 0.6]], reps: 1 };
      if (/interception/i.test(lb)) return { seq: [["throw", 0.45, 0.5, 0.5], ["nono", 0.9, 0.5, 0.5]], reps: 1 };
      return { seq: [["run", 0.35, 0.2, 0.55, true], ["stumble", 0.4, 0.55, 0.65], ["laid", 0.9, 0.65, 0.65]], reps: 1 };   // a fumble, a safety...
    }
    if (pos === "DEF") {
      if (/interception|pick/i.test(lb)) return { seq: [["catch", 0.45, 0.2, 0.25], ["run", 0.55, 0.25, 1, true], [c1, 0.9, 1, 1]], reps: td ? 2 : 1 };
      if (/sack/i.test(lb)) return { seq: [["swim", 0.4, 0.3, 0.6], ["lunge", 0.35, 0.6, 0.7], [c1, 0.9, 0.7, 0.7]], reps: 2 };
      if (/fumble/i.test(lb)) return { seq: [["dive", 0.45, 0.4, 0.5], [c1, 0.9, 0.5, 0.5]], reps: 2 };
      if (/safety/i.test(lb)) return { seq: [["swim", 0.4, 0.3, 0.6], [c1, 0.8, 0.6, 0.6], [c2, 0.8, 0.6, 0.6]], reps: 2 };
      return { seq: [["stand", 0.2, 0.5, 0.5], [c1, 0.9, 0.5, 0.5]], reps: 1 };   // a stop, a three-and-out, tackles for loss
    }
    if (pos === "K") {
      var made = !/missed|blocked/i.test(lb);
      return { seq: [["kick", 0.8, 0.5, 0.5], made ? [yd != null && yd >= 50 ? "pump" : "cheer", 0.9, 0.5, 0.5] : ["nono", 0.9, 0.5, 0.5]], reps: made && yd != null && yd >= 50 ? 2 : 1 };
    }
    if (/pass/i.test(lb) && pos === "QB") {
      if (td) return { seq: [["throw", 0.5, 0.5, 0.5], ["point", 0.7, 0.5, 0.5], [c1, 0.9, 0.5, 0.5], [c2, 0.9, 0.5, 0.5]], reps: 2 };
      var q = [["throw", 0.45, 0.5, 0.5]]; if (big) q.push(["point", 0.7, 0.5, 0.5]); else if (!fd && chain) q.push(["pump", 0.7, 0.5, 0.5]); else if (!fd) q.push(["stand", 0.25, 0.5, 0.5]); if (fd) q.push(["fd", 1.5, 0.5, 0.5]);
      return { seq: q, reps: big ? 3 : chain ? 2 : 1 };
    }
    if (/catch|rec/i.test(lb)) {
      var c = [["catch", 0.45, 0.2, 0.25], ["run", td || big ? 0.9 : mid ? 0.6 : 0.35, 0.25, td || big ? 1 : mid ? 0.8 : 0.5, true]];
      if (td) c.push([c1, 0.9, 1, 1], [c2, 0.9, 1, 1]); else if (fd) c.push(["fd", 1.5, td || big ? 1 : mid ? 0.8 : 0.5, td || big ? 1 : mid ? 0.8 : 0.5]); else if (chain) c.push(["pump", 0.7, 0.8, 0.8]);
      return { seq: c, reps: td ? 2 : big ? 2 : 1 };
    }
    if (/run|rush|scramble/i.test(lb) || (yd != null)) {
      var r = [["run", td || big ? 1.0 : mid ? 0.65 : 0.4, 0.05, td || big ? 1 : mid ? 0.8 : 0.45, true]];
      if (mid && !big && !td) r.splice(1, 0, ["spin", 0.35, 0.8, 0.85]);
      if (td) r.push([c1, 0.9, 1, 1], [c2, 0.9, 1, 1]); else if (fd) r.push(["fd", 1.5, td || big ? 1 : mid ? 0.8 : 0.45, td || big ? 1 : mid ? 0.8 : 0.45]); else if (chain) r.push(["pump", 0.7, 0.9, 0.9]);
      return { seq: r, reps: td ? 2 : big ? 2 : 1 };
    }
    return { seq: [["stand", 0.2, 0.5, 0.5], [c1, 0.9, 0.5, 0.5]], reps: 1 };
  }
  // a ball in flight between two points of an ordinary page (not the field): the Rum Bowl's own football and flight look, so a scoring play in a list reads the same as in a replay.
  // A kick tumbles end over end and swells as it climbs, a pass is a spiral; both leave the replay's short cream trail and a shadow on the "grass" under the flight, and a pass is the
  // replay's bullet (blue tracer, dark halo, launch ring); o.deep is the long spiral instead (cream trail, a streak behind it, swelling as it climbs). o: {x0,y0,x1,y1 in px inside host, lift px, ms, kick, deep, hold ms (the ball waits on the grass at its start first), then}
  function flyBall(host, o) {
    var Z = o.z || 0.85, up = Math.round((o.lift || 40) + 14), w = Math.ceil(host.clientWidth / Z), top = -up, hh = Math.ceil((host.clientHeight + up) / Z), cv = document.createElement('canvas'), g;
    cv.width = w; cv.height = hh; cv.style.cssText = 'position:absolute;left:0;top:' + top + 'px;width:' + w * Z + 'px;height:' + hh * Z + 'px;image-rendering:pixelated;pointer-events:none;z-index:7;grid-column:1/-1;grid-row:1/-1';
    host.appendChild(cv); g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    var t0 = performance.now() + (o.hold || 0), hist = [], ms = o.ms || 1000, kick = !!o.kick, deep = !!o.deep, ex = (o.x1 - o.x0), ey = (o.y1 - o.y0), lift = (o.lift || 40) / Z;
    var P = function (k) { var h = 4 * lift * k * (1 - k); return { x: (o.x0 + ex * k) / Z, y: (o.y0 + ey * k - top) / Z, gy: (o.y0 + ey * k - top) / Z, h: h }; };
    var stopped = false;
    function frame(now) {
      if (stopped) { if (cv.parentNode) cv.parentNode.removeChild(cv); return; }
      if (now < t0) { g.clearRect(0, 0, w, hh); var p0 = P(0); g.fillStyle = '#00000066'; g.fillRect(Math.round(p0.x - 2), Math.round(p0.gy + 3), 5, 1); ballSprite(g, Math.round(p0.x), Math.round(p0.y), 0.15, 0, 1); requestAnimationFrame(frame); return; }   // on the grass, laces up, waiting to be kicked
      var k = Math.min(1, (now - t0) / ms), t = (now - t0) / 1000, b = P(k), by = b.y - b.h;
      g.clearRect(0, 0, w, hh); hist.push([b.x, by]); if (hist.length > 16) hist.shift();
      var shw = Math.max(2, 5 - Math.round(b.h / 5)); g.fillStyle = b.h > 6 ? '#00000044' : '#00000066'; g.fillRect(Math.round(b.x - shw / 2), Math.round(b.gy + 3), shw, 1);   // its shadow on the grass
      var i, n = hist.length;
      if (!kick && !deep) {   // the bullet: a hot tracer stretching back, a dark halo so it never loses the page, a launch ring
        for (i = 0; i < n - 1; i++) { var q = (n - 1 - i); g.fillStyle = 'rgba(' + (q > 7 ? '90,190,255' : '232,252,255') + ',' + Math.max(0, .95 - q * .06).toFixed(2) + ')'; g.fillRect(Math.round(hist[i][0]) - 1, Math.round(hist[i][1]), 3, q <= 3 ? 3 : q <= 8 ? 2 : 1); }
        g.fillStyle = 'rgba(6,10,28,.55)'; g.fillRect(Math.round(b.x) - 6, Math.round(by) - 3, 13, 7); g.fillRect(Math.round(b.x) - 5, Math.round(by) - 4, 11, 9);
        var lk = t / 0.16; if (lk >= 0 && lk < 1) for (var rq = 0; rq < 16; rq++) { var ra = rq / 16 * Math.PI * 2, rr = 2 + lk * 11; g.fillStyle = 'rgba(255,255,255,' + (1 - lk).toFixed(2) + ')'; g.fillRect(Math.round(hist[0][0] + Math.cos(ra) * rr), Math.round(hist[0][1] + Math.sin(ra) * rr * .7), 2, 2); }
      } else { if (deep && n > 4) { g.fillStyle = '#ffffff26'; g.fillRect(Math.round(hist[n - 4][0]), Math.round(hist[n - 4][1]), 2, 1); g.fillRect(Math.round(hist[n - 7 < 0 ? 0 : n - 7][0]), Math.round(hist[n - 7 < 0 ? 0 : n - 7][1]), 1, 1); } for (i = 3; i >= 1; i--) { var h2 = hist[n - 1 - i * 2]; if (!h2) continue; g.fillStyle = 'rgba(255,244,214,' + (0.16 * (4 - i)).toFixed(2) + ')'; g.fillRect(Math.round(h2[0]) - 1, Math.round(h2[1]), 2, 2); } }   // the short cream trail (a kick, a deep spiral)
      for (var gr = 3; gr >= 1; gr--) { g.fillStyle = 'rgba(255,230,150,' + (0.05 + 0.03 * (4 - gr)).toFixed(2) + ')'; var r2 = 2 + gr * 2; g.fillRect(Math.round(b.x) - r2, Math.round(by) - r2 + 1, r2 * 2, r2 * 2 - 2); g.fillRect(Math.round(b.x) - r2 + 1, Math.round(by) - r2, r2 * 2 - 2, r2 * 2); }   // a faint warm glow so the ball reads against the page
      var pv = hist[Math.max(0, n - 3)], th = kick ? t * 12 : Math.atan2(by - pv[1], b.x - pv[0] || 0.01) + Math.sin(t * 17) * 0.05, zm = 1 + Math.min(kick ? 0.35 : deep ? 0.55 : 0.3, b.h * (deep ? 0.07 : 0.06));
      ballSprite(g, Math.round(b.x), Math.round(by), th, t * 30, 1, zm);
      if (k < 1) requestAnimationFrame(frame); else { if (cv.parentNode) cv.parentNode.removeChild(cv); if (o.then) o.then(); }
    }
    requestAnimationFrame(frame);
    return { stop: function () { stopped = true; } };   // (a loose ball: hold it for a long while on the grass, then stop() when someone picks it up)
  }
  window.DTFRetro = { dayPose: dayPose, flyBall: flyBall, kind: kind, plan: rbPlan, _altKeys: function (tm) { return Object.keys(ALTS).filter(function (q) { return q.indexOf(tm + ':') === 0; }); }, _dressAlt: function (k, key) { return dressAlt(k, false, ALTS[key], null, colors(k.tm)); }, _head: function (v) { HEADT = v || null; }, _face: function (v) { FACE = v || null; }, _men: function () { return drawMen.apply(null, arguments); }, _where: function (S, a, t) { return where(S, a, t); }, _round: function (on) { NOROUND = !on; }, _ballAt: function (S, t) { return ballAt(S, t); }, _dbg: function (S, t) { var a = holdAt(S.ball, t); return { a: a && a.pos, w: a && where(S, a, t), cp: a && carryPt(S, a, t), pose: a && poseAt(S, a, t), hw: handAt(S, t) }; }, _pose: function (g, x, y, k, dir, pose, ph, lift, t, ball) { player(g, x, y, k, dir, pose, t || 1, false, lift || 0, ph, !!ball); }, fbTeam: function (code, e) { if (!e || !e.colors) return; TEAMC[code] = [e.colors[0], e.colors[1] || '#ffffff']; HELM[code] = e.helmet || e.colors[0]; if (e.kit) FBKIT[code] = e.kit; else delete FBKIT[code]; TINI[code] = e.ini || ''; if (e.ez) EZ[code] = e.ez; else delete EZ[code]; if (e.decal) FBTS[code] = e; else delete FBTS[code]; if (e.logo && !(LOGOS[code] && LOGOS[code].src === e.logo)) { var L = LOGOS[code] = { ok: false, cbs: [], img: new Image(), big: {}, src: e.logo }; L.img.onload = function () { L.ok = true; L.cbs.forEach(function (f) { try { f(); } catch (x) { /* gone */ } }); L.cbs = []; }; L.img.src = e.logo; } Object.keys(HELMC).forEach(function (k) { if (k.indexOf(code) === 0) delete HELMC[k]; }); }, _pfb: function (g, x, y, k, dir, pose, t, face, ball, ph) { FACE = face || null; GAIT = null; player(g, x, y, k, dir, pose, t, false, 0, ph || 0, !!ball); FACE = null; }, _boothReset: function () { BOOTH.n = 0; BOOTH.last = null; BOOTH.used = {}; BOOTH.said = {}; BOOTH.lead = null; }, onVo: function (f) { VO.duck.push(f); }, voStop: voStop, _voKey: voKey, _vo: VO, pxLab: pxLab, PXBTN: PXBTN, _call: function (S) { return callOf(S); }, _routes: function () { return { CONC: CONC, PLAYRT: PLAYRT, RTAL: RTAL }; }, _helm: helmetCanvas, _bs: buildScale, _v2: function (b) { V2 = !!b; }, _gait: function (o) { GAIT = o; }, _kit: function (tm, home, sk, no) { var pc = colors(tm), hm = HELM[tm] || pc[0], pants = lum(pc[1]) > .5 ? pc[1] : home ? '#e6e6e6' : pc[0]; var k0 = { sock: pc[0], tm: tm, shirt: home ? pc[0] : '#f2f2f2', helmet: hm, stripe: lum(hm) > .6 ? pc[0] : pc[1], pants: pants, num: home ? (lum(pc[0]) > .7 ? '#111111' : '#ffffff') : pc[0], skin: SKIN[sk], no: no, logo: LOGOS[tm], look: lookOf({ name: tm + no }, tm, 'wr', no, sk, pc) }; return arguments[4] && ALTS[tm + ':' + arguments[4]] ? dressAlt(k0, true, ALTS[tm + ':' + arguments[4]], null, pc) : k0; }, _alts: function () { return ALTS; }, _altwk: ALTWK, _helmet: helmetIcon, _helmetS: function (t) { return helmetCanvas(t, false); }, _player: player, sprite: sprite, icon: icon, text: text, colors: colors, setData: function (d) { DATA = d; voLoad(); }, ready: READY, rat: function (sid) { return RATS && RATS[sid] || null; }, rats: function () { return RATS || {}; }, scene: scene, play: play,
    // the sound bites land on the same moments on every page (the reel, the game viewer, the weekly recap): the third-down call on the snap, "all the way"
    // and the big-gain calls once he is running after the catch (and the touchdown call as he gets there), everything else as the play is decided.
    // fire(file) is the page's own player (it checks that the play is still on and the sound is up); tdFile is the touchdown call for a long score
    cueAt: function (sc, key, file, fire, tdFile) {
      var SCORE = sc.scoreT != null ? sc.scoreT : sc.end * .6, at = [], im = function (re) { var e = (sc.imp || []).filter(function (z) { return re.test(z.k); }).sort(function (u, v) { return u.t - v.t; })[0]; return e ? e.t : null; };
      var fd = (sc.texts || []).filter(function (x) { return x.s === 'FIRST DOWN!'; })[0], stop = sc.tkT != null ? sc.tkT : SCORE;
      var AN = { td: sc.tdT != null ? sc.tdT : SCORE, catch: im(/^(get|toe|dive)$/), after: sc.tdT != null ? sc.tdT : stop, yac: sc.cue && sc.cue.yac != null ? sc.cue.yac : SCORE * .6, contact: im(/^(stiff|truck|juke|spin|cut|shove|tkl)$/), first: fd ? fd.t : null, snap: sc.snap || 0.4, fum: im(/^fum$/), int: im(/^int$/), sack: im(/^(sack|qbhit)$/), stop: stop, fg: sc.fgX ? sc.fgX.t : null };
      var lead = function (t1, h) { var t = t1, u = 0; while (u < h && t > 0.05) { var r = (sc.tempo || 1) * RP.speed * rateAt(sc, t); t -= 0.02 * r; u += 0.02; } return Math.max(0.05, t); };   // back from the moment by h real seconds, through any slow motion
      var nm = String(file || '').split('/').pop(), B = BITE[nm], T = function (f) { var b2 = BITE[String(f || '').split('/').pop()]; if (!b2) return null; var an = AN[b2[1]]; if (an == null) an = b2[1] === 'catch' || b2[1] === 'contact' || b2[1] === 'first' ? stop - 0.2 : SCORE; return lead(an + (b2[1] === 'after' ? 0.25 * (sc.tempo || 1) * RP.speed : 0), b2[0]); };
      if (B) {   // each bite placed so its key words land on the thing they are about: "touchdown" as he crosses, "intercepted" on the pick, "first down" as he moves the chains, the 3rd-down call over the snap, the long-run calls while he is running
        var t0 = T(file); at.push({ t: t0, fn: function () { fire(file); } });
        if (key === 'tdLong' && tdFile && sc.td && B[1] !== 'td') { var t1 = T(tdFile), endMain = t0 + B[2] * (sc.tempo || 1) * RP.speed; if (t1 != null && t1 >= endMain - 0.1) at.push({ t: t1, fn: function () { fire(tdFile, true); } }); }
      } else {   // a bite with no timing on record: as before
        var YAC = { tdLong: 1, bigGain: 1 };
        if (key === 'thirdDown') at.push({ t: (sc.snap || 0) + 0.25, fn: function () { fire(file); } });
        else if (YAC[key]) { at.push({ t: AN.yac, fn: function () { fire(file); } }); if (key === 'tdLong' && tdFile && sc.td) at.push({ t: SCORE, fn: function () { fire(tdFile, true); } }); }
        else at.push({ t: Math.max(0.4, SCORE - (sc.scoreT != null ? 0.15 : 0)), fn: function () { fire(file); } });
      }
      sc.onAt = (sc.onAt || []).concat(at);
    },
    // the commentator's WHOOP, right on the juke or spin of a touchdown run (only when the play has one)
    whoopAt: function (sc, file, fire) {
      if (!file || !sc.td || !(sc.imp || []).some(function (e) { return e.k === 'juke' || e.k === 'spin'; })) return false;
      var done = false; sc.onImp = function (e) { if (done || (e.k !== 'juke' && e.k !== 'spin')) return; done = true; fire(file, true); }; return true;
    },
    speed: function () { return RP.speed; }, view: function () { return RP.view; }, call: function () { return RP.call; }, setCall: function () { /* the booth was removed */ }, pv: function () { return RP.pv; }, setPv: function (b) { RP.pv = !!b; rpSave(); }, setView: function (v) { rpView(v); rpSave(); }, card: function (cv, S, t) {   // only the end-of-play card, on a clear canvas (laid over a highlight video's last frame)
    if (!S._cardKit) { var oc = document.createElement('canvas'); oc.width = W; oc.height = H; draw(oc.getContext('2d'), S, S.end); S._cardKit = true; }   // one pass of the play off screen dresses the players, so his sprite has its kit
    var g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false; S.endCard = true; endCard(g, S, cardT(S) + Math.max(0, t)); }, frame: function (cv, S, t, live) { var g = cv.getContext("2d"); g.imageSmoothingEnabled = false; SPRC = !!live; draw(g, S, t); SPRC = true; }, kind: kind, W: W, H: H, _at: at, _ball: ballAt };
})();
