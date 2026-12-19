// Pixel replay: a big play with no clip gets a short 16-bit style re-enactment, drawn on a small canvas (no images): a tilted field, both
// full lineups in the teams' colours, the ball in the air. It is an illustration from the play's label (kind and yards), not footage:
// the formation, routes and defenders are made up.
// DTFRetro.scene(label, offTeam, defTeam, ourIsDef, hud) -> a scene or null; DTFRetro.play(canvas, scene, isPaused) -> stop function.
(function () {
  var W = 256, H = 144, SX = 9, SY = 6.2;   // canvas pixels; pixels per yard along and across the field (squashed: a tilted look)
  var TEAMC = { ARI: ['#97233F', '#FFB612'], ATL: ['#A71930', '#111111'], BAL: ['#241773', '#9E7C0C'], BUF: ['#00338D', '#C60C30'], CAR: ['#0085CA', '#101820'],
    CHI: ['#0B162A', '#C83803'], CIN: ['#FB4F14', '#111111'], CLE: ['#311D00', '#FF3C00'], DAL: ['#003594', '#869397'], DEN: ['#FB4F14', '#002244'],
    DET: ['#0076B6', '#B0B7BC'], GB: ['#203731', '#FFB612'], HOU: ['#03202F', '#A71930'], IND: ['#002C5F', '#A2AAAD'], JAX: ['#006778', '#D7A22A'],
    KC: ['#E31837', '#FFB81C'], LV: ['#111111', '#A5ACAF'], LAC: ['#0080C6', '#FFC20E'], LAR: ['#003594', '#FFA300'], MIA: ['#008E97', '#FC4C02'],
    MIN: ['#4F2683', '#FFC62F'], NE: ['#002244', '#C60C30'], NO: ['#101820', '#D3BC8D'], NYG: ['#0B2265', '#A71930'], NYJ: ['#125740', '#FFFFFF'],
    PHI: ['#004C54', '#A5ACAF'], PIT: ['#101820', '#FFB612'], SF: ['#AA0000', '#B3995D'], SEA: ['#002244', '#69BE28'], TB: ['#D50A0A', '#34302B'],
    TEN: ['#0C2340', '#4B92DB'], WAS: ['#5A1414', '#FFB612'] };
  function colors(t) { return TEAMC[t] || ['#dddddd', '#444444']; }

  // ---- a 5x5 pixel font (rows of 5 bits, 16 = left)
  var FONT = { A: [14, 17, 31, 17, 17], B: [30, 17, 30, 17, 30], C: [15, 16, 16, 16, 15], D: [30, 17, 17, 17, 30], E: [31, 16, 30, 16, 31], F: [31, 16, 30, 16, 16], G: [15, 16, 19, 17, 15], H: [17, 17, 31, 17, 17], I: [31, 4, 4, 4, 31], J: [7, 2, 2, 18, 12], K: [18, 20, 24, 20, 18], L: [16, 16, 16, 16, 31], M: [17, 27, 21, 17, 17], N: [17, 25, 21, 19, 17], O: [14, 17, 17, 17, 14], P: [30, 17, 30, 16, 16], Q: [14, 17, 21, 18, 13], R: [30, 17, 30, 18, 17], S: [15, 16, 14, 1, 30], T: [31, 4, 4, 4, 4], U: [17, 17, 17, 17, 14], V: [17, 17, 17, 10, 4], W: [17, 17, 21, 27, 17], X: [17, 10, 4, 10, 17], Y: [17, 10, 4, 4, 4], Z: [31, 2, 4, 8, 31], 0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 6, 1, 30], 4: [18, 18, 31, 2, 2], 5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4], 8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14], '!': [4, 4, 4, 0, 4], "'": [4, 4, 0, 0, 0], '-': [0, 0, 14, 0, 0], '+': [0, 4, 14, 4, 0], '.': [0, 0, 0, 0, 4], ' ': [0, 0, 0, 0, 0], ':': [0, 4, 0, 4, 0], '@': [14, 17, 23, 22, 15], '&': [12, 18, 13, 18, 13] };
  function text(g, s, x, y, k, col, center, flat) {
    s = String(s).toUpperCase(); var w = s.length * 6 * k - k; if (center) x = Math.round(x - w / 2);
    (flat ? [[col, 0]] : [['#000000', k], [col, 0]]).forEach(function (pass) {
      g.fillStyle = pass[0];
      for (var i = 0; i < s.length; i++) { var gl = FONT[s[i]] || FONT[' ']; for (var r = 0; r < 5; r++) for (var c = 0; c < 5; c++) if (gl[r] & (16 >> c)) g.fillRect(x + i * 6 * k + c * k + pass[1], y + r * k + pass[1], k, k); }
    });
  }

  // ---- paths: [[t, x, y], ...] in yards; position at time t, clamped at both ends
  function at(path, t) {
    if (t <= path[0][0]) return { x: path[0][1], y: path[0][2], mv: false };
    for (var i = 1; i < path.length; i++) {
      var a = path[i - 1], b = path[i];
      if (t <= b[0]) { var k = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k, mv: Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) > 0.3 }; }
    }
    var z = path[path.length - 1]; return { x: z[1], y: z[2], mv: false };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---- what kind of play the label is (Sleeper-style labels: "34 yd TD catch", "48 yd field goal", "interception (Name)", ...)
  function kind(lab) {
    lab = lab || ''; var m = /(-?\d+)\s*yd/.exec(lab), y = m ? +m[1] : 0, td = /\bTD\b/.test(lab);
    if (/scoring adjustment|stat correction|allowed|blocked/i.test(lab)) return null;
    if (/field goal/i.test(lab)) return { k: 'fg', y: clamp(y || 35, 18, 66) };
    if (/pick-six|interception return TD/i.test(lab)) return { k: 'int', y: clamp(y || 40, 5, 99), td: true };
    if (/interception/i.test(lab)) return { k: 'int', y: 0 };
    if (/-pt (pass|catch)/i.test(lab)) return { k: 'pass', y: 2, td: true, two: true, qb: /pass/i.test(lab) };
    if (/-pt run/i.test(lab)) return { k: 'run', y: 2, td: true, two: true };
    if (/fumble/i.test(lab) && /yd (catch|run)/i.test(lab)) return { k: 'fum', off: true };   // our ball carrier lost it
    if (/fumble/i.test(lab)) return { k: 'fum' };
    if (/sack/i.test(lab)) return { k: 'sack' };
    if (/yd (TD )?(pass|catch)/i.test(lab) && y > 0) return { k: 'pass', y: clamp(y, 1, 99), td: td, qb: /pass/i.test(lab) };
    if (/yd (TD )?run/i.test(lab) && y > 0) return { k: 'run', y: clamp(y, 1, 99), td: td };
    return null;
  }

  // ---- scenes. Offense always moves right (+x); goal line at x = 110, end zone 110-120. Actors: { o: offense?, p: path, hl: our player }
  function scene(lab, offT, defT, ourIsDef, hud) {
    var K = kind(lab); if (!K) return null;
    var S = { actors: [], ball: [], texts: [], off: colors(offT), def: colors(defT), end: 3.2, hud: hud || null, td: !!K.td || K.k === 'fg' };
    var A = function (o, p, hl) { var a = { o: o, p: p, hl: !!hl }; S.actors.push(a); return a; };
    var C = function (o, x, y, react, spd) { var a = { o: o, p: [[0, x, y]], chase: { x: x, y: y, r: react, v: spd } }; S.actors.push(a); return a; };
    var line = function (los, t1, rb) {   // the rest of both lineups: linemen locked up, the others drifting to the ball
      S.los = los;
      [23.3, 24.9, 26.5, 28.1, 29.7].forEach(function (y, i) { A(true, [[0, los - 1, y], [0.25, los - 1, y], [t1, los - 1.6, y + (i - 2) * .25], [3.5, los - 2, y + (i - 2) * .35]]); });
      [24.1, 25.7, 27.3, 28.9].forEach(function (y, i) { A(false, [[0, los + 1, y], [0.25, los + 1, y], [t1, los - 0.4, y + (i - 1.5) * .4], [3.5, los - 1, y + (i - 1.5) * .6]]); });
      A(true, [[0, los - 1, 31.5], [0.25, los - 1, 31.5], [1.6, los + 9, 35]]);   // the tight end
      A(true, [[0, los - 1, 44], [0.25, los - 1, 44], [1.6, los + 14, 40]]);   // the far receiver
      if (!rb) A(true, [[0, los - 6, 28], [0.25, los - 6, 28], [1, los - 3, 22]]);   // the back, staying in to block
      C(false, los + 5, 21, 0.55, 6.5); C(false, los + 5, 32, 0.6, 6.5); C(false, los + 6, 44, 0.8, 7); C(false, los + 14, 36, 0.7, 7.5);
    };
    var dur = function (yd, base, per) { return base + yd * per; };
    var tdText = function (t, two) { S.texts.push({ t: t, s: two ? '2-POINT GOOD!' : 'TOUCHDOWN!', big: true, flash: true }); };
    if (K.k === 'pass') {
      var y = K.y, los = K.td ? 110 - y : clamp(100 - y - 12, 20, 60), air = y >= 12 ? Math.min(y * 0.6, 40) : Math.max(2, y * 0.7);
      var tt = 0.75, tc = tt + 0.3 + air * 0.012, te = Math.min(2.55, tc + 0.15 + Math.max(0, y - air) * 0.028), cx = los + air;
      var endX = K.td ? 112.5 : los + y;
      var qb = A(true, [[0, los - 3, 26.5], [0.5, los - 7, 26.5], [te, los - 7, 26.5]], K.qb && !ourIsDef);
      var wr = A(true, [[0, los - 1, 13], [0.25, los + 2, 13], [tc, cx, 17], [te, endX, 21]], !K.qb && !ourIsDef);
      line(los, 0.9);
      A(false, [[0, los + 6, 13], [tc, cx - 1.5, 15], [te, endX - (K.td ? 6 : 1), 19.5]]);   // the corner chases
      A(false, [[0, los + 16, 31], [tc, cx + 6, 24], [te, endX - (K.td ? 4 : 0.6), K.td ? 27 : 21.5]]);   // the safety closes in
      S.ball = { hold: [[0, tt, qb], [tc, 99, wr]], fly: [[tt, tc, peakFor(air)]] };
      S.down = K.td ? null : { a: wr, t: te };
      if (K.td) tdText(te + 0.05, K.two); else S.texts.push({ t: te + 0.05, s: y + ' YD CATCH', big: true });
      S.end = te + 0.9;
    } else if (K.k === 'run') {
      var y2 = K.y, los2 = K.td ? 110 - y2 : clamp(100 - y2 - 12, 20, 60), te2 = Math.min(2.6, dur(y2, 0.9, 0.03)), endX2 = K.td ? 112.5 : los2 + y2;
      var q2 = A(true, [[0, los2 - 3, 26.5], [0.3, los2 - 3.5, 26.2]]);
      var path = [[0, los2 - 6, 26.5], [0.3, los2 - 4, 26.4], [0.55, los2 + 0.5, 24]], n = Math.max(1, Math.floor(y2 / 9));
      for (var i = 1; i <= n; i++) { var k = i / (n + 1); path.push([0.55 + (te2 - 0.55) * k, los2 + 0.5 + (endX2 - los2 - 0.5) * k, 26 + (i % 2 ? 4 : -3)]); }
      path.push([te2, endX2, 25]);
      var rb = A(true, path, !ourIsDef);
      line(los2, 0.7, true);
      var mid = at(path, 0.85);
      A(false, [[0, los2 + 5, 30], [0.85, mid.x + 0.5, mid.y + 0.6], [1.2, mid.x + 1, mid.y + 2]]);   // the linebacker dives and misses
      A(false, [[0, los2 + 14, 19], [te2, endX2 - (K.td ? 5 : 0.8), K.td ? 21 : 24]]);
      S.ball = { hold: [[0, 0.3, q2], [0.3, 99, rb]], fly: [] };
      S.down = K.td ? null : { a: rb, t: te2 };
      if (K.td) tdText(te2 + 0.05, K.two); else S.texts.push({ t: te2 + 0.05, s: y2 + ' YD RUN', big: true });
      S.end = te2 + 0.9;
    } else if (K.k === 'fg') {
      var spot = 120 - K.y, kt = 0.55, fl = 0.8 + K.y * 0.012;
      A(true, [[0, spot + 7, 26.5]]); var holder = A(true, [[0, spot - 0.2, 27.3]]);
      var kicker = A(true, [[0, spot - 3.5, 23.5], [kt, spot - 0.6, 26.2], [kt + 0.3, spot + 0.6, 26.5]], !ourIsDef);
      [21.5, 23.1, 24.8, 28.2, 29.9, 31.5].forEach(function (yy) { A(true, [[0, spot + 6.8, yy]]); A(false, [[0, spot + 8.2, yy + .3], [0.25, spot + 8.2, yy + .3], [kt + 0.3, spot + 7.3, yy]]); });
      A(false, [[0, spot + 8.2, 26.5], [0.25, spot + 8.2, 26.5], [kt + 0.35, spot + 6, 26.8]]); S.los = spot + 7;
      S.ball = { hold: [[0, kt, holder]], fly: [[kt, kt + fl, 6 + K.y * 0.07]], to: [126, 26.5], from: [spot, 26.5] };
      S.posts = true; S.texts.push({ t: kt + fl + 0.05, s: "IT'S GOOD!", big: true, flash: true });
      S.end = kt + fl + 1.0; S.kickers = kicker;
    } else if (K.k === 'int') {
      // the defense (ours) picks it off and runs it back left
      var los3 = K.td ? clamp(10 + K.y - 12, 25, 100) : 55, cx3 = los3 + 12, tt3 = 0.7, tc3 = tt3 + 0.45;
      var back = K.td ? 7.5 : cx3 - 22, te3 = Math.min(2.6, tc3 + 0.2 + (cx3 - back) * 0.025);
      var q3 = A(true, [[0, los3 - 3, 26.5], [0.5, los3 - 7, 26.5]]);
      A(true, [[0, los3 - 1, 17], [tc3, cx3 + 0.6, 19], [te3, back + 2, 16]]);   // the intended receiver, then chasing
      line(los3, 0.9);
      var pick = A(false, [[0, cx3 + 6, 22], [tc3, cx3 - 0.4, 19.6], [tc3 + 0.35, cx3 - 4, 13], [te3, back, 15]], ourIsDef);
      A(false, [[0, los3 + 15, 33], [te3, back + 5, 21]]);
      S.ball = { hold: [[0, tt3, q3], [tc3, 99, pick]], fly: [[tt3, tc3, peakFor(12)]] };
      S.texts.push({ t: tc3, s: 'INTERCEPTED!', big: true, until: K.td ? te3 : 99 });
      if (K.td) S.texts.push({ t: te3 + 0.05, s: 'PICK SIX!', big: true, flash: true }); else S.down = { a: pick, t: te3 };
      S.end = te3 + 0.9;
    } else {   // sack or fumble: the rusher (ours, unless our ball carrier lost it) gets home
      var los4 = 50, hit = 1.05;
      var carrier = K.off ? A(true, [[0, los4 - 6, 26.5], [0.3, los4 - 4, 26.4], [hit, los4 + 4, 24]], true) : A(true, [[0, los4 - 3, 26.5], [0.5, los4 - 7, 26.5], [hit, los4 - 7.5, 26]]);
      var hc = at(carrier.p, hit);
      line(los4, 0.8);
      var rush = A(false, K.off ? [[0, los4 + 7, 21], [hit, hc.x + 0.6, hc.y - 0.6]] : [[0, los4 + 1, 31.5], [0.4, los4 - 1, 31], [hit, hc.x + 0.6, hc.y + 0.8]], ourIsDef && K.k === 'sack');
      S.down = { a: carrier, t: hit };
      if (K.k === 'sack') { S.ball = { hold: [[0, 99, carrier]], fly: [] }; S.texts.push({ t: hit, s: 'SACK!', big: true, flash: true }); S.end = hit + 1.3; }
      else {
        var land = [hc.x - 2.5, hc.y + 3.5], rec = A(false, [[0, los4 + 9, 31], [hit + 0.45, land[0] + 0.4, land[1] + 0.3], [hit + 1.2, land[0] - 6, land[1] + 2]], ourIsDef);
        S.ball = { hold: [[0, hit, carrier], [hit + 0.45, 99, rec]], fly: [[hit, hit + 0.45, 3]], from: [hc.x, hc.y], to: land };
        S.texts.push({ t: hit, s: 'FUMBLE!', big: true, flash: true }); S.end = hit + 1.6; void rush;
      }
    }
    S.end = clamp(S.end, 2.6, 3.6);
    return S;
  }
  function peakFor(air) { return 3 + air * 0.22; }

  // ---- drawing
  function ballAt(S, t) {
    var B = S.ball, i;
    for (i = 0; i < B.fly.length; i++) {
      var f = B.fly[i]; if (t >= f[0] && t < f[1]) {
        var k = (t - f[0]) / (f[1] - f[0]);
        var a = B.from ? { x: B.from[0], y: B.from[1] } : posHeld(S, f[0] - 1e-3), b = B.to ? { x: B.to[0], y: B.to[1] } : posHeld(S, f[1] + 1e-3);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, h: 4 * f[2] * k * (1 - k), air: true };
      }
    }
    var p = posHeld(S, t); return p ? { x: p.x, y: p.y, h: 1.6, held: true } : (B.to ? { x: B.to[0], y: B.to[1], h: 0 } : { x: 60, y: 26.5, h: 0 });
  }
  function holdAt(B, t) { for (var i = 0; i < B.hold.length; i++) if (t >= B.hold[i][0] && t < B.hold[i][1]) return B.hold[i][2]; return null; }
  function posHeld(S, t) { var a = holdAt(S.ball, t); if (!a) return null; var p = where(S, a, t); return { x: p.x + 0.6, y: p.y }; }
  // where an actor is: on its path, or (a pursuer) closing on the ball from where it lined up
  function where(S, a, t) {
    if (!a.chase) return at(a.p, t);
    var c = a.chase, go = Math.max(0, t - c.r);
    if (!go) return { x: c.x, y: c.y, mv: false };
    var b = ballAt(S, Math.max(0, t - 0.3)), dx = b.x - c.x, dy = b.y - c.y, d = Math.sqrt(dx * dx + dy * dy) || 1, run = Math.min(go * c.v, Math.max(0, d - 1.6));
    return { x: c.x + dx / d * run, y: c.y + dy / d * run, mv: run < d - 1.6 };
  }

  // the field, drawn once per scene at full size and then panned: grass in mowed 5-yard bands with a little noise, lines, hash marks,
  // the yard numbers lying on the grass, and the end zones in the teams' colours
  var M = 5;   // yards of sideline drawn beyond each edge of the field
  function field(S) {
    var fw = Math.ceil(130 * SX), fh = Math.ceil((53.3 + 2 * M) * SY), cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
    var g = cv.getContext('2d'), X = function (x) { return Math.round((x + 5) * SX); }, Y = function (y) { return Math.round((y + M) * SY); };
    g.fillStyle = '#3f7a2e'; g.fillRect(0, 0, fw, fh);
    for (var yd = 0; yd < 120; yd += 5) { g.fillStyle = (yd / 5) % 2 ? '#5d9c3f' : '#67a848'; g.fillRect(X(yd), Y(0), X(yd + 5) - X(yd), Y(53.3) - Y(0)); }
    [[0, S.off], [110, S.def]].forEach(function (z) {   // end zones, with diagonal stripes
      g.fillStyle = z[1][0]; g.fillRect(X(z[0]), Y(0), X(z[0] + 10) - X(z[0]), Y(53.3) - Y(0));
      var x0 = X(z[0]), w = X(z[0] + 10) - x0, h = Y(53.3) - Y(0);
      g.fillStyle = '#ffffff1c'; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (((xx + yy) % 14) < 4) g.fillRect(x0 + xx, Y(0) + yy, 1, 1);
    });
    var rnd = 7; function r() { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }
    for (var n = 0; n < fw * fh / 9; n++) { g.fillStyle = r() < .5 ? '#00000014' : '#ffffff12'; g.fillRect(Math.floor(r() * fw), Math.floor(r() * fh), 1, 1); }
    g.fillStyle = '#f4f4ee';
    g.fillRect(X(0), Y(0) - 2, X(120) - X(0), 2); g.fillRect(X(0), Y(53.3), X(120) - X(0), 2); g.fillRect(X(0) - 1, Y(0), 2, Y(53.3) - Y(0)); g.fillRect(X(120) - 1, Y(0), 2, Y(53.3) - Y(0));
    for (yd = 10; yd <= 110; yd += 5) g.fillRect(X(yd), Y(0), yd % 10 ? 1 : 2, Y(53.3) - Y(0));
    for (yd = 11; yd < 110; yd++) if (yd % 5) [[0.5, 2], [23.3, 3], [29.4, 3], [52.5, 2]].forEach(function (h) { g.fillRect(X(yd), Y(h[0]), 1, h[1]); });
    // yard numbers, read from the sidelines (turned on their side) like painted ones
    for (yd = 20; yd <= 100; yd += 10) {
      var num = String(Math.min(yd - 10, 110 - yd)), tc = document.createElement('canvas'); tc.width = 40; tc.height = 9; var tg = tc.getContext('2d');
      text(tg, num, 20, 2, 1, '#f4f4eecc', true, true);
      [[8, Math.PI / 2], [45.3, -Math.PI / 2]].forEach(function (q) { g.save(); g.translate(X(yd), Y(q[0])); g.rotate(q[1]); g.scale(3, 3); g.drawImage(tc, -20, -4); g.restore(); });
    }
    return { cv: cv, X: X, Y: Y };
  }

  var SKIN = ['#8d5524', '#c68642', '#e0ac69', '#5c3a1e', '#a86b3c', '#f1c27d'];
  var DIG = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 3, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7] };
  function shade(hex, k) {   // darker (k < 1) or lighter (k > 1)
    var n = parseInt(hex.slice(1, 7), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(function (v) { return Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))); });
    return '#' + c.map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  // a player, about 12 x 19 pixels, feet at (x, y). k = { shirt, helmet, stripe, pants, num, skin, no }
  function player(g, x, y, k, dir, pose, t, hl) {
    var R = function (c, a, b, w, h) { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
    R('#00000040', -6, -1, 12, 3); R('#00000030', -4, 1, 8, 1);   // shadow
    if (pose === 'down') {   // tackled: flat on the grass, helmet first
      R(k.pants, -5 * dir - (dir < 0 ? 3 : 0), -4, 5, 3); R(k.shirt, -1 + (dir < 0 ? -2 : 0), -5, 6, 4); R(k.helmet, dir > 0 ? 5 : -8, -5, 4, 4); R('#111111', dir > 0 ? -9 : 6, -3, 3, 2);
      return;
    }
    var f = pose === 'run' ? Math.floor(t * 12) % 2 : 0, lo = pose === 'set' ? 3 : 0;
    // legs: socks in the helmet colour, black shoes
    if (pose === 'set') { R(k.pants, -4, -4, 3, 3); R(k.pants, 1, -4, 3, 3); R('#111111', -5, -1, 3, 1); R('#111111', 2, -1, 3, 1); }
    else {
      var l1 = f ? -2 : 0, l2 = f ? 0 : -2;
      R(k.helmet, -3, -4 + l1, 2, 3); R(k.helmet, 1, -4 + l2, 2, 3); R('#111111', -3 + (dir > 0 ? 0 : -1), -1 + l1, 3, 1); R('#111111', 1 + (dir > 0 ? 0 : -1), -1 + l2, 3, 1);
    }
    R(k.pants, -4, -7 + lo, 8, 3); R(shade(k.pants, .75), 2, -7 + lo, 2, 3);
    // the jersey, shaded on the far side, with the number
    R(k.shirt, -5, -13 + lo, 10, 6); R(shade(k.shirt, .72), 3, -13 + lo, 2, 6); R(shade(k.shirt, 1.25), -5, -13 + lo, 10, 1);
    var no = String(k.no); for (var i = 0; i < no.length; i++) { var gl = DIG[no[i]]; for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) if (gl[r] & (4 >> c)) R(k.num, -3 + i * 4 - (no.length === 1 ? -2 : 0) + c, -12 + lo + r, 1, 1); }
    // arms: swinging when running, down at the ground in a stance
    var a1 = f ? -1 : 1, a2 = -a1;
    if (pose === 'set') { R(k.skin, -6, -11 + lo, 1, 5); R(k.skin, 5, -11 + lo, 1, 5); }
    else { R(k.shirt, -6, -13 + lo, 1, 2); R(k.shirt, 5, -13 + lo, 1, 2); R(k.skin, -6, -11 + lo + a1, 1, 3); R(k.skin, 5, -11 + lo + a2, 1, 3); }
    // helmet with a shine, a stripe, and a face mask on the side they face
    R(k.helmet, -3, -18 + lo, 6, 5); R(shade(k.helmet, .7), -3, -14 + lo, 6, 1); R(shade(k.helmet, 1.6), dir > 0 ? -2 : 1, -17 + lo, 1, 1);
    R(k.stripe, -1, -18 + lo, 1, 3);
    R(k.skin, dir > 0 ? 2 : -3, -16 + lo, 1, 2); R('#c8c8c8', dir > 0 ? 3 : -4, -16 + lo, 1, 3);
    if (hl && Math.floor(t * 4) % 2 === 0) { R('#ffd23f', -3, -25, 7, 1); R('#ffd23f', -2, -24, 5, 1); R('#ffd23f', -1, -23, 3, 1); R('#ffd23f', 0, -22, 1, 1); }   // our player: a blinking arrow
  }

  function draw(g, S, t) {
    if (!S.fieldImg) S.fieldImg = field(S);
    var F = S.fieldImg, b = ballAt(S, t);
    var vw = W / SX, vh = (H - 12) / SY, camX = clamp(b.x + 5, vw / 2 - 4, (S.posts ? 128 : 124) - vw / 2), camY = clamp(b.y - b.h * 0.6, vh / 2 - M + 1, 53.3 + M - 1 - vh / 2);
    var ox = Math.round(F.X(camX) - W / 2), oy = Math.round(F.Y(camY) - (H + 12) / 2);
    g.drawImage(F.cv, -ox, -oy);
    var X = function (x) { return F.X(x) - ox; }, Y = function (y) { return F.Y(y) - oy; };
    // the line of scrimmage (blue) and the line to gain (yellow)
    if (S.los != null && !S.posts) { g.fillStyle = '#2f5bff'; g.fillRect(X(S.los), Y(0), 2, Y(53.3) - Y(0)); if (!S.td && S.los + 10 < 110) { g.fillStyle = '#ffe14d'; g.fillRect(X(S.los + 10), Y(0), 2, Y(53.3) - Y(0)); } }
    // goal posts (for field goals): a yellow fork at the back line, drawn tall
    var posts = function () { var px = X(120), cy = Y(26.5); g.fillStyle = '#00000044'; g.fillRect(px + 2, cy, 18, 2); g.fillStyle = '#ffe14d'; g.fillRect(px, cy - 16, 2, 16); g.fillRect(px - 14, cy - 17, 30, 2); g.fillRect(px - 14, cy - 44, 2, 28); g.fillRect(px + 14, cy - 44, 2, 28); };
    // players, back to front
    var list = S.actors.map(function (a, i) {
      var p = where(S, a, t);
      if (!a.kit) a.kit = { shirt: a.o ? S.off[0] : '#f2f2f2', helmet: a.o ? S.off[1] === '#FFFFFF' ? '#e8e8e8' : S.off[1] : S.def[0], stripe: a.o ? S.off[0] : '#f2f2f2', pants: a.o ? S.off[1] : S.def[0], num: a.o ? '#ffffff' : S.def[0], skin: SKIN[(i * 7 + 3) % SKIN.length], no: [12, 81, 55, 64, 72, 77, 61, 88, 11, 26, 94, 52, 21, 33, 24, 98, 90, 50, 31, 43, 23, 8][i % 22] };
      return { a: a, x: p.x, y: p.y, mv: p.mv };
    }).sort(function (u, v) { return u.y - v.y; });
    list.forEach(function (q) {
      var pose = S.down && S.down.a === q.a && t >= S.down.t ? 'down' : t < 0.25 && !S.posts ? 'set' : q.mv ? 'run' : 'stand';
      player(g, X(q.x), Y(q.y), q.a.kit, q.a.o ? 1 : -1, pose, t, q.a.hl);
    });
    if (S.posts) posts();
    // the ball: a shadow on the grass and the ball above it by its height
    var flat = b.held && S.down && t >= S.down.t && holdAt(S.ball, t) === S.down.a, bx = X(b.x), by = Y(b.y) - (flat ? 4 : Math.round(b.h * SY) + (b.held ? 6 : 0));
    g.fillStyle = '#00000055'; g.fillRect(bx - 2, Y(b.y), 4, 1);
    g.fillStyle = '#7a3f17'; g.fillRect(bx - 2, by, 5, 3); g.fillRect(bx - 1, by - 1, 3, 1); g.fillRect(bx - 1, by + 3, 3, 1); g.fillStyle = '#f4e9d8'; g.fillRect(bx, by + 1, 2, 1);
    // the scoreboard strip and the words
    g.fillStyle = '#0a0a12e8'; g.fillRect(0, 0, W, 12); g.fillStyle = '#ffd23f'; g.fillRect(0, 12, W, 1);
    if (S.hud) { text(g, S.hud.l || '', 4, 3, 1, '#ffffff', false, true); text(g, S.hud.r || '', W - 4 - ((S.hud.r || '').length * 6 - 1), 3, 1, '#ffd23f', false, true); }
    S.texts.forEach(function (x) {
      if (t < x.t || t > (x.until || 99)) return;
      var col = x.flash && Math.floor(t * 6) % 2 ? '#ffffff' : '#ffd23f';
      text(g, x.s, W / 2, 22, Math.max(2, Math.min(3, Math.floor((W - 6) / (x.s.length * 6)))), col, true);
    });
  }

  function play(canvas, S, isPaused) {
    var g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
    var t = 0, last = performance.now(), raf = 0, live = true;
    (function tick(now) {
      if (!live) return;
      var dt = Math.min(0.1, ((now || performance.now()) - last) / 1000); last = now || performance.now();
      if (!isPaused()) t = Math.min(S.end, t + dt);
      draw(g, S, t); raf = requestAnimationFrame(tick);
    })();
    return function () { live = false; cancelAnimationFrame(raf); };
  }
  window.DTFRetro = { scene: scene, play: play, kind: kind, W: W, H: H };
})();
