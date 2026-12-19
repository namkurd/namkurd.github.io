/* Home: "My News" - a full-screen list of everyone on the selected manager's roster with their latest news from Sleeper's own feed.
 * Each card shows the newest blurb; the right arrow steps back to older blurbs, the left arrow forward to newer ones. */
(function () {
  var slots = [], G = 'https://api.sleeper.app/v1', GQL = 'https://api.sleeper.app/graphql', btn = document.getElementById('newsb'), W = null, data = null, loading = null, ov = null, sel = '', RS = [], UM = {}, myRid = null;
  if (!btn) return;
  var SRC = { rotoballer: 'RotoBaller', fantasy_pros: 'FantasyPros', rotoworld: 'Rotoworld', nbc: 'NBC Sports', espn: 'ESPN', yahoo: 'Yahoo Sports', rotowire: 'RotoWire', fantasylabs: 'FantasyLabs' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function src(s) { return SRC[s] || String(s || 'News').replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function agc(t) { var m = /^(\d+)([mh]) ago$/.exec(t); if (t === 'just now' || (m && m[2] === 'm')) return ' fr'; return m && +m[1] <= 12 ? ' fr' : m ? ' fy' : ''; }
  function ago(ms) { var m = Math.round(Math.max(0, Date.now() - ms) / 60000); if (m < 2) return 'just now'; if (m < 60) return m + 'm ago'; var h = Math.round(m / 60); if (h < 24) return h + 'h ago'; var d = Math.round(h / 24); return d < 14 ? d + 'd ago' : new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function league() { try { var id = localStorage.getItem('dtf.league'); if (!id) return null; return JSON.parse(localStorage.getItem('dtf.leagues') || '[]').filter(function (x) { return String(x.id) === String(id); })[0] || null; } catch (e) { return null; } }
  // who am I -> roster player ids
  function roster() {
    var H = window.DTFHomeMatchup; if (!H || !H.me) return Promise.resolve(null);
    return H.me(league()).then(function (w) {
      if (!w) return null; W = w;
      return Promise.all([get(G + '/league/' + w.lid + '/rosters'), get(G + '/league/' + w.lid).catch(function () { return {}; }), get(G + '/league/' + w.lid + '/users').catch(function () { return []; })]).then(function (a) {
        var rs = a[0]; RS = rs; UM = {}; (a[2] || []).forEach(function (u) { UM[u.user_id] = u; }); slots = (a[1] && a[1].roster_positions) || [];
        var mine = rs.filter(function (r) { return (w.uid && r.owner_id === w.uid) || (!w.uid && w.rid && String(r.roster_id) === String(w.rid)); })[0];
        if (mine) myRid = mine.roster_id;
        if (sel) mine = rs.filter(function (r) { return String(r.roster_id) === String(sel); })[0] || mine;
        return mine ? { ids: (mine.players || []).slice(), starters: mine.starters || [], reserve: mine.reserve || [] } : null;
      });
    });
  }
  function query(ids) {
    var q = ids.map(function (id, i) { var j = JSON.stringify(String(id)); return 'p' + i + ':get_player(sport:"nfl",player_id:' + j + '){player_id first_name last_name position team injury_status} n' + i + ':get_player_news(sport:"nfl",player_id:' + j + ',limit:12){metadata source published source_key}'; }).join(' ');
    return fetch(GQL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query { ' + q + ' }' }) }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      var d = (j && j.data) || {}; return ids.map(function (id, i) {
        var p = d['p' + i] || {}, n = (d['n' + i] || []).filter(function (x) { return x && x.metadata; }).sort(function (a, b) { return (b.published || 0) - (a.published || 0); });
        var isDef = !p.first_name && /^[A-Z]{2,3}$/.test(String(id));
        return { id: id, name: isDef ? id + ' D/ST' : ((p.first_name || '') + ' ' + (p.last_name || '')).trim() || String(id), pos: isDef ? 'DEF' : (p.position || ''), team: p.team || (isDef ? id : ''), inj: p.injury_status || '', news: n, i: 0 };
      });
    });
  }
  function load() {
    if (data) return Promise.resolve(data); if (loading) return loading;
    loading = roster().then(function (r) {
      if (!r || !r.ids.length) return [];
      return query(r.ids).then(function (list) {
        var st = {}; r.starters.forEach(function (x) { st[x] = 1; }); var rs = {}; r.reserve.forEach(function (x) { rs[x] = 1; });
        list.forEach(function (p) { p.starter = !!st[p.id]; p.ir = !!rs[p.id]; });
        // the same order as the matchup cards: starters by slot (Super Flex/QBs, RB, WR, flexes, TE, K, DEF), then the bench, then IR
        var SO = ['SUPER_FLEX', 'RB', 'REC_FLEX', 'FLEX', 'TE', 'K', 'DEF'], PR = { QB: 0, RB: 1, WR: 2, TE: 4, K: 5, DEF: 6 }, at = {};
        r.starters.forEach(function (x, i) { at[x] = i; });
        list.forEach(function (p) {
          var pr = PR[p.pos] != null ? PR[p.pos] : 7;
          if (p.starter) { var k = SO.indexOf(slots[at[p.id]]); p.rk = (k !== -1 ? k : pr); p.grp = 0; } else { p.rk = pr; p.grp = p.ir ? 2 : 1; }
          p.ix = at[p.id] != null ? at[p.id] : 99;
        });
        list = list.filter(function (p) { return p.pos !== 'DEF'; });
        list.sort(function (a, b) { return (PR[a.pos] != null ? PR[a.pos] : 7) - (PR[b.pos] != null ? PR[b.pos] : 7) || a.grp - b.grp || a.rk - b.rk || a.ix - b.ix; });   // position group first, then starters (by slot), bench, IR
        data = list; return list;
      });
    }); loading.then(null, function () { loading = null; }); return loading;
  }
  var PC = { QB: '#dc2626', RB: '#16a34a', WR: '#2563eb', TE: '#eab308', K: '#9333ea', DEF: '#8b4513' };
  var CSS = '#mynews{position:fixed;inset:0;z-index:2147483100;display:flex;flex-direction:column;background:var(--dtf-bg,#0f1115);color:var(--dtf-text,#e8eaf0);opacity:0;transition:opacity .2s;font-family:inherit}#mynews.on{opacity:1}' +
    '#mynews .hd{flex:none;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top)) 14px 10px;border-bottom:1px solid var(--dtf-border,#262b36)}#mynews .hd b{flex:1;font-size:1.15rem;font-weight:800}#mynews .hd small{display:block;font-size:.72rem;font-weight:600;color:var(--dtf-dim,#9aa1b0)}' +
    '#mynews .ms{font:inherit;font-weight:800;color:inherit;background:transparent url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'8\'%3E%3Cpath d=\'M1 1l5 5 5-5\' fill=\'none\' stroke=\'%238a93aa\' stroke-width=\'2\' stroke-linecap=\'round\'/%3E%3C/svg%3E") no-repeat right center;border:0;padding:0 18px 0 0;appearance:none;-webkit-appearance:none;max-width:100%;cursor:pointer;text-overflow:ellipsis}#mynews .x{flex:none;width:34px;height:34px;border-radius:50%;border:0;background:var(--dtf-panel,#171a21);color:inherit;font-size:1.1rem;cursor:pointer}' +
    '#mynews .ls{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 12px calc(20px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px}' +
    '#mynews .hr{cursor:pointer}#mynews .em{padding:40px 10px;text-align:center;color:var(--dtf-dim,#9aa1b0)}' +
    '#mynews .cd{border:1px solid var(--dtf-border,#262b36);border-radius:14px;background:var(--dtf-panel,#171a21);padding:8px 6px 8px 10px}' +
    '#mynews .ph{display:flex;align-items:baseline;gap:8px;margin-bottom:6px}#mynews .pp{flex:none;min-width:30px;padding:2px 0;border-radius:5px;text-align:center;font-size:.62rem;font-weight:800;color:#fff}#mynews .pn{font-weight:800;font-size:.98rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mynews .pt{font-size:.72rem;color:var(--dtf-dim,#9aa1b0);white-space:nowrap}#mynews .mt .ag{font-style:normal;font-size:.62rem;font-weight:800;color:#ff6a1f}#mynews .tg{flex:none;font-size:.6rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--dtf-dim,#9aa1b0)}#mynews .tg.i{color:#e5484d}' +
    '#mynews .bd{display:flex;align-items:stretch;gap:4px}#mynews .ax{flex:none;display:flex;flex-direction:column;justify-content:center;gap:2px}#mynews .hr{display:flex;align-items:stretch;gap:8px;margin-bottom:4px}#mynews .hr .pp{display:flex;align-items:center;justify-content:center;padding:0}#mynews .hr .ti{flex:1;min-width:0;margin:0}#mynews .hl{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}#mynews .rt{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:1px;text-align:right;white-space:nowrap}#mynews .rt i{font-style:normal;font-size:.56rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:var(--dtf-dim,#9aa1b0)}#mynews .ag.fr,#mynews .mt .ag.fr,#mynews .rt .ag.fr{color:#6fd07a}#mynews .ag.fy,#mynews .mt .ag.fy,#mynews .rt .ag.fy{color:#f5ec3d}#mynews .rt .ag{font-size:.66rem;font-weight:800;color:#ff6a1f}#mynews .ft{display:flex;align-items:center;justify-content:space-between;margin-top:4px}#mynews .ft .ct{margin:0}#mynews .bl{flex:1;min-width:0;padding:2px 4px}' +
    '#mynews .ti{font-weight:700;font-size:.78rem;line-height:1.3;margin-bottom:3px}#mynews .mt{white-space:nowrap;font-size:.6rem;font-weight:700;letter-spacing:.03em;color:var(--dtf-dim,#9aa1b0)}#mynews .mt i{font-style:normal;color:var(--dtf-dim,#9aa1b0);text-transform:uppercase;margin:0 5px 0 4px}' +
    '#mynews .tx{font-size:.76rem;line-height:1.35;color:var(--dtf-text,#e8eaf0)}#mynews .tx{max-height:6.5em;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding-right:4px;scrollbar-width:thin}#mynews .no{font-size:.84rem;color:var(--dtf-dim,#9aa1b0)}' +
    '#mynews .ar{flex:none;width:30px;height:34px;border:0;border-radius:10px;background:transparent;color:var(--dtf-text,#e8eaf0);font-size:1.5rem;cursor:pointer;display:flex;align-items:center;justify-content:center}#mynews .ar:disabled{opacity:.15;cursor:default}#mynews .ar:not(:disabled):active{background:rgba(255,255,255,.08)}' +
    '#mynews .ct{text-align:center;font-size:.62rem;font-weight:700;color:var(--dtf-dim,#9aa1b0);margin-top:4px}' +
    '@media(min-width:760px){#mynews .hd{padding-left:max(14px,calc((100% - 720px)/2));padding-right:max(14px,calc((100% - 720px)/2))}#mynews .ls{padding-left:max(12px,calc((100% - 720px)/2));padding-right:max(12px,calc((100% - 720px)/2))}#mynews .ti{font-size:.86rem}}';
  function cardHtml(p, k) {
    var n = p.news[p.i], m = n ? n.metadata : null, tot = p.news.length;
    var pill = '<span class="pp" style="background:' + (PC[p.pos] || '#555') + (p.pos === 'TE' ? ';color:#1a1d24' : '') + '">' + esc(p.pos || '?') + '</span>';
    var tag = p.inj ? '<span class="tg i">' + esc(p.inj) + '</span>' : (p.ir ? '<span class="tg">IR</span>' : p.starter ? '<span class="tg">Starter</span>' : '<span class="tg">Bench</span>');
    var ti = m ? '<div class="ti"><span class="hl">' + esc(m.title || 'Update') + '</span></div><div class="rt"><b class="ag' + (n.published ? agc(ago(n.published)) : '') + '">' + (n.published ? esc(ago(n.published)) : '') + '</b><i>' + esc(src(n.source)) + '</i></div>' : '<div class="ti"><span class="hl">' + esc(p.name) + '</span></div>';
    return '<div class="bd"><div class="ax"><button class="ar" type="button" data-k="' + k + '" data-d="-1" aria-label="Newer news"' + (p.i > 0 ? '' : ' disabled') + '>&#8249;</button>' +
      '<button class="ar" type="button" data-k="' + k + '" data-d="1" aria-label="Older news"' + (p.i < tot - 1 ? '' : ' disabled') + '>&#8250;</button></div>' +
      '<div class="bl"><div class="hr">' + pill + ti + '</div>' +
      (m ? '<div class="tx" tabindex="0">' + esc(m.description || '') + (m.analysis ? ' ' + esc(m.analysis) : '') + '</div>' : '<div class="no">No recent news</div>') +
      '<div class="ft"><span class="ct">' + (tot > 1 ? (p.i + 1) + ' of ' + tot : '') + '</span>' + tag + '</div></div></div>';
  }
  // the title becomes a manager picker: My News, or any other team's roster
  function tName(r) { var u = UM[r.owner_id] || {}; return (u.metadata && u.metadata.team_name) || u.display_name || ('Team ' + r.roster_id); }
  function hdSel(el) {
    var b = el.querySelector('.hd b'); if (!b || el.querySelector('.ms') || RS.length < 2) return;
    var others = RS.filter(function (r) { return String(r.roster_id) !== String(myRid); }).sort(function (a, c) { return tName(a).localeCompare(tName(c)); });
    b.innerHTML = '<select class="ms" aria-label="Whose news">' + '<option value="">My News</option>' + others.map(function (r) { return '<option value="' + esc(r.roster_id) + '"' + (String(r.roster_id) === String(sel) ? ' selected' : '') + '>' + esc(tName(r)) + '</option>'; }).join('') + '</select>';
  }
  function paintCard(el, p, k) { el.innerHTML = cardHtml(p, k); }
  function close() { if (!ov) return; var e = ov; ov = null; e.classList.remove('on'); document.documentElement.style.overflow = ''; setTimeout(function () { e.remove(); }, 200); document.removeEventListener('keydown', key, true); }
  function key(e) { if (e.key === 'Escape' && !document.getElementById('dtfn')) close(); }
  function open() {
    if (ov) return;
    if (!document.getElementById('mynews-css')) { var s = document.createElement('style'); s.id = 'mynews-css'; s.textContent = CSS; document.head.appendChild(s); }
    ov = document.createElement('div'); ov.id = 'mynews'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'My News');
    if (!document.getElementById('dtf-sk')) { var sl = document.createElement('link'); sl.id = 'dtf-sk'; sl.rel = 'stylesheet'; sl.href = '/shell/skeleton.css'; document.head.appendChild(sl); } ov.innerHTML = '<div class="hd"><b>My News</b><button class="x" type="button" aria-label="Close">&#10005;</button></div><div class="ls"><div class="sk-tbl"><span class="sk-lbl">Loading your players’ news</span><div class="sk-row"><span class="sk t" style="flex:none;width:30px;height:24px"></span><span class="sk t"></span></div><span class="sk t w100"></span><div class="sk-row"><span class="sk t" style="flex:none;width:30px;height:24px"></span><span class="sk t"></span></div><span class="sk t w100"></span><div class="sk-row"><span class="sk t" style="flex:none;width:30px;height:24px"></span><span class="sk t"></span></div><span class="sk t w80"></span></div></div>';
    document.body.appendChild(ov); document.documentElement.style.overflow = 'hidden'; document.addEventListener('keydown', key, true);
    var mine = ov, ls = ov.querySelector('.ls'); ov.querySelector('.x').addEventListener('click', close);
    requestAnimationFrame(function () { mine.classList.add('on'); });
    var skel = ls.innerHTML;
    function show() {
      load().then(function (list) {
        if (ov !== mine) return;
        hdSel(mine);
        if (!list.length) { ls.innerHTML = '<div class="em">No roster found. Pick your team on Home first.</div>'; return; }
        ls.innerHTML = list.map(function (p, k) { return '<div class="cd" data-k="' + k + '">' + cardHtml(p, k) + '</div>'; }).join('');
        ls.scrollTop = 0;
      }, function () { if (ov === mine) ls.innerHTML = '<div class="em">Couldn’t load news right now. Try again in a moment.</div>'; });
    }
    show();
    mine.addEventListener('change', function (e) {
      if (!e.target.classList.contains('ms')) return;
      sel = e.target.value; data = null; loading = null; ls.innerHTML = skel; show();
    });
    ls.addEventListener('click', function (e) {
      var h = e.target.closest && e.target.closest('.hr');   // the headline row (position tag + title) opens that player's card
      if (h && data) {
        var c0 = h.closest('.cd'), q = c0 && data[+c0.getAttribute('data-k')];
        if (q && q.id) {
          var lg = league(), go = function () { window.DTFNews.open({ id: q.id, name: q.name, pos: q.pos, team: q.team, lid: W ? W.lid : (lg ? lg.id : null) }); };
          if (window.DTFNews) go(); else { var sc = document.createElement('script'); sc.src = '/shell/player-news.js'; sc.onload = go; document.head.appendChild(sc); }
        }
        return;
      }
      var b = e.target.closest && e.target.closest('button'); if (!b || !data) return; var k = +b.getAttribute('data-k'), p = data[k], card = b.closest('.cd'); if (!p || !card) return;
      var d = +b.getAttribute('data-d'); if (!d) return; p.i = Math.max(0, Math.min(p.news.length - 1, p.i + d)); paintCard(card, p, k);
    });
  }
  btn.addEventListener('click', open);
  // show the button once we know whose roster this is, and warm the data
  function ready() { var H = window.DTFHomeMatchup; if (!H || !H.me) return setTimeout(ready, 200); H.me(league()).then(function (w) { btn.hidden = !w; if (w) setTimeout(load, 1500); }, function () {}); }
  ready(); window.addEventListener('dtf:me', function () { sel = ''; data = null; loading = null; ready(); });
})();
