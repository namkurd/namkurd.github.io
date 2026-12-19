// Pixel replay: a big play with no clip gets a short 8-bit style re-enactment, drawn on a small canvas (no images).
// It is an illustration from the play's label (kind and yards), not footage: who, where on the field and how are made up.
// DTFRetro.scene(label, offTeam, defTeam, ourSide) -> a scene or null; DTFRetro.play(canvas, scene, isPaused) -> stop function.
(function () {
  var W = 192, H = 108, SX = 4.5, SY = 3;   // canvas pixels; pixels per yard along and across the field (squashed: a tilted look)
  var TEAMC = { ARI: ['#97233F', '#FFB612'], ATL: ['#A71930', '#111111'], BAL: ['#241773', '#9E7C0C'], BUF: ['#00338D', '#C60C30'], CAR: ['#0085CA', '#101820'],
    CHI: ['#0B162A', '#C83803'], CIN: ['#FB4F14', '#111111'], CLE: ['#311D00', '#FF3C00'], DAL: ['#003594', '#869397'], DEN: ['#FB4F14', '#002244'],
    DET: ['#0076B6', '#B0B7BC'], GB: ['#203731', '#FFB612'], HOU: ['#03202F', '#A71930'], IND: ['#002C5F', '#A2AAAD'], JAX: ['#006778', '#D7A22A'],
    KC: ['#E31837', '#FFB81C'], LV: ['#111111', '#A5ACAF'], LAC: ['#0080C6', '#FFC20E'], LAR: ['#003594', '#FFA300'], MIA: ['#008E97', '#FC4C02'],
    MIN: ['#4F2683', '#FFC62F'], NE: ['#002244', '#C60C30'], NO: ['#101820', '#D3BC8D'], NYG: ['#0B2265', '#A71930'], NYJ: ['#125740', '#FFFFFF'],
    PHI: ['#004C54', '#A5ACAF'], PIT: ['#101820', '#FFB612'], SF: ['#AA0000', '#B3995D'], SEA: ['#002244', '#69BE28'], TB: ['#D50A0A', '#34302B'],
    TEN: ['#0C2340', '#4B92DB'], WAS: ['#5A1414', '#FFB612'] };
  function colors(t) { return TEAMC[t] || ['#dddddd', '#444444']; }

  // ---- a 5x5 pixel font (rows of 5 bits, 16 = left)
  var FONT = { A: [14, 17, 31, 17, 17], B: [30, 17, 30, 17, 30], C: [15, 16, 16, 16, 15], D: [30, 17, 17, 17, 30], E: [31, 16, 30, 16, 31], F: [31, 16, 30, 16, 16], G: [15, 16, 19, 17, 15], H: [17, 17, 31, 17, 17], I: [31, 4, 4, 4, 31], J: [7, 2, 2, 18, 12], K: [18, 20, 24, 20, 18], L: [16, 16, 16, 16, 31], M: [17, 27, 21, 17, 17], N: [17, 25, 21, 19, 17], O: [14, 17, 17, 17, 14], P: [30, 17, 30, 16, 16], Q: [14, 17, 21, 18, 13], R: [30, 17, 30, 18, 17], S: [15, 16, 14, 1, 30], T: [31, 4, 4, 4, 4], U: [17, 17, 17, 17, 14], V: [17, 17, 17, 10, 4], W: [17, 17, 21, 27, 17], X: [17, 10, 4, 10, 17], Y: [17, 10, 4, 4, 4], Z: [31, 2, 4, 8, 31], 0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 6, 1, 30], 4: [18, 18, 31, 2, 2], 5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4], 8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14], '!': [4, 4, 4, 0, 4], "'": [4, 4, 0, 0, 0], '-': [0, 0, 14, 0, 0], '+': [0, 4, 14, 4, 0], '.': [0, 0, 0, 0, 4], ' ': [0, 0, 0, 0, 0] };
  function text(g, s, x, y, k, col, center) {
    s = String(s).toUpperCase(); var w = s.length * 6 * k - k; if (center) x = Math.round(x - w / 2);
    [['#000000', k], [col, 0]].forEach(function (pass) {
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
  function scene(lab, offT, defT, ourIsDef) {
    var K = kind(lab); if (!K) return null;
    var S = { actors: [], ball: [], texts: [], off: colors(offT), def: colors(defT), end: 3.2 };
    var A = function (o, p, hl) { var a = { o: o, p: p, hl: !!hl }; S.actors.push(a); return a; };
    var line = function (los, t1) {   // three linemen a side, leaning into each other
      [24, 26.5, 29].forEach(function (y, i) { A(true, [[0, los - 1, y], [t1, los - 1.4, y + (i - 1) * .3]]); A(false, [[0, los + 1, y + .4], [t1, los - 0.2, y + (i - 1) * .5]]); });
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
      line(los2, 0.7);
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
      [23.5, 25, 28, 29.5].forEach(function (yy) { A(true, [[0, spot + 6.8, yy]]); A(false, [[0, spot + 8, yy + .3], [kt + 0.2, spot + 7.2, yy]]); });
      S.ball = { hold: [[0, kt, holder]], fly: [[kt, kt + fl, 9 + K.y * 0.15]], to: [120, 26.5], from: [spot, 26.5] };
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
        var a = B.from ? { x: B.from[0], y: B.from[1] } : posHeld(B, f[0] - 1e-3), b = B.to ? { x: B.to[0], y: B.to[1] } : posHeld(B, f[1] + 1e-3);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, h: 4 * f[2] * k * (1 - k), air: true };
      }
    }
    var p = posHeld(B, t, S); return p ? { x: p.x, y: p.y, h: 1.2, held: true } : (B.to ? { x: B.to[0], y: B.to[1], h: 8 } : { x: 60, y: 26.5, h: 0 });
  }
  function holdAt(B, t) { for (var i = 0; i < B.hold.length; i++) if (t >= B.hold[i][0] && t < B.hold[i][1]) return B.hold[i][2]; return null; }
  function posHeld(B, t) { var a = holdAt(B, t); if (!a) return null; var p = at(a.p, t); return { x: p.x + 0.5, y: p.y }; }

  function draw(g, S, t) {
    var b = ballAt(S, t), camX = clamp(b.x + 4, W / SX / 2, 122 - W / SX / 2), camY = clamp(b.y, 18, 35);
    var X = function (x) { return Math.round(W / 2 + (x - camX) * SX); }, Y = function (y) { return Math.round(H / 2 + (y - camY) * SY); };
    // the field: grass in 5-yard bands, lines, hash marks, numbers, end zones
    g.fillStyle = '#1d5e2a'; g.fillRect(0, 0, W, H);
    for (var yd = 0; yd < 120; yd += 5) { g.fillStyle = (yd / 5) % 2 ? '#2f8a3c' : '#2a7f37'; g.fillRect(X(yd), Y(0), Math.ceil(5 * SX), Y(53.3) - Y(0)); }
    g.fillStyle = S.def[0]; g.fillRect(X(110), Y(0), Math.ceil(10 * SX), Y(53.3) - Y(0));
    g.fillStyle = S.off[0]; g.fillRect(X(0), Y(0), Math.ceil(10 * SX), Y(53.3) - Y(0));
    g.fillStyle = '#ffffffd0';
    for (yd = 10; yd <= 110; yd += 5) g.fillRect(X(yd), Y(0), 1, Y(53.3) - Y(0));
    for (yd = 11; yd < 110; yd++) { g.fillRect(X(yd), Y(23.6), 1, 1); g.fillRect(X(yd), Y(29.7), 1, 1); g.fillRect(X(yd), Y(0.6), 1, 1); g.fillRect(X(yd), Y(52.7), 1, 1); }
    g.fillRect(0, Y(0), W, 1); g.fillRect(0, Y(53.3), W, 1);
    for (yd = 20; yd <= 100; yd += 10) { var n = String(Math.min(yd - 10, 110 - yd)); text(g, n, X(yd), Y(9), 1, '#ffffffa0', true); text(g, n, X(yd), Y(42), 1, '#ffffffa0', true); }
    // goal posts (for field goals): a yellow fork at the back line, drawn tall
    var posts = function () { g.fillStyle = '#ffe14d'; var px = X(120), cy = Y(26.5); g.fillRect(px, cy - 10, 1, 10); g.fillRect(px - 9, cy - 10, 19, 1); g.fillRect(px - 9, cy - 26, 1, 16); g.fillRect(px + 9, cy - 26, 1, 16); };
    if (S.posts) posts();
    // players, back to front
    var list = S.actors.map(function (a) { var p = at(a.p, t); return { a: a, x: p.x, y: p.y, mv: p.mv }; }).sort(function (u, v) { return u.y - v.y; });
    list.forEach(function (q) { sprite(g, X(q.x), Y(q.y), q.a.o ? [S.off[0], S.off[0], S.off[1], '#ffffff'] : ['#f2f2f2', S.def[0], S.def[0], S.def[0]], q.a.o ? 1 : -1, q.mv, t, S.down && S.down.a === q.a && t >= S.down.t, q.a.hl); });
    // the ball: a shadow on the grass and the ball above it by its height
    g.fillStyle = '#00000066'; g.fillRect(X(b.x) - 1, Y(b.y), 3, 1);
    g.fillStyle = '#8a4b1f'; var by = Y(b.y) - Math.round(b.h * SY) - (b.held ? 3 : 0); g.fillRect(X(b.x) - 1, by, 3, 2); g.fillStyle = '#f4e9d8'; g.fillRect(X(b.x), by, 1, 1);
    // words
    S.texts.forEach(function (x) {
      if (t < x.t || t > (x.until || 99)) return;
      var col = x.flash && Math.floor(t * 6) % 2 ? '#ffffff' : '#ffd23f';
      text(g, x.s, W / 2, 12, x.s.length > 10 ? 2 : 3, col, true);
    });
  }
  // a player: 7 x 11 pixels, feet at (x, y); c = [shirt, helmet, pants, number]: the offense in its colours, the defense in road whites
  function sprite(g, x, y, c, dir, mv, t, down, hl) {
    if (down) {   // tackled: lying flat
      g.fillStyle = '#00000055'; g.fillRect(x - 5, y, 11, 2);
      g.fillStyle = c[0]; g.fillRect(x - 4, y - 3, 6, 3); g.fillStyle = c[1]; g.fillRect(x + 2, y - 3, 3, 3); g.fillStyle = c[2]; g.fillRect(x - 6, y - 3, 2, 3);
      return;
    }
    var f = mv ? Math.floor(t * 12) % 2 : 0;
    g.fillStyle = '#00000055'; g.fillRect(x - 3, y, 7, 2);
    g.fillStyle = '#1a1a1a'; g.fillRect(x - 2 + (f ? 1 : 0), y - 2, 1, 2); g.fillRect(x + 1 - (f ? 1 : 0), y - 2, 1, 2);   // legs
    g.fillStyle = c[2]; g.fillRect(x - 2, y - 4, 4, 2);   // pants
    g.fillStyle = c[0]; g.fillRect(x - 3, y - 8, 6, 4);   // shirt
    g.fillStyle = c[3]; g.fillRect(x - 1, y - 7, 2, 2);   // number
    g.fillStyle = '#c99a6b'; g.fillRect(x - 3 + (f ? 0 : 5), y - 7, 1, 2);   // an arm swinging
    g.fillStyle = c[1]; g.fillRect(x - 2, y - 11, 4, 3);   // helmet
    g.fillStyle = c[2]; g.fillRect(x - 1, y - 11, 1, 1);
    g.fillStyle = '#d8d8d8'; g.fillRect(dir > 0 ? x + 2 : x - 3, y - 10, 1, 2);   // face mask, facing the way they play
    if (hl && Math.floor(t * 4) % 2 === 0) { g.fillStyle = '#ffd23f'; g.fillRect(x - 2, y - 16, 5, 1); g.fillRect(x - 1, y - 15, 3, 1); g.fillRect(x, y - 14, 1, 1); }   // our player: a blinking marker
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
