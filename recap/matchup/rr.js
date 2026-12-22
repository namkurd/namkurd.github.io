/* Rum Bowl Replay chrome: the arcade title card before a replay, the summary screen after it, and pixel-font labels for buttons.
 * One module for the launcher (/replay/), the matchup reel and the game viewer, so all three open and close the same way.
 * Needs recap/matchup/retro.js (DTFRetro: the bitmap font, the player sprites and the helmets).
 *   DTFRR.title({ kicker, a: {name, col, team}, b: {...}, line, hero, choices: [{label, sub, value}] }) -> Promise of the chosen value
 *     (with no choices it resolves on a tap, a key, or after a few seconds; Escape resolves null)
 *   DTFRR.parade(g, t, cast)  ball carriers running the field, each with his own move (juke, spin, stiff-arm, hurdle, dive)
 *   DTFRR.summary({ head, rows: [{name, score, col, win}], lines: [...], hero, buttons: [{label, href} | {label, fn}] })
 *   DTFRR.label(text, k, col) -> a canvas with the text in the game's own pixel font
 *   DTFRR.hero  the mascot: Jahmyr Gibbs (DET 26), first in the parade unless a page passes its own player */
(function () {
  if (window.DTFRR) return;
  var W = 264, H = 149, GIBBS = { team: 'DET', no: 26, skin: 1, ht: 69, wt: 202, pos: 'rb', name: 'Jahmyr Gibbs' };
  var CSS = '.rr-ov{position:fixed;inset:0;z-index:2147483300;background:#05060c;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:10px;box-sizing:border-box;opacity:0;transition:opacity .25s}' +
    '.rr-ov.on{opacity:1}.rr-ov canvas.rr-cv{image-rendering:pixelated;image-rendering:crisp-edges;width:min(96vw,calc((100dvh - var(--rr-room,96px)) * 16 / 9));height:auto;border:3px solid #ffd23f;box-shadow:0 0 0 3px #b3261e,0 18px 50px #000;cursor:pointer}' +
    '.rr-bt{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}' +
    '.rr-ch{display:flex;flex-direction:column;gap:8px;width:min(96vw,520px)}.rr-ch .rr-b{justify-content:space-between;gap:12px;width:100%}.rr-ch .rr-b.sk{border-color:#ffffff44;min-height:36px}' +
    '.rr-b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;background:#11152b;border:3px solid #ffd23f;box-shadow:inset -3px -3px 0 #0006,0 0 0 2px #000;color:#fff;cursor:pointer;text-decoration:none}' +
    '.rr-b:hover,.rr-b:focus-visible{background:#1d2450;outline:none}.rr-b canvas{image-rendering:pixelated;image-rendering:crisp-edges;display:block;max-width:100%;height:auto;min-width:0}.rr-b{min-width:0;max-width:100%;box-sizing:border-box}';
  CSS += '@media (min-width:900px) and (min-height:600px){.rr-ch{width:min(92vw,760px)}.rr-b{min-height:56px;padding:10px 20px}.rr-b canvas{zoom:1.5}.rr-ov{gap:16px}}';   // a desktop: bigger buttons and labels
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
    if (r._bs) k.bs = r._bs({ ht: h.ht, wt: h.wt }, h.pos || 'rb'); k.realNo = h.no != null; return k;
  }
  // the backdrop every card shares: night sky, a row of stadium lights, a crowd band and a strip of field the hero runs along
  function stage(g, t) {
    var sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b0f2a'); sky.addColorStop(1, '#1a1240'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (var i = 0; i < 22; i++) { var x = (i * 37 + 11) % W, y = (i * 23 + 5) % 60; g.fillStyle = (Math.floor(t * 3 + i) % 4) ? '#ffffff55' : '#ffffffcc'; g.fillRect(x, y, 1, 1); }
    for (var l = 0; l < 6; l++) { var lx = 14 + l * 47; g.fillStyle = '#2b2f45'; g.fillRect(lx, 2, 14, 5); g.fillStyle = (Math.floor(t * 2 + l) % 3) ? '#fff6c8' : '#ffe27a'; for (var d = 0; d < 4; d++) g.fillRect(lx + 1 + d * 3, 3, 2, 3); }
    for (var c = 0; c < W; c += 2) { g.fillStyle = ['#3a2f5a', '#4a3a6a', '#2f2850', '#5a4378'][(c * 7 + Math.floor(t * 4) * (c % 3 === 0 ? 1 : 0)) % 4]; g.fillRect(c, 112, 2, 4); }
    g.fillStyle = '#2f8f3a'; g.fillRect(0, 116, W, 33); g.fillStyle = '#287a32'; for (var s = 0; s < W; s += 24) g.fillRect(((s - t * 40) % W + W) % W, 116, 12, 33);
    g.fillStyle = '#ffffffaa'; for (var y2 = 0; y2 < 3; y2++) for (var x2 = 0; x2 < W; x2 += 32) g.fillRect(((x2 - t * 40) % W + W) % W, 118 + y2 * 11, 1, 6);
    g.fillStyle = '#00000022'; for (var sl = 1; sl < H; sl += 2) g.fillRect(0, sl, W, 1);
  }
  // the parade: anonymous ball carriers in a few teams' kits (the mascot leads), each running his own lane and putting a move on
  // somewhere along it: a juke, a spin, a stiff-arm, a hurdle, a dive for the pylon. A page can pass its own cast.
  var MOVES = ['juke', 'spin', 'stiff', 'leap', 'juke', 'dive'], CAST = null;
  function cast(hero) {
    var r = R(), base = [hero || GIBBS, { team: 'KC', no: 1, skin: 2 }, { team: 'PHI', no: 2, skin: 0 }, { team: 'SF', no: 3, skin: 3 }, { team: 'BAL', no: 4, skin: 1 }];
    return base.map(function (h, i) {
      return { kit: kitOf(h), lane: [146, 139, 143, 148, 141][i], v: [.16, .13, .19, .15, .21][i], off: [0, .37, .71, .19, .55][i], dir: i % 2 ? -1 : 1, move: i ? MOVES[(i - 1) % MOVES.length] : 'stiff', at: [.45, .3, .55, .4, .62][i] };
    });
  }
  function parade(g, t, cs) {
    var r = R(); cs = cs || CAST || (CAST = cast()); var span = W + 60, list = [];
    cs.forEach(function (c) {
      var u = ((t * c.v + c.off) % 1 + 1) % 1, x = -30 + u * span, pose = 'run', ph = (t * 1.7 + c.off * 5) % 1, y = c.lane, lift = 0;
      if (c.dir < 0) x = W - x + 0;
      if (c.move === 'dive') { if (u > .8) { pose = 'dive'; ph = Math.min(1, (u - .8) / .12); } }
      else if (u > c.at && u < c.at + .12) { pose = c.move; ph = (u - c.at) / .12; if (c.move === 'leap') lift = Math.round(Math.sin(ph * Math.PI) * 7); }
      list.push([y, x, c, pose, ph, lift]);
    });
    list.sort(function (a, b) { return a[0] - b[0]; });
    list.forEach(function (o) { r._player(g, Math.round(o[1]), o[0], o[2].kit, o[2].dir, o[3], t, false, o[5], o[4], true); });
  }
  function overlay() {
    css(); var ov = document.createElement('div'); ov.className = 'rr-ov'; ov.setAttribute('role', 'dialog');
    var cv = document.createElement('canvas'); cv.className = 'rr-cv'; cv.width = W; cv.height = H; ov.appendChild(cv);
    document.body.appendChild(ov); requestAnimationFrame(function () { ov.classList.add('on'); });
    return { ov: ov, cv: cv, g: cv.getContext('2d') };
  }
  function fit(s, n) { s = String(s || '').toUpperCase().replace(/[^A-Z0-9!'\-+.:@&#/ ]+/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '.' : s; }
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
        if (opt.line) r.text(g, fit(opt.line, 42), W / 2, 98, 1, '#ffffff', true);
      }
      parade(g, t, cs);
      if (t > 1.1 && Math.floor(t * 2.2) % 2) r.text(g, ch ? 'PICK YOUR PLAYS' : 'TAP TO START', W / 2, 104 + 2, 1, '#ffd23f', true);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return new Promise(function (res) {
      var done = function (v) { if (!live) return; live = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); close(o, function () { res(v); }); };
      var kd = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); done(null); return; }
        if (!ch && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); done(true); return; }
        if (ch && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { var all = [].slice.call(o.ov.querySelectorAll('.rr-b')), i = all.indexOf(document.activeElement); e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); }
      };
      document.addEventListener('keydown', kd);
      if (!ch) { o.ov.addEventListener('click', function () { done(true); }); setTimeout(function () { done(true); }, opt.hold || 5200); return; }
      // the choices sit under the card: what to watch is the last thing asked before the kickoff
      var box = document.createElement('div'); box.className = 'rr-ch';
      ch.forEach(function (c) {
        var b = btn({ label: c.label, fn: function () { done(c.value); }, col: c.skip ? '#b8bdd6' : '#ffd23f' }); if (c.skip) b.classList.add('sk');
        if (c.sub) b.appendChild(label(c.sub, 1, '#9fd0ff')); if (c.aria) b.setAttribute('aria-label', c.aria); box.appendChild(b);
      });
      o.ov.style.setProperty('--rr-room', (60 + ch.length * (matchMedia('(min-width:900px) and (min-height:600px)').matches ? 74 : 54)) + 'px');
      o.ov.appendChild(box); o.cv.addEventListener('click', function () { done(ch[0].value); });
      setTimeout(function () { var f = box.querySelector('.rr-b'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }, 300);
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
    o.ov.appendChild(bt);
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
  window.DTFRR = { finals: finals, parade: parade, cast: cast, title: title, summary: summary, label: label, button: btn, stage: stage, kit: kitOf, hero: GIBBS, W: W, H: H, fit: fit };
})();
