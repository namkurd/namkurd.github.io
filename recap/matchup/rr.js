/* Rum Bowl Replay chrome: the arcade title card before a replay, the summary screen after it, and pixel-font labels for buttons.
 * One module for the launcher (/replay/), the matchup reel and the game viewer, so all three open and close the same way.
 * Needs recap/matchup/retro.js (DTFRetro: the bitmap font, the player sprites and the helmets).
 *   DTFRR.title({ kicker, a: {name, col, team}, b: {...}, line, hero, choices: [{label, sub, value}] }) -> Promise of the chosen value
 *     (with no choices it resolves on a tap, a key, or after a few seconds; Escape resolves null)
 *   DTFRR.parade(g, t, cast)  ball carriers running the field, each with his own move (juke, spin, stiff-arm, hurdle, dive)
 *   DTFRR.summary({ head, rows: [{name, score, col, win}], lines: [...], hero, buttons: [{label, href} | {label, fn}] })
 *   DTFRR.label(text, k, col) -> a canvas with the text in the game's own pixel font
 *   DTFRR.real(w, hero, season)  a cast of real players (data/replay_cast.json: each season's top 50 scorers): ball carriers, a quarterback and his receiver, a touchdown celebration; it becomes every card's parade
 *   DTFRR.hero  the mascot: Jahmyr Gibbs (DET 0), first in the parade unless a page passes its own player */
(function () {
  if (window.DTFRR) return;
  var W = 264, DW = 264, H = 149, GIBBS = { team: 'DET', no: 0, last: 'Gibbs', skin: 1, ht: 69, wt: 202, pos: 'rb', name: 'Jahmyr Gibbs' };
  var CSS = '.rr-ov{position:fixed;inset:0;z-index:2147483300;background:#05060c;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-sizing:border-box;opacity:0;transition:opacity .25s}' +
    '.rr-ov.on{opacity:1}.rr-ov canvas.rr-cv{image-rendering:pixelated;image-rendering:crisp-edges;width:min(96vw,calc((100dvh - var(--rr-room,96px)) * 16 / 9));height:auto;border:3px solid #ffd23f;box-shadow:0 0 0 3px #b3261e,0 18px 50px #000;cursor:pointer}' +
    '.rr-bt{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}' +
    '.rr-ch{display:flex;flex-direction:column;gap:8px;width:min(96vw,520px)}.rr-ch .rr-b{justify-content:space-between;gap:12px;width:100%}.rr-ch .rr-b.sk{border-color:#ffffff44;min-height:36px}' +
    '.rr-b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;background:#11152b;border:3px solid #ffd23f;box-shadow:inset -3px -3px 0 #0006,0 0 0 2px #000;color:#fff;cursor:pointer;text-decoration:none}' +
    '.rr-b:hover,.rr-b:focus-visible{background:#1d2450;outline:none}.rr-b canvas{image-rendering:pixelated;image-rendering:crisp-edges;display:block;max-width:100%;height:auto;min-width:0}.rr-b{min-width:0;max-width:100%;box-sizing:border-box}';
  CSS += '.rr-x{position:fixed;z-index:2147483400;top:calc(env(safe-area-inset-top) + 8px);left:calc(env(safe-area-inset-left) + 8px);min-height:40px;padding:0 14px;display:inline-flex;align-items:center;gap:6px;background:#0b0f2ae6;color:#e8ecff;border:2px solid #000;box-shadow:inset 2px 2px 0 #ffffff1f,3px 3px 0 #000;font:800 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.08em;cursor:pointer}.rr-x:hover,.rr-x:focus-visible{background:#ffd23f;color:#0b0f2a;outline:none}';
  CSS += '.rr-scr{position:relative;line-height:0}.rr-ov .rr-ch.rr-on{position:absolute;left:3px;right:3px;bottom:3px;width:auto;display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px;background:linear-gradient(#05060c00,#05060cd9 30%);line-height:1.15}' +
    '.rr-ov .rr-ch.rr-on .rr-b{min-height:0;padding:7px 10px;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;background:#0b0f2ae6;border:2px solid #ffd23f;border-radius:4px;font:800 clamp(11px,1.7vw,17px)/1.15 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#ffd23f;letter-spacing:.04em;text-transform:uppercase;text-align:left;cursor:pointer}' +
    '.rr-ov .rr-ch.rr-on .rr-b.rr-last{border-color:#6bff8a}.rr-ov .rr-ch.rr-on .rr-b.rr-last::after{content:"LAST TIME";position:absolute;right:8px;top:6px;font:700 9px/1 system-ui,sans-serif;color:#6bff8a;letter-spacing:.06em}.rr-ov .rr-ch.rr-on .rr-b{position:relative}' +
    '.rr-ov .rr-ch.rr-on .rr-b small{font:600 clamp(9px,1.2vw,13px)/1.1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#9fd0ff;letter-spacing:.03em}' +
    '.rr-ov .rr-ch.rr-on .rr-b:hover,.rr-ov .rr-ch.rr-on .rr-b:focus-visible{background:#ffd23f;color:#0b0f2a;outline:none}.rr-ov .rr-ch.rr-on .rr-b:hover small,.rr-ov .rr-ch.rr-on .rr-b:focus-visible small{color:#0b0f2a}';   // the Fantasy Bowl lengths, on the screen itself, in clean type
  CSS += '@media (min-width:900px) and (min-height:600px){.rr-ch{width:min(92vw,760px)}.rr-b{min-height:56px;padding:10px 20px}.rr-b canvas{zoom:1.5}.rr-ov{gap:16px}}';   // a desktop: bigger buttons and labels
  // a phone: once a replay is picked, go full screen and turn the picture sideways where the browser allows it (Android); iPhone Safari allows neither, so there you turn the phone
  function landscape() {
    try { if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) return; var lock = function () { try { var o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(function () {}); } catch (e) { /* not here */ } };
      var el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen({ navigationUI: 'hide' }).then(lock).catch(function () {}); else lock(); } catch (e) { /* not here */ }
  }
  document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('.rr-ch .rr-b, #hero')) landscape(); }, true);   // a replay picked, or the first tap anywhere on the Rum Bowl Replay launcher's screen
  function css() { if (document.getElementById('rr-css')) return; var st = document.createElement('style'); st.id = 'rr-css'; st.textContent = CSS; document.head.appendChild(st); }
  function R() { return window.DTFRetro; }
  function label(s, k, col) {
    k = k || 2; var c = document.createElement('canvas'), n = String(s).length; c.width = n * 6 * k + k; c.height = 6 * k + k; var g = c.getContext('2d');
    if (R() && R().text) R().text(g, s, 0, 0, k, col || '#ffffff'); c.setAttribute('aria-hidden', 'true'); return c;
  }
  function btn(o) {
    css(); var b = document.createElement(o.href ? 'a' : 'button'); b.className = 'rr-b'; if (o.href) b.href = o.href; b.setAttribute('aria-label', o.label); b.appendChild(label(o.label, 2, o.col || '#ffd23f'));
    if (o.fn) b.addEventListener('click', o.fn); return b;
  }
  function kitOf(h) {
    var r = R(); h = h || GIBBS; var k = r._kit(h.team || 'DET', true, h.skin != null ? h.skin : 2, h.no != null ? h.no : 1);
    if (r._bs) k.bs = r._bs({ ht: h.ht, wt: h.wt }, h.pos || 'rb'); k.realNo = h.no != null; if (h.look) k.look = Object.assign({}, k.look || {}, h.look);
    k.tagNo = h.no != null ? String(h.no) : ''; k.tagCol = (r.colors(h.team || 'DET') || ['#333'])[0]; k.last = h.last || ''; return k;
  }
  // the backdrop every card shares: night sky, a row of stadium lights, a crowd band and a strip of field the hero runs along
  function stage(g, t, w, h) {
    var W = w || DW, H = h || 149, dy = H - 149, sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b0f2a'); sky.addColorStop(1, '#1a1240'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (var i = 0, ns = Math.round(22 * W / 264); i < ns; i++) { var x = (i * 37 + 11) % W, y = (i * 23 + 5) % (60 + dy); g.fillStyle = (Math.floor(t * 3 + i) % 4) ? '#ffffff55' : '#ffffffcc'; g.fillRect(x, y, 1, 1); }
    for (var l = 0, nl = Math.round((W - 14) / 47); l < nl; l++) { var lx = 14 + l * 47 + Math.round((W - 14 - nl * 47) / 2); g.fillStyle = '#2b2f45'; g.fillRect(lx, 2, 14, 5); g.fillStyle = (Math.floor(t * 2 + l) % 3) ? '#fff6c8' : '#ffe27a'; for (var d = 0; d < 4; d++) g.fillRect(lx + 1 + d * 3, 3, 2, 3); }
    for (var c = 0; c < W; c += 2) { g.fillStyle = ['#3a2f5a', '#4a3a6a', '#2f2850', '#5a4378'][(c * 7 + Math.floor(t * 4) * (c % 3 === 0 ? 1 : 0)) % 4]; g.fillRect(c, 112 + dy, 2, 4); }
    g.fillStyle = '#2f8f3a'; g.fillRect(0, 116 + dy, W, 33); g.fillStyle = '#287a32'; for (var s = 0; s < W; s += 24) g.fillRect(((s - t * 40) % W + W) % W, 116 + dy, 12, 33);
    g.fillStyle = '#ffffffaa'; for (var y2 = 0; y2 < 3; y2++) for (var x2 = 0; x2 < W; x2 += 32) g.fillRect(((x2 - t * 40) % W + W) % W, 118 + dy + y2 * 11, 1, 6);
    g.fillStyle = '#00000022'; for (var sl = 1; sl < H; sl += 2) g.fillRect(0, sl, W, 1);
  }
  // the parade: ball carriers in their teams' kits (the mascot leads), each running his own lane and putting a move on somewhere along it: a juke, a spin,
  // a stiff-arm, a hurdle, a dive for the pylon. With a real cast (DTFRR.real) there is more: a quarterback drops a throw in to his receiver, who
  // catches it and celebrates, and a scorer stops to point, flex and dance.
  var MOVES = ['juke', 'spin', 'stiff', 'leap', 'juke', 'dive'], CAST = null;
  function cast(hero, w) {
    var base = [hero || GIBBS, { team: 'KC', no: 1, skin: 2 }, { team: 'PHI', no: 2, skin: 0 }, { team: 'SF', no: 3, skin: 3 }, { team: 'BAL', no: 4, skin: 1 }];
    return base.map(function (h, i) { return carrier(h, i); });
  }
  function carrier(h, i) { return { ty: 'carry', kit: kitOf(h), lane: [146, 139, 143, 148, 141, 137, 145][i % 7], v: [.16, .13, .19, .15, .21, .14, .18][i % 7], off: [0, .37, .71, .19, .55, .84, .1][i % 7], dir: i % 2 ? -1 : 1, move: i ? MOVES[(i - 1) % MOVES.length] : 'stiff', at: [.45, .3, .55, .4, .62, .35, .5][i % 7] }; }
  function real(w, hero, yr) {   // a Promise of a cast of real players sized for a stage w wide (the season's top 50 scorers; the newest season's when none is asked for); also every card's parade from then on
    w = w || DW;
    return fetch('/data/replay_cast.json').then(function (r) { return r.json(); }).then(function (all) {
      if (!Array.isArray(all)) { var ys = Object.keys(all).sort(); all = all[yr] || all[ys[ys.length - 1]] || []; }
      var by = function (ps) { return all.filter(function (p) { return ps.indexOf(p.pos) >= 0; }).sort(function () { return Math.random() - .5; }); };
      var qb = by(['qb'])[0], rec = by(['wr', 'te']), run = by(['rb', 'wr']), cs = [], nC = Math.max(3, Math.round(w / 70));
      var h0 = hero || run[0] || GIBBS; cs.push(carrier(h0, 0));
      run.filter(function (p) { return p.name !== h0.name; }).slice(0, nC - 1).forEach(function (p, i) { cs.push(carrier(p, i + 1)); });
      var r1 = rec.filter(function (p) { return cs.every(function (c) { return c.kit.last !== p.last; }); })[0] || rec[0], r2 = rec.filter(function (p) { return p !== r1 && cs.every(function (c) { return c.kit.last !== p.last; }); })[0];
      if (qb && r1) cs.push({ ty: 'pass', qb: kitOf(qb), rec: kitOf(r1), lane: 135, dir: Math.random() < .5 ? 1 : -1, P: 6.6, off: Math.random() * 6 });
      if (r2) cs.push({ ty: 'cele', kit: kitOf(r2), lane: 147, dir: Math.random() < .5 ? -1 : 1, P: 8.5, off: Math.random() * 8, at: .55 + Math.random() * .15, dance: ['dance', 'flex', 'point', 'cheer'].sort(function () { return Math.random() - .5; }) });
      CAST = cs; CAST.w = w; return cs;
    }).catch(function () { return CAST || (CAST = cast()); });
  }
  function ballAt(g, x, y, t) {   // a thrown ball: a fat brown oval with a white lace line, spinning
    var f = Math.floor(t * 12) % 2; x = Math.round(x); y = Math.round(y);
    g.fillStyle = '#5a2a0d'; g.fillRect(x - 2, y - 1, 5, 3); g.fillStyle = '#8a4a1e'; g.fillRect(x - 1, y - 1, 3, 1); g.fillStyle = '#f4e9d8'; if (f) g.fillRect(x, y, 1, 1); else g.fillRect(x - 1, y, 2, 1);
  }
  function parade(g, t, cs, w, h) {
    var r = R(); w = w || DW; var dy = (h || 149) - 149; cs = cs || CAST || (CAST = cast()); var span = w + 60, list = [], fly = [];
    cs.forEach(function (c) {
      if (c.ty === 'pass') {   // the quarterback stands in, reads it, throws; the receiver comes across, catches it in stride and celebrates
        var u = (t + c.off) % c.P, D = c.dir, qx = D > 0 ? 34 : w - 34, X = function (x) { return D > 0 ? x : w - x; }, tr = 1.3, tc = 2.45, ts = 4.1, te = 5.5;
        var qp = u < tr ? ['stand', 0, true] : u < tr + .35 ? ['throw', (u - tr) / .35, u < tr + .22] : u > tc + .15 && u < tc + 1.2 ? ['cheer', (u - tc - .15) / 1.05, false] : u > c.P - .8 ? ['stand', 0, true] : ['stand', 0, false];
        list.push([c.lane, qx, c.qb, D, qp[0], qp[1], 0, qp[2]]);
        var rx = u < ts ? -22 + 52 * u : u < te ? -22 + 52 * ts : -22 + 52 * ts + (u - te) * (w + 40 - (-22 + 52 * ts)) / (c.P - te), rp = u < tc - .2 ? ['run', (u * 1.8) % 1, false] : u < tc + .12 ? ['catch', (u - tc + .2) / .32, u >= tc] : u < ts ? ['run', (u * 1.8) % 1, true] : u < te ? [c.cel || (c.cel = ['dance', 'flex', 'point'][Math.floor(Math.random() * 3)]), (u - ts) / (te - ts), true] : ['run', (u * 1.8) % 1, true];
        list.push([c.lane + 6, X(rx), c.rec, D, rp[0], rp[1], 0, rp[2]]);
        if (u >= tr + .22 && u < tc) { var k = (u - tr - .22) / (tc - tr - .22), x0 = qx + D * 5, y0 = c.lane - 27, x1 = X(-22 + 52 * tc) - D * 3, y1 = c.lane + 6 - 21; fly.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 24]); }
        return;
      }
      if (c.ty === 'cele') {   // in from one side with the ball, stops, his routine, then off the other side
        var v = (t + c.off) % c.P, Dc = c.dir, stopX = w * c.at, runIn = 2.2, act = 4.2, xx, pz, pp;
        if (v < runIn) { xx = -24 + (stopX + 24) * v / runIn; pz = 'run'; pp = (v * 1.8) % 1; }
        else if (v < runIn + act) { xx = stopX; var a = (v - runIn) / act * c.dance.length, ai = Math.floor(a); pz = c.dance[ai]; pp = a - ai; }
        else { xx = stopX + (w + 30 - stopX) * (v - runIn - act) / (c.P - runIn - act); pz = 'run'; pp = (v * 1.8) % 1; }
        list.push([c.lane, Dc > 0 ? xx : w - xx, c.kit, Dc, pz, pp, 0, true]);
        return;
      }
      var uu = ((t * c.v * DW / w + c.off) % 1 + 1) % 1, x = -30 + uu * span, pose = 'run', ph = (t * 1.7 + c.off * 5) % 1, lift = 0;
      if (c.dir < 0) x = w - x;
      if (c.move === 'dive') { if (uu > .8) { pose = 'dive'; ph = Math.min(1, (uu - .8) / .12); } }
      else if (uu > c.at && uu < c.at + .12) { pose = c.move; ph = (uu - c.at) / .12; if (c.move === 'leap') lift = Math.round(Math.sin(ph * Math.PI) * 7); }
      list.push([c.lane, x, c.kit, c.dir, pose, ph, lift, true]);
    });
    list.sort(function (a, b) { return a[0] - b[0]; });
    list.forEach(function (o) { r._player(g, Math.round(o[1]), o[0] + dy, o[2], o[3], o[4], t, false, o[6], o[5], o[7]); });
    fly.forEach(function (b) { ballAt(g, b[0], b[1] + dy, t); });
  }
  function lumOf(c) { var h = String(c || '#000').replace('#', ''); if (h.length < 6) return 0; var v = [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); return .299 * v[0] + .587 * v[1] + .114 * v[2]; }
  function overlay() {
    css(); var ov = document.createElement('div'); ov.className = 'rr-ov'; ov.setAttribute('role', 'dialog');
    var cv = document.createElement('canvas'); cv.className = 'rr-cv'; cv.setAttribute('data-ownball', '1'); cv.width = W; cv.height = H; ov.appendChild(cv);
    document.body.appendChild(ov); requestAnimationFrame(function () { ov.classList.add('on'); });
    return { ov: ov, cv: cv, g: cv.getContext('2d') };
  }
  function fit(s, n) { s = String(s || '').toUpperCase().replace(/[^A-Z0-9!'\-+.:@&#/ ]+/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '.' : s; }
  // the way out, on every Rum Bowl screen: out of full screen, then back to where the replay was picked (the launcher), or the launcher itself
  function exitRR() {
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) { /* none */ }
    var ref = ''; try { ref = document.referrer && new URL(document.referrer).origin === location.origin ? new URL(document.referrer).pathname : ''; } catch (e) { /* none */ }
    if (/^\/replay\/?$/.test(ref) && history.length > 1) history.back(); else location.href = '/replay/';
  }
  function exitBtn(fn) {
    css(); var b = document.createElement('button'); b.type = 'button'; b.className = 'rr-x'; b.setAttribute('aria-label', 'Exit Rum Bowl Replay'); b.innerHTML = '<span aria-hidden="true">\u2715</span> EXIT';
    b.addEventListener('click', function (e) { e.stopPropagation(); (fn || exitRR)(); }); return b;
  }
  function close(o, then) { o.ov.classList.remove('on'); setTimeout(function () { o.ov.remove(); if (then) then(); }, 260); }

  function title(opt) {
    opt = opt || {}; var r = R(); if (!r || !r.text) return Promise.resolve();
    var o = overlay(), g = o.g, cs = cast(opt.hero), t0 = performance.now(), live = true, raf = 0, ch = opt.choices || null;
    o.ov.setAttribute('aria-label', 'Rum Bowl Replay: ' + [opt.kicker, opt.a && opt.a.name, opt.b && opt.b.name, opt.line].filter(Boolean).join(' '));
    var hA = opt.a && opt.a.team && r._helmet ? r._helmet(opt.a.team) : null, hB = opt.b && opt.b.team && r._helmet ? r._helmet(opt.b.team) : null;
    function draw(now) {
      if (!live) return; var t = (now - t0) / 1000; g.imageSmoothingEnabled = false; stage(g, t);
      var drop = Math.min(1, t / .5), y1 = Math.round(-30 + 44 * drop);   // the logo drops in
      r.text(g, 'RUM BOWL', W / 2, y1, 3, '#ffd23f', true); r.text(g, 'REPLAY', W / 2, y1 + 22, 3, '#ff6a3d', true);
      if (t > .5) {
        if (opt.kicker) r.text(g, fit(opt.kicker, 40), W / 2, 62, 1, '#9fd0ff', true);
        if (opt.a && opt.b) {
          var an = fit(opt.a.name, 10), bn = fit(opt.b.name, 10), slide = Math.min(1, (t - .5) / .4);
          if (hA) g.drawImage(hA, Math.round(10 - 60 * (1 - slide)), 72, Math.round(hA.width * .7), Math.round(hA.height * .7));
          if (hB) { g.save(); g.translate(Math.round(W - 10 + 60 * (1 - slide)), 72); g.scale(-1, 1); g.drawImage(hB, 0, 0, Math.round(hB.width * .7), Math.round(hB.height * .7)); g.restore(); }
          g.fillStyle = opt.a.col || '#4fc3f7'; g.fillRect(Math.round(W / 2 - 18 - an.length * 12 - 6 - 80 * (1 - slide)), 75, 3, 14);
          r.text(g, an, Math.round(W / 2 - 18 - an.length * 12 - 80 * (1 - slide)), 76, 2, '#ffffff');
          r.text(g, 'VS', W / 2, 79, 1, '#ffd23f', true);
          r.text(g, bn, Math.round(W / 2 + 18 + 80 * (1 - slide)), 76, 2, '#ffffff');
          g.fillStyle = opt.b.col || '#ff8a65'; g.fillRect(Math.round(W / 2 + 18 + bn.length * 12 + 2 + 80 * (1 - slide)), 75, 3, 14);
        }
        if (opt.line && !opt.onScreen) r.text(g, fit(opt.line, 42), W / 2, 98, 1, '#ffffff', true);   // (on-screen choices: the opening says it)
      }
      parade(g, t, cs);
      if (t > 1.1 && Math.floor(t * 2.2) % 2 && !opt.onScreen) r.text(g, ch ? 'PICK YOUR PLAYS' : 'TAP TO START', W / 2, 104 + 2, 1, '#ffd23f', true);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return new Promise(function (res) {
      var done = function (v) { if (!live) return; live = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); close(o, function () { res(v); }); };
      var kd = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); done(null); return; }
        if (!ch && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); done(true); return; }
        if (ch && /^Arrow(Down|Up|Left|Right)$/.test(e.key)) { var all = [].slice.call(o.ov.querySelectorAll('.rr-b')), i = all.indexOf(document.activeElement), st = opt.onScreen && /Down|Up/.test(e.key) ? 2 : 1; e.preventDefault(); all[(i + (/Down|Right/.test(e.key) ? st : -st) + all.length * 2) % all.length].focus(); }
      };
      document.addEventListener('keydown', kd); o.ov.appendChild(exitBtn(function () { done(null); }));
      if (!ch) { o.ov.addEventListener('click', function () { done(true); }); setTimeout(function () { done(true); }, opt.hold || 5200); return; }
      // the choices sit under the card: what to watch is the last thing asked before the kickoff
      var box = document.createElement('div'); box.className = 'rr-ch';
      if (opt.onScreen) {   // on the screen itself, in clean type; a tap anywhere else on the picture picks nothing
        box.classList.add('rr-on'); var scr = document.createElement('div'); scr.className = 'rr-scr'; o.ov.insertBefore(scr, o.cv); scr.appendChild(o.cv); scr.appendChild(box);
        ch.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.className = 'rr-b'; b.textContent = c.label; if (c.sub) { var sm = document.createElement('small'); sm.textContent = c.sub; b.appendChild(sm); } if (c.aria) b.setAttribute('aria-label', c.aria); b.addEventListener('click', function () { done(c.value); }); if (c.last) { b.classList.add('rr-last'); b.setAttribute('aria-current', 'true'); } box.appendChild(b); });
        o.ov.style.setProperty('--rr-room', '40px');
        setTimeout(function () { var f = box.querySelector('.rr-last') || box.querySelector('.rr-b'); /* the length picked last time is where the focus starts */ if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }, 300);
        return;
      }
      ch.forEach(function (c) {
        var b = btn({ label: c.label, fn: function () { done(c.value); }, col: c.skip ? '#b8bdd6' : '#ffd23f' }); if (c.skip) b.classList.add('sk');
        if (c.sub) b.appendChild(label(c.sub, 1, '#9fd0ff')); if (c.aria) b.setAttribute('aria-label', c.aria); box.appendChild(b);
      });
      o.ov.style.setProperty('--rr-room', (60 + ch.length * (matchMedia('(min-width:900px) and (min-height:600px)').matches ? 74 : 54)) + 'px');
      o.ov.appendChild(box); o.cv.addEventListener('click', function () { done(ch[0].value); });
      setTimeout(function () { var f = box.querySelector('.rr-b'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }, 300);
    });
  }

  // the Fantasy Bowl's opening: the matchup, then the first quarter and the real games it is made of. A tap or a key skips it.
  function intro(opt) {
    opt = opt || {}; var r = R(); if (!r || !r.text) return Promise.resolve();
    var o = overlay(), g = o.g, t0 = performance.now(), live = true, raf = 0, q = opt.q || {}, games = (q.games || []).slice(0, 6), hold = opt.hold || 6.2;
    o.ov.setAttribute('aria-label', 'The Fantasy Bowl. ' + (opt.a || {}).name + ' against ' + (opt.b || {}).name + '. ' + (q.n || '1st') + ' quarter: ' + (q.name || '') + '. ' + games.map(function (x) { return x.g; }).join(', '));
    var hA = opt.a && opt.a.team && r._helmet ? r._helmet(opt.a.team) : null, hB = opt.b && opt.b.team && r._helmet ? r._helmet(opt.b.team) : null, T2 = 2.3;
    return new Promise(function (res) {
      var done = function () { if (!live) return; live = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); close(o, res); };
      var kd = function (e) { if (/^(Enter| |Escape)$/.test(e.key)) { e.preventDefault(); done(); } };
      function draw(now) {
        if (!live) return; var t = (now - t0) / 1000; if (t > hold) return done(); g.imageSmoothingEnabled = false; stage(g, t);
        if (t < T2) {   // the matchup
          var sl = Math.min(1, t / .45), an = fit(opt.a.name, 10), bn = fit(opt.b.name, 10);
          r.text(g, fit(opt.kicker || 'THE FANTASY BOWL', 40), W / 2, 14, 1, '#9fd0ff', true);
          if (hA) g.drawImage(hA, Math.round(14 - 70 * (1 - sl)), 50, Math.round(hA.width * .8), Math.round(hA.height * .8));
          if (hB) { g.save(); g.translate(Math.round(W - 14 + 70 * (1 - sl)), 50); g.scale(-1, 1); g.drawImage(hB, 0, 0, Math.round(hB.width * .8), Math.round(hB.height * .8)); g.restore(); }
          g.fillStyle = opt.a.col || '#4fc3f7'; g.fillRect(W / 2 - 14 - an.length * 12 - 6 - Math.round(90 * (1 - sl)), 27, 3, 14);
          r.text(g, an, W / 2 - 14 - an.length * 12 - Math.round(90 * (1 - sl)), 28, 2, '#ffffff');
          g.fillStyle = opt.b.col || '#ff8a65'; g.fillRect(W / 2 + 14 + bn.length * 12 + 2 + Math.round(90 * (1 - sl)), 27, 3, 14);
          r.text(g, bn, W / 2 + 14 + Math.round(90 * (1 - sl)), 28, 2, '#ffffff');
          r.text(g, 'VS', W / 2, 31, 1, '#ffd23f', true);
          if (t > .6) { r.text(g, '0.0', W / 2 - 40, 58, 2, opt.a.col || '#ffffff', true); r.text(g, '-', W / 2, 60, 1, '#b8bdd6', true); r.text(g, '0.0', W / 2 + 40, 58, 2, opt.b.col || '#ffffff', true); }
          if (opt.line && t > .9) r.text(g, fit(opt.line, 42), W / 2, 84, 1, '#ffffff', true);
          if (t > 1.3 && Math.floor(t * 4) % 2) r.text(g, 'KICKOFF', W / 2, 97, 2, '#ffd23f', true);
        } else {   // the first quarter: which real games make it up, and whose men play in them
          var u = t - T2, dr = Math.min(1, u / .3);
          g.fillStyle = '#0a0a12d0'; g.fillRect(16, Math.round(8 - 30 * (1 - dr)), W - 32, 30); g.fillStyle = '#ffd23f'; g.fillRect(16, Math.round(8 - 30 * (1 - dr)) + 29, W - 32, 1);
          r.text(g, 'THE ' + (q.n || '1ST') + ' QUARTER', W / 2, Math.round(12 - 30 * (1 - dr)), 2, '#ffffff', true);
          r.text(g, fit(q.name || '', 40), W / 2, Math.round(28 - 30 * (1 - dr)), 1, '#ffd23f', true);
          games.forEach(function (x, i) {
            if (u < .45 + i * .22) return; var y = 46 + i * 11, ga = fit(x.g, 11);
            g.fillStyle = '#0a0a12b0'; g.fillRect(24, y - 2, W - 48, 10);
            r.text(g, ga, 30, y, 1, x.a.length || x.b.length ? '#ffffff' : '#8a90b0');
            var xa = 104; x.a.slice(0, 2).forEach(function (n) { n = fit(n, 11); g.fillStyle = opt.a.col || '#4fc3f7'; g.fillRect(xa, y, 2, 6); r.text(g, n, xa + 4, y, 1, '#dfe7ff'); xa += n.length * 6 + 10; });
            x.b.slice(0, 2).forEach(function (n) { n = fit(n, 11); g.fillStyle = opt.b.col || '#ff8a65'; g.fillRect(xa, y, 2, 6); r.text(g, n, xa + 4, y, 1, '#dfe7ff'); xa += n.length * 6 + 10; });
          });
          if ((q.more || 0) > 0 && u > .45 + games.length * .22) r.text(g, '+ ' + q.more + ' MORE GAME' + (q.more > 1 ? 'S' : ''), W / 2, 46 + games.length * 11 + 1, 1, '#9fd0ff', true);
        }
        raf = requestAnimationFrame(draw);
      }
      raf = requestAnimationFrame(draw); document.addEventListener('keydown', kd); o.ov.addEventListener('click', done); o.ov.appendChild(exitBtn(function () { live = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); exitRR(); }));
    });
  }
  function summary(opt) {
    opt = opt || {}; var r = R(); if (!r || !r.text) return;
    var o = overlay(), g = o.g, kit = kitOf(opt.hero), t0 = performance.now(), live = true, raf = 0, rows = opt.rows || [], lines = (opt.lines || []).slice(0, 4);
    o.ov.setAttribute('aria-label', (opt.head || 'Final') + ': ' + rows.map(function (x) { return x.name + ' ' + x.score; }).join(', ') + '. ' + lines.join('. '));
    function draw(now) {
      if (!live) return; var t = (now - t0) / 1000; g.imageSmoothingEnabled = false; stage(g, t * .4);
      r.text(g, fit(opt.head || 'FINAL', 18), W / 2, 12, 3, '#ffd23f', true);
      rows.forEach(function (x, i) {
        var y = 38 + i * 18, n = fit(x.name, 12), sc = x.score == null ? '' : String(x.score), shown = t > .4 + i * .3;
        if (!shown) return;
        g.fillStyle = '#0a0a12c0'; g.fillRect(24, y - 3, W - 48, 16); g.fillStyle = x.col || '#ffd23f'; g.fillRect(24, y - 3, 3, 16);
        r.text(g, n, 32, y, 2, x.win ? '#ffffff' : '#b8bdd6');
        r.text(g, sc, W - 30 - sc.length * 12, y, 2, x.win ? (Math.floor(t * 3) % 2 ? '#ffd23f' : '#fff3b0') : '#b8bdd6');
        if (x.win && t > 1.2) r.text(g, 'WIN', W - 30 - sc.length * 12 - 26, y + 4, 1, '#6fe39a');
      });
      var ly = 40 + rows.length * 18 + 4;
      if (lines.length && t > 1) { r.text(g, opt.linesHead || 'TOP PLAYS', 28, ly, 1, '#9fd0ff'); lines.forEach(function (s, i) { if (t > 1.2 + i * .25) r.text(g, fit(s, 33), 28, ly + 9 + i * 8, 1, '#ffffff'); }); }
      var poses = ['flex', 'dance', 'point', 'cheer'], pz = poses[Math.floor(t / 1.4) % poses.length];
      r._player(g, W - 24, 142, kit, -1, pz, t, false, 0, (t / 1.4) % 1, false);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    var bt = document.createElement('div'); bt.className = 'rr-bt';
    (opt.buttons || []).forEach(function (b) {
      var b2 = Object.assign({}, b); if (b.fn) b2.fn = function () { live = false; cancelAnimationFrame(raf); close(o); b.fn(); };
      bt.appendChild(btn(b2));
    });
    o.ov.appendChild(bt); o.ov.appendChild(exitBtn());
    var first = bt.querySelector('.rr-b'); if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }, 300);
    return { close: function () { live = false; cancelAnimationFrame(raf); close(o); } };
  }
  // a three-team final (Rumble Central's seasons/<year>/playoffs.json marks the week "three": every finalist against each of the others).
  // Sleeper can only pair two rosters a week, so the pairs it lacks are added here, with ids 100 + their place in that list (stable,
  // so a link to one keeps working). ms: [{id, a, b}] from Sleeper's matchups; ents: that week's entries; nm(roster_id) -> manager name.
  function finals(pw, ms, ents, nm) {
    if (!pw || !pw.three || !pw.games) return ms;
    var rid = {}; ents.forEach(function (e) { rid[String(nm(e.roster_id)).toLowerCase()] = e; });
    var out = ms.slice();
    pw.games.forEach(function (gm, i) {
      var a = rid[String(gm.w).toLowerCase()], b = rid[String(gm.l).toLowerCase()]; if (!a || !b) return;
      var same = out.filter(function (m) { return (m.a.roster_id === a.roster_id && m.b.roster_id === b.roster_id) || (m.a.roster_id === b.roster_id && m.b.roster_id === a.roster_id); })[0];
      if (same) { same.final = true; return; }
      out.push({ id: 100 + i, a: a, b: b, final: true });
    });
    out.sort(function (x, y) { return (y.final ? 1 : 0) - (x.final ? 1 : 0) || x.id - y.id; });
    return out;
  }
  window.DTFRR = { finals: finals, parade: parade, cast: cast, real: real, title: title, intro: intro, summary: summary, exit: exitRR, exitBtn: exitBtn, label: label, button: btn, stage: stage, kit: kitOf, hero: GIBBS, W: W, H: H, fit: fit };
})();
