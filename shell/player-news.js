/* Player news, straight from Sleeper's own feed (the same blurbs and sources as the Sleeper app).
 * DTFNews.open({ id: sleeperPlayerId, name, pos, team }) -> a bottom sheet: the newest blurb open, older ones collapsed until tapped.
 * Used by Rumble Central and My Matchups (tap a player's name). One screen: a compact header, the season ranks, the latest news blurb
 * (arrows cycle older/newer, like My News) and the Sleeper-style game log (shell/player-log.js, league scoring) with earlier seasons collapsed. Pass lid (league id) so the log is scored with that league. */
(function () {
  if (window.DTFNews) return;
  if (!window.DTFRip) { var rs = document.createElement('script'); rs.src = '/shell/rip.js'; document.head.appendChild(rs); }
  var URL_ = 'https://api.sleeper.app/graphql', TTL = 10 * 60 * 1000, cache = {}, SRC = { rotoballer: 'RotoBaller', fantasy_pros: 'FantasyPros', rotoworld: 'Rotoworld', nbc: 'NBC Sports', espn: 'ESPN', yahoo: 'Yahoo Sports', rotowire: 'RotoWire', fantasylabs: 'FantasyLabs', sleeper: 'Sleeper' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function srcName(s) { return SRC[s] || String(s || 'News').replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function ago(ms) {
    var d = Math.max(0, Date.now() - ms), m = Math.round(d / 60000);
    if (m < 2) return 'just now'; if (m < 60) return m + 'm ago'; var h = Math.round(m / 60); if (h < 24) return h + 'h ago';
    var dy = Math.round(h / 24); if (dy < 14) return dy + 'd ago'; return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function load(id) {
    var c = cache[id]; if (c && Date.now() - c.t < TTL) return c.p;
    var q = 'query { get_player_news(sport:"nfl", player_id:' + JSON.stringify(String(id)) + ', limit:12) { metadata source published source_key player_id } }';
    var p = fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      var a = (j && j.data && j.data.get_player_news) || []; return a.filter(function (n) { return n && n.metadata; }).sort(function (x, y) { return (y.published || 0) - (x.published || 0); });
    });
    cache[id] = { t: Date.now(), p: p }; p.catch(function () { delete cache[id]; }); return p;
  }
  var CSS = '#dtfn{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);opacity:0;transition:opacity .2s}#dtfn.on{opacity:1}' +
    '#dtfn .sh{width:min(560px,100%);max-height:calc(100vh - env(safe-area-inset-top,0px) - 34px);max-height:calc(100dvh - env(safe-area-inset-top,0px) - 34px);display:flex;flex-direction:column;background:#11152b;color:#e8eaf6;border-radius:16px 16px 0 0;transform:translateY(24px);transition:transform .22s;font:400 15px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}#dtfn.on .sh{transform:none}' +
    '#dtfn .bn{position:relative;flex:none;min-height:78px;padding-top:12px;box-sizing:border-box;display:flex;align-items:flex-end;overflow:hidden;border-radius:16px 16px 0 0;background:linear-gradient(135deg,var(--tc,#3a4160),#11152b 92%)}#dtfn .bn .lgw{margin:0}#dtfn .bn .lg{position:absolute;top:-14px;width:118px;height:118px;object-fit:contain}#dtfn .bn .lg.nf{left:-46px;top:-20px;width:136px;height:136px;opacity:.55}#dtfn .bn .lg.mg{right:42px;top:-6px;width:124px;height:124px;opacity:.5;-webkit-mask-image:linear-gradient(to right,transparent 0,#000 18%,#000 82%,transparent 100%);mask-image:linear-gradient(to right,transparent 0,#000 18%,#000 82%,transparent 100%)}' +
    '#dtfn .bn .ph{position:relative;flex:none;width:auto;height:68px;object-fit:contain;object-position:bottom}#dtfn .bn .ph.df{object-fit:contain;width:56px;height:56px;margin:0 10px 10px 12px;-webkit-mask-image:none;mask-image:none}' +
    '#dtfn .bn .nm{position:relative;z-index:1;flex:0 1 auto;min-width:0;padding:0 8px 8px 8px}#dtfn .bn .nm i{display:block;font-style:normal;font-weight:800;font-size:.7rem;letter-spacing:.03em;text-transform:uppercase;color:#fff;line-height:1.1}#dtfn .bn .nm b{display:block;font-weight:900;font-size:1.2rem;text-transform:uppercase;color:#fff;line-height:1.05;white-space:normal;overflow:visible}' +
    '#dtfn .bn .ab{margin-top:3px;font-size:.62rem;font-weight:800;letter-spacing:.03em;color:rgba(255,255,255,.78);white-space:normal;line-height:1.25}#dtfn .bn .ab em{font-style:normal;color:#9cc2ff}' +
    '#dtfn .bn .lt{position:absolute;right:10px;bottom:8px;z-index:1;text-align:right;text-shadow:0 1px 3px rgba(0,0,0,.6);font-weight:800;font-size:.6rem;line-height:1.25;color:rgba(255,255,255,.85);white-space:nowrap}#dtfn .bn .lt b{display:inline;color:#fff;font-size:.7rem;font-weight:800;text-transform:none;line-height:inherit;overflow:visible}' +
    '#dtfn .x{display:block;position:absolute;right:5px;top:3px;z-index:3;width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.55);color:#fff;font-size:1.15rem;font-weight:800;line-height:1;cursor:pointer}' +
    '#dtfn .hon{display:flex;gap:5px;overflow-x:auto;scrollbar-width:none;margin-top:6px}#dtfn .hon::-webkit-scrollbar{display:none}#dtfn .tg{flex:none;font-size:.68rem;padding:2px 8px;border-radius:9px;border:1px solid #262b44;color:#c9cee6;white-space:nowrap}#dtfn .tg.gold{background:#fbbf24;color:#0f1115;border-color:#fbbf24;font-weight:800}#dtfn .tg.brown{background:#8b5a2b;color:#fff;border-color:#8b5a2b;font-weight:800}#dtfn .rkr{display:flex;gap:6px;align-items:stretch}#dtfn .rkw{flex:1;min-width:0}#dtfn .rkw .rk{margin-top:6px}#dtfn .tbs{display:flex;margin-top:8px;border-bottom:1px solid #262b44}#dtfn .tbs button{flex:1;font:inherit;font-size:.7rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#8f98bb;background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;padding:9px 4px;cursor:pointer}#dtfn .tbs button[aria-selected=true]{color:#fff;border-bottom-color:#f0914a}#dtfn #dtfn-tm{margin-top:10px}#dtfn .dcs{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #262b44;border-radius:12px;background:#11152b}#dtfn .dc{border-collapse:separate;border-spacing:0}#dtfn .dc th{text-align:left;font-size:.6rem;letter-spacing:.06em;text-transform:uppercase;color:#8f98bb;padding:8px 8px;background:#171c38;border-bottom:1px solid #262b44;white-space:nowrap}#dtfn .dc th.c0,#dtfn .dc td.ps{position:sticky;left:0;z-index:1;width:44px;min-width:44px;text-align:center;padding:0;background:#171c38;border-right:1px solid #262b44}#dtfn .dc td{padding:6px 8px;border-bottom:1px solid #1d2240;vertical-align:middle;min-width:var(--cw,100px)}#dtfn .dc tr:nth-child(even) td:not(.ps){background:#141935}#dtfn .dc tr:last-child td{border-bottom:0}#dtfn .dc td.ps{font-size:.72rem;font-weight:800}#dtfn .dc .pl2{display:block;width:100%;text-align:left;background:none;border:0;color:#e8eaf6;font:inherit;padding:0;cursor:pointer}#dtfn .dc .pl2 small{display:block;font-size:.58rem;color:#8f98bb;line-height:1.1;white-space:nowrap}#dtfn .dc .pl2 b{display:block;font-size:.78rem;line-height:1.2;white-space:nowrap}#dtfn .ps.pos-QB{color:#ff6b6b}#dtfn .ps.pos-RB{color:#4ade80}#dtfn .ps.pos-WR{color:#5eb8ff}#dtfn .ps.pos-TE{color:#ffc94d}#dtfn .ps.pos-K{color:#b9a3ff}#dtfn .dc .pl2.me b{color:#f0914a}#dtfn .dc .pl2 i{font-style:normal;font-size:.55rem;font-weight:800;margin-left:3px;color:#ff9a3c}#dtfn .dc .pl2 i.o{color:#ff6b6b}#dtfn .dcf{padding:8px 0 0;text-align:center;font-size:.62rem;color:#8f98bb}#dtfn #dtfn-hs{position:relative;margin-top:8px}#dtfn .lhtabs{display:flex;gap:6px;margin-bottom:8px}#dtfn .lhtabs button{flex:1;font:inherit;font-size:.7rem;font-weight:800;color:#8f98bb;background:#171c38;border:1px solid #262b44;border-radius:9px;padding:7px 4px;cursor:pointer}#dtfn .lhtabs button[aria-selected=true]{color:#fff;border-color:#f0914a}#dtfn #dtfn-hs iframe{display:block;width:100%;height:calc(100vh - env(safe-area-inset-top,0px) - 156px);height:calc(100dvh - env(safe-area-inset-top,0px) - 156px);min-height:340px;border:0;border-radius:12px;background:transparent}#dtfn .hsk{position:absolute;left:0;right:0;top:0}#dtfn .pvr{display:flex;justify-content:space-between;align-items:center;padding:8px 2px;border-top:1px solid #262b46;font-size:.8rem;font-weight:800;color:#e8eaf6}#dtfn .pvr .sk{width:40%}#dtfn .pv .gl th.s1,#dtfn .pv .gl td.s1{width:34px;min-width:34px}#dtfn .pv .gl td.s2{left:37px}#dtfn .pv td.yrb{cursor:pointer;color:#5f9bff;font-size:.66rem;text-decoration:underline;text-underline-offset:2px}#dtfn .pv tr.xo td.yrb{color:#fff}#dtfn .pv tr.yrw td{border-top:0}#dtfn .pb{display:block;flex:none;gap:0;justify-content:normal}#dtfn .pb b{font-size:inherit;line-height:inherit;display:inline;overflow:visible}#dtfn .pb small{color:inherit;font-size:inherit;line-height:inherit;white-space:normal;overflow:visible;text-overflow:clip}#dtfn .pb a{color:inherit;font-size:inherit;white-space:normal}#dtfn .pv{flex:none;max-width:none;position:static;aspect-ratio:auto;border-radius:0;overflow:visible;background:none;align-self:auto}#dtfn .gl{display:block;gap:0}#dtfn .bn .hd{position:absolute;left:50%;top:5px;width:38px;height:4px;margin-left:-19px;border-radius:2px;background:rgba(255,255,255,.45);z-index:2}#dtfn .bn .nk2{margin-top:2px;max-width:164px;white-space:nowrap;font-size:.74rem;font-weight:700;line-height:1.2;color:rgba(255,255,255,.78);text-shadow:0 1px 3px rgba(0,0,0,.5)}#dtfn .bn .nk{font-size:.74rem;font-weight:700;text-transform:none;letter-spacing:0;color:rgba(255,255,255,.78);margin-left:5px}#dtfn .bn .lg.mg{border-radius:22%}' +
    '#dtfn .bd{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 12px calc(14px + env(safe-area-inset-bottom));overscroll-behavior:contain}#dtfn .em{padding:14px 6px;text-align:center;color:#9aa1bd;font-size:.85rem}' +
    '#dtfn .nc{margin-top:8px;border:1px solid #262b46;border-radius:12px;background:#171c36;padding:6px 6px 6px 4px;display:flex;gap:2px}#dtfn .ax{flex:none;display:flex;flex-direction:column;justify-content:center;gap:0}#dtfn .ar{flex:none;width:28px;height:30px;border:0;border-radius:8px;background:transparent;color:#e8eaf6;font-size:1.4rem;cursor:pointer;display:flex;align-items:center;justify-content:center}#dtfn .ar:disabled{opacity:.15;cursor:default}' +
    '#dtfn .nb{flex:1;min-width:0;padding:2px 4px}#dtfn .nh{display:flex;gap:8px;align-items:flex-start}#dtfn .nh .t{flex:1;min-width:0;font-weight:700;font-size:.78rem;line-height:1.3;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}#dtfn .rt{flex:none;display:flex;flex-direction:column;align-items:flex-end;white-space:nowrap}#dtfn .rt b{font-size:.66rem;color:#ffa24a}#dtfn .rt i{font-style:normal;font-size:.56rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:#9aa1bd}' +
    '#dtfn .tx{margin-top:3px;font-size:.74rem;line-height:1.35;min-height:7.1em;max-height:7.1em;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding-right:4px;scrollbar-width:thin}#dtfn .nf{display:flex;justify-content:space-between;align-items:center;margin-top:3px;font-size:.6rem;font-weight:700;color:#9aa1bd}#dtfn .nf a{color:#5f9bff;text-decoration:none}' +
    '#dtfn .nm .ij{display:inline-block;margin-left:6px;padding:1px 5px;border-radius:4px;font-size:.58rem;font-weight:800;letter-spacing:.04em;vertical-align:1px}#dtfn .ij.q{color:#f4c542;background:rgba(244,197,66,.16)}#dtfn .ij.d{color:#ff9a3c;background:rgba(255,154,60,.16)}#dtfn .ij.o{color:#ff6b6b;background:rgba(255,90,90,.16)}'+
    '@media(min-width:900px){#dtfn .sh{width:min(900px,92vw);max-height:92vh;border-radius:16px;margin-bottom:4vh}#dtfn #dtfn-hs iframe{height:calc(92vh - 150px)}}@media(min-width:1500px){#dtfn .sh{width:min(1080px,80vw)}}@media(prefers-reduced-motion:reduce){#dtfn,#dtfn .sh{transition:none}}';
  var TC = { ARI: '#97233F', ATL: '#A71930', BAL: '#4b2fa8', BUF: '#00338D', CAR: '#0085CA', CHI: '#1c3d73', CIN: '#FB4F14', CLE: '#d9531e', DAL: '#1f4fb4', DEN: '#FB4F14', DET: '#0076B6', GB: '#2e5a4b', HOU: '#1b4a66', IND: '#1a4f9c', JAX: '#006778', KC: '#E31837', LV: '#4a4f57', LAC: '#0080C6', LA: '#1f4fb4', MIA: '#008E97', MIN: '#4F2683', NE: '#1b3d73', NO: '#9a8452', NYG: '#2447b5', NYJ: '#125740', PHI: '#004C54', PIT: '#b8860b', SF: '#AA0000', SEA: '#1e5aa8', TB: '#D50A0A', TEN: '#4B92DB', WAS: '#7a1f1f' };
  // current injury designation from the hourly slim player file (kept per page load)
  var INJ_TAG = { questionable: ['Q', 'q', 'Questionable'], doubtful: ['D', 'd', 'Doubtful'], out: ['OUT', 'o', 'Out'], ir: ['IR', 'o', 'Injured reserve'], pup: ['PUP', 'o', 'Physically unable to perform'], sus: ['SUS', 'o', 'Suspended'] }, slimP = null;
  function showInjury(p) {
    if (!slimP) slimP = fetch('/data/players_slim.json').then(function (r) { if (!r.ok) throw 0; return r.json(); });
    slimP.then(function (d) {
      var st = d[p.id] && d[p.id].injury_status, t = st && INJ_TAG[String(st).toLowerCase()], f = el && el.querySelector('.nm i');
      if (t && f && !f.querySelector('.ij')) f.insertAdjacentHTML('beforeend', '<span class="ij ' + t[1] + '" title="' + esc(t[2]) + '">' + t[0] + '</span>');
    }).catch(function () { slimP = null; });
  }
  // Team tab: the player's NFL team depth chart (offense), from the hourly slim player file; tapping a player opens his card
  var DC = [['QB', ['QB']], ['RB', ['RB']], ['WR-L', ['LWR']], ['WR-R', ['RWR']], ['Slot', ['SWR']], ['TE', ['TE']], ['K', ['K']]];
  function teamTab(p, box, host) {
    box.innerHTML = '<div class="sk-tbl"><span class="sk h w40"></span><span class="sk t w100"></span><span class="sk t w100"></span><span class="sk t w100"></span></div>';
    if (!slimP) slimP = fetch('/data/players_slim.json').then(function (r) { if (!r.ok) throw 0; return r.json(); });
    slimP.then(function (d) {
      if (el !== host) return;
      var team = (d[p.id] && d[p.id].team) || p.team;
      if (!team) { box.innerHTML = '<div class="em">No NFL team for this player.</div>'; return; }
      var by = {}; Object.keys(d).forEach(function (id) { var x = d[id]; if (x.team === team && x.depth_chart_position) (by[x.depth_chart_position] = by[x.depth_chart_position] || []).push({ id: id, x: x }); });
      var mx = 3, rows = DC.map(function (r) {
        var list = []; r[1].forEach(function (k) { list = list.concat(by[k] || []); });
        list.sort(function (a, b) { return (a.x.depth_chart_order == null ? 99 : a.x.depth_chart_order) - (b.x.depth_chart_order == null ? 99 : b.x.depth_chart_order); });
        if (!list.length) return '';
        var cells = ''; mx = Math.max(mx, list.length); for (var i = 0; i < list.length && i < 8; i++) { var c = list[i];
          var x = c.x, nm = x.full_name || ((x.first_name || '') + ' ' + (x.last_name || '')).trim(), parts = nm.split(' '), first = parts.shift(), tag = INJ_TAG[String(x.injury_status || '').toLowerCase()];
          cells += '<td><button type="button" class="pl2' + (c.id === String(p.id) ? ' me' : '') + '" data-id="' + esc(c.id) + '" data-n="' + esc(nm) + '" data-pos="' + esc(x.position || '') + '"><small>' + esc(first) + '</small><b>' + esc(parts.join(' ') || first) + (tag ? '<i class="' + (tag[1] === 'o' ? 'o' : '') + '">' + tag[0] + '</i>' : '') + '</b></button></td>'; }
        return '<tr><td class="ps pos-' + (/^(WR|Slot)/.test(r[0]) ? 'WR' : esc(r[0])) + '">' + r[0] + '</td>' + cells + '</tr>';
      }).join('');
      rows = rows.replace(/<tr>(.*?)<\/tr>/g, function (m, inner) { var n = (inner.match(/<td/g) || []).length - 1; return '<tr>' + inner + new Array(Math.max(0, mx - n) + 1).join('<td></td>') + '</tr>'; });
      var hdr = ''; for (var h = 0; h < mx; h++) hdr += '<th>' + (h ? (h === 1 ? '2nd' : h === 2 ? '3rd' : (h + 1) + 'th') : 'Starter') + '</th>';
      box.innerHTML = rows ? '<div class="dcs"><table class="dc"><thead><tr><th class="c0"></th>' + hdr + '</tr></thead><tbody>' + rows + '</tbody></table></div><div class="dcf">' + esc(team) + ' offense · Sleeper depth chart</div>' : '<div class="em">No depth chart for ' + esc(team) + ' yet.</div>';
      var dcs = box.querySelector('.dcs'); if (dcs) { var cw = Math.floor((dcs.clientWidth - 44) / 3); dcs.querySelector('table').style.cssText = '--cw:' + cw + 'px;min-width:' + (44 + cw * mx) + 'px'; }
      box.onclick = function (e) { var b = e.target.closest && e.target.closest('button.pl2'); if (!b) return; var x = d[b.getAttribute('data-id')] || {}; open({ id: b.getAttribute('data-id'), name: b.getAttribute('data-n'), pos: b.getAttribute('data-pos'), team: team, lid: p.lid }); };
    }, function () { if (el === host) box.innerHTML = '<div class="em">Couldn’t load the depth chart.</div>'; });
  }
  function fillAbout(p) {
    if (!window.DTFLog || !window.DTFLog.info || p.pos === 'DEF') return;
    window.DTFLog.info(p.id).then(function (i) {
      var ab = document.getElementById('dtfn-ab'); if (!ab || !i || !i.first_name) return;
      var age = i.birth_date ? ((Date.now() - new Date(i.birth_date).getTime()) / 31557600000).toFixed(1) : (i.age != null ? String(i.age) : ''), h = Number(i.height), ht = h ? Math.floor(h / 12) + "'" + (h % 12) + '"' : '';
      var bits = i.number != null ? '#' + i.number : '', more = [age ? age + ' yrs' : '', ht, i.weight ? i.weight + ' lbs' : '', i.years_exp != null ? 'Exp ' + i.years_exp : ''].filter(Boolean).join(' \u00B7 ');
      var l2 = [age ? age + ' yrs' : '', ht, i.weight ? i.weight + ' lbs' : ''].filter(Boolean).join(' \u00B7 '), l1x = i.years_exp != null ? 'Exp ' + i.years_exp : '';
      ab.innerHTML = '<div class="l1">' + [bits ? '<em>' + esc(bits) + '</em>' : '', l1x ? esc(l1x) : '', (i.college || COL) ? esc(i.college || COL) : ''].filter(Boolean).join(' \u00B7 ') + '</div>' + (l2 ? '<div>' + esc(l2) + '</div>' : ''); ab.setAttribute('data-f', '1'); if (i.college || COL) ab.setAttribute('data-c', '1');
    }).catch(function () {});
  }
  var el = null, prevFocus = null;
  function close() { if (!el) return; var e = el; el = null; e.classList.remove('on'); setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 220); document.removeEventListener('keydown', onKey, true); try { prevFocus && prevFocus.focus(); } catch (x) {} }
  function onKey(ev) { if (ev.key === 'Escape') close(); }
  function newsCard(box, list, st) {
    if (!list.length) { box.innerHTML = '<div class="nb"><div class="nh"><div class="t">No recent news for this player.</div></div></div>'; return; }
    var n = list[st.i], m = n.metadata || {}, tot = list.length;
    box.innerHTML = '<div class="ax"><button class="ar" type="button" data-d="-1" aria-label="Newer news"' + (st.i > 0 ? '' : ' disabled') + '>&#8249;</button><button class="ar" type="button" data-d="1" aria-label="Older news"' + (st.i < tot - 1 ? '' : ' disabled') + '>&#8250;</button></div>' +
      '<div class="nb"><div class="nh"><div class="t">' + esc(m.title || 'Update') + '</div><div class="rt"><b>' + esc(n.published ? ago(n.published) : '') + '</b></div></div>' +
      '<div class="tx" tabindex="0">' + esc(m.description || '') + (m.analysis ? ' ' + esc(m.analysis) : '') + '</div>' +
      '<div class="nf"><span>' + (tot > 1 ? (st.i + 1) + ' of ' + tot : '') + '</span>' + (m.url ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener">' + esc(srcName(n.source)) + ' &#8599;</a>' : '<span>' + esc(srcName(n.source)) + '</span>') + '</div></div>';
  }
  function loadLog() {
    if (window.DTFLog) return Promise.resolve();
    return new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = '/shell/player-log.js?v=116'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  }
  var LTP = null, COL = '';
  var SHARDS = 0, CRCT = null;
  function crc(s) { if (!CRCT) { CRCT = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRCT[n] = c >>> 0; } } var c2 = 0xFFFFFFFF, b = unescape(encodeURIComponent(s)); for (var i = 0; i < b.length; i++) c2 = CRCT[(c2 ^ b.charCodeAt(i)) & 255] ^ (c2 >>> 8); return (c2 ^ 0xFFFFFFFF) >>> 0; }
  // champion / runner-up / last-place roster tags (same data as the Players page)
  function honors(id) {
    return lifetime(id).then(function () { if (!SHARDS) return ''; return fetch('/data/players/d' + (crc(String(id)) % SHARDS) + '.json').then(function (r) { return r.json(); }).then(function (j) {
      var d = j[id]; if (!d) return ''; var yy = function (y) { return '\u2019' + String(y).slice(2); }, h = '';
      (d.ch || []).forEach(function (c) { h += '<span class="tg gold" title="On the champion\u2019s roster in the title game week' + (c[2] ? ' and in the starting lineup' : ' (bench)') + '">\uD83C\uDFC6 ' + yy(c[0]) + ' ' + esc(c[1]) + '</span>'; });
      (d.fn || []).forEach(function (c) { h += '<span class="tg" title="On the runner-up\u2019s roster in the final">\uD83E\uDD48 ' + yy(c[0]) + ' ' + esc(c[1]) + '</span>'; });
      (d.sk || []).forEach(function (c) { h += '<span class="tg brown" title="On the last-place team\u2019s roster in the title game week' + (c[2] ? ' and in the starting lineup' : ' (bench)') + '">\uD83D\uDCA9 ' + yy(c[0]) + ' ' + esc(c[1]) + '</span>'; });
      return h; }); }).catch(function () { return ''; });
  }
  function lifetime(id) {
    if (!LTP) LTP = fetch('/data/players/index.json').then(function (r) { return r.json(); }).then(function (ix) {
      SHARDS = ix.shards; var c = ix.cols, m = {}; ['id', 'wins', 'losses', 'titles', 'sackos'].forEach(function (k) { m[k] = c.indexOf(k); });
      m.college = c.indexOf('college'); var out = {}; ix.rows.forEach(function (r) { out[r[m.id]] = { c: r[m.college] || '', w: r[m.wins] || 0, l: r[m.losses] || 0, t: r[m.titles] || 0, s: r[m.sackos] || 0 }; }); return out;
    }).catch(function () { LTP = null; return {}; });
    return LTP.then(function (o) { return o[id] || null; });
  }
  function open(p) {
    if (!p || !p.id) return; close(); COL = '';
    if (!document.getElementById('dtf-sk')) { var sl = document.createElement('link'); sl.id = 'dtf-sk'; sl.rel = 'stylesheet'; sl.href = '/shell/skeleton.css'; document.head.appendChild(sl); } if (!document.getElementById('dtfn-css')) { var st = document.createElement('style'); st.id = 'dtfn-css'; st.textContent = CSS; document.head.appendChild(st); }
    prevFocus = document.activeElement;
    el = document.createElement('div'); el.id = 'dtfn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Player');
    var nmParts = String(p.name || 'Player').split(' '), first = nmParts.shift(), last = nmParts.join(' ');
    if (p.pos === 'DEF') { first = ''; last = p.name || 'Defense'; }
    el.innerHTML = '<div class="sh"><div class="bn" style="--tc:' + (TC[p.team] || '#3a4160') + '"><i class="hd"></i>' + (p.team ? '<img class="lg nf" alt="" src="https://sleepercdn.com/images/team_logos/nfl/' + esc(String(p.team).toLowerCase()) + '.png" onerror="this.remove()">' : '') + '<span class="lgw"></span>' +
      (p.pos === 'DEF' ? (p.team ? '<img class="ph df" alt="" src="https://sleepercdn.com/images/team_logos/nfl/' + esc(String(p.team).toLowerCase()) + '.png" onerror="this.remove()">' : '') : '<img class="ph" alt="" src="https://sleepercdn.com/content/nfl/players/thumb/' + esc(p.id) + '.jpg" onerror="this.remove()">') +
      '<div class="nm"><i>' + esc((window.DTFRip && p.pos !== 'DEF' ? window.DTFRip.pre(p.id) : '') + first) + '</i><b><span id="dtfn-ln">' + esc(last) + '</span></b><div class="ab" id="dtfn-ab"></div></div><button class="x" type="button" aria-label="Close">&#10005;</button></div>' +
      '<div class="bd"><div class="rkr"><div id="dtfn-rk" class="rkw"></div></div><div class="tbs" role="tablist"><button type="button" role="tab" data-t="s" aria-selected="true">Season</button><button type="button" role="tab" data-t="h" aria-selected="false">History</button><button type="button" role="tab" data-t="t" aria-selected="false">Team</button></div><div id="dtfn-tm" hidden></div><div id="dtfn-ss"><div class="nc" id="dtfn-nc"><div class="nb"><div class="nh"><div class="t"><span class="sk t w80" style="margin-bottom:7px"></span><span class="sk t w60"></span></div></div></div></div><div id="dtfn-log"><div class="sk-tbl"><span class="sk h w40"></span><span class="sk t w100"></span><span class="sk t w100"></span><span class="sk t w100"></span><span class="sk t w100"></span><span class="sk t w80"></span></div></div><div class="pv" id="dtfn-pv"></div></div><div id="dtfn-hs" hidden></div></div></div>';
    document.body.appendChild(el);
    if (window.DTF && window.DTF.heal) { window.DTF.heal(); setTimeout(window.DTF.heal, 300); }
    showInjury(p);
    var mine = el, q = function (id) { return mine.querySelector('#' + id); };
    // Season | History: History shows the Players page's history card (ownership, moves, auction, plays, injuries) under the same header
    var tbs = mine.querySelector('.tbs'), hs = q('dtfn-hs'), ss = q('dtfn-ss');
    var tm = q('dtfn-tm');
    tbs.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var t = b.getAttribute('data-t'); var hh = mine.querySelector('.sh').offsetHeight; if (hh > (mine._h || 0)) { mine._h = hh; mine.querySelector('.sh').style.minHeight = hh + 'px'; }
      [].forEach.call(tbs.children, function (x) { x.setAttribute('aria-selected', x === b); });
      ss.hidden = t !== 's'; hs.hidden = t !== 'h'; tm.hidden = t !== 't'; mine.querySelector('.bd').scrollTop = 0;
      if (t === 'h' && !hs.firstChild) { hs.innerHTML = '<div class="hsk"><div class="sk-tbl"><span class="sk h w40"></span><span class="sk t w100"></span><span class="sk t w100"></span><span class="sk t w80"></span></div></div>'; loadLog().then(function () { return window.DTFLog.isDtf(p.lid); }).then(function (dtf) { if (el !== mine) return; if (dtf) { histFrame(); } else { window.DTFLog.leagueHistory(p.lid, p.id).then(function (h) {
          if (el !== mine) return; var cur = 'own', cache = { own: h.own, mov: h.mov }, tabsH = '<div class="lhtabs">' + [['own', 'Management'], ['mov', 'Moves']].map(function (x) { return '<button type="button" data-k="' + x[0] + '" aria-selected="' + (x[0] === cur) + '">' + x[1] + '</button>'; }).join('') + '</div><div class="lhb"></div>';
          hs.innerHTML = tabsH; var bx = hs.querySelector('.lhb'), bar = hs.querySelector('.lhtabs');
          function show(k) { cur = k; [].forEach.call(bar.children, function (x) { x.setAttribute('aria-selected', x.getAttribute('data-k') === k); });
            if (k !== 'own') { bx.innerHTML = cache[k]; return; }
            // Management: week-by-week injury grid above the managers, body-part breakdown below them
            var sk = '<div class="sk-tbl"><span class="sk h w40"></span><span class="sk t w100"></span><span class="sk t w80"></span></div>', mk = '<h3 class="lh3">Manager comparison</h3>', ix = cache.own.indexOf(mk), ig = '<h3 class="lh3">Injuries by week</h3><div class="lhig">' + sk + '</div>', is = '<h3 class="lh3">Injury breakdown</h3><div class="lhis">' + sk + '</div>';
            bx.innerHTML = ix < 0 ? cache.own + ig + is : cache.own.slice(0, ix) + ig + cache.own.slice(ix) + is;
            function fill(x) { if (el !== mine || cur !== 'own') return; var g = bx.querySelector('.lhig'), m = bx.querySelector('.lhis'); if (g) g.innerHTML = x ? x.grid : '<div class="em">Couldn\u2019t load injuries.</div>'; if (m) m.innerHTML = x ? x.sum : ''; }
            if (cache.inj) fill(cache.inj); else window.DTFLog.leagueInjuries(p.lid, p.id, h.M, h.col).then(function (x) { cache.inj = x; fill(x); }, function () { fill(null); }); }
          bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) show(b.getAttribute('data-k')); }); show('own');
        }, function () { if (el === mine) hs.innerHTML = '<div class="em">Couldn\u2019t load this league\u2019s history.</div>'; }); } }); }
      function histFrame() { hs.innerHTML = '<div class="hsk"><div class="sk-tbl"><span class="sk h w40"></span><span class="sk t w100"></span><span class="sk t w100"></span><span class="sk t w80"></span></div></div><iframe title="History" src="/players/?embed=1&p=' + encodeURIComponent(p.id) + '" loading="eager"></iframe>'; var fr = hs.querySelector('iframe'), fin = 0, done = function () { if (fin) return; fin = 1; var k = hs.querySelector('.hsk'); if (k) k.remove(); fr.style.display = 'none'; void fr.offsetHeight; fr.style.display = 'block'; };   // the skeleton stays until the page has drawn; the nudge makes iOS repaint the frame
        var onMsg = function (e) { if (e.source === fr.contentWindow && e.data && e.data.dtfHist) { window.removeEventListener('message', onMsg); done(); } }; window.addEventListener('message', onMsg); fr.onload = function () { setTimeout(function () { window.removeEventListener('message', onMsg); done(); }, 4000); }; }
      if (t === 't' && !tm.firstChild) teamTab(p, tm, mine);
    });
    el.addEventListener('click', function (e) { if (e.target === mine) close(); }); el.querySelector('.x').addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    // pull down to close: works anywhere on the card once its content is scrolled to the top (and on the dimmed area above it)
    var sh = el.querySelector('.sh'), bd = el.querySelector('.bd'), drag = null;
    function atTop(t) { for (var n = t; n && n !== sh; n = n.parentNode) { if (n.scrollTop > 0 && n.scrollHeight > n.clientHeight) return false; } return bd.scrollTop <= 0; }
    function dStart(e) { if (e.touches.length !== 1) { drag = null; return; } drag = { y: e.touches[0].clientY, x: e.touches[0].clientX, py: e.touches[0].clientY, on: false, t: e.target, dy: 0 }; }
    function dMove(e) {
      if (!drag) return; var y = e.touches[0].clientY, x = e.touches[0].clientX;
      if (!drag.on) {
        if (y > drag.py && Math.abs(y - drag.y) > 6 && Math.abs(y - drag.y) > Math.abs(x - drag.x) && atTop(drag.t)) { drag.on = true; drag.y = y; } else { drag.py = y; return; }
      }
      drag.dy = Math.max(0, y - drag.y); drag.py = y; sh.style.transition = 'none'; sh.style.transform = 'translateY(' + drag.dy + 'px)'; if (e.cancelable) e.preventDefault();
    }
    function dEnd() { if (!drag) return; var d = drag; drag = null; if (!d.on) return; sh.style.transition = 'transform .2s'; if (d.dy > 90) { sh.style.transform = 'translateY(100%)'; close(); } else sh.style.transform = ''; }
    [sh, el].forEach(function (t) { t.addEventListener('touchstart', function (e) { if (t === el && e.target !== el) return; dStart(e); }, { passive: true }); t.addEventListener('touchmove', function (e) { if (t === el && e.target !== el) return; dMove(e); }, { passive: false }); t.addEventListener('touchend', dEnd); t.addEventListener('touchcancel', dEnd); });
    requestAnimationFrame(function () { mine.classList.add('on'); });
    // keep the stat line clear of the close button
    function tidy() { var d = mine.querySelector('.lt'), x = mine.querySelector('.x'); if (!d || !x) return; d.style.right = '8px'; var a = d.getBoundingClientRect(), b = x.getBoundingClientRect(); if (a.right > b.left - 6 && a.top < b.bottom) d.style.right = (8 + a.right - (b.left - 6)) + 'px'; }
    lifetime(p.id).then(function (v) {
      if (v && v.c) { COL = v.c; var ab = mine.querySelector('#dtfn-ab'); if (ab && ab.getAttribute('data-c') !== '1' && ab.getAttribute('data-f') === '1') { ab.setAttribute('data-c', '1'); (ab.querySelector('.l1') || ab).insertAdjacentHTML('beforeend', ' \u00B7 ' + esc(v.c)); } }
      if (el !== mine || !v || !(v.w + v.l + v.t + v.s)) return;
      // lifetime record is DTF Club history only: skip it when the card was opened from another league
      loadLog().then(function () { return window.DTFLog.isDtf(p.lid); }).then(function (dtf) {
        if (!dtf || el !== mine) return; var bn = mine.querySelector('.bn'), d = document.createElement('div'); d.className = 'lt';
        d.setAttribute('title', 'Lifetime in this league: record of his managers\u2019 teams in weeks he started, championship rosters, sacko rosters');
        honors(p.id).then(function (h) { if (!h || el !== mine) return; var rr = mine.querySelector('.rkr'); if (rr && !mine.querySelector('.hon')) rr.insertAdjacentHTML('afterend', '<div class="hon">' + h + '</div>'); });
        d.innerHTML = 'W-L <b>' + v.w + '-' + v.l + '</b> &nbsp;\uD83C\uDFC6 <b>' + v.t + '</b> &nbsp;\uD83D\uDCA9 <b>' + v.s + '</b>'; bn.appendChild(d);
      });
    });
    // news
    var nst = { i: 0, list: [] }, nc = q('dtfn-nc');
    nc.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.ar'); if (!b || b.disabled) return; nst.i = Math.max(0, Math.min(nst.list.length - 1, nst.i + Number(b.getAttribute('data-d')))); newsCard(nc, nst.list, nst); });
    load(p.id).then(function (list) { if (el !== mine) return; nst.list = list; newsCard(nc, list, nst); }, function () { if (el === mine) nc.innerHTML = '<div class="nb"><div class="nh"><div class="t">Couldn’t load news right now.</div></div></div>'; });
    // ranks, game log, header details, earlier seasons
    loadLog().then(function () {
      if (el !== mine) return;
      if (!document.getElementById('dtfl-css')) { var s2 = document.createElement('style'); s2.id = 'dtfl-css'; s2.textContent = window.DTFLog.css; document.head.appendChild(s2); }
      fillAbout(p);
      var nfl = p.team && p.pos !== 'DEF' ? 'https://sleepercdn.com/images/team_logos/nfl/' + String(p.team).toLowerCase() + '.png' : '';
      function logo(src, cls) { var w = mine.querySelector('.lgw'); if (!w || !src) return; var im = new Image(); im.className = 'lg' + (cls ? ' ' + cls : ''); im.alt = ''; im.onload = function () { if (el === mine) w.appendChild(im); };  im.src = src; }
      window.DTFLog.teamOf(p.lid, p.id).then(function (t) {
        if (el !== mine) return;
        if (t && t.av) logo(t.av, 'mg');
        if (t && t.nick) { var nmEl = mine.querySelector('.nm'); if (nmEl) { nmEl.insertAdjacentHTML('beforeend', '<div class="nk2">(' + esc(t.nick) + ')</div>'); var nk = nmEl.querySelector('.nk2'), fs = 0.74; while (nk.scrollWidth > nk.clientWidth + 1 && fs > 0.42) { fs -= 0.02; nk.style.fontSize = fs.toFixed(2) + 'rem'; } } }
      }, function () {});
      return window.DTFLog.render(p).then(function (r) {
        if (el !== mine) return;
        q('dtfn-rk').innerHTML = r.ranks; q('dtfn-log').innerHTML = r.log;
        var rkEl = q('dtfn-rk'), goLb = function (e) {
          var t = e.target.closest && e.target.closest('.lk'); if (!t || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault();
          var pos = t.getAttribute('data-lb') || '', s = t.getAttribute('data-s') || '';
          if (window.DTFPlayersGo) { close(); window.DTFPlayersGo(pos, s); } else location.href = '/players/?lb=' + encodeURIComponent(pos || 'ALL') + (s ? '&s=' + encodeURIComponent(s) : '');
        };
        rkEl.addEventListener('click', goLb); rkEl.addEventListener('keydown', goLb);
        // earlier seasons: one stacked table. Each year is a row (year, position finish, season totals) under one shared set of column labels; tap the year to open its weeks
        var pv = q('dtfn-pv'), yrs = window.DTFLog.seasons(r.ctx), shared = null, ncol = 0;
        var gn = q('dtfn-log').querySelector('.gnote'); if (gn && pv.parentNode) pv.parentNode.insertBefore(gn, pv.nextSibling);
        pv.innerHTML = '<div class="pvs">' + yrs.map(function (y) { return '<div class="pvr" data-y="' + y + '"><b>' + y + '</b><span class="sk t w60"></span></div>'; }).join('') + '</div>';
        function cellsOf(tr) { return [].slice.call(tr.children); }
        function build(first) {   // the shared header (from the first season to load) and an empty row per year
          var thead = first.querySelector('thead').cloneNode(true), hr = thead.querySelectorAll('tr'), k = hr[hr.length - 1].children.length;
          ncol = k; [].forEach.call(hr[0].querySelectorAll('th'), function (th, n) { if (n === 0) { th.removeAttribute('colspan'); th.classList.remove('yr'); th.textContent = ''; } });
          var top = hr[0].children; if (top.length > 1 && top[1].classList.contains('s2')) { /* keep the two blank sticky cells */ } else { hr[0].insertBefore(Object.assign(document.createElement('th'), { className: 's2' }), top[1] || null); }
          pv.innerHTML = '<div class="gl"><table></table></div>'; var t = pv.querySelector('table'); t.appendChild(thead);
          var tb = document.createElement('tbody'); t.appendChild(tb);
          yrs.forEach(function (y) { var tr = document.createElement('tr'); tr.className = 'tot yrw'; tr.setAttribute('data-y', y); tr.innerHTML = '<td class="s1 yrb">' + y + '</td><td class="s2"></td><td class="n d" colspan="' + (ncol - 2) + '"><span class="sk t w60"></span></td>'; tb.appendChild(tr); });
          shared = tb;
          tb.addEventListener('click', function (ev) {
            var c = ev.target.closest && ev.target.closest('td.yrb'); if (!c) return; var row = c.parentNode, open = !row.classList.contains('xo'); row.classList.toggle('xo', open);
            [].forEach.call(tb.querySelectorAll('tr.dwk[data-y="' + row.getAttribute('data-y') + '"]'), function (w) { w.hidden = !open; });
          });
        }
        function fit(cells) {   // a season without the snap-share column lines up with one that has it
          while (cells.length < ncol) { var d = document.createElement('td'); d.className = 'n d'; d.textContent = '-'; cells.splice(3, 0, d); }
          while (cells.length > ncol) cells.splice(3, 1);
          return cells;
        }
        function fill(y, html) {
          var box = document.createElement('div'); box.innerHTML = html; var tb = box.querySelector('tbody'), row = shared.querySelector('tr.yrw[data-y="' + y + '"]');
          if (!tb || !row) { if (row) row.innerHTML = '<td class="s1 yrb">' + y + '</td><td class="s2"></td><td class="n d" colspan="' + (ncol - 2) + '" style="text-align:left;padding-left:8px">No games this season</td>'; return; }
          var trs = [].slice.call(tb.children), tot = trs.filter(function (x) { return x.classList.contains('tot'); })[0], weeks = trs.filter(function (x) { return x !== tot; });
          var nr = document.createElement('tr'); nr.className = 'tot yrw'; nr.setAttribute('data-y', y); fit(cellsOf(tot)).forEach(function (c) { nr.appendChild(c); });
          nr.firstChild.textContent = y; nr.firstChild.className += ' yrb';
          row.parentNode.replaceChild(nr, row); var after = nr;
          weeks.forEach(function (w) { var wr = document.createElement('tr'); wr.className = 'dwk'; wr.hidden = true; wr.setAttribute('data-y', y); fit(cellsOf(w)).forEach(function (c) { wr.appendChild(c); }); after.parentNode.insertBefore(wr, after.nextSibling); after = wr; });
        }
        var queue = Promise.resolve(), started = false;
        function loadAll() {
          if (started) return; started = true;
          yrs.forEach(function (y) {
            queue = queue.then(function () {
              if (el !== mine) return;
              return window.DTFLog.prior(r.ctx, y).then(function (h) {
                if (el !== mine) return;
                if (!shared) { var b = document.createElement('div'); b.innerHTML = h; if (!b.querySelector('thead')) { return; } build(b); }
                fill(y, h);
              }, function () {});
            });
          });
          queue = queue.then(function () { if (el === mine && !shared) pv.innerHTML = '<div class="em">No earlier seasons.</div>'; });
        }
        if (window.IntersectionObserver) { var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); loadAll(); } }, { rootMargin: '400px 0px' }); io.observe(pv); } else loadAll();
      });
    }).catch(function () { if (el === mine) { var l = q('dtfn-log'); if (l) l.innerHTML = '<div class="em">Couldn’t load the game log right now. Try again in a moment.</div>'; } });
  }
  window.DTFNews = { open: open, close: close };
})();
