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
    '#dtfn .sh{width:min(560px,100%);max-height:86vh;display:flex;flex-direction:column;background:var(--panel,var(--dtf-panel,#171a21));color:var(--text,var(--dtf-text,#e8eaf0));border:1px solid var(--panel-border,var(--dtf-border,#262b36));border-bottom:0;border-radius:18px 18px 0 0;transform:translateY(24px);transition:transform .22s;font:400 15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}#dtfn.on .sh{transform:none}' +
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
    '#dtfn .tb{display:flex;gap:6px;padding:8px 14px 0}#dtfn .tb button{flex:1;border:0;border-bottom:2px solid transparent;background:none;color:var(--text-dim,var(--dtf-dim,#9aa1b0));font:inherit;font-weight:800;font-size:.85rem;padding:8px 4px;cursor:pointer;letter-spacing:.03em}#dtfn .tb button[aria-selected=true]{color:var(--text,var(--dtf-text,#e8eaf0));border-bottom-color:var(--accent,var(--dtf-accent,#ff8a3d))}' +
    '@media(prefers-reduced-motion:reduce){#dtfn,#dtfn .sh{transition:none}}';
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
    return new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = '/shell/player-log.js?v=1'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  }
  function open(p) {
    if (!p || !p.id) return; close();
    if (!document.getElementById('dtfn-css')) { var st = document.createElement('style'); st.id = 'dtfn-css'; st.textContent = CSS; document.head.appendChild(st); }
    prevFocus = document.activeElement;
    el = document.createElement('div'); el.id = 'dtfn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Player');
    el.innerHTML = '<div class="sh"><div class="hd"><b>' + esc(p.name || 'Player') + '<small>' + esc([p.pos, p.team].filter(Boolean).join(' · ')) + '</small></b><button class="x" type="button" aria-label="Close">&#10005;</button></div>' +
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
        ? loadLog().then(function () { return window.DTFLog.render(p); }).then(function (h) { if (!document.getElementById('dtfl-css')) { var s2 = document.createElement('style'); s2.id = 'dtfl-css'; s2.textContent = window.DTFLog.css; document.head.appendChild(s2); } box.innerHTML = h; })
        : load(p.id).then(function (list) { render(box, list); });
      work.then(function () { done[t] = box; if (el === mine && tab === t) show(t); }, function () { if (el === mine && tab === t) body.innerHTML = '<div class="em">Couldn’t load this right now. Try again in a moment.</div>'; });
    }
    [].forEach.call(mine.querySelectorAll('.tb button'), function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-t')); }); });
    show(p.tab === 'news' ? 'news' : 'log');
  }
  window.DTFNews = { open: open, close: close };
})();
