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
    if (D) return Promise.resolve(D); if (loading) return loading;
    loading = lid().then(function (w) {
      if (!w) throw new Error('no league');
      var wk = []; for (var i = 1; i <= 18; i++) wk.push(i);
      return Promise.all([get('/league/' + w.id), get('/league/' + w.id + '/users'), get('/league/' + w.id + '/rosters'),
        pool(wk, function (r) { return get('/league/' + w.id + '/transactions/' + r).catch(function () { return []; }); }, 6),
        fetch('/data/players_slim.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })]).then(function (a) {
        var lg = a[0], users = {}, mg = {}, pl = a[4];
        a[1].forEach(function (u) { users[u.user_id] = u; });
        a[2].forEach(function (r) { var u = users[r.owner_id] || {}; mg[r.roster_id] = { rid: r.roster_id, uid: r.owner_id, name: (u.metadata && u.metadata.team_name) || u.display_name || ('Team ' + r.roster_id), user: u.display_name || '', av: u.avatar ? 'https://sleepercdn.com/avatars/thumbs/' + u.avatar : '' }; });
        var all = [].concat.apply([], a[3]), bids = {}, list = [];
        all.forEach(function (t) {   // every claim on a player in a processing run, won or lost
          if (t.type !== 'waiver') return;
          Object.keys(t.adds || {}).forEach(function (p) { var k = t.leg + '|' + p; (bids[k] = bids[k] || []).push({ rid: t.adds[p], bid: (t.settings && t.settings.waiver_bid) || 0, seq: (t.settings && t.settings.seq) || 0, ok: t.status === 'complete', note: (t.metadata && t.metadata.notes) || '' }); });
        });
        all.forEach(function (t) { if (t.status === 'complete') list.push(t); });
        list.sort(function (x, y) { return (y.status_updated || y.created || 0) - (x.status_updated || x.created || 0); });
        D = { lid: w.id, me: w, lg: lg, mg: mg, pl: pl, bids: bids, list: list };
        return D;
      });
    }); loading.then(null, function () { loading = null; }); return loading;
  }
  var PC = { QB: '#dc2626', RB: '#16a34a', WR: '#2563eb', TE: '#eab308', K: '#9333ea', DEF: '#8b4513' };
  function pinfo(id) { var p = D.pl[id]; if (p) return { id: id, name: p.position === 'DEF' ? (p.full_name || p.last_name || id) : p.first_name ? p.first_name.charAt(0) + '. ' + p.last_name : (p.full_name || id), full: p.full_name || id, pos: p.position || '', team: p.team || '' }; return { id: id, name: /^[A-Z]{2,3}$/.test(id) ? id + ' D/ST' : String(id), full: String(id), pos: /^[A-Z]{2,3}$/.test(id) ? 'DEF' : '', team: /^[A-Z]{2,3}$/.test(id) ? id : '' }; }
  function ply(id, sign) {
    var p = pinfo(id), d = D.pl[id] && D.pl[id].first_name ? '' : '';
    return '<div class="pr ' + (sign === '+' ? 'ad' : 'dr') + '" data-p="' + esc(id) + '"><span class="sg">' + (sign === '+' ? '+' : '&minus;') + '</span><span class="pp" style="background:' + (PC[p.pos] || '#555') + (p.pos === 'TE' ? ';color:#1a1d24' : '') + '">' + esc(p.pos || '?') + '</span><span class="pm"><b>' + esc(p.name) + '</b><small>' + esc(p.team || 'FA') + '</small></span></div>';
  }
  function mgr(rid) { return D.mg[rid] || { name: 'Team ' + rid, user: '', av: '' }; }
  function who(rid) { var m = mgr(rid); return (m.av ? '<img class="av" src="' + esc(m.av) + '" alt="" loading="lazy">' : '<span class="av"></span>') + '<span class="mn">' + esc(m.name) + '</span>'; }
  function when(ms) { var d = new Date(ms), o = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; return d.toLocaleString(undefined, o); }
  function money(n) { return '$' + (n || 0); }
  function kind(t) { return t.type === 'trade' ? 'trade' : t.type === 'waiver' ? 'waiver' : 'add'; }
  var LBL = { trade: 'Trade', waiver: 'Waiver', add: 'Add / drop' };
  function pickTxt(k) { return k.season + ' round ' + k.round + (k.roster_id !== k.owner_id ? ' (from ' + esc(mgr(k.roster_id).name) + ')' : ''); }
  function card(t, i) {
    var k = kind(t), ts = t.status_updated || t.created, h = '<div class="lc" data-i="' + i + '"><div class="ch"><span class="ty ' + k + '">' + LBL[k] + '</span><span class="dt">' + esc(when(ts)) + '</span></div>';
    if (k === 'trade') {
      var rs = t.roster_ids || [];
      h += '<div class="trd">' + rs.map(function (rid) {
        var got = Object.keys(t.adds || {}).filter(function (p) { return t.adds[p] === rid; }), pk = (t.draft_picks || []).filter(function (x) { return x.owner_id === rid; }), fb = (t.waiver_budget || []).filter(function (x) { return x.receiver === rid; });
        return '<div class="sd"><div class="who">' + who(rid) + '<small>gets</small></div>' + got.map(function (p) { return ply(p, '+'); }).join('') + pk.map(function (x) { return '<div class="pr pk"><span class="sg">+</span><span class="pp" style="background:#555">PICK</span><span class="pm"><b>' + pickTxt(x) + '</b></span></div>'; }).join('') + fb.map(function (x) { return '<div class="pr pk"><span class="sg">+</span><span class="pp" style="background:#0d9488">FAAB</span><span class="pm"><b>' + money(x.amount) + '</b></span></div>'; }).join('') + '</div>';
      }).join('') + '</div></div>';
      return h;
    }
    var rid = (t.roster_ids || [])[0], adds = Object.keys(t.adds || {}), drops = Object.keys(t.drops || {});
    h += '<div class="who">' + who(rid) + '</div><div class="mv">' + adds.map(function (p) { return ply(p, '+'); }).join('') + drops.map(function (p) { return ply(p, '-'); }).join('') + '</div>';
    if (k === 'waiver') {
      var bid = (t.settings && t.settings.waiver_bid) || 0, bl = adds.length ? (D.bids[t.leg + '|' + adds[0]] || []) : [], key = t.transaction_id;
      h += '<div class="pc"><b class="bd">' + money(bid) + '</b>' + (bl.length > 1 ? '<button type="button" class="bb" data-t="' + esc(key) + '" aria-expanded="' + (ST.open[key] ? 'true' : 'false') + '">' + bl.length + ' bids <i>' + (ST.open[key] ? '&#9650;' : '&#9660;') + '</i></button>' : '') + '</div>';
      if (ST.open[key] && bl.length > 1) {
        h += '<div class="bl">' + bl.slice().sort(function (a, b) { return b.bid - a.bid || a.seq - b.seq; }).map(function (b) { return '<div class="bi' + (b.ok ? ' w' : '') + '"><span class="bw">' + who(b.rid) + '</span><span class="bn">' + (b.ok ? 'won' : 'lost') + '</span><b>' + money(b.bid) + '</b></div>'; }).join('') + '</div>';
      }
    }
    return h + '</div>';
  }
  var CSS = '#lmv{position:fixed;inset:0;z-index:2147483100;display:flex;flex-direction:column;background:var(--dtf-bg,#0f1115);color:var(--dtf-text,#e8eaf0);opacity:0;transition:opacity .2s;font-family:inherit}#lmv.on{opacity:1}' +
    '#lmv .hd{flex:none;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top)) 14px 8px}#lmv .hd b{flex:1;font-size:1.15rem;font-weight:800}#lmv .hd small{display:block;font-size:.72rem;font-weight:600;color:var(--dtf-dim,#9aa1b0)}' +
    '#lmv .x{flex:none;width:34px;height:34px;border-radius:50%;border:0;background:var(--dtf-panel,#171a21);color:inherit;font-size:1.1rem;cursor:pointer}' +
    '#lmv .tb{flex:none;display:flex;gap:8px;align-items:center;padding:0 12px 8px;border-bottom:1px solid var(--dtf-border,#262b36)}' +
    '#lmv .sg2{flex:1;display:flex;border:1px solid var(--dtf-border,#262b36);border-radius:10px;overflow:hidden;background:var(--dtf-panel,#171a21)}#lmv .sg2 button{flex:1;font:inherit;font-size:.74rem;font-weight:700;color:var(--dtf-dim,#9aa1b0);background:none;border:0;padding:7px 4px;cursor:pointer;white-space:nowrap}#lmv .sg2 button[aria-pressed=true]{background:var(--dtf-accent,#ea8a3b);color:#0f1115}' +
    '#lmv select{flex:none;max-width:42%;font:inherit;font-size:.76rem;font-weight:700;color:var(--dtf-text,#e8eaf0);background:var(--dtf-panel,#171a21);border:1px solid var(--dtf-border,#262b36);border-radius:10px;padding:6px 8px}' +
    '#lmv .ls{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 12px calc(20px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:9px}#lmv .em{padding:40px 10px;text-align:center;color:var(--dtf-dim,#9aa1b0)}' +
    '#lmv .lc{flex:none;border:1px solid var(--dtf-border,#262b36);border-radius:14px;background:var(--dtf-panel,#171a21);padding:9px 11px}#lmv .ch{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}' +
    '#lmv .ty{font-size:.58rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:6px;color:#0f1115;background:#9aa1b0}#lmv .ty.trade{background:#a78bfa}#lmv .ty.waiver{background:#4ade80}#lmv .ty.add{background:#60a5fa}#lmv .dt{font-size:.68rem;font-weight:600;color:var(--dtf-dim,#9aa1b0)}' +
    '#lmv .who{display:flex;align-items:center;gap:7px;font-weight:800;font-size:.86rem;margin-bottom:5px;min-width:0}#lmv .who small{font-weight:600;color:var(--dtf-dim,#9aa1b0);font-size:.7rem}#lmv .av{flex:none;width:22px;height:22px;border-radius:50%;background:var(--dtf-border,#262b36);object-fit:cover}#lmv .mn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#lmv .pr{display:flex;align-items:center;gap:7px;padding:3px 0;cursor:pointer}#lmv .pr.pk{cursor:default}#lmv .sg{flex:none;width:14px;text-align:center;font-weight:900}#lmv .ad .sg{color:#4ade80}#lmv .dr .sg{color:#f87171}#lmv .pp{flex:none;min-width:34px;padding:2px 0;border-radius:5px;text-align:center;font-size:.6rem;font-weight:800;color:#fff}' +
    '#lmv .pm{min-width:0;display:flex;flex-direction:column}#lmv .pm b{font-size:.88rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#lmv .pm small{font-size:.66rem;color:var(--dtf-dim,#9aa1b0);font-weight:600}#lmv .dr .pm b{opacity:.75}' +
    '#lmv .trd{display:grid;grid-template-columns:1fr 1fr;gap:10px}#lmv .sd .who{flex-wrap:wrap;gap:2px 7px;align-items:flex-start}#lmv .sd .mn{white-space:normal}#lmv .sd{min-width:0;border-left:2px solid var(--dtf-border,#262b36);padding-left:8px}#lmv .sd:first-child{border-left:0;padding-left:0}' +
    '#lmv .pc{display:flex;align-items:center;gap:8px;margin-top:6px}#lmv .bd{font-size:1rem;font-weight:800;color:#4ade80}#lmv .bb{font:inherit;font-size:.7rem;font-weight:700;color:var(--dtf-text,#e8eaf0);background:color-mix(in srgb,var(--dtf-accent,#ea8a3b) 14%,var(--dtf-panel,#171a21));border:1px solid color-mix(in srgb,var(--dtf-accent,#ea8a3b) 50%,var(--dtf-border,#262b36));border-radius:9px;padding:3px 9px;cursor:pointer}#lmv .bb i{font-style:normal;font-size:.55rem}' +
    '#lmv .bl{margin-top:6px;border-top:1px solid var(--dtf-border,#262b36);padding-top:4px}#lmv .bi{display:flex;align-items:center;gap:8px;padding:4px 0;font-size:.8rem;color:var(--dtf-dim,#9aa1b0)}#lmv .bi .bw{flex:1;min-width:0;display:flex;align-items:center;gap:7px;font-weight:700;color:var(--dtf-text,#e8eaf0)}#lmv .bi .bn{font-size:.62rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em}#lmv .bi.w .bn{color:#4ade80}#lmv .bi b{color:var(--dtf-text,#e8eaf0);min-width:34px;text-align:right}' +
    '#lmv .mo{align-self:center;font:inherit;font-weight:700;font-size:.8rem;color:var(--dtf-text,#e8eaf0);background:var(--dtf-panel,#171a21);border:1px solid var(--dtf-border,#262b36);border-radius:10px;padding:8px 18px;cursor:pointer}' +
    '@media(min-width:760px){#lmv .hd{padding-left:max(14px,calc((100% - 720px)/2));padding-right:max(14px,calc((100% - 720px)/2))}#lmv .tb,#lmv .ls{padding-left:max(12px,calc((100% - 720px)/2));padding-right:max(12px,calc((100% - 720px)/2))}}';
  function shownList() {
    return D.list.filter(function (t) {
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
    });
  }
  btn.addEventListener('click', open);
  function ready() { var H = window.DTFHomeMatchup; if (!H || !H.me) return setTimeout(ready, 200); H.me(league()).then(function (w) { btn.hidden = !w; if (w) setTimeout(function () { load().then(null, function () {}); }, 2500); }, function () {}); }
  ready(); window.addEventListener('dtf:me', function () { D = null; loading = null; ST.mgr = ''; ready(); });
})();
