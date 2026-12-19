/* Home: "League Moves" - every roster transaction in the selected league, newest first: free-agent adds and drops, waiver / FAAB claims (with the price and,
 * on tap, every bid on that player), and trades. Tabs for the kinds of move, a manager picker (default: the whole league). Sleeper's own transactions feed. */
(function () {
  var G = 'https://api.sleeper.app/v1', btn = document.getElementById('newsb'), ov = null, D = null, loading = null, ST = { tab: 'all', mgr: '', shown: 40, open: {} };
  if (!btn) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function get(u) { return fetch(G + u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function league() { try { var id = localStorage.getItem('dtf.league'); if (!id) return null; return JSON.parse(localStorage.getItem('dtf.leagues') || '[]').filter(function (x) { return String(x.id) === String(id); })[0] || null; } catch (e) { return null; } }
  function pool(items, fn, k) { var out = new Array(items.length), i = 0; function next() { if (i >= items.length) return Promise.resolve(); var j = i++; return fn(items[j]).then(function (v) { out[j] = v; return next(); }); } var ws = []; for (var t = 0; t < Math.min(k, items.length); t++) ws.push(next()); return Promise.all(ws).then(function () { return out; }); }
  function lid() { var H = window.DTFHomeMatchup; if (H && H.me) return H.me(league()).then(function (w) { return w ? { id: w.lid, uid: w.uid, rid: w.rid } : null; }); return Promise.resolve(null); }
  function load() {
    var old = D; if (D && Date.now() - D.t < 90000) return Promise.resolve(D); if (loading) return loading;   // the page can stay open for days (installed app): re-fetch when the data is over 90 s old
    loading = lid().then(function (w) {
      if (!w) throw new Error('no league');
      var wk = []; for (var i = 1; i <= 18; i++) wk.push(i);
      return Promise.all([get('/league/' + w.id), get('/league/' + w.id + '/users'), get('/league/' + w.id + '/rosters'),
        pool(wk, function (r) { var u = '/league/' + w.id + '/transactions/' + r; return get(u).catch(function () { return new Promise(function (z) { setTimeout(z, 600); }).then(function () { return get(u); }).catch(function () { return []; }); }); }, 6),
        fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }),
        fetch('/managers.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })]).then(function (a) {
        var dn = {}; ((a[5] && a[5].managers) || []).forEach(function (m) { dn[m.sleeper_user_id] = m.name; });
        var lg = a[0], users = {}, mg = {}, pl = a[4];
        a[1].forEach(function (u) { users[u.user_id] = u; });
        a[2].forEach(function (r) { var u = users[r.owner_id] || {}; mg[r.roster_id] = { rid: r.roster_id, uid: r.owner_id, name: (u.metadata && u.metadata.team_name) || u.display_name || ('Team ' + r.roster_id), user: u.display_name || '', dm: dn[r.owner_id] || u.display_name || '', av: (u.metadata && u.metadata.avatar) || (u.avatar ? 'https://sleepercdn.com/avatars/thumbs/' + u.avatar : '') }; });
        var all = [].concat.apply([], a[3]), bids = {}, list = [];
        all.forEach(function (t) {   // every claim on a player in a processing run, won or lost
          if (t.type !== 'waiver') return;
          Object.keys(t.adds || {}).forEach(function (p) { var k = t.leg + '|' + p; (bids[k] = bids[k] || []).push({ rid: t.adds[p], bid: (t.settings && t.settings.waiver_bid) || 0, seq: (t.settings && t.settings.seq) || 0, ok: t.status === 'complete', note: (t.metadata && t.metadata.notes) || '' }); });
        });
        all.forEach(function (t) { if (t.status === 'complete') list.push(t); });
        list.sort(function (x, y) { return (y.status_updated || y.created || 0) - (x.status_updated || x.created || 0); });
        D = { t: Date.now(), lid: w.id, me: w, lg: lg, mg: mg, pl: pl, bids: bids, list: list };
        return D;
      });
    }); loading = loading.catch(function (e) { if (old) { D = old; return old; } throw e; }); loading.then(function () { loading = null; }, function () { loading = null; }); return loading;
  }
  var PC = { QB: '#dc2626', RB: '#16a34a', WR: '#2563eb', TE: '#eab308', K: '#9333ea', DEF: '#8b4513' };
  function pinfo(id) { var p = D.pl[id]; if (p) return { id: id, name: p.position === 'DEF' ? (p.full_name || p.last_name || id) : p.first_name ? p.first_name.charAt(0) + '. ' + p.last_name : (p.full_name || id), full: p.full_name || id, pos: p.position || '', team: p.team || '' }; return { id: id, name: /^[A-Z]{2,3}$/.test(id) ? id + ' D/ST' : String(id), full: String(id), pos: /^[A-Z]{2,3}$/.test(id) ? 'DEF' : '', team: /^[A-Z]{2,3}$/.test(id) ? id : '' }; }
  var PN = { QB: '#f87171', RB: '#34d399', WR: '#60a5fa', TE: '#fbbf24', K: '#c084fc', DEF: '#d6a06b' };
  function ply(id, sign) {
    var p = pinfo(id);
    return '<span class="pr ' + (sign === '+' ? 'pa' : 'pd') + '" data-p="' + esc(id) + '"><i class="sg">' + (sign === '+' ? '+' : '&minus;') + '</i><b style="color:' + (PN[p.pos] || 'inherit') + '">' + esc(p.name) + '</b><small>' + esc(p.team || 'FA') + '</small></span>';
  }
  function mgr(rid) { return D.mg[rid] || { name: 'Team ' + rid, user: '', av: '' }; }
  function who(rid) { var m = mgr(rid); return (m.av ? '<img class="av" src="' + esc(m.av) + '" alt="" loading="lazy">' : '<span class="av"></span>') + '<span class="mn">' + esc(m.name) + '</span>'; }
  function when(ms) { var d = new Date(ms), o = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; return d.toLocaleString(undefined, o).replace(' at ', ', '); }
  function money(n) { return '$' + (n || 0); }
  function kind(t) { return t.type === 'trade' ? 'trade' : t.type === 'waiver' ? 'waiver' : 'add'; }
  function pickTxt(k) { return k.season + ' rd ' + k.round + (k.roster_id !== k.owner_id ? ' (' + esc(mgr(k.roster_id).name) + ')' : ''); }
  // a card opens the tool that knows more: a trade -> Trade Network on that trade, a claim or add -> FAB & Sit/Start on that pickup
  function link(t, k) {
    var y = D.lg.season || new Date().getFullYear();
    if (k === 'trade') return '/SleeperTradeNodes/?season=' + y + '&trade=' + encodeURIComponent(t.transaction_id);
    var m = mgr((t.roster_ids || [])[0]).dm || '', add = Object.keys(t.adds || {})[0];
    return '/FAB-Management/?season=' + y + (add ? '&pickup=' + [y, t.leg, add, m].join('.') : '') + (m ? '&manager=' + encodeURIComponent(m) : '');
  }
  function card(t, i) {
    var k = kind(t), ts = t.status_updated || t.created, h = '<div class="lc ' + k + '" data-i="' + i + '" data-go="' + esc(link(t, k)) + '">';
    if (k === 'trade') {
      var rs = t.roster_ids || [];
      h += '<div class="ch"><span class="who"><b class="tl">Trade</b></span><span class="dt">' + esc(when(ts)) + '</span></div><div class="trd">' + rs.map(function (rid) {
        var got = Object.keys(t.adds || {}).filter(function (p) { return t.adds[p] === rid; }), pk = (t.draft_picks || []).filter(function (x) { return x.owner_id === rid; }), fb = (t.waiver_budget || []).filter(function (x) { return x.receiver === rid; });
        return '<div class="sd"><div class="who">' + who(rid) + '</div>' + got.map(function (p) { return '<div>' + ply(p, '+') + '</div>'; }).join('') + pk.map(function (x) { return '<div class="pr pk"><i class="sg">+</i><b>' + pickTxt(x) + '</b></div>'; }).join('') + fb.map(function (x) { return '<div class="pr pk"><i class="sg">+</i><b>' + money(x.amount) + ' FAAB</b></div>'; }).join('') + '</div>';
      }).join('') + '</div></div>';
      return h;
    }
    var rid = (t.roster_ids || [])[0], adds = Object.keys(t.adds || {}), drops = Object.keys(t.drops || {});
    h += '<div class="ch"><span class="who">' + who(rid) + '</span><span class="dt">' + esc(when(ts)) + '</span></div><div class="mv">' + adds.map(function (p) { return ply(p, '+'); }).join('') + drops.map(function (p) { return ply(p, '-'); }).join('');
    var key = t.transaction_id, bl = [];
    if (k === 'waiver') {
      var bid = (t.settings && t.settings.waiver_bid) || 0; bl = adds.length ? (D.bids[t.leg + '|' + adds[0]] || []) : [];
      h += '<span class="pc"><b class="bd">' + money(bid) + '</b>' + (bl.length > 1 ? '<button type="button" class="bb" data-t="' + esc(key) + '" aria-expanded="' + (ST.open[key] ? 'true' : 'false') + '">' + bl.length + ' bids <i>' + (ST.open[key] ? '&#9650;' : '&#9660;') + '</i></button>' : '') + '</span>';
    }
    h += '</div>';
    if (ST.open[key] && bl.length > 1) {
      h += '<div class="bl">' + bl.slice().sort(function (a, b) { return b.bid - a.bid || a.seq - b.seq; }).map(function (b) { return '<div class="bi' + (b.ok ? ' w' : '') + '"><span class="bw">' + who(b.rid) + '</span><span class="bn">' + (b.ok ? 'won' : 'lost') + '</span><b>' + money(b.bid) + '</b></div>'; }).join('') + '</div>';
    }
    return h + '</div>';
  }
  var CSS = '#lmv{position:fixed;inset:0;z-index:2147483100;display:flex;flex-direction:column;background:var(--dtf-bg,#0f1115);color:var(--dtf-text,#e8eaf0);opacity:0;transition:opacity .2s;font-family:inherit}#lmv.on{opacity:1}' +
    '#lmv .hd{flex:none;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 14px 6px}#lmv .hd b{flex:1;font-size:1.1rem;font-weight:800}' +
    '#lmv .x{flex:none;width:32px;height:32px;border-radius:50%;border:0;background:var(--dtf-panel,#171a21);color:inherit;font-size:1rem;cursor:pointer}' +
    '#lmv .tb{flex:none;display:flex;gap:8px;align-items:center;padding:0 12px 8px;border-bottom:1px solid var(--dtf-border,#262b36)}' +
    '#lmv .sg2{flex:1;display:flex;border:1px solid var(--dtf-border,#262b36);border-radius:10px;overflow:hidden;background:var(--dtf-panel,#171a21)}#lmv .sg2 button{flex:1;font:inherit;font-size:.74rem;font-weight:700;color:var(--dtf-dim,#9aa1b0);background:none;border:0;padding:7px 4px;cursor:pointer;white-space:nowrap}#lmv .sg2 button[aria-pressed=true]{background:var(--dtf-accent,#ea8a3b);color:#0f1115}' +
    '#lmv select{flex:none;max-width:42%;font:inherit;font-size:.76rem;font-weight:700;color:var(--dtf-text,#e8eaf0);background:var(--dtf-panel,#171a21);border:1px solid var(--dtf-border,#262b36);border-radius:10px;padding:6px 8px}' +
    '#lmv .ls{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px 10px calc(16px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:5px}#lmv .em{padding:40px 10px;text-align:center;color:var(--dtf-dim,#9aa1b0)}' +
    '#lmv .lc{--c:#9aa1b0;flex:none;cursor:pointer;border:1px solid color-mix(in srgb,var(--c) 45%,var(--dtf-border,#262b36));border-radius:10px;background:color-mix(in srgb,var(--c) 13%,var(--dtf-panel,#171a21));padding:5px 9px}#lmv .lc.waiver{--c:#4ade80}#lmv .lc.trade{--c:#a78bfa}#lmv .lc.add{--c:#60a5fa}' +
    '#lmv .ch{display:flex;justify-content:space-between;align-items:center;gap:8px}#lmv .dt{flex:none;font-size:.64rem;font-weight:600;color:var(--dtf-dim,#9aa1b0);white-space:nowrap}' +
    '#lmv .who{display:flex;align-items:center;gap:6px;font-weight:800;font-size:.8rem;min-width:0}#lmv .tl{font-size:.8rem;color:var(--c)}#lmv .av{flex:none;width:18px;height:18px;border-radius:50%;background:var(--dtf-border,#262b36);object-fit:cover}#lmv .mn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#lmv .mv{display:flex;flex-wrap:wrap;align-items:baseline;gap:1px 12px;margin-top:2px}' +
    '#lmv .pr{display:inline-flex;align-items:baseline;gap:4px;cursor:pointer;min-width:0}#lmv .pr.pk{cursor:default}#lmv .pr b{font-size:.84rem;font-weight:700;white-space:nowrap}#lmv .pr small{font-size:.6rem;color:var(--dtf-dim,#9aa1b0);font-weight:600}#lmv .sg{font-style:normal;font-weight:900;font-size:.8rem}#lmv .pa .sg{color:#4ade80}#lmv .pd .sg{color:#f87171}#lmv .pd b{opacity:.8}' +
    '#lmv .trd{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:3px}#lmv .sd{min-width:0}#lmv .sd .who{font-size:.74rem;margin-bottom:1px}' +
    '#lmv .pc{margin-left:auto;display:inline-flex;align-items:center;gap:6px}#lmv .bd{font-size:.9rem;font-weight:800;color:#4ade80}#lmv .bb{font:inherit;font-size:.64rem;font-weight:700;color:var(--dtf-text,#e8eaf0);background:rgba(255,255,255,.06);border:1px solid color-mix(in srgb,var(--c) 50%,transparent);border-radius:8px;padding:2px 7px;cursor:pointer}#lmv .bb i{font-style:normal;font-size:.5rem}' +
    '#lmv .bl{margin-top:3px;border-top:1px solid color-mix(in srgb,var(--c) 30%,transparent);padding-top:2px}#lmv .bi{display:flex;align-items:center;gap:8px;padding:2px 0;font-size:.74rem;color:var(--dtf-dim,#9aa1b0)}#lmv .bi .bw{flex:1;min-width:0;display:flex;align-items:center;gap:6px;font-weight:700;color:var(--dtf-text,#e8eaf0)}#lmv .bi .bn{font-size:.58rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em}#lmv .bi.w .bn{color:#4ade80}#lmv .bi b{color:var(--dtf-text,#e8eaf0);min-width:30px;text-align:right}' +
    '#lmv .mo{align-self:center;font:inherit;font-weight:700;font-size:.8rem;color:var(--dtf-text,#e8eaf0);background:var(--dtf-panel,#171a21);border:1px solid var(--dtf-border,#262b36);border-radius:10px;padding:8px 18px;cursor:pointer}' +
    '@media(min-width:760px){#lmv .hd{padding-left:max(14px,calc((100% - 720px)/2));padding-right:max(14px,calc((100% - 720px)/2))}#lmv .tb,#lmv .ls{padding-left:max(12px,calc((100% - 720px)/2));padding-right:max(12px,calc((100% - 720px)/2))}}';
  function shownList() {
    return D.list.filter(function (t) {
      if (!Object.keys(t.adds || {}).length && !Object.keys(t.drops || {}).length && !(t.draft_picks || []).length && !(t.waiver_budget || []).length) return false;   // nothing moved: not worth a row
      var k = kind(t); if (ST.tab === 'add' && k !== 'add') return false; if (ST.tab === 'waiver' && k !== 'waiver') return false; if (ST.tab === 'trade' && k !== 'trade') return false;
      return !ST.mgr || (t.roster_ids || []).map(String).indexOf(ST.mgr) >= 0;
    });
  }
  function paint() {
    if (!ov || !D) return; var ls = ov.querySelector('.ls'), top = ls.scrollTop, l = shownList();
    ls.innerHTML = l.length ? l.slice(0, ST.shown).map(function (t, i) { return card(t, i); }).join('') + (l.length > ST.shown ? '<button type="button" class="mo">Show more (' + (l.length - ST.shown) + ')</button>' : '') : '<div class="em">No moves here yet.</div>';
    ls.scrollTop = top;
  }
  function close() { if (!ov) return; var e = ov; ov = null; e.classList.remove('on'); document.documentElement.style.overflow = ''; setTimeout(function () { e.remove(); }, 200); document.removeEventListener('keydown', key, true); }
  function key(e) { if (e.key === 'Escape' && !document.getElementById('dtfn')) close(); }
  function openCard(id) {
    var p = pinfo(id), go = function () { window.DTFNews.open({ id: id, name: p.full, pos: p.pos, team: p.team, lid: D.lid }); };
    if (window.DTFNews) go(); else { var sc = document.createElement('script'); sc.src = '/shell/player-news.js'; sc.onload = go; document.head.appendChild(sc); }
  }
  function open() {
    if (ov) return;
    if (!document.getElementById('lmv-css')) { var s = document.createElement('style'); s.id = 'lmv-css'; s.textContent = CSS; document.head.appendChild(s); }
    if (!document.getElementById('dtf-sk')) { var sl = document.createElement('link'); sl.id = 'dtf-sk'; sl.rel = 'stylesheet'; sl.href = '/shell/skeleton.css'; document.head.appendChild(sl); }
    ov = document.createElement('div'); ov.id = 'lmv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'League Moves');
    ov.innerHTML = '<div class="hd"><b>League Moves</b><button class="x" type="button" aria-label="Close">&#10005;</button></div><div class="tb"></div><div class="ls"><div class="em">Loading moves&hellip;</div></div>';
    document.body.appendChild(ov); document.documentElement.style.overflow = 'hidden'; document.addEventListener('keydown', key, true);
    var mine = ov, ls = ov.querySelector('.ls'), tb = ov.querySelector('.tb'); ov.querySelector('.x').addEventListener('click', close);
    requestAnimationFrame(function () { mine.classList.add('on'); });
    load().then(function () {
      if (ov !== mine) return;
      var tabs = [['all', 'All'], ['add', 'Add/Drop'], ['waiver', 'Waivers'], ['trade', 'Trades']];
      tb.innerHTML = '<div class="sg2">' + tabs.map(function (x) { return '<button type="button" data-t="' + x[0] + '" aria-pressed="' + (ST.tab === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<select aria-label="Manager"><option value="">Entire league</option>' + Object.keys(D.mg).map(function (r) { return D.mg[r]; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (m) { return '<option value="' + m.rid + '"' + (String(m.rid) === ST.mgr ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select>';
      tb.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button[data-t]'); if (!b) return; ST.tab = b.getAttribute('data-t'); ST.shown = 40; [].forEach.call(tb.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); paint(); });
      tb.querySelector('select').addEventListener('change', function (e) { ST.mgr = e.target.value; ST.shown = 40; paint(); });
      paint();
    }, function () { if (ov === mine) ls.innerHTML = '<div class="em">Couldn&rsquo;t load moves right now. Pick your league on Home first, or try again in a moment.</div>'; });
    ls.addEventListener('click', function (e) {
      var m = e.target.closest && e.target.closest('.mo'); if (m) { ST.shown += 40; paint(); return; }
      var b = e.target.closest && e.target.closest('.bb'); if (b) { var k = b.getAttribute('data-t'); ST.open[k] = !ST.open[k]; paint(); return; }
      var p = e.target.closest && e.target.closest('.pr[data-p]'); if (p && D) openCard(p.getAttribute('data-p'));
      else { var c = e.target.closest && e.target.closest('.lc[data-go]'); if (c) location.href = c.getAttribute('data-go'); }
    });
  }
  btn.addEventListener('click', open);
  function ready() { var H = window.DTFHomeMatchup; if (!H || !H.me) return setTimeout(ready, 200); H.me(league()).then(function (w) { btn.hidden = !w; if (w) setTimeout(function () { load().then(null, function () {}); }, 2500); }, function () {}); }
  ready(); window.addEventListener('dtf:me', function () { D = null; loading = null; ST.mgr = ''; ready(); });
})();
