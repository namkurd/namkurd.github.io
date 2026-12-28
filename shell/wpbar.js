/* DTFWP: the win-chance bar, one for every page and tool.
 * A thin football field: each manager's end zone in their colour, and the favoured manager's best player running for his end zone (the Content Boy coin for a toss-up).
 * The player kneels with no game on, takes his position's ready stance while his game is live, runs with a move when the chance goes up, gets tackled and gets up when it
 * goes down, and celebrates at 100% or a final. Change it here and it changes everywhere: Rumble Central, the weekly recap, the Hub's home tile, My Team.
 *
 *   DTFWP.html({ key, wp, left: { name, color }, right: { name, color }, done, week, season, runner })   -> markup (wp: the LEFT side's chance, 1 to 99)
 *       runner: { id, name, pos, team, home, opp, status } or null (status: pre_game | in_progress | post_game)
 *   DTFWP.pick(players)  -> the runner to use from a side's players [{ id, name, pos, team, home, opp, status, proj, actual }]: the best projection still to play when no game
 *       has started, the best man in a live game, otherwise whoever has scored the most
 *   DTFWP.mount(root)    -> give the sprites in root their pictures and start their routines, and let the runner glide to where he is going */
(function () {
  'use strict';
  if (window.DTFWP) return;
  var WP = window.DTFWP = {}, PREV = {}, DATA = null;
  var COIN_HEADS = "data:image/webp;base64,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";
  var CSS = `
  .wpf { position: relative; height: var(--sh); margin: calc(var(--rh) - var(--sh) + 2px) 6px 18px; --sh: 11px; --lf: 8px; --cf: 11px; container-type: inline-size; --rw: 38px; --rh: 44px; --wp-panel: var(--panel, var(--dtf-panel, #1b1f27)); --wp-dim: var(--text-dim, var(--dtf-dim, #9aa3b2)); }
  @media (min-width: 700px) { .wpf { --rw: 54px; --rh: 60px; } }
  @media (min-width: 1000px) { .wpf { --rw: 62px; --rh: 68px; --lf: 9px; --cf: 13px; } }
  .wpf-turf { position: absolute; inset: 0; border-radius: 3px; overflow: hidden; background: repeating-linear-gradient(90deg, #2f7a35 0 4.2%, #36863c 4.2% 8.4%); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.28), 0 2px 5px rgba(0,0,0,0.35); }
  .wpf-turf::before { content: ""; position: absolute; left: 8%; right: 8%; top: 0; bottom: 0; background: repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 1px, transparent 1px 10%); }
  .wpf-ez { position: absolute; top: 0; bottom: 0; width: 8%; background: repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0 2px, transparent 2px 6px), color-mix(in srgb, var(--c, #888) 74%, #000); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.28); z-index: 0; overflow: hidden; display: flex; align-items: center; justify-content: center; }
  .wpf-ez::after { content: ""; position: absolute; top: 0; bottom: 0; width: 2px; background: #fff; } .wpf-ez.l::after { right: 0; } .wpf-ez.r::after { left: 0; }
  .wpf-ez u { text-decoration: none; position: absolute; top: 0; bottom: 0; left: 0; right: 0; display: flex; align-items: center; justify-content: center; box-sizing: border-box; font: 900 8px/1 system-ui, sans-serif; text-indent: 0; letter-spacing: 0; color: var(--k, rgba(255,255,255,0.92)); text-shadow: var(--o, 0 1px 2px rgba(0,0,0,0.6)); z-index: 1; }
  .wpf-ez.l u { right: 2px; } .wpf-ez.r u { left: 2px; }   /* the white goal line takes 2px of the inner edge: he centres in what is left */
  .wpf-ez.l {  left: 0; border-radius: 3px 0 0 3px; } .wpf-ez.r { right: 0; border-radius: 0 3px 3px 0; }
  .wpf-ez b { display: none; font: 800 9px/1 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--k, rgba(255,255,255,0.92)); text-shadow: var(--o, 0 1px 2px rgba(0,0,0,0.6)); white-space: nowrap; max-width: 100%; position: relative; z-index: 1; overflow: hidden; text-overflow: ellipsis; padding: 0 3px; }
  @container (min-width: 460px) { .wpf-ez b { display: block; } .wpf-ez u { display: none; } }
  .wpf-yd { position: absolute; top: 100%; transform: translateX(-50%); padding-top: 2px; font: 800 var(--lf)/1 system-ui, sans-serif; color: var(--wp-dim); z-index: 0; pointer-events: none; letter-spacing: 0; font-variant-numeric: tabular-nums; }
  .wpf-yd.m { color: var(--wp-dim); }
  @container (max-width: 140px) { .wpf-yd:not(.m) { display: none; } }
  .wpf-mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 3px; margin-left: -1.5px; background: rgba(255,255,255,0.85); z-index: 0; }
  .hm-wf { flex: 1; min-width: 0; }
  .wpf-run { position: absolute; bottom: -1px; width: calc(var(--rw) * 72 / 44); height: var(--rh); margin-left: calc(var(--rw) * -36 / 44);   /* the canvas has room beside him (14 px a side), so a man lying down is not cut off at its edge */ z-index: 2; transition: left 1.6s cubic-bezier(.3,.7,.2,1); pointer-events: none; }
  .wpf-run canvas { filter: drop-shadow(0 0 5px var(--g, transparent)) drop-shadow(0 2px 2px rgba(0,0,0,0.35)); }
  .wpf-run canvas { transition: opacity .25s; } .wpf-run.see canvas { opacity: .3; }
  .wpf-run canvas { position: relative; z-index: 1; }
  .wpf-run[data-ball="1"]::before { content: ""; position: absolute; left: 50%; bottom: 0; width: calc(var(--rw) * 1.05); height: 6px; margin-left: calc(var(--rw) * -.525); border-radius: 50%; background: radial-gradient(ellipse at center, rgba(255,214,64,.95) 0 30%, rgba(255,214,64,0) 72%); z-index: 0; }   /* his side has the ball: a steady gold pool under his feet */
  .wpf-run.glow canvas { filter: drop-shadow(0 0 3px var(--g)) drop-shadow(0 0 9px var(--g)) drop-shadow(0 2px 2px rgba(0,0,0,0.35)); }
  .wpf-run canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
  .wpf-los { position: absolute; top: 0; bottom: 0; left: 0; width: 3px; margin-left: -1.5px; background: #4db3ff; border-radius: 1px; box-shadow: 0 0 5px 1px rgba(77,179,255,0.9), 0 0 1px 0 #fff; z-index: 1; pointer-events: none; transition: left 1.6s cubic-bezier(.3,.7,.2,1), background .3s, box-shadow .3s; } .wpf-los.mv { background: #ffd21f; box-shadow: 0 0 6px 2px rgba(255,210,31,0.9), 0 0 1px 0 #fff; }   /* yellow while a big swing is carried (a first down); the line of scrimmage: blue, glowing a little, where the chance stands; the runner's front foot is on it */
  .wpf-cur { position: absolute; top: 100%; left: 0; transform: translateX(-50%); padding-top: 1px; font: 900 var(--cf)/1 "Arial Narrow", Impact, system-ui, sans-serif; font-variant-numeric: tabular-nums; color: #3ddc84; text-shadow: 0 1px 2px rgba(0,0,0,0.7); z-index: 1; pointer-events: none; white-space: nowrap; transition: left 1.6s cubic-bezier(.3,.7,.2,1); } .wpf-cur.o { color: #ff5d5d; }   /* the chance itself, on the yard-line row, green when the left side leads and red when the right does; it takes the place of the two numbers beside it */
  .wpf.cpt { --sh: 11px; --rw: 50px; --rh: 56px; --lf: 8px; --cf: 11px; margin-top: calc(var(--rh) * .34); margin-bottom: 13px; }   /* compact (the Home and My Team tiles): a thin strip, the yard numbers under it */
  .cpt .wpf-gp { display: none !important; }
  .wpf-pyl { position: absolute; width: 2px; height: 2px; background: #ff6a14; z-index: 1; } .wpf-pyl.t { top: 0; } .wpf-pyl.b { bottom: 0; }
  .wpf-gp { display: none !important; position: absolute; bottom: calc(100% - 3px); width: 14px; height: 20px; z-index: 1; pointer-events: none; } .wpf-gp svg { display: block; width: 100%; height: 100%; }
  .wpf-av { position: absolute; bottom: -3px; z-index: 2; width: 34px; height: 34px; margin-left: -17px; transition: left 0.9s cubic-bezier(.3,.7,.2,1); filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5)); perspective: 140px; }
  .wpf-av { --rw: 34px; --rh: 34px; }
  .coin-3d { position: relative; display: block; width: 100%; height: 100%; transform-style: preserve-3d; animation: coin-turn 3.6s linear infinite; }
  .coin-3d > .heads, .coin-3d > .tails { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; backface-visibility: hidden; -webkit-backface-visibility: hidden; display: block; }
  .coin-3d { --t: 4.5px; }
  .coin-3d > .heads { transform: translateZ(calc(var(--t) / 2 + 0.7px)); } .coin-3d > .tails { transform: rotateY(180deg) translateZ(calc(var(--t) / 2 + 0.7px)); }
  .coin-3d > .rim { position: absolute; inset: 0; border-radius: 50%; transform: translateZ(calc(var(--t) * var(--k))); background: linear-gradient(90deg, #f1cf6a, #b8862a 55%, #8a6212); }
  .coin-3d > .rim:nth-child(even) { background: linear-gradient(90deg, #a8791c, #6e4d0e 55%, #4c3306); }
  @keyframes coin-turn { to { transform: rotateY(360deg); } }
  @media (prefers-reduced-motion: reduce) { .coin-3d { animation: none; } .wpf-av, .wpf-run { transition: none; } }
`;
  function css() { if (document.getElementById('dtfwp-css')) return; var s = document.createElement('style'); s.id = 'dtfwp-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }
  css();
  var PYL = '<i class="wpf-pyl t" style="left:calc(8% - 2px)"></i><i class="wpf-pyl b" style="left:calc(8% - 2px)"></i><i class="wpf-pyl t" style="right:calc(8% - 2px)"></i><i class="wpf-pyl b" style="right:calc(8% - 2px)"></i>';
  var GPS = '<svg viewBox="0 0 14 20" aria-hidden="true"><path d="M7 20V10M1 10H13M1 10V1M13 10V1" stroke="#ffd21f" stroke-width="2" fill="none" stroke-linecap="square"/></svg>', GP = '<i class="wpf-gp" style="left:0.8%">' + GPS + '</i><i class="wpf-gp" style="right:0.8%">' + GPS + '</i>';
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(x) { x = Number(x); return isNaN(x) ? 0 : x; }
    function coin(pop) {
    var rims = "";
    for (var ri = 0; ri < 11; ri++) rims += '<span class="rim" style="--k:' + (-0.46 + ri * 0.092).toFixed(3) + '"></span>';
    var heads = '<img class="heads" src="' + COIN_HEADS + '" alt="" draggable="false">';
    var tails = `<svg viewBox="0 0 40 40" class="tails" aria-hidden="true"><defs><radialGradient id="cbcg" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#fff0a6"/><stop offset="0.38" stop-color="#f1c232"/><stop offset="0.8" stop-color="#b8860b"/><stop offset="1" stop-color="#7a5606"/></radialGradient>
<linearGradient id="cbct" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4b8"/><stop offset="0.55" stop-color="#f4c542"/><stop offset="1" stop-color="#c58a0c"/></linearGradient></defs>
<circle cx="20" cy="20" r="19.2" fill="url(#cbcg)" stroke="#6f4d05" stroke-width="1.2"/><circle cx="20" cy="20" r="17.3" fill="none" stroke="#7a5606" stroke-width="0.6" stroke-dasharray="1.1 0.9"/><circle cx="20" cy="20" r="15.4" fill="none" stroke="#fbe38a" stroke-width="0.8"/><circle cx="20" cy="20" r="14.6" fill="none" stroke="#8a6208" stroke-width="0.5"/>
<text x="20" y="25.2" text-anchor="middle" font-family="Impact, Haettenschweiler, 'Arial Black', 'Helvetica Neue', sans-serif" font-weight="900" font-size="14.5" letter-spacing="0.4" fill="#5b3d03" transform="translate(0.5 0.9)">CBC</text>
<text x="20" y="25.2" text-anchor="middle" font-family="Impact, Haettenschweiler, 'Arial Black', 'Helvetica Neue', sans-serif" font-weight="900" font-size="14.5" letter-spacing="0.4" fill="url(#cbct)" stroke="#6b4704" stroke-width="0.7" paint-order="stroke">CBC</text></svg>`;
    return '<span class="coin-3d' + (pop ? " pop" : "") + '"' + (pop ? "" : ' style="animation-delay:-' + (Date.now() % 3600) + 'ms"') + ">" + rims + heads + tails + "</span>";
  }
  WP.coin = coin;
  WP.dot = function (wp) { return { coin: wp >= 47 && wp <= 53, lead: wp >= 50 ? 1 : -1, pos: 8 + 0.84 * (100 - Math.max(0, Math.min(100, wp))) }; };
  WP.pick = function (ps) {   // who runs: in a live game the man with the most projected points among those playing; with none live, the best projected (not yet played) or actual (played) score of the week
    ps = (ps || []).filter(function (p) { return p && p.id && !p.out; }); if (!ps.length) return null;
    var best = function (a, f) { return a.reduce(function (m, p) { return !m || f(p) > f(m) ? p : m; }, null); };
    var live = ps.filter(function (p) { return p.status === 'in_progress'; });
    if (live.length) return best(live, function (p) { return num(p.proj) + 0.001 * num(p.actual); });
    return best(ps, function (p) { return (p.status === 'post_game' ? num(p.actual) : num(p.proj)) + 0.001 * num(p.proj); });
  };
  WP.sides = {};
  WP.html = function (o) {
    WP.sides[o.key] = { left: o.left, right: o.right };
    // away a while: the runner picks up where the user last saw the chance (what this page last drew for this matchup) and moves to where it is now, the same run or tackle as watching it live
    var sk = 'dtf.wpseen.' + o.key + ':' + (o.season || '') + ':' + (o.week || '');
    if (o.from == null && !PREV[o.key] && !o.done) { try { var sv = JSON.parse(localStorage.getItem(sk) || 'null'); if (sv && typeof sv.wp === 'number' && Math.abs(sv.wp - o.wp) >= 1) o.from = sv.wp; } catch (e) { /* none */ } }
    if (!o.done) { try { localStorage.setItem(sk, JSON.stringify({ wp: o.wp, at: Date.now() })); } catch (e) { /* full */ } }
    if (o.from != null && !PREV[o.key]) PREV[o.key] = { wp: o.from, at: 0, up: false, pos: WP.dot(o.from).pos };   // a swing: it starts where the chance was and glides to where it went
    var pw0 = PREV[o.key] ? PREV[o.key].wp : o.wp, wp = o.wp, key = o.key, d = WP.dot(wp), runL = wp >= 50, lead = runL ? wp : 100 - wp, done = !!o.done, pr = PREV[key] || (PREV[key] = { wp: wp, at: 0, up: false, pos: null });
    if (pr.wp !== wp) { pr.at = Date.now(); pr.up = runL ? wp > pr.wp : wp < pr.wp; pr.mag = Math.abs(wp - pr.wp); pr.wp = wp; }
    var ev = !done && Date.now() - pr.at < 7000 ? (pr.up ? 'up' : 'down') : '', fin = done || lead >= 99, cheer = fin || lead >= 95;
    var pos = done ? (wp > 50 ? 4 : wp < 50 ? 96 : 50) : fin ? (runL ? 4 : 96) : d.pos, from = pr.pos != null ? pr.pos : pos; pr.pos = pos;
    var pl0 = pw0 >= 50 ? pw0 : 100 - pw0, mvg = Math.abs(pos - from) > 0.4 && !done;
    var tkl = !done && ev === 'down' && pr.mag >= TACKLE && o.runner && o.runner.status === 'in_progress' && mvg ? ' data-tk="1"' : '';   // a big drop on a live game: the line and the number hold until the runner has been tackled and has faded
    var cur = done || d.coin ? '' : '<span class="wpf-cur' + (runL ? '' : ' o') + '" style="left:' + from.toFixed(1) + '%" data-from="' + from.toFixed(1) + '" data-to="' + pos.toFixed(1) + '"' + tkl + (mvg && Math.round(pl0) !== Math.round(lead) ? ' data-ct="1" data-a="' + Math.round(pl0) + '" data-b="' + Math.round(lead) + '"' : '') + '><span class="n">' + Math.round(mvg ? pl0 : lead) + '</span></span>';
    var chain = (d.coin && !done ? '' : '<i class="wpf-los" style="left:' + from.toFixed(1) + '%" data-from="' + from.toFixed(1) + '" data-to="' + pos.toFixed(1) + '"' + tkl + (pr.mag >= 5 && mvg ? ' data-big="1"' : '') + '></i>') + cur;
    var cL = o.left.color, cR = o.right.color, yd = '';
    for (var k = 1; k <= 9; k++) { if (k === 5 || (!done && !d.coin && Math.abs(8 + 8.4 * k - pos) < 7.6)) continue; yd += '<span class="wpf-yd" style="left:' + (8 + 8.4 * k).toFixed(1) + '%">' + (k < 5 ? 100 - k * 10 : k * 10) + '</span>'; }
    var body = '<div class="wpf-turf"></div><i class="wpf-ez l" data-own="' + esc(o.left.owner || '') + '" style="--c:' + esc(cL) + ';' + ezCss(o.left.owner, 'l') + '"><b>' + esc(o.left.name || '') + '</b><u>' + esc(String(o.left.name || '').charAt(0).toUpperCase()) + '</u></i><i class="wpf-ez r" data-own="' + esc(o.right.owner || '') + '" style="--c:' + esc(cR) + ';' + ezCss(o.right.owner, 'r') + '"><b>' + esc(o.right.name || '') + '</b><u>' + esc(String(o.right.name || '').charAt(0).toUpperCase()) + '</u></i><i class="wpf-mid"></i>' + yd + '' + (!done && !d.coin && Math.abs(50 - pos) < 7.6 ? '' : '<span class="wpf-yd m" style="left:50%">50</span>') + PYL + GP + chain;
    var p = d.coin && !done ? null : o.runner;
    if (!p) return '<div class="wpf' + (o.compact ? ' cpt' : '') + '">' + body + '<span class="wpf-av" style="left:' + from.toFixed(1) + '%" data-to="' + pos.toFixed(1) + '" title="' + esc('A coin flip: ' + wp + '% to win') + '">' + coin() + '</span></div>';
    var who = runL ? o.left : o.right;
    return '<div class="wpf' + (o.compact ? ' cpt' : '') + '">' + body + '<span class="wpf-run" style="--g:' + esc(who.color) + ';--dir:' + (runL ? -1 : 1) + ';left:' + from.toFixed(1) + '%" data-from="' + from.toFixed(1) + '" data-to="' + pos.toFixed(1) + '" data-sid="' + esc(String(p.id)) + '" data-w="' + esc(o.week) + '" data-yr="' + esc(o.season || '') + '" data-pos="' + esc(p.pos || '') + '" data-team="' + esc(p.team || (p.pos === 'DEF' ? String(p.id) : '')) + '" data-home="' + (p.home === false ? 0 : 1) + '" data-opp="' + esc(p.opp || '') + '" data-st="' + esc(String(p.status || '')) + '" data-n="' + esc(p.name || '') + '" data-key="' + esc(key) + '" data-fld="' + (p.field ? 1 : 0) + '" data-ball="' + (p.ball ? 1 : 0) + '" data-dir="' + (runL ? -1 : 1) + '" data-ev="' + ev + '" data-mag="' + Math.round(pr.mag || 0) + '" data-fin="' + (cheer ? 1 : 0) + '" title="' + esc((who.name || '') + (p.name ? '\u2019s ' + p.name + ' is carrying it: ' : ' is ahead: ') + lead + '% to win') + '"></span></div>';
  };
  function jget(u) { return fetch(u).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }); }
  function loadRetro() {
    if (window.DTFRetro && window.DTFRetro.icon) return Promise.resolve();
    if (WP._rp) return WP._rp;
    if (window.__muRetro) return WP._rp = window.__muRetro;   // the Matchups page already asked for it in its <head>
    return WP._rp = new Promise(function (res) { var s = document.createElement('script'); s.src = '/recap/matchup/retro.js?v=70'; s.onload = s.onerror = function () { res(); }; document.head.appendChild(s); });
  }
  function load() {
    if (DATA) return DATA;
    return DATA = Promise.all([loadRetro(), jget('/data/players_slim.json'), jget('/data/looks.json'), jget('/data/builds.json'), jget('/data/skin.json'), jget('/data/def_players.json')]).then(function (r) {
      var D = { num: {}, nm: {}, lk: r[2] || {}, bld: r[3] || {}, skin: r[4] || {}, def: (r[5] && r[5].t) || {} };
      D.pos = {}; D.team = {};
      Object.keys(r[1] || {}).forEach(function (k) { var o = r[1][k]; if (!o) return; if (o.number != null) D.num[k] = o.number; if (o.full_name) D.nm[k] = o.full_name; if (o.position) D.pos[k] = o.position; if (o.team) D.team[k] = o.team; });
      return D;
    });
  }
  function bestDef(T, team) {
    var L = T && (T[team] || T[team === 'WSH' ? 'WAS' : team === 'WAS' ? 'WSH' : team === 'JAC' ? 'JAX' : team === 'JAX' ? 'JAC' : team]); if (!L || !L.length) return null;
    return L.reduce(function (a, r) { return !a || (r[3] || 0) > (a[3] || 0) ? r : a; }, null);
  }
  var CEL = { QB: ['point', 'pump', 'salute'], RB: ['dance', 'flex', 'griddy'], WR: ['dab', 'griddy', 'archer', 'pump'], TE: ['flex', 'chest', 'pump'], K: ['pump', 'cheer'], DEF: ['flex', 'cheer', 'chest'] };
  function play(n, it, pos) {
    var ev = n.getAttribute('data-ev'), fin = n.getAttribute('data-fin') === '1', mag = Number(n.getAttribute('data-mag')) || 0, last = '', live = n.getAttribute('data-st') === 'in_progress';
    var pool = (CEL[pos] || ['cheer', 'pump']).concat(['dab', 'griddy', 'flex', 'pump', 'dance', 'cheer', 'archer', 'salute', 'chest']);
    var alive = function () { if (n.isConnected) return true; it.stop(); return false; };
    function cel() { if (!alive()) return; var c; do { c = pool[Math.floor(Math.random() * pool.length)]; } while (c === last && pool.length > 1); last = c; it.act([[c, 1.7, 0.5, 0.5]], 1, cel, 'stand'); }
    var mv = ['juke', 'stiff', 'bull', 'spin', 'leap'], m1 = mv[Math.floor(Math.random() * mv.length)], m2 = mv[Math.floor(Math.random() * mv.length)];
    n._it = it; n._live = live;
    n._base = live && n.getAttribute('data-fld') === '1' ? 'snap' : 'stand';   // in a live game: lined up in his own stance while someone of his is on the field, just standing when no one is; kneeling when the games are not on
    function go() { if (!alive()) return; if (live) it[n._base](); else it.kneel(); }
    if (fin) { cel(); return; }
    var act = null;
    if (ev === 'down' && live && mag >= TACKLE) { n._tackle = function () { tackle(n, it, go); }; if (n._went) { n.style.transition = 'none'; n.style.left = n.getAttribute('data-from') + '%'; var tf0 = n._tackle; n._tackle = null; tf0(); } }
    else if (ev === 'down') act = function () { it.act([['run', 0.35, 0.5, 0.5, true], ['stumble', 0.4, 0.5, 0.5, true], ['laid', 1.0, 0.5, 0.5], ['riseb', 1.0, 0.5, 0.5]], 1, go, 'stand'); };
    else if (ev === 'up') act = function () { it.act([['run', 0.9, 0.5, 0.5, true], [m1, 0.75, 0.5, 0.5, true]].concat(mag >= 6 ? [['run', 0.5, 0.5, 0.5, true], [m2, 0.75, 0.5, 0.5, true]] : []).concat([['run', 0.9, 0.5, 0.5, true]]), 1, go, 'stand'); };
    if (!act) go(); else if (n._went) act(); else { n._pending = act; go(); }   // the runner's own action waits for the go: it starts when he starts to move, after the roster sprite has finished
  }
  // A big drop in the leader's chance: a man in the other manager's own uniform (the custom kits too) runs in from the end zone the leader is heading for and tackles the runner; the two go down, fade out, and the runner is back where the chance now is.
  var TACKLE = 5, KITS = null;
  function hex(c) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : null; }
  function kits() { return KITS || (KITS = Promise.all([jget('/data/fbkits.json'), jget('/data/fbkit_themes.json')]).then(function (a) { var d = a[0] || {}, T = a[1] || {}; Object.keys(T).forEach(function (k) { d[k] = Object.assign({}, d[k] || {}, T[k]); }); KC = d; [].forEach.call(document.querySelectorAll('.wpf-ez[data-own]'), ezApply); return d; })); }
  /* the end zones of the thin field wear each manager's kit: his colour, a pattern and trim picked from his uniform (the same `ez` the replay's end zone uses), and his initial in the lettering colours */
  var KC = null;
  function lm(c) { var n = parseInt(String(c).slice(1, 7), 16) || 0, f = function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); }
  function cr(a, b) { var x = lm(a), y = lm(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  function ezCss(owner, side) {   // -> inline style for an end zone (side 'l' or 'r'), '' when there is no kit
    var e = KC && owner && KC[owner], z = e && e.ez; if (!z || !e.colors) return '';
    var bg = z.bg || e.colors[0], pc = z.pc || z.trim || '#ffffff', tr = z.trim || pc, ink = z.ink || '#ffffff', ed = z.edge || '#000000', m = function (c, p) { return 'color-mix(in srgb,' + c + ' ' + p + '%,transparent)'; }, L = [], sh = [], goal = side === 'l' ? 'right' : 'left';
    if (cr(ink, bg) < 3) { ink = lm(bg) > .35 ? '#111111' : '#ffffff'; }
    if (z.pat === 'stripes') L.push('repeating-linear-gradient(135deg,' + m(pc, 45) + ' 0 3px,transparent 3px 8px)');
    else if (z.pat === 'chevron' || z.pat === 'flames') L.push('repeating-linear-gradient(45deg,' + m(pc, 40) + ' 0 2px,transparent 2px 7px)', 'repeating-linear-gradient(135deg,' + m(pc, 40) + ' 0 2px,transparent 2px 7px)');
    else if (z.pat === 'plaid') L.push('repeating-linear-gradient(0deg,' + m(pc, 45) + ' 0 3px,transparent 3px 9px)', 'repeating-linear-gradient(90deg,' + m(pc, 45) + ' 0 3px,transparent 3px 9px)');
    else if (z.pat === 'dots' || z.pat === 'stars') L.push('radial-gradient(' + m(pc, 70) + ' 1.2px,transparent 1.6px) 0 0/' + (z.pat === 'stars' ? 8 : 6) + 'px ' + (z.pat === 'stars' ? 8 : 6) + 'px');
    else if (z.pat === 'bolts') L.push('repeating-linear-gradient(62deg,' + m(pc, 50) + ' 0 2px,transparent 2px 7px)');
    else if (z.pat === 'staff') L.push('repeating-linear-gradient(90deg,' + m(pc, 80) + ' 0 1px,transparent 1px 4px)');
    else if (z.pat === 'speed') L.push('repeating-linear-gradient(0deg,' + m(pc, 60) + ' 0 1px,transparent 1px 5px)');
    else if (z.pat === 'bands') L.push('linear-gradient(90deg,transparent 52%,' + pc + ' 52% 70%,transparent 70%)');
    if (z.bdr === 'inset' || z.bdr === 'double') sh.push('inset 0 0 0 1px ' + tr);   // a thin outline only: the initial has to sit clear inside it
    else if (z.bdr === 'ends') sh.push('inset ' + (side === 'l' ? '4px' : '-4px') + ' 0 0 ' + tr);
    var o = '1px 0 ' + ed + ',-1px 0 ' + ed + ',0 1px ' + ed + ',0 -1px ' + ed;
    return '--c:' + bg + ';--k:' + ink + ';--o:' + o + ';background:' + L.concat([bg]).join(',') + ';' + (sh.length ? 'box-shadow:' + sh.join(',') + ';' : '');
  }
  function ezApply(el) { var s = ezCss(el.getAttribute('data-own'), el.classList.contains('l') ? 'l' : 'r'); if (s) el.style.cssText = s; }
  function kitCode(side) {   // -> Promise of a team code the retro engine draws in this manager's colours (data/fbkits.json and its themes, as the Fantasy Bowl does)
    var code = 'FX' + (side.rid != null ? side.rid : String(side.name || '').replace(/\W/g, '').slice(0, 8));
    if (!R0() || !R0().fbTeam) return Promise.resolve(null);
    return kits().then(function (K) {
      var e = side.owner && K[side.owner]; if (!e || !e.colors) e = { colors: [hex(side.color) || '#b3261e', '#1a1a1a'] };
      try { R0().fbTeam(code, { colors: e.colors, pal: e.pal, decal: e.decal, kit: e.kit, helmet: e.helmet, emblem: e.emblem, ez: e.ez, logo: e.field ? '/' + e.field : '', ini: String(side.name || '').replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() }); } catch (x) { return null; }
      return code;
    });
  }
  function R0() { return window.DTFRetro; }
  function tackle(n, it, back) {
    var wpf = n.parentNode, S = WP.sides[n.getAttribute('data-key')], dir = Number(n.getAttribute('data-dir')) || 1, from = n.getAttribute('data-from'), to = n.getAttribute('data-to');
    var release = function () { [].forEach.call(wpf ? wpf.querySelectorAll('[data-tk]') : [], function (x) { if (!x._went) { x._went = true; WP.go(x); } }); };
    var done = function () { release(); n.style.transition = 'none'; n.style.left = to + '%'; n.style.opacity = ''; back(); };
    if (!wpf || !S || !R0() || !R0().icon) { done(); return; }
    var opp = dir < 0 ? S.right : S.left;   // the leader heads for one end zone; the other manager's man comes from there
    kitCode(opp || {}).then(function (code) {
      if (!n.isConnected) return; if (!code) { done(); return; }
      var tk = document.createElement('span'), cv = document.createElement('canvas'), startL = dir < 0 ? 4 : 96, hitL = Number(from) + (dir < 0 ? -3.2 : 3.2), D = 1300;
      tk.className = 'wpf-run'; tk.style.left = startL + '%'; tk.style.transition = 'none'; tk.style.setProperty('--g', hex(opp.color) || 'transparent'); tk.appendChild(cv); wpf.appendChild(tk);
      var ti = R0().icon(cv, { team: code, home: true, name: 'DL', no: 90 + Math.floor(Math.random() * 9), skin: Math.floor(Math.random() * 6), ht: 76, wt: 285, pos: 'dl', dir: -dir, bare: true, pad: 14 });
      WP.fit(cv);
      ti.act([['run', D / 1000 - 0.1, 0.5, 0.5, true], ['lunge', 0.4, 0.5, 0.5], ['fallf', 0.45, 0.5, 0.5], ['laidf', 3, 0.5, 0.5]], 1, null, 'stand');
      void tk.offsetWidth; tk.style.transition = 'left ' + D + 'ms linear'; tk.style.left = hitL + '%';
      setTimeout(function () { if (n.isConnected) { it.act([['hit', 0.25, 0.5, 0.5], ['fall', 0.45, 0.5, 0.5], ['laid', 3, 0.5, 0.5]], 1, null, 'stand'); } }, D - 150);
      setTimeout(function () { n.style.transition = 'opacity .5s'; tk.style.transition = 'opacity .5s'; n.style.opacity = 0; tk.style.opacity = 0; }, D + 1700);
      setTimeout(release, D + 2200);   // both are gone: the line and the number glide to the new chance
      setTimeout(function () {
        try { ti.stop(); } catch (x) { /* gone */ } tk.remove();
        if (!n.isConnected) return; n.style.transition = 'none'; n.style.left = to + '%'; back(); void n.offsetWidth; n.style.transition = 'opacity .5s'; n.style.opacity = 1; setTimeout(function () { n.style.transition = ''; n.style.opacity = ''; }, 600);
      }, D + 3950);   // the glide done, he fades back in there
    });
  }
  // the sprite is drawn in a 72x46 grid; show it at a whole number of device pixels per grid pixel, the same on both axes (the box around it is not that shape, and a stretched, fractional scale is what made him look jagged)
  WP.fit = function (cv) {
    var box = cv.parentNode; if (!box || !cv.width) return; var h = box.getBoundingClientRect().height || parseFloat(getComputedStyle(box).height) || 44, dpr = window.devicePixelRatio || 1, k = Math.max(1, Math.round(h * dpr / cv.height)), w = cv.width * k / dpr, hh = cv.height * k / dpr;
    cv.style.cssText = 'position:absolute;left:50%;bottom:0;width:' + w + 'px;height:' + hh + 'px;margin-left:' + (-w / 2) + 'px';
  };
  WP.see = function (n) {   // at rest: if the sprite covers the number under the line, make it see-through so the score reads
    var f = n.closest && n.closest('.wpf'), c = f && f.querySelector('.wpf-cur'), cv = n.querySelector('canvas'); if (!c || !cv || !n.isConnected) return;
    var a = cv.getBoundingClientRect(), b = c.getBoundingClientRect(), ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    n.classList.toggle('see', ox > 4 && oy > 3);
  };
  WP.go = function (n) {
    n._went = true; n.removeAttribute('data-tk'); if (n._pending) { var pf = n._pending; n._pending = null; pf(); }
    else if (n._it && n._live && n.getAttribute('data-from') != null && n.getAttribute('data-from') !== n.getAttribute('data-to')) { try { n._it.act([['run', 1.7, 0.5, 0.5, true]], 1, null, n._base || 'stand'); } catch (e) {} }   // the line moves: he runs with it, then is back in his ready stance   // let a marker glide to where it is going; a big swing turns the line yellow while it moves, and the number turns over with it
    var tk0 = !!n._tackle; n.style.transition = ''; if (n._tackle) { var tkf = n._tackle; n._tackle = null; tkf(); } else n.style.left = n.getAttribute('data-to') + '%';
    if (n.classList.contains('wpf-run')) { n.classList.remove('see'); clearTimeout(n._fd); n._fd = setTimeout(function () { WP.see(n); }, tk0 ? 3800 : 2300); }   // he is solid while he moves; once he settles, if he stands over the score, he goes see-through
    if (n.classList.contains('wpf-los') && n.getAttribute('data-big')) { n.classList.add('mv'); setTimeout(function () { n.classList.remove('mv'); }, 1900); }
    var nn = n.getAttribute('data-ct') && n.querySelector('.n'), a = +n.getAttribute('data-a'), b = +n.getAttribute('data-b'); if (!nn) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { nn.textContent = b; return; }
    var t0 = Date.now(); (function st() { var f = Math.min(1, (Date.now() - t0) / 1600); nn.textContent = Math.round(a + (b - a) * f); if (f < 1 && n.isConnected) requestAnimationFrame(st); })();
  };
  WP.defer = function (root, ms, sign) {   // sign: +1 / -1 makes the runner glow green / red as he sets off, so the eye knows he is about to move

    if (!root || !(ms > 0)) return;
    [].forEach.call(root.querySelectorAll('.wpf-run[data-from]'), function (n) {   // only the runner waits: the blue line and the number move with the action
      if (n._held || n.getAttribute('data-from') === n.getAttribute('data-to')) return; n._held = true; n._went = false;
      n.style.transition = 'none'; n.style.left = n.getAttribute('data-from') + '%'; void n.offsetWidth; n.classList.remove('mv');
      var nn = n.getAttribute('data-ct') && n.querySelector('.n'); if (nn) nn.textContent = n.getAttribute('data-a');
      if (sign) setTimeout(function () { if (n.isConnected) { n.style.setProperty('--g', sign > 0 ? 'rgba(63,191,120,.95)' : 'rgba(229,72,77,.95)'); n.classList.add('glow'); setTimeout(function () { n.classList.remove('glow'); }, 2600); } }, Math.max(0, ms - 450));
      setTimeout(function () { if (n.isConnected) WP.go(n); }, ms);
    });
  };
  WP.mount = function (root) {
    root = root || document;
    setTimeout(function () { [].forEach.call(root.querySelectorAll('.wpf-run'), WP.see); }, 2600);
    requestAnimationFrame(function () { [].forEach.call(root.querySelectorAll('.wpf-av[data-to], .wpf-run[data-to], .wpf-los[data-to], .wpf-cur[data-to]'), function (n) { if (!n._held && !n.hasAttribute('data-tk')) WP.go(n); }); });
    setTimeout(function () { [].forEach.call(root.querySelectorAll('[data-tk]'), function (x) { if (x.isConnected && !x._went) WP.go(x); }); }, 9000);   // (a held line always moves in the end, even if the tackle never played)
    var nodes = [].slice.call(root.querySelectorAll('.wpf-run[data-sid]:not([data-done])')); if (!nodes.length) return;
    load().then(function (D) {
      var R = window.DTFRetro; if (!R || !R.icon) return;
      nodes.forEach(function (n) {
        if (!n.isConnected || n.getAttribute('data-done')) return; n.setAttribute('data-done', '1');
        var sid = n.getAttribute('data-sid'), pos = n.getAttribute('data-pos') || (/^\d+$/.test(sid) ? D.pos[sid] : 'DEF') || '', team = n.getAttribute('data-team') || (pos === 'DEF' ? sid : D.team[sid] || ''), dir = Number(n.getAttribute('data-dir')) || 1, wk = Number(n.getAttribute('data-w')) || undefined;
        var nm = D.nm[sid] || n.getAttribute('data-n') || '', b = D.bld[sid] || [], no = D.num[sid], sk = D.skin[sid], lp = String(pos || '').toLowerCase();
        if (pos === 'DEF') {
          var bd = bestDef(D.def, team);
          if (bd) { nm = bd[12] || bd[0]; no = bd[2]; b = [bd[10], bd[11]]; lp = bd[1] === 'db' ? 'cb' : bd[1]; sk = [0, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5][String(nm).split('').reduce(function (h, c) { return (h * 31 + c.charCodeAt(0)) >>> 0; }, 7) % 11]; }
        }
        var cv = document.createElement('canvas'); n.appendChild(cv);
        var it = R.icon(cv, { pad: 14, team: team, home: n.getAttribute('data-home') !== '0', opp: n.getAttribute('data-opp'), wk: wk, yr: Number(n.getAttribute('data-yr')) || undefined, name: nm, no: no, skin: sk, ht: b[0], wt: b[1], pos: lp, look: D.lk[String(nm).toLowerCase()], dir: dir, bare: true });
        WP.fit(cv); n._it = it; play(n, it, pos);
      });
    });
  };
  kits();   // the end zones wear the kits as soon as they are known
})();
