/* Player news, straight from Sleeper's own feed (the same blurbs and sources as the Sleeper app).
 * DTFNews.open({ id: sleeperPlayerId, name, pos, team }) -> a bottom sheet: the newest blurb open, older ones collapsed until tapped.
 * Used by Rumble Central and My Matchups (tap a player's name). The sheet has two tabs: Game log (shell/player-log.js: Sleeper-style
 * weekly log + season ranks in the league's own scoring) and News. Pass lid (league id) so the log is scored with that league. */
(function () {
  if (window.DTFNews) return;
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
  var CSS = '#dtfn{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);opacity:0;transition:opacity .2s}#dtfn.on{opacity:1}' +
    '#dtfn .sh{width:min(560px,100%);max-height:92vh;display:flex;flex-direction:column;background:#11152b;color:var(--text,var(--dtf-text,#e8eaf0));border:1px solid var(--panel-border,var(--dtf-border,#262b36));border-bottom:0;border-radius:18px 18px 0 0;transform:translateY(24px);transition:transform .22s;font:400 15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}#dtfn.on .sh{transform:none}' +
    '#dtfn .hd{display:flex;align-items:center;gap:10px;padding:14px 16px 10px;border-bottom:1px solid var(--panel-border,var(--dtf-border,#262b36))}#dtfn .hd b{font-size:1.05rem;font-weight:800;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dtfn .hd small{display:block;font-size:.72rem;font-weight:600;color:var(--text-dim,var(--dtf-dim,#9aa1b0))}' +
    '#dtfn .x{flex:none;width:32px;height:32px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:inherit;font-size:1.1rem;cursor:pointer}' +
    '#dtfn .bd{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 14px calc(18px + env(safe-area-inset-bottom));overscroll-behavior:contain}' +
    '#dtfn .em{padding:26px 6px;text-align:center;color:var(--text-dim,var(--dtf-dim,#9aa1b0))}' +
    '#dtfn .it{border-bottom:1px solid var(--panel-border,var(--dtf-border,#262b36));padding:11px 2px}#dtfn .it:last-child{border-bottom:0}' +
    '#dtfn .tp{display:flex;align-items:center;gap:8px;width:100%;background:none;border:0;color:inherit;text-align:left;padding:0;font:inherit;cursor:pointer}#dtfn .it.o .tp{cursor:default}' +
    '#dtfn .ti{flex:1;min-width:0;font-weight:700;font-size:.98rem}#dtfn .it:not(.o) .ti{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#dtfn .ch{flex:none;color:var(--text-dim,var(--dtf-dim,#9aa1b0));transition:transform .15s}#dtfn .it.o .ch{transform:rotate(90deg);opacity:0}' +
    '#dtfn .mt{margin-top:3px;font-size:.72rem;font-weight:700;letter-spacing:.03em;color:var(--text-dim,var(--dtf-dim,#9aa1b0))}#dtfn .mt i{font-style:normal;color:var(--accent,var(--dtf-accent,#ff8a3d));text-transform:uppercase;margin-right:6px}' +
    '#dtfn .tx{display:none;margin-top:8px;font-size:.9rem}#dtfn .it.o .tx{display:block}#dtfn .tx p{margin:0 0 8px}#dtfn .tx .an{padding:8px 10px;border-left:3px solid var(--accent,var(--dtf-accent,#ff8a3d));background:rgba(255,255,255,.05);border-radius:0 8px 8px 0}#dtfn .tx a{color:var(--accent-2,#4d9fff);font-weight:700;text-decoration:none;font-size:.82rem}' +
    '#dtfn .bn{position:relative;flex:none;min-height:150px;display:flex;align-items:flex-end;overflow:hidden;background:linear-gradient(135deg,var(--tc,#3a4160),#11152b 92%)}#dtfn .bn .lg{position:absolute;left:-18px;top:6px;width:170px;height:170px;object-fit:contain;opacity:.22}#dtfn .bn .ph{position:relative;flex:none;width:132px;height:136px;object-fit:cover;object-position:top;align-self:flex-end;-webkit-mask-image:linear-gradient(#000 80%,transparent);mask-image:linear-gradient(#000 80%,transparent)}' +
    '#dtfn .bn .ph.df{object-fit:contain;width:104px;height:104px;margin:0 6px 20px 14px;-webkit-mask-image:none;mask-image:none}#dtfn .bn .nm{position:relative;flex:1;min-width:0;padding:34px 14px 12px 4px}#dtfn .bn .nm i{display:block;font-style:normal;font-weight:800;font-size:1.05rem;letter-spacing:.02em;text-transform:uppercase;color:#fff;line-height:1.1}#dtfn .bn .nm b{display:block;font-weight:900;font-size:1.65rem;letter-spacing:.01em;text-transform:uppercase;color:#fff;line-height:1.05;overflow-wrap:anywhere}' +
    '#dtfn .bn .ab{display:flex;gap:16px;margin-top:8px}#dtfn .bn .ab div{font-size:.66rem;font-weight:800;letter-spacing:.05em;color:rgba(255,255,255,.7)}#dtfn .bn .ab div strong{display:block;font-size:1.05rem;color:#fff;letter-spacing:0}' +
    '#dtfn .bn .x{position:absolute;right:10px;top:10px;z-index:3;background:rgba(0,0,0,.35)}#dtfn .tm{flex:none;padding:6px 14px 6px;font-size:.78rem;font-weight:800;letter-spacing:.04em;color:#9aa1bd;background:#11152b}#dtfn .tm em{font-style:normal;color:#5f9bff}' +
    '#dtfn .tb{display:flex;padding:6px 8px 0;background:#11152b;position:relative}#dtfn .tb button{flex:1;border:0;background:none;color:#8d94b3;font:inherit;font-weight:800;font-size:.9rem;padding:10px 4px 12px;cursor:pointer;letter-spacing:.07em;text-transform:uppercase;border-bottom:4px solid #262b46}#dtfn .tb button[aria-selected=true]{color:#fff;border-bottom-color:#f0f2ff}' +
    '@media(prefers-reduced-motion:reduce){#dtfn,#dtfn .sh{transition:none}}';
  var TC = { ARI: '#97233F', ATL: '#A71930', BAL: '#4b2fa8', BUF: '#00338D', CAR: '#0085CA', CHI: '#1c3d73', CIN: '#FB4F14', CLE: '#d9531e', DAL: '#1f4fb4', DEN: '#FB4F14', DET: '#0076B6', GB: '#2e5a4b', HOU: '#1b4a66', IND: '#1a4f9c', JAX: '#006778', KC: '#E31837', LV: '#4a4f57', LAC: '#0080C6', LA: '#1f4fb4', MIA: '#008E97', MIN: '#4F2683', NE: '#1b3d73', NO: '#9a8452', NYG: '#2447b5', NYJ: '#125740', PHI: '#004C54', PIT: '#b8860b', SF: '#AA0000', SEA: '#1e5aa8', TB: '#D50A0A', TEN: '#4B92DB', WAS: '#7a1f1f' };
  function fillAbout(p) {
    if (!window.DTFLog || !window.DTFLog.info || p.pos === 'DEF') return;
    window.DTFLog.info(p.id).then(function (i) {
      var ab = document.getElementById('dtfn-ab'); if (!ab || !i || !i.first_name) return;
      var age = i.birth_date ? ((Date.now() - new Date(i.birth_date).getTime()) / 31557600000).toFixed(1) : (i.age != null ? String(i.age) : ''), h = Number(i.height), ht = h ? Math.floor(h / 12) + "'" + (h % 12) + '"' : '', parts = [['AGE', age], ['HEIGHT', ht], ['WEIGHT', i.weight ? i.weight + ' lbs' : ''], ['EXP', i.years_exp != null ? i.years_exp : '']].filter(function (x) { return x[1] !== ''; });
      ab.innerHTML = parts.map(function (x) { return '<div><strong>' + esc(x[1]) + '</strong>' + x[0] + '</div>'; }).join('');
      var no = document.getElementById('dtfn-no'); if (no && i.number != null) no.innerHTML = ' &bull; #' + esc(i.number);
    }).catch(function () {});
  }
  var el = null, prevFocus = null;
  function close() { if (!el) return; var e = el; el = null; e.classList.remove('on'); setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 220); document.removeEventListener('keydown', onKey, true); try { prevFocus && prevFocus.focus(); } catch (x) {} }
  function onKey(ev) { if (ev.key === 'Escape') close(); }
  function render(body, list) {
    if (!list.length) { body.innerHTML = '<div class="em">No recent news for this player.</div>'; return; }
    body.innerHTML = list.map(function (n, i) {
      var m = n.metadata || {}, title = m.title || 'Update', txt = m.description || '', an = m.analysis || '';
      return '<div class="it' + (i === 0 ? ' o' : '') + '"><button class="tp" type="button" aria-expanded="' + (i === 0) + '"><span class="ti">' + esc(title) + '</span><span class="ch" aria-hidden="true">&#9656;</span></button>' +
        '<div class="mt"><i>' + esc(srcName(n.source)) + '</i>' + esc(n.published ? ago(n.published) : '') + '</div>' +
        '<div class="tx">' + (txt ? '<p>' + esc(txt) + '</p>' : '') + (an ? '<p class="an">' + esc(an) + '</p>' : '') + (m.url ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener">Read on ' + esc(srcName(n.source)) + ' &#8599;</a>' : '') + '</div></div>';
    }).join('');
    [].forEach.call(body.querySelectorAll('.it:not(.o) .tp'), function (b) { b.addEventListener('click', function () { var it = b.parentNode, on = it.classList.toggle('o'); b.setAttribute('aria-expanded', on); }); });
  }
  function loadLog() {
    if (window.DTFLog) return Promise.resolve();
    return new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = '/shell/player-log.js?v=2'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  }
  function open(p) {
    if (!p || !p.id) return; close();
    if (!document.getElementById('dtfn-css')) { var st = document.createElement('style'); st.id = 'dtfn-css'; st.textContent = CSS; document.head.appendChild(st); }
    prevFocus = document.activeElement;
    el = document.createElement('div'); el.id = 'dtfn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Player');
    var nmParts = String(p.name || 'Player').split(' '), first = nmParts.shift(), last = nmParts.join(' ');
    if (p.pos === 'DEF') { first = ''; last = p.name || 'Defense'; }
    el.innerHTML = '<div class="sh"><div class="bn" style="--tc:' + (TC[p.team] || '#3a4160') + '">' + (p.team && p.pos !== 'DEF' ? '<img class="lg" alt="" src="https://sleepercdn.com/images/team_logos/nfl/' + esc(String(p.team).toLowerCase()) + '.png" onerror="this.remove()">' : '') +
      (p.pos === 'DEF' ? (p.team ? '<img class="ph df" alt="" src="https://sleepercdn.com/images/team_logos/nfl/' + esc(String(p.team).toLowerCase()) + '.png" onerror="this.remove()">' : '') : '<img class="ph" alt="" src="https://sleepercdn.com/content/nfl/players/thumb/' + esc(p.id) + '.jpg" onerror="this.remove()">') +
      '<div class="nm"><i>' + esc(first) + '</i><b>' + esc(last) + '</b><div class="ab" id="dtfn-ab"></div></div><button class="x" type="button" aria-label="Close">&#10005;</button></div>' +
      '<div class="tm">' + (p.pos ? '<em>' + esc(p.pos) + '</em> &bull; ' : '') + esc(p.team || '') + '<span id="dtfn-no"></span></div>' +
      '<div class="tb" role="tablist"><button type="button" role="tab" data-t="log" aria-selected="true">Game log</button><button type="button" role="tab" data-t="news" aria-selected="false">News</button></div><div class="bd"><div class="em">Loading&hellip;</div></div></div>';
    document.body.appendChild(el);
    var body = el.querySelector('.bd'), mine = el, tab = 'log', done = {};
    el.addEventListener('click', function (e) { if (e.target === mine) close(); }); el.querySelector('.x').addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(function () { mine.classList.add('on'); });
    function show(t) {
      tab = t; [].forEach.call(mine.querySelectorAll('.tb button'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-t') === t); });
      if (done[t]) { body.innerHTML = ''; body.appendChild(done[t]); body.scrollTop = 0; return; }
      body.innerHTML = '<div class="em">Loading&hellip;</div>';
      var box = document.createElement('div');
      var work = t === 'log'
        ? loadLog().then(function () { fillAbout(p); return window.DTFLog.render(p); }).then(function (h) { if (!document.getElementById('dtfl-css')) { var s2 = document.createElement('style'); s2.id = 'dtfl-css'; s2.textContent = window.DTFLog.css; document.head.appendChild(s2); } box.innerHTML = h; })
        : load(p.id).then(function (list) { render(box, list); });
      work.then(function () { done[t] = box; if (el === mine && tab === t) show(t); }, function () { if (el === mine && tab === t) body.innerHTML = '<div class="em">Couldn’t load this right now. Try again in a moment.</div>'; });
    }
    [].forEach.call(mine.querySelectorAll('.tb button'), function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-t')); }); });
    show(p.tab === 'news' ? 'news' : 'log');
  }
  window.DTFNews = { open: open, close: close };
})();
