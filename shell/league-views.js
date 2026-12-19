/* Simplified versions of the history tools for a saved (non-DTF) league, built straight from Sleeper.
 * Used by /league/ (the nav and Home point there for the tools that have no data of their own for another league):
 *   Trade Network, Head-to-Head, FAB (waivers and free agents) + Sit/Start, Players, Managers.
 * DTFViews.mount(el, view, leagueObj) where leagueObj = {id, name, season}. Needs /shell/league-data.js for the multi-season views. */
(function () {
  'use strict';
  var API = 'https://api.sleeper.app/v1', W = window;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f1(x) { return Number(x || 0).toFixed(2); }
  function jg(p) {
    var n = 0;
    function go() { return fetch(API + p).then(function (r) { if (!r.ok) throw new Error('Sleeper HTTP ' + r.status); return r.json(); }).catch(function (e) { if (++n < 3) return new Promise(function (ok) { setTimeout(ok, 400 * n); }).then(go); throw e; }); }
    return go();
  }
  function pool(ids, fn, k) {
    var out = new Array(ids.length), i = 0;
    function next() { if (i >= ids.length) return Promise.resolve(); var j = i++; return fn(ids[j]).then(function (v) { out[j] = v; }, function () { out[j] = null; }).then(next); }
    var ws = []; for (var t = 0; t < Math.min(k, ids.length); t++) ws.push(next());
    return Promise.all(ws).then(function () { return out; });
  }
  var memo = {};
  function once(key, fn) { return memo[key] || (memo[key] = fn()); }

  // ---- seasons of a league (newest first) and the full data of one season
  function chain(id) {
    return once('chain' + id, function () {
      var out = [];
      function walk(lid) { if (!lid || lid === '0') return Promise.resolve(out); return jg('/league/' + lid).then(function (l) { out.push(l); return walk(l.previous_league_id); }); }
      return walk(String(id));
    });
  }
  function season(l) {   // l = league object
    return once('s' + l.league_id, function () {
      return Promise.all([jg('/state/nfl').catch(function () { return {}; }), jg('/league/' + l.league_id + '/users'), jg('/league/' + l.league_id + '/rosters')]).then(function (a) {
        var st = a[0], users = a[1], rosters = a[2], cur = String(st.season) === String(l.season);
        var leg = cur ? Math.max(1, Math.min(18, st.leg || st.week || 1)) : (l.status === 'pre_draft' || l.status === 'drafting' ? 0 : 18), wk = []; for (var w = 1; w <= leg; w++) wk.push(w);
        var un = {}; users.forEach(function (u) { un[u.user_id] = u.display_name; });
        var rn = {}, ro = {}; rosters.forEach(function (r) { rn[r.roster_id] = un[r.owner_id] || ('Team ' + r.roster_id); ro[r.roster_id] = r.owner_id; });
        return Promise.all([pool(wk, function (w) { return jg('/league/' + l.league_id + '/matchups/' + w); }, 6), pool(wk, function (w) { return jg('/league/' + l.league_id + '/transactions/' + w); }, 6)]).then(function (b) {
          var M = b[0].map(function (x) { return x || []; }), T = b[1].map(function (x) { return x || []; });
          while (M.length && !M[M.length - 1].some(function (m) { return m.points > 0; }) && String(st.season) === String(l.season)) { M.pop(); }
          return { lg: l, rn: rn, ro: ro, rosters: rosters, M: M, T: T, leg: M.length };
        });
      });
    });
  }
  // player names, positions and teams, kept on the phone: pid -> [name, pos, team]
  function offDB(db) {   // a defender also eligible on offense (Travis Hunter: DB/WR) is listed at his offensive position
    var o = ['QB', 'RB', 'WR', 'TE']; Object.keys(db || {}).forEach(function (id) { var p = db[id]; if (p && p.position && o.indexOf(p.position) < 0 && p.position !== 'K' && p.position !== 'DEF' && p.position !== 'FB') { var f = (p.fantasy_positions || []).filter(function (x) { return o.indexOf(x) >= 0; })[0]; if (f) p.position = f; } }); return db;
  }
  function loadDB() { return once('db', function () { return fetch(API + '/players/nfl').then(function (r) { return r.json(); }).then(offDB); }); }
  // slim copy (built hourly, ~120KB) answers name lookups; the full 2.5MB list is fetched only if it lacks one of the ids or fails to load
  function slim() { return once('dbslim', function () { return fetch('/data/players_slim.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }); }); }
  function loadDBFor(ids) {
    return slim()
      .then(function (s) { return ids.every(function (id) { return s[id]; }) ? s : loadDB(); }, function () { return loadDB(); });
  }
  // injury_status by player id from the slim file (hourly); {} if it can't be read
  function injuries() { return slim().then(function (s) { var o = {}; Object.keys(s).forEach(function (k) { if (s[k].injury_status) o[k] = s[k].injury_status; }); return o; }, function () { return {}; }); }
  function csvRow(line) { var o = [], cur = '', q = false; for (var i = 0; i < line.length; i++) { var c = line[i]; if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',') { o.push(cur); cur = ''; } else cur += c; } o.push(cur); return o; }
  function retired(ids) {   // {sleeperId: [name, pos, team]} for the ids the public table knows
    return once('retired', function () { return fetch('https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_playerids.csv').then(function (r) { if (!r.ok) throw 0; return r.text(); }); }).then(function (txt) {
      var lines = txt.split('\n'), h = csvRow(lines[0]), si = h.indexOf('sleeper_id'), ni = h.indexOf('name'), pi = h.indexOf('position'), ti = h.indexOf('team'), want = {}, out = {};
      ids.forEach(function (id) { want[id] = 1; });
      for (var k = 1; k < lines.length; k++) {
        var ln = lines[k]; if (!ln) continue;
        var m = ln.match(/^(?:[^,]*,){5}([^,]*),/); if (!m || !want[m[1]]) continue;   // sleeper_id is the 6th column
        var r = csvRow(ln), nm = (r[ni] || '').trim(), parts = nm.split(/\s+/);
        if (nm) out[r[si]] = [parts.length > 1 ? parts[0].charAt(0) + '. ' + parts.slice(1).join(' ') : nm, r[pi] || '', r[ti] && r[ti] !== 'NA' ? r[ti] : ''];
      }
      return out;
    }).catch(function () { return {}; });
  }
  var nq = Promise.resolve();
  function names(pids) { nq = nq.then(function () { return names0(pids); }, function () { return names0(pids); }); return nq; }
  function names0(pids) {
    var PN = {}; try { PN = JSON.parse(localStorage.getItem('dtf.pn2') || '{}'); } catch (e) {}
    var pa = function (p) { var x = PN[p] || []; return window.DTF && DTF.pAttr ? DTF.pAttr(p, x[0] || p, x[1] || '', x[2] || '') : ''; };   // click a name -> player card
    Object.keys(PN).forEach(function (k) { if (PN[k] && (PN[k][0] === k || /^Player /.test(String(PN[k][0])) || / D\/ST$/.test(String(PN[k][0])))) delete PN[k]; });
    var miss = pids.filter(function (id) { return !PN[id]; });
    if (!miss.length) return Promise.resolve(PN);
    return loadDBFor(miss).then(function (all) {
      var keep = {}; Object.keys(PN).forEach(function (k) { keep[k] = PN[k]; });
      var gone = [];
      miss.forEach(function (id) { var p = all[id]; if (p) { PN[id] = keep[id] = (p.position === 'DEF' ? [((p.first_name || '') + ' ' + (p.last_name || '')).trim() || (id + ' D/ST'), 'DEF', id] : [((p.first_name || '').charAt(0) + '. ' + (p.last_name || '')).trim() || id, p.position || '', p.team || '']); } else gone.push(id); });
      // players Sleeper no longer lists (retired): look them up by Sleeper id in the public DynastyProcess id table
      return (gone.length ? retired(gone) : Promise.resolve({})).then(function (R) {
        gone.forEach(function (id) { if (R[id]) PN[id] = keep[id] = R[id]; else PN[id] = ['Player ' + id, '', '']; });   // still unknown: shown by id, not remembered
        try { localStorage.setItem('dtf.pn2', JSON.stringify(keep)); } catch (e) {}
        return PN;
      });
    }).catch(function () { miss.forEach(function (id) { PN[id] = [id, '', '']; }); return PN; });
  }
  function allPids(S) {
    var o = {};
    S.M.forEach(function (ms) { ms.forEach(function (m) { (m.players || []).forEach(function (p) { o[p] = 1; }); }); });
    S.T.forEach(function (ts) { ts.forEach(function (t) { Object.keys(t.adds || {}).forEach(function (p) { o[p] = 1; }); }); });
    return Object.keys(o);
  }
  function entry(S, w, rid) { var ms = S.M[w - 1] || []; for (var i = 0; i < ms.length; i++) if (ms[i].roster_id === rid) return ms[i]; return null; }

  // ---- shared UI bits
  function seasonPick(ls, cur) {
    if (ls.length < 2) return '';
    if (ls.length > 7) return '<select class="vsel" data-k="season" aria-label="Season">' + ls.map(function (l) { return '<option value="' + l.league_id + '"' + (l.league_id === cur ? ' selected' : '') + '>' + esc(l.season) + '</option>'; }).join('') + '</select>';
    return '<div class="seg" data-k="season" role="group" aria-label="Season">' + ls.slice().reverse().map(function (l) { return '<button type="button" data-v="' + l.league_id + '" aria-pressed="' + (l.league_id === cur) + '">' + esc(l.season) + '</button>'; }).join('') + '</div>';
  }
  function pickDefault(ls) { for (var i = 0; i < ls.length; i++) if (ls[i].status !== 'pre_draft' && ls[i].status !== 'drafting') return ls[i]; return ls[0]; }
  (function () { if (!document.getElementById('dtf-sk')) { var l = document.createElement('link'); l.id = 'dtf-sk'; l.rel = 'stylesheet'; l.href = '/shell/skeleton.css'; document.head.appendChild(l); } })();
  function skTable(n) { var h = '<div class="sk-tbl"><span class="sk h w40"></span>'; for (var i = 0; i < (n || 6); i++) h += '<div class="sk-row"><span class="sk c" style="width:22px;height:22px;flex:none"></span><span class="sk t"></span><span class="sk n"></span><span class="sk n"></span></div>'; return h + '</div>'; }
  function loading(el, what) { el.innerHTML = skTable(7) + '<p class="dim">Loading ' + esc(what) + ' from Sleeper…</p>'; }
  function fail(el, e) { el.innerHTML = '<p class="dim">Couldn’t load this from Sleeper (' + esc(e && e.message || e) + '). Try again in a moment.</p>'; }
  function bindSeason(el, render) {
    el.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('select[data-k="season"]')) render(e.target.value); });
    el.addEventListener('click', function (e) { var b = e.target.closest('.seg[data-k="season"] button'); if (!b || b.getAttribute('aria-pressed') === 'true') return; [].forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', x === b); }); render(b.dataset.v); });
  }

  // ---- the Seasons range slider (the same one FAB-Management has), shared by every multi-season tool: st = {s0, s1} indexes into the oldest-first list
  function chronoOf(ls) { return ls.slice().reverse(); }
  function rangePct(ls, i) { var n = ls.length; return n > 1 ? i / (n - 1) * 100 : 0; }
  function rangeHtml(ls, st) {
    var c = chronoOf(ls), n = c.length;
    return '<div class="seasons-card" id="seasonCard"><div class="seasons-head"><span>Seasons:<b id="seasonLbl"></b></span><button id="seasonReset" type="button">Reset to all years</button></div>' +
      '<div class="range" id="range"><div class="track"></div><div class="fill" id="rfill"></div><div id="rdots">' + c.map(function (l, i) { return '<div class="dot" data-i="' + i + '" style="left:' + rangePct(ls, i) + '%"></div>'; }).join('') + '</div>' +
      '<input type="range" id="r0" min="0" max="' + (n - 1) + '" step="1" value="' + st.s0 + '" aria-label="From season"><input type="range" id="r1" min="0" max="' + (n - 1) + '" step="1" value="' + st.s1 + '" aria-label="To season"></div>' +
      '<div class="range-labels" id="rlabels">' + c.map(function (l, i) { return '<button type="button" data-i="' + i + '" style="left:' + rangePct(ls, i) + '%">’' + String(l.season).slice(2) + (l.status === 'complete' ? '' : '*') + '</button>'; }).join('') + '</div></div>';
  }
  function rangeSync(el, ls, st) {
    var c = chronoOf(ls), r0 = el.querySelector('#r0'); if (!r0) return;
    r0.value = st.s0; el.querySelector('#r1').value = st.s1;
    el.querySelector('#rfill').style.cssText = 'left:' + rangePct(ls, st.s0) + '%; width:' + (rangePct(ls, st.s1) - rangePct(ls, st.s0)) + '%';
    [].forEach.call(el.querySelectorAll('#rdots .dot'), function (x) { x.classList.toggle('on', +x.dataset.i >= st.s0 && +x.dataset.i <= st.s1); });
    [].forEach.call(el.querySelectorAll('#rlabels button'), function (x) { x.classList.toggle('in', +x.dataset.i >= st.s0 && +x.dataset.i <= st.s1); });
    el.querySelector('#seasonLbl').textContent = st.s0 === st.s1 ? ' ' + c[st.s0].season : ' ' + c[st.s0].season + '–' + c[st.s1].season;
    el.querySelector('#seasonReset').disabled = st.s0 === 0 && st.s1 === c.length - 1;
  }
  // wires the slider inside el (call once); getLs returns the season list, change() runs once a new range is chosen
  function rangeBind(el, getLs, st, change) {
    function set(a, b, now) { st.s0 = Math.min(a, b); st.s1 = Math.max(a, b); rangeSync(el, getLs(), st); if (now) change(); }
    el.addEventListener('input', function (e) { if (e.target.id === 'r0') set(Math.min(+e.target.value, st.s1), st.s1); if (e.target.id === 'r1') set(st.s0, Math.max(+e.target.value, st.s0)); });
    el.addEventListener('change', function (e) { if (e.target.id === 'r0' || e.target.id === 'r1') change(); });
    el.addEventListener('click', function (e) {
      var rb = e.target.closest('#rlabels button'); if (rb) { set(+rb.dataset.i, +rb.dataset.i, true); return; }
      if (e.target.id === 'seasonReset') set(0, getLs().length - 1, true);
    });
  }
  function rangeDefault(ls, st) { st.s0 = 0; st.s1 = Math.max(0, ls.length - 1); }   // all seasons, as in the DTF Club tools

  // ---- Trade Network
  function trades(el, L, sub) {
    var view = sub === 'pl' ? 'pl' : 'net', mode = 'count', filt = '', ls = [], st = { s0: 0, s1: 0 };
    el.innerHTML = '<div class="vtabs" role="tablist"><button type="button" data-t="net" class="' + (view === 'net' ? 'on' : '') + '">Network</button><button type="button" data-t="pl" class="' + (view === 'pl' ? 'on' : '') + '">Players</button></div><div class="vbar" id="tbar"></div><div class="vbody"><p class="dim">Loading trades from Sleeper…</p></div>';
    var body = el.querySelector('.vbody'), bar = el.querySelector('#tbar'), cache = {};
    function drawBar() { bar.innerHTML = (ls.length > 1 ? rangeHtml(ls, st) : '') + (view === 'net' ? '<div class="seg" data-k="mode"><button type="button" data-v="count" aria-pressed="' + (mode === 'count') + '">Trade count</button><button type="button" data-v="value" aria-pressed="' + (mode === 'value') + '">Value exchanged</button></div>' : ''); rangeSync(el, ls, st); }
    function load() {   // every trade in the chosen seasons, with the PAR each side's players produced afterwards
      var picks = chronoOf(ls).slice(st.s0, st.s1 + 1), key = picks.map(function (l) { return l.league_id; }).join(',');
      if (cache[key]) return Promise.resolve(cache[key]);
      body.innerHTML = skTable(6) + '<p class="dim">Loading ' + picks.map(function (l) { return l.season; }).join(', ') + (picks.length > 1 ? ' (a few seasons can take a moment the first time)' : '') + ' from Sleeper…</p>';
      return pool(picks, function (l) {
        return season(l).then(function (S) {
          var tr = []; S.T.forEach(function (ts, wi) { ts.forEach(function (t) { if (t.type === 'trade' && t.status === 'complete') tr.push({ t: t, w: wi + 1, y: l.season, S: S }); }); });
          var ids = {}; tr.forEach(function (x) { Object.keys(x.t.adds || {}).forEach(function (p) { ids[p] = 1; }); });
          return Promise.all([names(Object.keys(ids)), tr.length ? replacement(l, S) : Promise.resolve({})]).then(function (a) { return { S: S, tr: tr, PN: a[0], R: a[1], end: regEnd(l) }; });
        });
      }, 2).then(function (A) {
        var out = { trades: [], pl: [], PN: {}, mgrs: {} };
        A.forEach(function (a) {
          Object.keys(a.PN).forEach(function (k) { out.PN[k] = a.PN[k]; });
          Object.keys(a.S.rn).forEach(function (r) { out.mgrs[a.S.rn[r]] = 1; });
          var par = function (p, w0) {
            var rp = ((a.R[(a.PN[p] || [])[1]] || {}).ppg) || 0, v = 0;
            for (var w = w0; w <= Math.min(a.end, a.S.M.length); w++) (a.S.M[w - 1] || []).forEach(function (m) { if (m.players && m.players.indexOf(p) >= 0 && m.players_points) { var q = m.players_points[p] || 0; if (q !== 0) v += q - rp; } });
            return v;
          };
          a.tr.forEach(function (x) {
            x.sides = x.t.roster_ids.map(function (rid) {
              var got = Object.keys(x.t.adds || {}).filter(function (p) { return x.t.adds[p] === rid; }), picks = (x.t.draft_picks || []).filter(function (d) { return d.owner_id === rid; }), v = 0;
              got.forEach(function (p) { var pv = par(p, x.w); v += pv; out.pl.push({ p: p, to: a.S.rn[rid], from: x.t.drops && x.t.drops[p] != null ? a.S.rn[x.t.drops[p]] : '', w: x.w, y: x.y, v: pv }); });
              return { m: a.S.rn[rid], got: got, picks: picks, v: v };
            });
            out.trades.push(x);
          });
        });
        return (cache[key] = out);
      });
    }
    function draw() {
      load().then(function (D) {
        var multi = st.s1 > st.s0, PN = D.PN, nm = function (p) { return (PN[p] || [p])[0]; };
        var mg = Object.keys(D.mgrs).sort(), n = mg.length, Rr = 118, C = 150, pos = {}, pair = {}, cnt = {}, val = {};
        mg.forEach(function (m, i) { var an = -Math.PI / 2 + i * 2 * Math.PI / n; pos[m] = [C + Rr * Math.cos(an), C + Rr * Math.sin(an)]; });
        D.trades.forEach(function (x) {
          x.sides.forEach(function (s) { cnt[s.m] = (cnt[s.m] || 0) + 1; val[s.m] = (val[s.m] || 0) + Math.max(0, s.v); });
          for (var i = 0; i < x.sides.length; i++) for (var j = i + 1; j < x.sides.length; j++) { var a = x.sides[i], b = x.sides[j], k = [a.m, b.m].sort().join('|'); pair[k] = (pair[k] || 0) + (mode === 'value' ? Math.max(0, a.v) + Math.max(0, b.v) : 1); }
        });
        var sz = {}; mg.forEach(function (m) { sz[m] = mode === 'value' ? val[m] || 0 : cnt[m] || 0; });
        var mx = Math.max.apply(null, [1].concat(Object.keys(pair).map(function (k) { return pair[k]; }))), mxs = Math.max.apply(null, [1].concat(mg.map(function (m) { return sz[m]; })));
        var rad = function (m) { return 7 + 9 * sz[m] / mxs; };
        var svg = '<svg viewBox="0 0 300 300" class="tnet" role="img" aria-label="Trades between managers">' +
          Object.keys(pair).filter(function (k) { return k.split('|').every(function (m) { return pos[m]; }); }).map(function (k) { var a = k.split('|'); return '<line x1="' + pos[a[0]][0].toFixed(1) + '" y1="' + pos[a[0]][1].toFixed(1) + '" x2="' + pos[a[1]][0].toFixed(1) + '" y2="' + pos[a[1]][1].toFixed(1) + '" stroke="#3CCBB0" stroke-opacity="' + (0.25 + 0.6 * pair[k] / mx).toFixed(2) + '" stroke-width="' + (1 + 5 * pair[k] / mx).toFixed(1) + '"><title>' + esc(a[0]) + ' ⇄ ' + esc(a[1]) + ': ' + (mode === 'value' ? pair[k].toFixed(0) + ' PAR' : pair[k]) + '</title></line>'; }).join('') +
          mg.map(function (m) { var p = pos[m], r = rad(m); return '<g class="tn' + (filt === m ? ' on' : '') + '" data-r="' + esc(m) + '" tabindex="0" role="button" aria-label="' + esc(m) + ', ' + (cnt[m] || 0) + ' trades"><circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + r.toFixed(1) + '"/><text x="' + p[0].toFixed(1) + '" y="' + (p[1] + (p[1] < C ? -(r + 6) : r + 13)).toFixed(1) + '" text-anchor="middle">' + esc(m) + '</text></g>'; }).join('') + '</svg>';
        var sg = function (v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(0); }, cl = function (v) { return v >= 0 ? 'pos' : 'neg'; }, yrs = chronoOf(ls).slice(st.s0, st.s1 + 1).map(function (l) { return l.season; }), span = yrs.length > 1 ? yrs[0] + '–' + yrs[yrs.length - 1] : yrs[0];
        var intro = '<p class="sub">' + D.trades.length + ' trade' + (D.trades.length === 1 ? '' : 's') + ' in ' + esc(span) + '. ' + (view === 'pl' ? '' : (mode === 'value' ? 'Line thickness is the value (PAR) that changed hands between two managers' : 'Line thickness is how often two managers traded') + '; tap a manager to filter' + (filt ? ' (<a href="#" data-r="">clear</a>)' : '') + '. ') + 'PAR is points above replacement the players produced after the deal, on any roster.</p>';
        if (view === 'pl') {
          var rows = D.pl.filter(function (x) { return !filt || x.to === filt || x.from === filt; }).sort(function (a, b) { return b.v - a.v; });
          body.innerHTML = intro + '<div class="tblw tall"><table class="tb"><thead><tr><th>Player</th><th>From</th><th>To</th><th>' + (multi ? 'When' : 'Wk') + '</th><th>PAR since</th></tr></thead><tbody>' +
            (rows.map(function (x) { return '<tr><td><span' + pa(x.p) + '>' + esc(nm(x.p)) + '</span> <span class="dim">' + esc((PN[x.p] || [])[1] || '') + '</span></td><td>' + esc(x.from || '–') + '</td><td>' + esc(x.to) + '</td><td>' + (multi ? x.y + ' ' : '') + x.w + '</td><td class="' + (x.v >= 0 ? 'g' : 'b') + '">' + sg(x.v) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="none">No traded players in ' + esc(span) + '.</td></tr>') + '</tbody></table></div>';
          return;
        }
        var shown = D.trades.filter(function (x) { return !filt || x.sides.some(function (s) { return s.m === filt; }); }).sort(function (a, b) { return b.y - a.y || b.w - a.w || b.t.created - a.t.created; });
        var list = shown.map(function (x) {
          var best = Math.max.apply(null, x.sides.map(function (s) { return s.v; })), tie = x.sides.length === 2 && Math.abs(x.sides[0].v - x.sides[1].v) < 5;
          return '<div class="row"><div class="rh"><b>' + x.sides.map(function (s) { return esc(s.m); }).join(' ⇄ ') + '</b><span class="dim">' + (multi ? x.y + ' ' : '') + 'Wk ' + x.w + '</span></div>' + x.sides.map(function (s) {
            var what = s.got.map(nm).concat(s.picks.map(function (d) { return d.season + ' R' + d.round + ' pick'; })).join(', ') || 'nothing';
            return '<div class="gets"><i>' + esc(s.m) + '</i> gets ' + esc(what) + (s.got.length ? ' <em class="' + cl(s.v) + '">' + (!tie && s.v === best ? '▲ ' : '') + sg(s.v) + ' PAR</em>' : '') + '</div>';
          }).join('') + '</div>';
        }).join('') || '<p class="dim">No completed trades' + (filt ? ' for that manager' : '') + ' in ' + esc(span) + '.</p>';
        body.innerHTML = intro + '<div class="card">' + svg + '</div><div class="list">' + list + '</div>';
      }).catch(function (e) { fail(body, e); });
    }
    chain(L.id).then(function (l2) { ls = l2; rangeDefault(ls, st); drawBar(); draw(); }).catch(function (e) { fail(body, e); });
    rangeBind(el, function () { return ls; }, st, function () { draw(); });
    el.querySelector('.vtabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-t]'); if (!b) return; view = b.dataset.t; [].forEach.call(el.querySelectorAll('.vtabs button'), function (x) { x.classList.toggle('on', x === b); }); drawBar(); draw(); });
    el.addEventListener('click', function (e) {
      var m = e.target.closest('.seg[data-k="mode"] button'); if (m) { mode = m.dataset.v; drawBar(); draw(); return; }
      var g = e.target.closest('[data-r]'); if (!g) return; e.preventDefault(); filt = filt === g.dataset.r ? '' : g.dataset.r; draw();
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('.tn')) e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  }

  // ---- all seasons of a league: games and finishes (Head-to-Head, Managers)
  function history(L) {
    return once('h' + L.id, function () {
      return W.DTFLeague.raw(L.id).then(function (raw) {
        var games = [], names2 = {}, fin = {}, champs = {};
        raw.order.forEach(function (y) {
          var s = raw.seasons[y], un = {}; s.users.forEach(function (u) { un[u.user_id] = u.display_name; });
          var rn = {}; s.rosters.forEach(function (r) { rn[r.roster_id] = un[r.owner_id] || ('Team ' + r.roster_id); names2[rn[r.roster_id]] = 1; });
          var po = s.league.settings && s.league.settings.playoff_week_start;
          s.weeks.forEach(function (ms, wi) {
            var w = wi + 1, by = {}; (ms || []).forEach(function (m) { if (m.matchup_id != null && m.points != null) (by[m.matchup_id] = by[m.matchup_id] || []).push(m); });
            Object.keys(by).forEach(function (k) { var p = by[k]; if (p.length === 2 && (p[0].points > 0 || p[1].points > 0)) games.push({ y: y, w: w, po: !!(po && w >= po), a: rn[p[0].roster_id], b: rn[p[1].roster_id], pa: p[0].points, pb: p[1].points }); });
          });
          var fb = (s.bracket || []).filter(function (x) { return x.p === 1; })[0];
          if (fb && fb.w) champs[y] = rn[fb.w];
        });
        return { games: games, names: Object.keys(names2), years: raw.order, champs: champs, raw: raw };
      });
    });
  }

  // ---- Head-to-Head
  function h2h(el, L, sub) {
    var tab = sub === 'po' ? 'po' : 'reg';
    el.innerHTML = '<div class="vtabs" role="tablist"><button type="button" data-t="reg" class="' + (tab === 'reg' ? 'on' : '') + '">Regular season</button><button type="button" data-t="po" class="' + (tab === 'po' ? 'on' : '') + '">Playoffs</button></div><div class="vbody"><p class="dim">Loading every season from Sleeper…</p></div>';
    var body = el.querySelector('.vbody');
    history(L).then(function (H) {
     function go() {
      var regs = H.games.filter(function (g) { return tab === 'po' ? g.po : !g.po; }), M = {};
      function cell(a, b) { var k = a + '|' + b; return M[k] || (M[k] = { w: 0, l: 0, t: 0, pf: 0, pa: 0, g: [] }); }
      regs.forEach(function (g) {
        var x = cell(g.a, g.b), y = cell(g.b, g.a);
        if (g.pa > g.pb) { x.w++; y.l++; } else if (g.pa < g.pb) { x.l++; y.w++; } else { x.t++; y.t++; }
        x.pf += g.pa; x.pa += g.pb; y.pf += g.pb; y.pa += g.pa; x.g.push(g); y.g.push(g);
      });
      var tot = {}; H.names.forEach(function (n) { var w = 0, l = 0; H.names.forEach(function (m) { var c = M[n + '|' + m]; if (c) { w += c.w; l += c.l; } }); tot[n] = w / Math.max(1, w + l); });
      var ns = H.names.filter(function (n) { return H.names.some(function (m) { return M[n + '|' + m]; }); }).sort(function (a, b) { return tot[b] - tot[a]; });
      var yrs = H.years.length, ng = regs.length, y0 = H.years[H.years.length - 1], y1 = H.years[0];
      body.innerHTML = '<p class="sub">This is how every manager has fared against every other manager in the ' + (tab === 'po' ? 'playoffs' : 'regular season') + ', covering ' + y0 + (y0 === y1 ? '' : ' through ' + y1) + '. It’s built from ' + ng + ' games. Tap a cell for the details.</p>' +
        '<div class="mxw"><table class="mx"><thead><tr><th></th>' + ns.map(function (n) { return '<th>' + esc(n) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        ns.map(function (a) { return '<tr><th>' + esc(a) + '</th>' + ns.map(function (b) {
          if (a === b) return '<td class="self"></td>'; var c = M[a + '|' + b]; if (!c) return '<td class="none0">–</td>';
          var g = c.w + c.l + c.t, p = (c.w + c.t / 2) / g, bg = p > .5 ? 'rgba(var(--heat),' + (0.12 + (p - .5) * 1.1).toFixed(2) + ')' : p < .5 ? 'rgba(var(--heatneg),' + (0.12 + (.5 - p) * 1.1).toFixed(2) + ')' : 'var(--surface-2)';
          return '<td data-a="' + esc(a) + '" data-b="' + esc(b) + '" style="background:' + bg + '" tabindex="0">' + c.w + '-' + c.l + (c.t ? '-' + c.t : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><div id="h2hd" class="row" hidden style="margin-top:12px"></div>';
      function show(td) {
        var a = td.dataset.a, b = td.dataset.b, c = M[a + '|' + b], d = body.querySelector('#h2hd');
        var last = c.g.slice().sort(function (x, y) { return y.y - x.y || y.w - x.w; }).slice(0, 6).map(function (g) { var mine = g.a === a; var s = mine ? g.pa : g.pb, o = mine ? g.pb : g.pa; return '<span>' + g.y + ' Wk ' + g.w + ': ' + (s > o ? 'W' : s < o ? 'L' : 'T') + ' ' + f1(s) + '–' + f1(o) + '</span>'; }).join('');
        d.hidden = false; d.innerHTML = '<div class="rh"><b>' + esc(a) + ' vs ' + esc(b) + '</b><span class="dim">' + c.w + '-' + c.l + (c.t ? '-' + c.t : '') + '</span></div><div class="gets">Avg score ' + f1(c.pf / (c.w + c.l + c.t)) + ' – ' + f1(c.pa / (c.w + c.l + c.t)) + '</div><div class="gets last">' + last + '</div>';
      }
     }
     go();
     el.querySelector('.vtabs').addEventListener('click', function (e) { var bt = e.target.closest('button[data-t]'); if (!bt) return; tab = bt.dataset.t; [].forEach.call(el.querySelectorAll('.vtabs button'), function (x) { x.classList.toggle('on', x === bt); }); go(); });
      el.addEventListener('click', function (e) { var td = e.target.closest('td[data-a]'); if (td) show(td); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('td[data-a]')) show(e.target); });
    }).catch(function (e) { fail(el, e); });
  }

  // ---- Points above replacement (PAR): the same definition as the DTF Club tools (see FAB-Management/par.py), computed here from Sleeper
  var BUF = { QB: 0.5, RB: 1, WR: 1, TE: 0.5, K: 0.5, DEF: 0.5 }, POSS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  function regEnd(l) { var po = l.settings && l.settings.playoff_week_start; return po ? po - 1 : 14; }
  function replacement(l, S) {
    var key = 'dtf.repl2.' + l.league_id, end = regEnd(l), wks = [];
    for (var w = 1; w <= Math.min(end, S.M.length); w++) if ((S.M[w - 1] || []).some(function (m) { return m.points > 0; })) wks.push(w);
    try { var c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.n === wks.length) return Promise.resolve(c.t); } catch (e) {}
    if (!wks.length) return Promise.resolve({});
    return loadDB().then(function (DB) {
      return pool(wks, function (w) { return jg('/stats/nfl/regular/' + l.season + '/' + w); }, 5).then(function (stats) {
        var sc = l.scoring_settings || {}, pts = {}, starters = {}, nw = wks.length, teams = l.total_rosters || S.rosters.length;
        stats.forEach(function (st, i) {
          if (!st) return;
          Object.keys(st).forEach(function (pid) {
            var s = st[pid]; if (!s || pid.indexOf('TEAM_') === 0 || !DB[pid]) return;
            if (!(s.gp > 0) && !(s.gms_active > 0)) return;
            var p = 0; Object.keys(s).forEach(function (k) { if (sc[k] != null && typeof s[k] === 'number') p += s[k] * sc[k]; });
            (pts[pid] = pts[pid] || {})[wks[i]] = p;
          });
        });
        wks.forEach(function (w) { S.M[w - 1].forEach(function (m) { (m.starters || []).forEach(function (p) { if (p && p !== '0' && DB[p]) starters[DB[p].position] = (starters[DB[p].position] || 0) + 1; }); }); });
        var minGp = Math.max(1, Math.ceil(0.4 * nw)), table = {};
        POSS.forEach(function (pos) {
          var rank = Math.max(1, Math.round((starters[pos] || 0) / nw + BUF[pos] * teams)), cand = [];
          Object.keys(pts).forEach(function (pid) { if (DB[pid].position !== pos) return; var ws = Object.keys(pts[pid]); if (ws.length < minGp) return; cand.push([ws.reduce(function (s, w) { return s + pts[pid][w]; }, 0) / ws.length, DB[pid].last_name || pid]); });
          cand.sort(function (a, b) { return b[0] - a[0]; });
          if (cand.length) { var c = cand[Math.min(rank, cand.length) - 1]; table[pos] = { ppg: +c[0].toFixed(2), rank: rank, who: c[1] }; }
        });
        try { localStorage.setItem(key, JSON.stringify({ n: nw, t: table })); } catch (e) {}
        return table;
      });
    }).catch(function () { return {}; });
  }

  // ---- FAB: waivers and free agents, ranked by PAR
  function claimsOf(S, R, PN) {
    var out = [], end = regEnd(S.lg);
    S.T.forEach(function (ts, wi) { ts.forEach(function (t) {
      if (t.status !== 'complete' || (t.type !== 'waiver' && t.type !== 'free_agent') || !t.adds) return;
      Object.keys(t.adds).forEach(function (pid) {
        var rid = t.adds[pid], pos = (PN[pid] || [])[1] || '', rp = R[pos] ? R[pos].ppg : 0, c = { pid: pid, pos: pos, rid: rid, m: S.rn[rid], y: S.lg.season, w: wi + 1, type: t.type, bid: t.settings && t.settings.waiver_bid != null ? t.settings.waiver_bid : null, parS: 0, gS: 0, parR: 0, gR: 0, ptsS: 0 };
        for (var w = wi; w < S.M.length; w++) {
          var m = (S.M[w] || []).filter(function (x) { return x.roster_id === rid; })[0]; if (!m || (m.players || []).indexOf(pid) < 0) break;
          if (w + 1 > end || !m.players_points) continue;
          var p = m.players_points[pid] || 0;
          if ((m.starters || []).indexOf(pid) >= 0) { c.parS += p - rp; c.gS++; c.ptsS += p; }
          if (p !== 0) { c.parR += p - rp; c.gR++; }
        }
        out.push(c);
      });
    }); });
    return out;
  }
  var GROUPS = { flex: ['RB', 'WR', 'TE'], qb: ['QB'], dk: ['DEF', 'K'] };
  function fab(el, L, sub) {
    var tab = sub === 'ss' ? 'ss' : 'wv', ls = [], st = { sel: '', s0: 0, s1: 0, grp: 'flex', basis: 'S', type: 'all', mgr: '', q: '', sort: 'par', dir: -1, lim: 40 }, wk = 0, D = null, dkey = '';
    el.innerHTML = '<div class="vtabs" role="tablist"><button type="button" data-t="wv" class="' + (tab === 'wv' ? 'on' : '') + '">Pickups</button><button type="button" data-t="ss" class="' + (tab === 'ss' ? 'on' : '') + '">Sit / start</button></div><div class="vbar" id="fbar"></div><div class="vbody"><p class="dim">Loading from Sleeper…</p></div>';
    var body = el.querySelector('.vbody'), bar = el.querySelector('#fbar');
    function seg(k, opts, cur) { return '<div class="seg" data-k="' + k + '">' + opts.map(function (o) { return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (o[0] === cur) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; }
    function drawBar() {
      var yrs = ls.slice().reverse().map(function (l) { return [l.league_id, l.season]; });
      if (tab === 'ss') { bar.innerHTML = ls.length > 1 ? rangeCard() : ''; return; }
      bar.innerHTML = (ls.length > 1 ? rangeCard() : '') + seg('grp', [['flex', 'FLEX'], ['qb', 'QB'], ['dk', 'DEF/K'], ['all', 'All']], st.grp) + seg('basis', [['S', 'Started'], ['R', 'Rostered']], st.basis) + seg('type', [['all', 'All adds'], ['waiver', 'FAB claims'], ['free_agent', 'Free agents']], st.type);
    }
    function chrono() { return chronoOf(ls); }
    function rangeCard() { return rangeHtml(ls, st); }
    function syncRange() { rangeSync(el, ls, st); }
    function setRange(a, b, now) { st.s0 = Math.min(a, b); st.s1 = Math.max(a, b); st.lim = 40; syncRange(); if (now) paint(); }
    function load() {
      var picks = chrono().slice(st.s0, st.s1 + 1);
      var key = tab + picks.map(function (l) { return l.league_id; }).join(',');
      if (D && dkey === key) return Promise.resolve(D);
      body.innerHTML = skTable(6) + '<p class="dim">Loading ' + picks.map(function (l) { return l.season; }).join(', ') + (picks.length > 1 ? ' (a few seasons can take a moment the first time)' : '') + ' from Sleeper…</p>';
      return pool(picks, function (l) { return season(l).then(function (S) { return names(allPids(S)).then(function (PN) { return (tab === 'wv' ? replacement(l, S) : Promise.resolve({})).then(function (R) { return { S: S, PN: PN, R: R, c: tab === 'wv' ? claimsOf(S, R, PN) : [] }; }); }); }); }, 2).then(function (a) { dkey = key; return (D = a); });
    }
    function paint() {
      load().then(function (A) {
        if (tab === 'ss') { sitstart(body, A, wk, function (w) { wk = w; paint(); }); return; }
        var par = st.basis === 'S' ? 'parS' : 'parR', gp = st.basis === 'S' ? 'gS' : 'gR', pos = GROUPS[st.grp];
        var all = [], PNall = {}; A.forEach(function (x) { all = all.concat(x.c); Object.keys(x.PN).forEach(function (k) { PNall[k] = x.PN[k]; }); });
        var base = all.filter(function (c) { return (!pos || pos.indexOf(c.pos) >= 0) && (st.type === 'all' || c.type === st.type); });
        var by = {}; base.forEach(function (c) { var o = by[c.m] || (by[c.m] = { m: c.m, par: 0, g: 0, n: 0, bid: 0, hits: 0, ys: {} }); o.par += c[par]; o.g += c[gp]; o.n++; o.bid += c.bid || 0; if (c[par] >= 25) o.hits++; o.ys[c.y] = (o.ys[c.y] || 0) + c[par]; });
        var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.par - a.par; });
        var sg = function (v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(0); }, cls = function (v) { return v >= 0 ? 'g' : 'b'; };
        var yrs = A.map(function (x) { return x.S.lg.season; }).sort();
        var h = '<h2>Manager leaderboard</h2><p class="sub" style="margin:-4px 0 8px">PAR (points above replacement) from waiver claims and free-agent adds, ' + (st.basis === 'S' ? 'from weeks the player was started' : 'from weeks he was on the roster and played') + '. ' + (A.length === 1 && A[0].S.lg.status === 'in_season' ? esc(yrs[0]) + ' is in progress. ' : '') + 'FLEX = RB, WR, TE.</p>' +
          '<div class="tblw"><table class="tb"><thead><tr><th>Manager</th><th>PAR</th><th>PAR / wk</th><th>Adds</th><th>FAB spent</th><th>Hits</th></tr></thead><tbody>' +
          (rows.map(function (r) { return '<tr><td>' + esc(r.m) + '</td><td class="' + cls(r.par) + '">' + sg(r.par) + '</td><td class="' + cls(r.par) + '">' + (r.g ? (r.par / r.g >= 0 ? '+' : '−') + Math.abs(r.par / r.g).toFixed(2) : '–') + '</td><td>' + r.n + '</td><td>' + (r.bid ? '$' + r.bid : '–') + '</td><td>' + r.hits + '</td></tr>'; }).join('') || '<tr><td colspan="6" class="none">Nothing here yet.</td></tr>') + '</tbody></table></div>';
        if (yrs.length > 1) {
          var mx = Math.max.apply(null, [1].concat(rows.map(function (r) { return Math.max.apply(null, Object.keys(r.ys).map(function (y) { return Math.abs(r.ys[y]); })); })));
          h += '<h2 style="margin-top:10px">PAR from the wire, by season</h2><div class="tblw"><table class="tb"><thead><tr><th>Manager</th>' + yrs.map(function (y) { return '<th>' + y + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r.m) + '</td>' + yrs.map(function (y) { var v = r.ys[y]; return v == null ? '<td>–</td>' : '<td style="background:rgba(var(' + (v >= 0 ? '--heat' : '--heatneg') + '),' + (0.08 + 0.5 * Math.abs(v) / mx).toFixed(2) + ')">' + sg(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
        }
        // pickups: every add, sortable, searchable
        var mgrs = Object.keys(by).sort(), q = st.q.toLowerCase();
        var list = base.filter(function (c) { return (!st.mgr || c.m === st.mgr) && (!q || ((PNall[c.pid] || [c.pid])[0]).toLowerCase().indexOf(q) >= 0); });
        var key = { par: function (c) { return c[par]; }, player: function (c) { return (PNall[c.pid] || [c.pid])[0]; }, mgr: function (c) { return c.m; }, when: function (c) { return c.y * 100 + c.w; }, bid: function (c) { return c.bid == null ? -1 : c.bid; }, wks: function (c) { return c[gp]; } }[st.sort];
        list.sort(function (a, b) { var x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir; });
        var th = function (k, t) { return '<th data-s="' + k + '" class="srt' + (st.sort === k ? ' on' : '') + '">' + t + (st.sort === k ? (st.dir < 0 ? ' ▾' : ' ▴') : '') + '</th>'; };
        h += '<h2 style="margin-top:10px">Pickups</h2><div class="vbar"><select id="fm" aria-label="Manager"><option value="">All managers</option>' + mgrs.map(function (m) { return '<option' + (m === st.mgr ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select><input type="search" id="fq" placeholder="Search player" value="' + esc(st.q) + '"></div>' +
          '<p class="sub">Click a column to sort. A pickup is a “hit” at 25+ PAR.</p><div class="tblw tall"><table class="tb"><thead><tr>' + th('player', 'Player') + th('mgr', 'Manager') + th('when', 'When') + '<th>Type</th>' + th('bid', 'Bid') + th('wks', 'Wks') + th('par', 'PAR') + '</tr></thead><tbody>' +
          (list.slice(0, st.lim).map(function (c) { var x = PNall[c.pid] || [c.pid, '', '']; return '<tr><td>' + esc(x[0]) + ' <span class="dim">' + esc(c.pos) + '</span></td><td>' + esc(c.m) + '</td><td>' + (yrs.length > 1 ? c.y + ' ' : '') + 'Wk ' + c.w + '</td><td>' + (c.type === 'waiver' ? 'FAB' : 'FA') + '</td><td>' + (c.bid != null ? '$' + c.bid : '–') + '</td><td>' + c[gp] + '</td><td class="' + cls(c[par]) + '">' + sg(c[par]) + '</td></tr>'; }).join('') || '<tr><td colspan="7" class="none">No pickups match.</td></tr>') + '</tbody></table></div>' + (list.length > st.lim ? '<button class="more" id="fmore">Show more (' + (list.length - st.lim) + ')</button>' : '');
        h += '<details class="how"><summary>How PAR works</summary><p class="sub">PAR is points minus a replacement level at the position. Replacement is the points-per-game of the player ranked at the cutoff: the average number of that position managers started per week, plus bench depth (QB, TE, K, DEF 0.5 per team, RB and WR 1 per team). All NFL players are ranked by this league’s scoring over completed regular-season weeks.</p><div class="tblw"><table class="tb"><thead><tr><th>Season</th>' + POSS.map(function (p) { return '<th>' + p + '</th>'; }).join('') + '</tr></thead><tbody>' + A.map(function (x) { return '<tr><td>' + esc(x.S.lg.season) + '</td>' + POSS.map(function (p) { var r = x.R[p]; return '<td>' + (r ? r.rank + ' · ' + r.ppg.toFixed(1) : '–') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><p class="dim">Each cell: cutoff rank · replacement points per game.</p></details>';
        var keepQ = document.activeElement && document.activeElement.id === 'fq', pos0 = keepQ ? document.activeElement.selectionStart : 0;
        body.innerHTML = h;
        if (keepQ) { var qi = body.querySelector('#fq'); qi.focus(); try { qi.setSelectionRange(pos0, pos0); } catch (e) {} }
      }).catch(function (e) { fail(body, e); });
    }
    chain(L.id).then(function (l2) { ls = l2; st.sel = pickDefault(ls).league_id; rangeDefault(ls, st); drawBar(); syncRange(); paint(); }).catch(function (e) { fail(body, e); });
    el.querySelector('.vtabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-t]'); if (!b) return; tab = b.dataset.t; [].forEach.call(el.querySelectorAll('.vtabs button'), function (x) { x.classList.toggle('on', x === b); }); if (tab === 'ss' && st.sel === 'all') st.sel = ls[0].league_id; drawBar(); syncRange(); paint(); });
    el.addEventListener('click', function (e) {
      var rb = e.target.closest('#rlabels button'); if (rb) { setRange(+rb.dataset.i, +rb.dataset.i, true); return; }
      if (e.target.id === 'seasonReset') { setRange(0, ls.length - 1, true); return; }
      var b = e.target.closest('.seg[data-k] button'); if (b && el.contains(b)) { var k = b.parentNode.dataset.k; if (k === 'sel' && tab === 'wv' || k !== 'sel') { st[k] = b.dataset.v; } else st.sel = b.dataset.v; st.lim = 40; drawBar(); syncRange(); paint(); return; }
      var t = e.target.closest('th[data-s]'); if (t) { var s2 = t.dataset.s; st.dir = st.sort === s2 ? -st.dir : (s2 === 'player' || s2 === 'mgr' ? 1 : -1); st.sort = s2; paint(); return; }
      if (e.target.id === 'fmore') { st.lim += 60; paint(); }
    });
    el.addEventListener('change', function (e) { if (e.target.id === 'r0' || e.target.id === 'r1') { st.lim = 40; paint(); } if (e.target.id === 'fm') { st.mgr = e.target.value; st.lim = 40; paint(); } });
    el.addEventListener('input', function (e) { if (e.target.id === 'r0') setRange(Math.min(+e.target.value, st.s1), st.s1); if (e.target.id === 'r1') setRange(st.s0, Math.max(+e.target.value, st.s0)); if (e.target.id === 'fq') { st.q = e.target.value; st.lim = 40; paint(); } });
  }

  // ---- Sit / Start: the best lineup the roster could have made, from the league's own slots and scoring
  var FLEX = { FLEX: ['RB', 'WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'], REC_FLEX: ['WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], WRRB_WRT: ['RB', 'WR', 'TE'] };
  function bestLineup(slots, m, PN) {
    var pool2 = Object.keys(m.players_points || {}).filter(function (p) { return (m.players || []).indexOf(p) >= 0; }).map(function (p) { return { p: p, pos: (PN[p] || [])[1] || '', pts: m.players_points[p] || 0 }; }).sort(function (a, b) { return b.pts - a.pts; });
    var used = {}, pick = [];
    function fill(slot, ok) { for (var i = 0; i < pool2.length; i++) { var x = pool2[i]; if (!used[x.p] && ok(x.pos)) { used[x.p] = 1; pick.push(x); return; } } }
    slots.filter(function (s) { return !FLEX[s]; }).forEach(function (s) { fill(s, function (pos) { return pos === s || (s === 'DEF' && pos === 'DEF'); }); });
    slots.filter(function (s) { return FLEX[s]; }).sort(function (a, b) { return FLEX[a].length - FLEX[b].length; }).forEach(function (s) { fill(s, function (pos) { return FLEX[s].indexOf(pos) >= 0; }); });
    return pick;
  }
  function sitstart(body, A, wk, setWk) {
    var last = A[A.length - 1], S = last.S, PN = last.PN, slots = (S.lg.roster_positions || []).filter(function (s) { return s !== 'BN' && s !== 'IR' && s !== 'TAXI'; }), nm = function (p) { return (PN[p] || [p])[0]; };
    var legWk = S.M.length; if (!legWk) { body.innerHTML = '<p class="dim">No scored weeks yet.</p>'; return; }
    wk = wk && wk <= legWk ? wk : legWk;
    var tot = {}, perWeek = {};
    A.forEach(function (a, ai) {
      var sl = (a.S.lg.roster_positions || []).filter(function (s) { return s !== 'BN' && s !== 'IR' && s !== 'TAXI'; });
      a.S.M.forEach(function (ms, wi) { ms.forEach(function (m) {
        if (!m.players_points || !(m.points > 0)) return;
        var best = bestLineup(sl, m, a.PN), opt = best.reduce(function (s, x) { return s + x.pts; }, 0), act = (m.starters || []).reduce(function (s, p) { return s + (m.players_points[p] || 0); }, 0), who = a.S.rn[m.roster_id];
        var t = tot[who] || (tot[who] = { act: 0, opt: 0, g: 0 }); t.act += act; t.opt += opt; t.g++;
        if (ai === A.length - 1 && wi + 1 === wk) perWeek[m.roster_id] = { act: act, opt: opt, best: best, m: m };
      }); });
    });
    var rows = Object.keys(tot).map(function (r) { return { m: r, a: tot[r].act, o: tot[r].opt, g: tot[r].g }; }).sort(function (a, b) { return b.a / b.o - a.a / a.o; });
    var wkSel = '<select class="vsel" id="wksel">' + S.M.map(function (_, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === wk ? ' selected' : '') + '>Week ' + (i + 1) + '</option>'; }).join('') + '</select>';
    body.innerHTML = '<p class="sub">Best possible lineup from each roster using this league’s slots (' + esc(slots.join(', ')) + ') and scoring, against what was actually started.</p>' +
      '<h2>' + (A.length > 1 ? 'Efficiency, ' + A[0].S.lg.season + '–' + S.lg.season : 'Season efficiency') + '</h2><div class="tblw"><table class="tb"><thead><tr><th>Manager</th><th>Started</th><th>Best</th><th>Left on bench</th><th>Eff.</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + esc(r.m) + '</td><td>' + f1(r.a) + '</td><td>' + f1(r.o) + '</td><td class="b">−' + f1(r.o - r.a) + '</td><td>' + (r.o ? (100 * r.a / r.o).toFixed(1) : '0') + '%</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h2 style="display:flex;align-items:center;gap:12px;margin-top:10px">Week detail' + (A.length > 1 ? ' · ' + esc(S.lg.season) : '') + ' ' + wkSel + '</h2><div class="list">' + Object.keys(perWeek).sort(function (a, b) { return (perWeek[b].opt - perWeek[b].act) - (perWeek[a].opt - perWeek[a].act); }).map(function (r) {
        var x = perWeek[r], startSet = {}; (x.m.starters || []).forEach(function (p) { startSet[p] = 1; });
        var bestSet = {}; x.best.forEach(function (b) { bestSet[b.p] = 1; });
        var should = x.best.filter(function (b) { return !startSet[b.p]; }), shouldnt = (x.m.starters || []).filter(function (p) { return p !== '0' && !bestSet[p]; });
        return '<div class="row"><div class="rh"><b>' + esc(S.rn[r]) + '</b><span class="dim">' + f1(x.act) + ' of ' + f1(x.opt) + (x.opt - x.act > .05 ? ' · <span class="neg">−' + f1(x.opt - x.act) + '</span>' : ' · <span class="pos">perfect</span>') + '</span></div>' +
          (should.length ? '<div class="gets"><i>Should have started</i> ' + should.map(function (b) { return '<span' + pa(b.p) + '>' + esc(nm(b.p)) + '</span> ' + f1(b.pts); }).join(', ') + '</div><div class="gets"><i>Instead of</i> ' + shouldnt.map(function (p) { return '<span' + pa(p) + '>' + esc(nm(p)) + '</span> ' + f1(x.m.players_points[p] || 0); }).join(', ') + '</div>' : '<div class="gets">Started the best possible lineup.</div>') + '</div>';
      }).join('') + '</div>';
    body.querySelector('#wksel').addEventListener('change', function (e) { setWk(+e.target.value); });
  }

  // ---- every season of the league in full (players and manager pages)
  function loadAll(L) {
    return once('all' + L.id, function () {
      return chain(L.id).then(function (ls) {
        var c = ls.slice().reverse();
        return pool(c, function (l) { return season(l).then(function (S) { return (l.status === 'complete' ? jg('/league/' + l.league_id + '/winners_bracket').catch(function () { return []; }) : Promise.resolve([])).then(function (br) { S.br = br; return S; }); }); }, 2);
      }).then(function (SS) {
        var o = {}; SS.forEach(function (S) { Object.keys(S.rn).forEach(function (r) { }); allPids(S).forEach(function (p) { o[p] = 1; }); });
        return names(Object.keys(o)).then(function (PN) { return { SS: SS, PN: PN }; });
      });
    });
  }
  function mhue(i, n) { return 'hsl(' + Math.round(i * 360 / Math.max(1, n) + 8) + ' 68% 58%)'; }
  function nav(params) { try { window.history.pushState({}, '', location.pathname + '?' + params); } catch (e) {} }
  function qparam(k) { return new URLSearchParams(location.search).get(k); }

  // ---- Players: the list on the left, one player on the right (ownership by week, moves)
  function players(el, L) {
    loading(el, 'every season');
    loadAll(L).then(function (A) {
      var SS = A.SS, PN = A.PN, P = {}, MGR = {};
      function P0(pid) { return P[pid] || (P[pid] = { id: pid, n: (PN[pid] || [pid])[0], pos: (PN[pid] || [])[1] || '', team: (PN[pid] || [])[2] || '', t: blank(), mg: {}, wk: [], ev: [], first: 9999, last: 0 }); }
      function blank() { return { rost: 0, start: 0, pts: 0, w: 0, l: 0, titles: 0, adds: 0, drops: 0, trades: 0, fab: 0 }; }
      function bump(p, m, f) { f(p.t); f(p.mg[m] || (p.mg[m] = blank())); }
      SS.forEach(function (S) {
        var y = +S.lg.season, po = S.lg.settings && S.lg.settings.playoff_week_start, fb = (S.br || []).filter(function (x) { return x.p === 1; })[0];
        var chW = fb && po ? po + (fb.r || 1) - 1 : 0, chR = fb && fb.w;
        Object.keys(S.rn).forEach(function (r) { MGR[S.rn[r]] = 1; });
        S.M.forEach(function (ms, wi) { var w = wi + 1; ms.forEach(function (m) {
          if (!(m.players || []).length) return;
          var opp = m.matchup_id != null ? ms.filter(function (x) { return x.matchup_id === m.matchup_id && x.roster_id !== m.roster_id; })[0] : null, nm = S.rn[m.roster_id];
          (m.players || []).forEach(function (pid) {
            var p = P0(pid), st = (m.starters || []).indexOf(pid) >= 0, pp = m.players_points ? (m.players_points[pid] || 0) : 0;
            p.wk.push({ y: y, w: w, m: nm, st: st, pts: pp }); p.first = Math.min(p.first, y); p.last = Math.max(p.last, y);
            bump(p, nm, function (t) { t.rost++; if (st) { t.start++; t.pts += pp; if (opp) { if (m.points > opp.points) t.w++; else if (m.points < opp.points) t.l++; } } if (chR === m.roster_id && w === chW) t.titles++; });
          });
        }); });
        S.T.forEach(function (ts, wi) { ts.forEach(function (t) {
          if (t.status !== 'complete') return;
          Object.keys(t.adds || {}).forEach(function (pid) {
            var p = P0(pid), nm = S.rn[t.adds[pid]], from = t.drops && t.drops[pid] != null ? S.rn[t.drops[pid]] : '';
            if (t.type === 'trade') { bump(p, nm, function (x) { x.trades++; }); p.ev.push({ y: y, w: wi + 1, k: 'trade', to: nm, from: from }); }
            else if (t.type === 'waiver' || t.type === 'free_agent') { var bid = t.settings && t.settings.waiver_bid || 0; bump(p, nm, function (x) { x.adds++; x.fab += bid; }); p.ev.push({ y: y, w: wi + 1, k: t.type === 'waiver' ? 'claim' : 'add', to: nm, bid: bid }); }
          });
          Object.keys(t.drops || {}).forEach(function (pid) { if (t.type === 'trade') return; var p = P0(pid), nm = S.rn[t.drops[pid]]; bump(p, nm, function (x) { x.drops++; }); p.ev.push({ y: y, w: wi + 1, k: 'drop', to: nm }); });
        }); });
      });
      var mg = Object.keys(MGR).sort(), R = Object.keys(P).map(function (k) { return P[k]; }).filter(function (p) { return p.t.rost > 0 || p.ev.length; });
      R.forEach(function (p) { p._s = (p.n + ' ' + p.pos + ' ' + p.team).toLowerCase(); p.owners = Object.keys(p.mg).length; });
      var COLS = { owners: ['Mgrs', 'Managers who have had him on a roster', 0], rost: ['Rost', 'Weeks on a roster (bench, IR or starting)', 1], start: ['Start', 'Weeks in a starting lineup', 1], w: ['W', 'Games his manager won in weeks he started', 1], l: ['L', 'Games his manager lost in weeks he started', 1],
        pts: ['Pts', 'Fantasy points scored while in a starting lineup', 1, 1], ppg: ['PPG', 'Points per start', 0, 1], titles: ['🏆', 'On the champion’s roster in the title game week', 1], adds: ['Adds', 'Times picked up off waivers or free agency', 1], drops: ['Drops', 'Times dropped', 1], trades: ['Trades', 'Times traded between managers', 1], fab: ['FAB $', 'FAB dollars bid in winning claims', 1] };
      var GR = { overview: ['pts', 'w', 'l', 'titles', 'ppg', 'start', 'rost', 'owners'], moves: ['trades', 'adds', 'drops', 'fab', 'titles', 'owners', 'rost'] }, DEF = { overview: 'pts', moves: 'trades' };
      var ST = { g: 'overview', pos: '', q: '', mgr: '', sort: null, shown: 60, sel: qparam('p'), tab: 'own' };
      function val(p, k) { var t = ST.mgr ? p.mg[ST.mgr] : p.t; if (!t) return 0; if (k === 'owners') return ST.mgr ? null : p.owners; if (k === 'ppg') return t.start ? t.pts / t.start : null; return t[k]; }
      function view() {
        var q = ST.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
        var out = R.filter(function (p) { if (ST.pos && p.pos !== ST.pos) return false; if (ST.mgr && !p.mg[ST.mgr]) return false; for (var i = 0; i < q.length; i++) if (p._s.indexOf(q[i]) < 0) return false; return true; });
        var s = ST.sort || { k: DEF[ST.g], d: -1 };
        out.sort(function (a, b) { var x = s.k === 'n' || s.k === 'pos' ? a[s.k] : val(a, s.k), y = s.k === 'n' || s.k === 'pos' ? b[s.k] : val(b, s.k); if (x == null && y == null) return a.n < b.n ? -1 : 1; if (x == null) return 1; if (y == null) return -1; if (x === y) return a.n < b.n ? -1 : 1; return (x < y ? -1 : 1) * s.d; });
        return out;
      }
      var f1x = function (n) { return n == null ? '–' : Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
      el.innerHTML = '<div class="phead"><span class="cnt" id="pcnt"></span><input type="search" id="pq" placeholder="Search player or team" aria-label="Search players"><select id="pm" aria-label="View as manager"><option value="">All managers</option>' + mg.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select></div>' +
        '<div class="vbar"><div class="seg" id="pg"><button type="button" data-g="overview" aria-pressed="true">Overview</button><button type="button" data-g="moves" aria-pressed="false">Moves</button></div><div class="seg" id="pp">' + ['', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(function (x) { return '<button type="button" data-p="' + x + '" aria-pressed="' + (x === '') + '">' + (x || 'All') + '</button>'; }).join('') + '</div></div>' +
        '<div class="split" id="split"><div class="tblw tall" id="ptw"><table class="tb lt" id="plt"></table></div><aside class="det" id="pdet"></aside></div>';
      var $ = function (id) { return el.querySelector('#' + id); };
      function paintList() {
        var rows = view(), cols = GR[ST.g], s = ST.sort || { k: DEF[ST.g], d: -1 }, n = Math.min(ST.shown, rows.length);
        $('pcnt').textContent = rows.length.toLocaleString() + ' players';
        var th = '<th data-k="n" class="srt' + (s.k === 'n' ? ' on' : '') + '">Player</th><th data-k="pos" class="srt' + (s.k === 'pos' ? ' on' : '') + '">Pos</th>' + cols.map(function (k) { return '<th data-k="' + k + '" class="srt' + (s.k === k ? ' on' : '') + '" title="' + esc(COLS[k][1]) + '">' + COLS[k][0] + (s.k === k ? (s.d < 0 ? ' ▾' : ' ▴') : '') + '</th>'; }).join('');
        var body = rows.slice(0, n).map(function (p) { return '<tr data-id="' + esc(p.id) + '"' + (p.id === ST.sel ? ' class="sel"' : '') + '><td>' + esc(p.n) + (p.team ? ' <span class="dim">' + esc(p.team) + '</span>' : '') + '</td><td>' + esc(p.pos) + '</td>' + cols.map(function (k) { var v = val(p, k); return '<td>' + (v == null ? '<span class="dim">–</span>' : COLS[k][3] ? f1x(v) : (v === 0 ? '<span class="dim">0</span>' : Math.round(v).toLocaleString())) + '</td>'; }).join('') + '</tr>'; }).join('');
        $('plt').innerHTML = '<thead><tr>' + th + '</tr></thead><tbody>' + body + (rows.length > n ? '<tr class="more"><td colspan="' + (cols.length + 2) + '"><button class="more" id="pmore">Show more (' + (rows.length - n) + ')</button></td></tr>' : '') + '</tbody>';
      }
      function paintDet() {
        var d = $('pdet'), p = ST.sel && P[ST.sel]; $('split').classList.toggle('open', !!p);
        if (!p) { d.className = 'det empty'; d.textContent = 'Pick a player to see his ownership by week and every move.'; return; }
        d.className = 'det';
        var t = ST.mgr && p.mg[ST.mgr] ? p.mg[ST.mgr] : p.t, own = Object.keys(p.mg).sort();
        var h = '<div class="dh"><button class="x1" id="dx" aria-label="Close">×</button><h2>' + esc(p.n) + '</h2><div class="sub">' + esc((p.pos + (p.team ? ' · ' + p.team : '') + ' · ' + (p.first === p.last ? p.first : p.first + '–' + p.last))) + (ST.mgr && p.mg[ST.mgr] ? ' · <b>' + esc(ST.mgr) + '</b>' : '') + '</div>' +
          '<div class="kp"><div><b>' + f1x(t.pts) + '</b><span>Pts started</span></div><div><b>' + t.start + '</b><span>Starts</span></div><div><b>' + t.w + '-' + t.l + '</b><span>As starter</span></div><div><b>' + (t.titles || '–') + '</b><span>🏆</span></div></div>' +
          '<div class="seg" id="ptabs" style="margin-top:10px"><button type="button" data-t="own" aria-pressed="' + (ST.tab === 'own') + '">Ownership</button><button type="button" data-t="mov" aria-pressed="' + (ST.tab === 'mov') + '">Moves</button></div></div><div class="db">';
        if (ST.tab === 'own') {
          var ys = []; p.wk.forEach(function (x) { if (ys.indexOf(x.y) < 0) ys.push(x.y); }); ys.sort();
          h += '<div class="tlh"><span></span>' + Array.apply(null, Array(18)).map(function (_, i) { return '<span>' + ((i + 1) % 2 ? i + 1 : '') + '</span>'; }).join('') + '</div>' + ys.map(function (y) {
            return '<div class="tlr"><span class="yl">’' + String(y).slice(2) + '</span>' + Array.apply(null, Array(18)).map(function (_, i) { var x = p.wk.filter(function (a) { return a.y === y && a.w === i + 1; })[0]; return x ? '<i class="' + (x.st ? 'st' : '') + '" style="--c:' + mhue(mg.indexOf(x.m), mg.length) + '" title="' + esc(x.m + ' · Wk ' + x.w + (x.st ? ' · started ' + f1x(x.pts) : ' · bench')) + '"></i>' : '<i class="no"></i>'; }).join('') + '</div>';
          }).join('') + '<div class="leg">' + own.map(function (m) { return '<span><i style="--c:' + mhue(mg.indexOf(m), mg.length) + '"></i>' + esc(m) + ' · ' + p.mg[m].rost + ' wk' + (p.mg[m].rost === 1 ? '' : 's') + '</span>'; }).join('') + '</div><p class="dim">Solid squares are weeks he started; faded ones are weeks on the bench.</p>';
        } else {
          var evs = p.ev.slice().sort(function (a, b) { return a.y - b.y || a.w - b.w; });
          h += evs.length ? evs.map(function (e) { var tx = e.k === 'trade' ? 'Traded ' + (e.from ? esc(e.from) + ' → ' : 'to ') + '<b>' + esc(e.to) + '</b>' : e.k === 'drop' ? 'Dropped by <b>' + esc(e.to) + '</b>' : (e.k === 'claim' ? 'Waiver claim' : 'Free agent add') + ' by <b>' + esc(e.to) + '</b>' + (e.bid ? ' · $' + e.bid : ''); return '<div class="rv"><div>' + tx + '</div><div class="dim">' + e.y + ' Wk ' + e.w + '</div></div>'; }).join('') : '<p class="dim">No adds, drops or trades.</p>';
        }
        d.innerHTML = h + '</div>';
      }
      paintList(); paintDet();
      function sel(id) { ST.sel = id; nav('v=players&p=' + encodeURIComponent(id)); paintList(); paintDet(); }
      $('plt').addEventListener('click', function (e) {
        var th = e.target.closest('th[data-k]'); if (th) { var k = th.dataset.k, cur = ST.sort || { k: DEF[ST.g], d: -1 }; ST.sort = { k: k, d: cur.k === k ? -cur.d : (k === 'n' || k === 'pos' ? 1 : -1) }; ST.shown = 60; paintList(); return; }
        if (e.target.id === 'pmore') { ST.shown += 80; paintList(); return; }
        var tr = e.target.closest('tr[data-id]'); if (tr) sel(tr.dataset.id);
      });
      $('pdet').addEventListener('click', function (e) { if (e.target.id === 'dx') { ST.sel = null; nav('v=players'); paintList(); paintDet(); return; } var b = e.target.closest('#ptabs button'); if (b) { ST.tab = b.dataset.t; paintDet(); } });
      $('pq').addEventListener('input', function () { ST.q = this.value; ST.shown = 60; paintList(); });
      $('pm').addEventListener('change', function () { ST.mgr = this.value; ST.shown = 60; paintList(); paintDet(); });
      $('pg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ST.g = b.dataset.g; ST.sort = null; [].forEach.call($('pg').children, function (x) { x.setAttribute('aria-pressed', x === b); }); paintList(); });
      $('pp').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ST.pos = b.dataset.p; ST.shown = 60; [].forEach.call($('pp').children, function (x) { x.setAttribute('aria-pressed', x === b); }); paintList(); });
      window.addEventListener('popstate', function () { ST.sel = qparam('p'); paintList(); paintDet(); });
    }).catch(function (e) { fail(el, e); });
  }

  // ---- Managers: the list, then one manager's career page (seasons, highs and lows, rivals, playoffs, players)
  function managers(el, L) {
    loading(el, 'every season');
    history(L).then(function (H) {
      var D = {}, YR = {};
      H.names.forEach(function (n) { D[n] = { n: n, w: 0, l: 0, t: 0, pf: 0, pa: 0, titles: 0, yrs: {}, opp: {}, g: [], po: [] }; });
      H.games.forEach(function (g) {
        [[g.a, g.b, g.pa, g.pb], [g.b, g.a, g.pb, g.pa]].forEach(function (z) {
          var d = D[z[0]], r = z[2] > z[3] ? 'w' : z[2] < z[3] ? 'l' : 't', game = { y: g.y, w: g.w, pts: z[2], op: z[3], opp: z[1], win: r === 'w', po: g.po };
          d.g.push(game);
          if (g.po) { d.po.push(game); return; }
          var yy = d.yrs[g.y] || (d.yrs[g.y] = { w: 0, l: 0, t: 0, pf: 0, pa: 0 }); d[r]++; yy[r]++; d.pf += z[2]; d.pa += z[3]; yy.pf += z[2]; yy.pa += z[3];
          var o = d.opp[z[1]] || (d.opp[z[1]] = { n: z[1], w: 0, l: 0, t: 0, pf: 0, pa: 0 }); o[r]++; o.pf += z[2]; o.pa += z[3];
        });
      });
      Object.keys(H.champs).forEach(function (y) { if (D[H.champs[y]]) D[H.champs[y]].titles++; });
      H.years.forEach(function (y) { var rows = Object.keys(D).filter(function (n) { return D[n].yrs[y]; }).sort(function (a, b) { var x = D[a].yrs[y], z = D[b].yrs[y]; return (z.w - x.w) || (z.pf - x.pf); }); YR[y] = rows; });
      var list = Object.keys(D).map(function (k) { return D[k]; }).filter(function (d) { return d.w + d.l + d.t > 0; }).sort(function (a, b) { return a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1; });
      var f1x = function (n) { return Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }, ord = function (n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
      var OPEN = {}; ['seasons', 'highs'].forEach(function (k) { OPEN[k] = true; });
      function index() {
        el.innerHTML = '<div class="mlist">' + list.map(function (d) {
          var ys = Object.keys(d.yrs).sort(), now = ys[ys.length - 1] === String(H.years[0]);
          return '<a class="mr" href="?v=managers&m=' + encodeURIComponent(d.n) + '" data-m="' + esc(d.n) + '"><b>' + esc(d.n) + (now ? '' : ' <i class="fm">former</i>') + '</b><span class="t">' + (d.titles ? d.titles + ' 🏆' : '') + '</span><span>' + d.w + '-' + d.l + (d.t ? '-' + d.t : '') + '</span><span>' + ys[0] + (ys.length > 1 || !now ? '–' + (now ? 'now' : ys[ys.length - 1]) : '') + '</span></a>';
        }).join('') + '</div><p class="dim">Built from every season of this league that Sleeper has (' + H.years[H.years.length - 1] + ' on).</p>';
      }
      function sec(id, title, body) { return body ? '<details class="sec" id="s-' + id + '"' + (OPEN[id] ? ' open' : '') + '><summary>' + title + '</summary><div class="bd">' + body + '</div></details>' : ''; }
      function game(g) { return '<div class="game"><div><span class="' + (g.win ? 'win' : 'loss') + '">' + (g.win ? 'W' : 'L') + '</span> ' + f1x(g.pts) + '–' + f1x(g.op) + ' vs ' + esc(g.opp) + (g.po ? '<span class="tag gold">Playoffs</span>' : '') + '</div><div class="s">' + g.y + ' · Week ' + g.w + '</div></div>'; }
      function detail(n) {
        var d = D[n]; if (!d) { index(); return; }
        var g = d.w + d.l + d.t, ys = Object.keys(d.yrs).sort().reverse(), all = d.g.filter(function (x) { return x.pts > 0; });
        var best = all.slice().sort(function (a, b) { return b.pts - a.pts; }).slice(0, 5), worst = all.slice().sort(function (a, b) { return a.pts - b.pts; }).slice(0, 5);
        var blow = all.filter(function (x) { return x.win; }).sort(function (a, b) { return (b.pts - b.op) - (a.pts - a.op); }).slice(0, 3), close = all.filter(function (x) { return !x.win; }).sort(function (a, b) { return (a.op - a.pts) - (b.op - b.pts); }).slice(0, 3);
        var opp = Object.keys(d.opp).map(function (k) { return d.opp[k]; }).sort(function (a, b) { return (b.w + b.l + b.t) - (a.w + a.l + a.t) || b.w - a.w; });
        var pf = d.po.filter(function (x) { return true; }), pw = d.po.filter(function (x) { return x.win; }).length;
        var h = '<a class="back" href="?v=managers" id="mback">‹ Managers</a><div class="hd"><h1 class="nm">' + esc(d.n) + '</h1><div class="teams">' + (ys.length ? '<span class="pill">' + ys[ys.length - 1] + (ys.length > 1 ? '–' + ys[0] : '') + '</span>' : '') + (d.titles ? '<span class="pill gold">' + d.titles + ' 🏆</span>' : '') + '</div>' +
          '<div class="kp"><div><b>' + d.w + '-' + d.l + (d.t ? '-' + d.t : '') + '</b><span>Record</span></div><div><b>' + (100 * (d.w + d.t / 2) / g).toFixed(1) + '%</b><span>Win %</span></div><div><b>' + f1x(d.pf / g) + '</b><span>PF / G</span></div><div><b>' + f1x(d.pa / g) + '</b><span>PA / G</span></div></div></div>' +
          '<nav class="jump" id="jump"><a href="#s-seasons">Seasons</a><a href="#s-highs">Highs &amp; lows</a><a href="#s-rivals">Rivals</a><a href="#s-playoffs">Playoffs</a><a href="#s-players">Players</a></nav>';
        h += sec('seasons', 'Seasons', '<div class="tblw"><table class="tb"><thead><tr><th>Season</th><th>W-L</th><th>Rank</th><th>PF</th><th>PA</th><th>Finish</th></tr></thead><tbody>' + ys.map(function (y) { var s = d.yrs[y], rk = YR[y].indexOf(n) + 1; return '<tr><td>' + y + '</td><td>' + s.w + '-' + s.l + (s.t ? '-' + s.t : '') + '</td><td>' + (rk ? ord(rk) + ' of ' + YR[y].length : '–') + '</td><td>' + f1x(s.pf) + '</td><td>' + f1x(s.pa) + '</td><td>' + (H.champs[y] === n ? '🏆 Champion' : d.po.some(function (x) { return String(x.y) === y; }) ? 'Playoffs' : '–') + '</td></tr>'; }).join('') + '</tbody></table></div>');
        h += sec('highs', 'Highs & lows', '<div class="cols"><div><h3>Best weeks</h3>' + best.map(game).join('') + '</div><div><h3>Lowest weeks</h3>' + worst.map(game).join('') + '</div><div><h3>Biggest wins</h3>' + (blow.map(game).join('') || '<p class="dim">–</p>') + '</div><div><h3>Closest losses</h3>' + (close.map(game).join('') || '<p class="dim">–</p>') + '</div></div>');
        h += sec('rivals', 'Rivals', '<div class="tblw"><table class="tb"><thead><tr><th>Opponent</th><th>W-L</th><th>Win %</th><th>Avg margin</th></tr></thead><tbody>' + opp.map(function (o) { var gg = o.w + o.l + o.t, mgn = (o.pf - o.pa) / gg; return '<tr><td>' + esc(o.n) + '</td><td>' + o.w + '-' + o.l + (o.t ? '-' + o.t : '') + '</td><td class="' + (o.w >= o.l ? 'g' : 'b') + '">' + (100 * (o.w + o.t / 2) / gg).toFixed(0) + '%</td><td class="' + (mgn >= 0 ? 'g' : 'b') + '">' + (mgn >= 0 ? '+' : '−') + f1x(Math.abs(mgn)) + '</td></tr>'; }).join('') + '</tbody></table></div>');
        h += sec('playoffs', 'Playoffs', d.po.length ? '<p class="dim">' + d.po.length + ' playoff games · ' + pw + '-' + (d.po.length - pw) + '</p>' + d.po.slice().sort(function (a, b) { return b.y - a.y || b.w - a.w; }).map(game).join('') : '<p class="dim">No playoff games yet.</p>');
        h += '<details class="sec" id="s-players"' + (OPEN.players ? ' open' : '') + '><summary>Players</summary><div class="bd" id="pbd"><p class="dim">Open to load his best players…</p></div></details>';
        el.innerHTML = h;
        var pd = el.querySelector('#s-players'), loaded = false;
        function loadP() { if (loaded) return; loaded = true; el.querySelector('#pbd').innerHTML = skTable(6) + '<p class="dim">Loading every roster from Sleeper…</p>'; loadAll(L).then(function (A) {
          var T = {}; A.SS.forEach(function (S) { S.M.forEach(function (ms) { ms.forEach(function (m) { if (S.rn[m.roster_id] !== n || !m.players_points) return; (m.starters || []).forEach(function (p) { if (!p || p === '0') return; var x = T[p] || (T[p] = { p: p, pts: 0, st: 0, ys: {} }); x.pts += m.players_points[p] || 0; x.st++; x.ys[S.lg.season] = 1; }); }); }); });
          var rows = Object.keys(T).map(function (k) { return T[k]; }).sort(function (a, b) { return b.pts - a.pts; }).slice(0, 15);
          el.querySelector('#pbd').innerHTML = '<div class="tblw"><table class="tb"><thead><tr><th>Player</th><th>Pts</th><th>Starts</th><th>Seasons</th></tr></thead><tbody>' + rows.map(function (r) { var x = A.PN[r.p] || [r.p, '', '']; return '<tr><td><span' + (window.DTF && DTF.pAttr ? DTF.pAttr(r.p, x[0], x[1], x[2]) : '') + '>' + esc(x[0]) + '</span> <span class="dim">' + esc(x[1]) + '</span></td><td>' + f1x(r.pts) + '</td><td>' + r.st + '</td><td>' + Object.keys(r.ys).sort().map(function (y) { return '’' + y.slice(2); }).join(' ') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="dim">Points while in ' + esc(n) + '’s starting lineup.</p>'; }).catch(function (e) { fail(el.querySelector('#pbd'), e); }); }
        pd.addEventListener('toggle', function () { if (pd.open) loadP(); }); if (pd.open) loadP();
        document.title = n + ' · Managers';
      }
      function route() { var m = qparam('m'); if (m) detail(m); else index(); window.scrollTo(0, 0); }
      el.addEventListener('click', function (e) {
        var a = e.target.closest('a.mr, a#mback'); if (a) { e.preventDefault(); nav(a.id === 'mback' ? 'v=managers' : 'v=managers&m=' + encodeURIComponent(a.dataset.m)); route(); return; }
        var j = e.target.closest('#jump a'); if (j) { e.preventDefault(); var t = el.querySelector(j.getAttribute('href')); if (t) { t.open = true; t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
      });
      window.addEventListener('popstate', route);
      route();
    }).catch(function (e) { fail(el, e); });
  }

  // ---- Records: every record that can be built from this league's Sleeper history
  function records(el, L) {
    loading(el, 'every season');
    var f1x = function (n) { return Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var pct = function (n) { return (n * 100).toFixed(1) + '%'; };
    var int = function (n) { return String(Math.round(n)); };
    history(L).then(function (H) {
      var R = [], RAW = H.raw, years = H.years.slice().reverse();   // years oldest first
      function add(cat, name, dir, rows, fmt, note) {
        rows = rows.filter(function (r) { return r.v != null && isFinite(r.v); });
        if (!rows.length) return;
        rows.sort(function (a, b) { return dir === 'min' ? a.v - b.v : b.v - a.v; });
        R.push({ cat: cat, name: name, rows: rows.slice(0, 10), fmt: fmt || f1x, note: note || '', all: rows.length });
      }
      // ---- per-season facts
      var SEAS = {}, GAMES = H.games.map(function (g) { return g; });
      years.forEach(function (y) {
        var s = RAW.seasons[y], un = {}; s.users.forEach(function (u) { un[u.user_id] = u.display_name; });
        var rn = {}; s.rosters.forEach(function (r) { rn[r.roster_id] = un[r.owner_id] || ('Team ' + r.roster_id); });
        var br = (s.bracket || []).filter(function (x) { return x && x.t1 != null; }), done = br.length > 0, ps = (s.league.settings || {}).playoff_week_start || 15;
        var inPo = {}; br.forEach(function (x) { [x.t1, x.t2].forEach(function (t) { if (typeof t === 'number') inPo[rn[t]] = 1; }); });
        SEAS[y] = { y: y, rn: rn, br: br, done: done, ps: ps, inPo: inPo, T: {} };
      });
      // playoff (winners-bracket) games get matched to the scoring games
      GAMES.forEach(function (g) { g.bk = 0; });
      years.forEach(function (y) {
        var S = SEAS[y]; if (!S.done) return;
        var maxR = 0; S.br.forEach(function (x) { if (x.r > maxR) maxR = x.r; });
        S.br.forEach(function (x) {
          if (typeof x.t1 !== 'number' || typeof x.t2 !== 'number') return;
          var a = S.rn[x.t1], b = S.rn[x.t2], wk = S.ps + x.r - 1;
          GAMES.forEach(function (g) { if (g.y === y && g.w === wk && ((g.a === a && g.b === b) || (g.a === b && g.b === a))) { g.bk = 1; g.rd = x.r; g.fin = (x.p === 1); g.third = (x.p === 3); } });
        });
        var fin = S.br.filter(function (x) { return x.p === 1; })[0];
        if (fin) { S.champ = S.rn[fin.w]; S.runner = S.rn[fin.l]; }
      });
      // team-season ledger (regular season only)
      GAMES.forEach(function (g) {
        if (g.po) return;
        var S = SEAS[g.y];
        [[g.a, g.b, g.pa, g.pb], [g.b, g.a, g.pb, g.pa]].forEach(function (z) {
          var d = S.T[z[0]] || (S.T[z[0]] = { n: z[0], y: g.y, w: 0, l: 0, t: 0, pf: 0, pa: 0, g: 0, ap: 0, apg: 0, top: 0, bot: 0, wk: {} });
          var r = z[2] > z[3] ? 'w' : z[2] < z[3] ? 'l' : 't'; d[r]++; d.pf += z[2]; d.pa += z[3]; d.g++; d.wk[g.w] = z[2];
        });
      });
      years.forEach(function (y) {   // weekly ranks (all-play, top/bottom score) inside each regular-season week
        var S = SEAS[y], byW = {};
        GAMES.forEach(function (g) { if (g.y === y && !g.po) { (byW[g.w] = byW[g.w] || []).push([g.a, g.pa], [g.b, g.pb]); } });
        S.byW = byW;
        Object.keys(byW).forEach(function (w) {
          var xs = byW[w]; if (xs.length < 4) return;
          var mx = Math.max.apply(null, xs.map(function (x) { return x[1]; })), mn = Math.min.apply(null, xs.map(function (x) { return x[1]; }));
          xs.forEach(function (x) {
            var d = S.T[x[0]]; if (!d) return;
            xs.forEach(function (o) { if (o !== x) { d.apg++; if (x[1] > o[1]) d.ap++; else if (x[1] === o[1]) d.ap += .5; } });
            if (x[1] === mx) { d.top++; (d.topw = d.topw || []).push(+w); }
            if (x[1] === mn) { d.bot++; (d.botw = d.botw || []).push(+w); }
          });
        });
        var rows = Object.keys(S.T).map(function (k) { return S.T[k]; }).sort(function (a, b) { return (b.w + b.t / 2) - (a.w + a.t / 2) || b.pf - a.pf; });
        rows.forEach(function (d, i) { d.seed = i + 1; d.n_t = rows.length; d.po = !!S.inPo[d.n]; });
        S.rows = rows;
      });
      var done = years.filter(function (y) { return SEAS[y].done; });
      var TS = []; years.forEach(function (y) { Object.keys(SEAS[y].T).forEach(function (k) { var d = SEAS[y].T[k]; d.done = SEAS[y].done; TS.push(d); }); });
      var doneTS = TS.filter(function (d) { return d.done && d.g >= 8; });
      var mgrs = H.names.slice();
      function counts(fn) { var o = {}; years.forEach(function (y) { var S = SEAS[y]; (fn(S, y) || []).forEach(function (n) { (o[n] = o[n] || []).push(y); }); }); return Object.keys(o).map(function (n) { return { v: o[n].length, who: n, when: o[n].map(function (y) { return '’' + y.slice(2); }).join(' ') }; }); }
      function runs(flags, pred) {   // longest consecutive run in an ordered list of items
        var best = { n: 0 }, cur = null, n = 0;
        flags.forEach(function (it, i) { if (pred(it)) { if (!n) cur = i; n++; if (n > best.n) best = { n: n, a: cur, b: i }; } else n = 0; });
        return best;
      }
      var SEA = 'Seasons & playoffs', TSN = 'Team seasons', GM = 'Games & weeks', PL = 'Players & bench', TR = 'Trades & waivers';
      // ---- Seasons & playoffs
      add(SEA, 'Most championships', 'max', counts(function (S) { return S.champ ? [S.champ] : []; }), int);
      add(SEA, 'Most championship appearances', 'max', counts(function (S) { return S.champ ? [S.champ, S.runner] : []; }), int);
      add(SEA, 'Most championship losses', 'max', counts(function (S) { return S.runner ? [S.runner] : []; }), int);
      add(SEA, 'Most playoff appearances', 'max', counts(function (S) { return S.done ? Object.keys(S.inPo) : []; }), int);
      add(SEA, 'Most #1 seeds', 'max', counts(function (S) { return S.done && S.rows[0] ? [S.rows[0].n] : []; }), int);
      add(SEA, 'Most last-place finishes', 'max', counts(function (S) { return S.done && S.rows.length > 3 ? [S.rows[S.rows.length - 1].n] : []; }), int);
      add(SEA, 'Most top-scoring seasons', 'max', counts(function (S) { if (!S.done) return []; var b = S.rows.slice().sort(function (a, c) { return c.pf - a.pf; })[0]; return b ? [b.n] : []; }), int);
      add(SEA, 'Most bottom-scoring seasons', 'max', counts(function (S) { if (!S.done) return []; var b = S.rows.slice().sort(function (a, c) { return a.pf - c.pf; })[0]; return b ? [b.n] : []; }), int);
      add(SEA, 'Most seasons with the most points against', 'max', counts(function (S) { if (!S.done) return []; var b = S.rows.slice().sort(function (a, c) { return c.pa - a.pa; })[0]; return b ? [b.n] : []; }), int);
      (function () {   // consecutive playoff appearances / droughts, winning seasons
        var apps = [], drought = [], win5 = [], lose = [];
        mgrs.forEach(function (n) {
          var seq = done.map(function (y) { return SEAS[y].T[n] ? { y: y, d: SEAS[y].T[n] } : null; });
          function runOf(pred) { var best = { n: 0 }, cur = 0, a = null; seq.forEach(function (x, i) { if (x && pred(x.d)) { if (!cur) a = i; cur++; if (cur > best.n) best = { n: cur, a: a, b: i }; } else cur = 0; }); return best; }
          var lab = function (b) { return '’' + seq[b.a].y.slice(2) + (b.a !== b.b ? '–’' + seq[b.b].y.slice(2) : ''); };
          var r1 = runOf(function (d) { return d.po; }); if (r1.n) apps.push({ v: r1.n, who: n, when: lab(r1) });
          var r2 = runOf(function (d) { return !d.po; }); if (r2.n) drought.push({ v: r2.n, who: n, when: lab(r2) });
          var r3 = runOf(function (d) { return d.w >= d.l; }); if (r3.n) win5.push({ v: r3.n, who: n, when: lab(r3) });
          var r4 = runOf(function (d) { return d.w < d.l; }); if (r4.n) lose.push({ v: r4.n, who: n, when: lab(r4) });
        });
        add(SEA, 'Most consecutive playoff appearances', 'max', apps, int); add(SEA, 'Longest playoff drought', 'max', drought, int);
        add(SEA, 'Most consecutive .500-or-better seasons', 'max', win5, int); add(SEA, 'Most consecutive losing seasons', 'max', lose, int);
      })();
      add(SEA, 'Most playoff wins (career)', 'max', mgrs.map(function (n) { var w = []; GAMES.forEach(function (g) { if (g.bk && ((g.a === n && g.pa > g.pb) || (g.b === n && g.pb > g.pa))) w.push(g.y); }); w.sort(); return { v: w.length, who: n, when: w.length ? '’' + w[0].slice(2) + (w.length > 1 ? '–’' + w[w.length - 1].slice(2) : '') : '' }; }).filter(function (r) { return r.v > 0; }), int);
      add(SEA, 'Total wins (regular season)', 'max', mgrs.map(function (n) { var w = 0, ys = []; TS.forEach(function (d) { if (d.n === n) { w += d.w; ys.push(d.y); } }); return { v: w, who: n, when: ys.length ? '’' + ys[0].slice(2) + '–’' + ys[ys.length - 1].slice(2) : '' }; }), int);
      add(SEA, 'Most playoff trips without a title', 'max', mgrs.map(function (n) { var t = 0, c = 0; done.forEach(function (y) { if (SEAS[y].inPo[n]) { t++; if (SEAS[y].champ === n) c++; } }); return { v: c ? 0 : t, who: n, when: '' }; }).filter(function (r) { return r.v > 0; }), int);
      add(SEA, 'Lowest seed to win the title', 'max', done.filter(function (y) { return SEAS[y].champ && SEAS[y].T[SEAS[y].champ]; }).map(function (y) { var d = SEAS[y].T[SEAS[y].champ]; return { v: d.seed, who: d.n, when: y, note: d.w + '-' + d.l + ' record' }; }), function (v) { return '#' + v; });
      add(SEA, 'Fewest wins to make the playoffs', 'min', doneTS.filter(function (d) { return d.po; }).map(function (d) { return { v: d.w + d.t / 2, who: d.n, when: d.y, note: d.w + '-' + d.l }; }), function (v) { return String(v); });
      add(SEA, 'Most wins to miss the playoffs', 'max', doneTS.filter(function (d) { return !d.po; }).map(function (d) { return { v: d.w + d.t / 2, who: d.n, when: d.y, note: d.w + '-' + d.l }; }), function (v) { return String(v); });
      add(SEA, 'Most points to miss the playoffs', 'max', doneTS.filter(function (d) { return !d.po; }).map(function (d) { return { v: d.pf, who: d.n, when: d.y }; }));
      add(SEA, 'Fewest points to make the playoffs', 'min', doneTS.filter(function (d) { return d.po; }).map(function (d) { return { v: d.pf, who: d.n, when: d.y }; }));
      (function () {   // title games
        var rows = [], blow = [];
        GAMES.forEach(function (g) { if (!g.fin) return; var m = Math.abs(g.pa - g.pb), w = g.pa >= g.pb ? g.a : g.b, l = g.pa >= g.pb ? g.b : g.a; rows.push({ v: m, who: w, when: g.y, note: 'over ' + l + ' ' + f1x(Math.max(g.pa, g.pb)) + '–' + f1x(Math.min(g.pa, g.pb)) }); });
        add(SEA, 'Closest championship game', 'min', rows); add(SEA, 'Biggest championship blowout', 'max', rows.slice());
        var hp = []; GAMES.forEach(function (g) { if (!g.bk) return; hp.push({ v: g.pa, who: g.a, when: g.y + ' · Week ' + g.w, note: 'vs ' + g.b + ' ' + f1x(g.pb) }); hp.push({ v: g.pb, who: g.b, when: g.y + ' · Week ' + g.w, note: 'vs ' + g.a + ' ' + f1x(g.pa) }); });
        add(SEA, 'Highest playoff score', 'max', hp);
      })();
      (function () {   // streaks across seasons (regular season + title-bracket games)
        var W = [], Ls = [], WL = [];
        mgrs.forEach(function (n) {
          var seq = []; GAMES.forEach(function (g) { if (g.po && !g.bk) return; if (g.a !== n && g.b !== n) return; var me = g.a === n ? g.pa : g.pb, op = g.a === n ? g.pb : g.pa; if (me === 0 && op === 0) return; seq.push({ y: g.y, w: g.w, win: me > op, loss: me < op }); });
          seq.sort(function (a, b) { return a.y < b.y ? -1 : a.y > b.y ? 1 : a.w - b.w; });
          var lab = function (b) { var A = seq[b.a], B = seq[b.b]; return '’' + A.y.slice(2) + ' wk' + A.w + ' → ' + (A.y !== B.y ? '’' + B.y.slice(2) + ' ' : '') + 'wk' + B.w; };
          var a = runs(seq, function (x) { return x.win; }); if (a.n) W.push({ v: a.n, who: n, when: lab(a) });
          var b = runs(seq, function (x) { return x.loss; }); if (b.n) Ls.push({ v: b.n, who: n, when: lab(b) });
        });
        add(TSN, 'Longest winning streak', 'max', W, int); add(TSN, 'Longest losing streak', 'max', Ls, int);
      })();
      // ---- Team seasons
      var ptsRows = function (k) { return doneTS.map(function (d) { return { v: d[k], who: d.n, when: d.y, note: d.w + '-' + d.l + (d.t ? '-' + d.t : '') }; }); };
      add(TSN, 'Most points (season)', 'max', ptsRows('pf')); add(TSN, 'Fewest points (season)', 'min', ptsRows('pf'));
      add(TSN, 'Most points against (season)', 'max', ptsRows('pa')); add(TSN, 'Fewest points against (season)', 'min', ptsRows('pa'));
      add(TSN, 'Best record (win %)', 'max', doneTS.map(function (d) { return { v: (d.w + d.t / 2) / d.g, who: d.n, when: d.y, note: d.w + '-' + d.l + (d.t ? '-' + d.t : '') }; }), pct);
      add(TSN, 'Worst record (win %)', 'min', doneTS.map(function (d) { return { v: (d.w + d.t / 2) / d.g, who: d.n, when: d.y, note: d.w + '-' + d.l + (d.t ? '-' + d.t : '') }; }), pct);
      add(TSN, 'Best record vs. the field', 'max', doneTS.filter(function (d) { return d.apg; }).map(function (d) { return { v: d.ap / d.apg, who: d.n, when: d.y, note: 'all-play ' + f1x(d.ap) + '–' + f1x(d.apg - d.ap) }; }), pct);
      add(TSN, 'Worst record vs. the field', 'min', doneTS.filter(function (d) { return d.apg; }).map(function (d) { return { v: d.ap / d.apg, who: d.n, when: d.y, note: 'all-play ' + f1x(d.ap) + '–' + f1x(d.apg - d.ap) }; }), pct);
      var luck = doneTS.filter(function (d) { return d.apg; }).map(function (d) { return { v: (d.w + d.t / 2) / d.g - d.ap / d.apg, who: d.n, when: d.y, note: d.w + '-' + d.l + ' vs expected ' + f1x(d.ap / d.apg * d.g) + ' wins' }; });
      var lk = function (v) { return (v >= 0 ? '+' : '−') + (Math.abs(v) * 100).toFixed(1) + '%'; };
      add(TSN, 'Luckiest season (record − field %)', 'max', luck, lk); add(TSN, 'Unluckiest season (record − field %)', 'min', luck, lk);
      add(TSN, 'Most top-scoring weeks (season)', 'max', doneTS.map(function (d) { return { v: d.top, who: d.n, when: d.y }; }), int);
      add(TSN, 'Most bottom-scoring weeks (season)', 'max', doneTS.map(function (d) { return { v: d.bot, who: d.n, when: d.y }; }), int);
      add(TSN, 'Most top-scoring weeks (all-time)', 'max', mgrs.map(function (n) { var c = 0; TS.forEach(function (d) { if (d.n === n) c += d.top; }); return { v: c, who: n, when: '' }; }).filter(function (r) { return r.v; }), int);
      add(TSN, 'Most bottom-scoring weeks (all-time)', 'max', mgrs.map(function (n) { var c = 0; TS.forEach(function (d) { if (d.n === n) c += d.bot; }); return { v: c, who: n, when: '' }; }).filter(function (r) { return r.v; }), int);
      (function () {
        var T = [], B = [];
        TS.forEach(function (d) { [['topw', T], ['botw', B]].forEach(function (z) { var ws = (d[z[0]] || []).slice().sort(function (a, b) { return a - b; }), bestn = 0, cur = 0, end = 0; ws.forEach(function (w, i) { cur = (i && w === ws[i - 1] + 1) ? cur + 1 : 1; if (cur > bestn) { bestn = cur; end = w; } }); if (bestn > 1) z[1].push({ v: bestn, who: d.n, when: d.y + ' · weeks ' + (end - bestn + 1) + '–' + end }); }); });
        add(TSN, 'Most consecutive top-scoring weeks', 'max', T, int); add(TSN, 'Most consecutive bottom-scoring weeks', 'max', B, int);
      })();
      // ---- Games & weeks
      var G = []; GAMES.forEach(function (g) { if (g.pa === 0 && g.pb === 0) return; var wk = g.y + ' · Week ' + g.w + (g.po ? ' (playoffs)' : ''); G.push({ y: g.y, w: g.w, po: g.po, a: g.a, b: g.b, pa: g.pa, pb: g.pb, wk: wk }); });
      function side(pick) { var o = []; G.forEach(function (g) { o.push(pick(g, g.a, g.b, g.pa, g.pb)); o.push(pick(g, g.b, g.a, g.pb, g.pa)); }); return o.filter(Boolean); }
      var vs = function (g, o, po, pp) { return 'vs ' + o + ' ' + f1x(pp) + (g.po ? ' · playoffs' : ''); };
      add(GM, 'Most points (game)', 'max', side(function (g, me, op, p, q) { return { v: p, who: me, when: g.wk.replace(' (playoffs)', ''), note: vs(g, op, p, q) }; }));
      add(GM, 'Fewest points (game)', 'min', side(function (g, me, op, p, q) { return p > 0 ? { v: p, who: me, when: g.wk.replace(' (playoffs)', ''), note: vs(g, op, p, q) } : null; }));
      add(GM, 'Largest margin of victory', 'max', side(function (g, me, op, p, q) { return p > q ? { v: p - q, who: me, when: g.wk.replace(' (playoffs)', ''), note: 'over ' + op + ' ' + f1x(p) + '–' + f1x(q) } : null; }));
      add(GM, 'Smallest margin of victory', 'min', side(function (g, me, op, p, q) { return p > q ? { v: p - q, who: me, when: g.wk.replace(' (playoffs)', ''), note: 'over ' + op + ' ' + f1x(p) + '–' + f1x(q) } : null; }), function (v) { return v.toFixed(2); });
      add(GM, 'Fewest points in a win', 'min', side(function (g, me, op, p, q) { return p > q ? { v: p, who: me, when: g.wk.replace(' (playoffs)', ''), note: 'beat ' + op + ' ' + f1x(q) } : null; }));
      add(GM, 'Most points in a loss', 'max', side(function (g, me, op, p, q) { return p < q ? { v: p, who: me, when: g.wk.replace(' (playoffs)', ''), note: 'lost to ' + op + ' ' + f1x(q) } : null; }));
      add(GM, 'Largest multiple of opponent’s score', 'max', side(function (g, me, op, p, q) { return p > q && q >= 20 ? { v: p / q, who: me, when: g.wk.replace(' (playoffs)', ''), note: f1x(p) + ' vs ' + f1x(q) } : null; }), function (v) { return v.toFixed(2) + '×'; });
      add(GM, 'Highest-scoring game (combined)', 'max', G.map(function (g) { return { v: g.pa + g.pb, who: g.a + ' & ' + g.b, when: g.wk.replace(' (playoffs)', ''), note: f1x(g.pa) + '–' + f1x(g.pb) }; }));
      add(GM, 'Lowest-scoring game (combined)', 'min', G.filter(function (g) { return g.pa > 0 && g.pb > 0; }).map(function (g) { return { v: g.pa + g.pb, who: g.a + ' & ' + g.b, when: g.wk.replace(' (playoffs)', ''), note: f1x(g.pa) + '–' + f1x(g.pb) }; }));
      (function () {   // league-wide weeks
        var wks = {}; GAMES.forEach(function (g) { if (g.pa === 0 && g.pb === 0) return; var k = g.y + '|' + g.w; (wks[k] = wks[k] || { y: g.y, w: g.w, tot: 0, n: 0 }); wks[k].tot += g.pa + g.pb; wks[k].n += 2; });
        var rows = Object.keys(wks).map(function (k) { var x = wks[k]; return { v: x.tot / x.n, who: 'League', when: x.y + ' · Week ' + x.w, note: x.n + ' teams · avg per team' }; }).filter(function (r, i, a) { return true; });
        var full = rows.filter(function (r) { return /(\d+) teams/.exec(r.note)[1] >= (H.names.length >= 8 ? 8 : 4); });
        add(GM, 'Highest-scoring week (league average)', 'max', full); add(GM, 'Lowest-scoring week (league average)', 'min', full.slice());
      })();
      // ---- remaining records need rosters and transactions: load them in the background
      var holder = { R: R, years: years };
      draw(holder, false);
      loadAll(L).then(function (A) {
        var PLY = [], BEN = [], MIS = [], TRD = [], TRS = [], ADD = [], BID = [], FAB = [], TPS = [], NOTE = [];
        var posOf = function (p) { return (A.PN[p] || [])[1] || ''; };
        var nameOf = function (p) { return (A.PN[p] || [p])[0]; };
        var best = {};   // best single games by position
        A.SS.forEach(function (S) {
          var y = S.lg.season, slots = (S.lg.roster_positions || []).filter(function (s) { return s !== 'BN' && s !== 'IR' && s !== 'TAXI'; });
          S.M.forEach(function (ms, wi) {
            var w = wi + 1, po = (S.lg.settings || {}).playoff_week_start && w >= S.lg.settings.playoff_week_start;
            ms.forEach(function (m) {
              if (!m.players_points || !(m.points > 0)) return;
              var who = S.rn[m.roster_id], st = {}; (m.starters || []).forEach(function (p) { st[p] = 1; });
              var bench = 0; Object.keys(m.players_points).forEach(function (p) { if (!st[p] && (m.players || []).indexOf(p) >= 0) bench += m.players_points[p] || 0; });
              BEN.push({ v: bench, who: who, when: y + ' · Week ' + w });
              var pick = bestLineup(slots, m, A.PN), opt = pick.reduce(function (a, x) { return a + x.pts; }, 0);
              if (opt >= m.points) MIS.push({ v: opt - m.points, who: who, when: y + ' · Week ' + w, note: 'optimal ' + f1x(opt) + ' vs actual ' + f1x(m.points) });
              (m.starters || []).forEach(function (p) { if (!p || p === '0') return; var pos = posOf(p); var pts = m.players_points[p] || 0; (best[pos] = best[pos] || []).push({ v: pts, who: who, when: y + ' · Week ' + w, note: nameOf(p) }); if (pos) PLY.push({ v: pts, who: who, when: y + ' · Week ' + w, note: nameOf(p) + ' (' + pos + ')' }); });
            });
          });
          // transactions
          var cnt = {}, adds = {}, spent = {};
          S.T.forEach(function (ts, wi) { ts.forEach(function (t) {
            if (t.status !== 'complete') return;
            if (t.type === 'trade') { (t.roster_ids || []).forEach(function (r) { var n = S.rn[r]; if (!n) return; cnt[n] = (cnt[n] || 0) + 1; }); var np = Object.keys(t.adds || {}).length + (t.draft_picks || []).length; TPS.push({ v: np, who: (t.roster_ids || []).map(function (r) { return S.rn[r]; }).join(' ⇄ '), when: y + ' · Week ' + (wi + 1), note: Object.keys(t.adds || {}).length + ' players · ' + (t.draft_picks || []).length + ' picks' }); }
            else if (t.type === 'waiver' || t.type === 'free_agent') {
              Object.keys(t.adds || {}).forEach(function (p) { var n = S.rn[t.adds[p]]; if (!n) return; adds[n] = (adds[n] || 0) + 1;
                if (t.type === 'waiver') { var bid = (t.settings || {}).waiver_bid || 0; spent[n] = (spent[n] || 0) + bid; if (bid > 0) BID.push({ v: bid, who: n, when: y + ' · Week ' + (wi + 1), note: nameOf(p) }); } });
            }
          }); });
          Object.keys(cnt).forEach(function (n) { TRS.push({ v: cnt[n], who: n, when: y }); });
          Object.keys(adds).forEach(function (n) { ADD.push({ v: adds[n], who: n, when: y }); });
          Object.keys(spent).forEach(function (n) { if (spent[n] > 0) FAB.push({ v: spent[n], who: n, when: y }); });
        });
        add(PL, 'Most points on the bench (game)', 'max', BEN); add(PL, 'Most points left on the bench (optimal lineup − actual)', 'max', MIS);
        add(PL, 'Most points by a starter (any position)', 'max', PLY);
        [['QB', 'quarterback'], ['RB', 'running back'], ['WR', 'wide receiver'], ['TE', 'tight end'], ['K', 'kicker'], ['DEF', 'defense']].forEach(function (z) { if (best[z[0]]) add(PL, 'Most points by a ' + z[1] + ' (game)', 'max', best[z[0]]); });
        // career totals by manager of trades
        var tot = {}; TRS.forEach(function (r) { tot[r.who] = tot[r.who] || { v: 0, y: [] }; tot[r.who].v += r.v; tot[r.who].y.push(r.when); });
        add(TR, 'Most trades (career)', 'max', Object.keys(tot).map(function (n) { return { v: tot[n].v, who: n, when: '’' + tot[n].y.sort()[0].slice(2) + '–’' + tot[n].y.sort().pop().slice(2) }; }), int);
        add(TR, 'Most trades (season)', 'max', TRS, int);
        add(TR, 'Biggest trade (assets moved)', 'max', TPS, int);
        var ta = {}; ADD.forEach(function (r) { ta[r.who] = ta[r.who] || { v: 0, y: [] }; ta[r.who].v += r.v; ta[r.who].y.push(r.when); });
        add(TR, 'Most waiver & free-agent adds (season)', 'max', ADD, int);
        add(TR, 'Most waiver & free-agent adds (career)', 'max', Object.keys(ta).map(function (n) { return { v: ta[n].v, who: n, when: '’' + ta[n].y.sort()[0].slice(2) + '–’' + ta[n].y.sort().pop().slice(2) }; }), int);
        if (BID.length) { add(TR, 'Biggest FAAB bid', 'max', BID, function (v) { return '$' + v; }); add(TR, 'Most FAAB spent (season)', 'max', FAB, function (v) { return '$' + v; }); }
        draw(holder, true);
      }).catch(function () { draw(holder, true, true); });

      // ---- drawing
      function draw(h, complete, failed) {
        var st = h.st = h.st || { q: '', cat: '', mgr: '', open: {} };
        var cats = []; R.forEach(function (r) { if (cats.indexOf(r.cat) < 0) cats.push(r.cat); });
        var mg = {}; R.forEach(function (r) { r.rows.forEach(function (x) { String(x.who).split(/ & | ⇄ /).forEach(function (n) { mg[n] = 1; }); }); });
        function body() {
          var q = st.q.toLowerCase(), n = 0, html = '';
          cats.forEach(function (c) {
            if (st.cat && st.cat !== c) return;
            var rs = R.filter(function (r) { return r.cat === c && (!q || r.name.toLowerCase().indexOf(q) >= 0) && (!st.mgr || r.rows.some(function (x) { return String(x.who).split(/ & | ⇄ /).indexOf(st.mgr) >= 0; })); });
            if (!rs.length) return; n += rs.length;
            html += '<h2 class="rch">' + esc(c) + ' <span class="dim">' + rs.length + '</span></h2><div class="rlist">' + rs.map(function (r) {
              var top = r.rows[0], ties = r.rows.filter(function (x) { return x.v === top.v; }), who = ties.slice(0, 3).map(function (x) { return x.who; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
              var key = r.cat + '|' + r.name;
              return '<details class="rec" data-k="' + esc(key) + '"' + (st.open[key] ? ' open' : '') + '><summary><span class="rn">' + esc(r.name) + '</span><span class="rv">' + esc(r.fmt(top.v)) + '</span><span class="rw">' + esc(who.join(', ')) + (ties.length > 3 ? ' +' + (ties.length - 3) : '') + (top.when ? ' <i>' + esc(top.when) + '</i>' : '') + '</span></summary>' +
                '<div class="rb"><table class="tb"><thead><tr><th>#</th><th>Holder</th><th>Mark</th><th>When</th><th>Details</th></tr></thead><tbody>' + r.rows.map(function (x, i) { var rk = r.rows.findIndex(function (z) { return z.v === x.v; }) + 1; return '<tr' + (st.mgr && String(x.who).split(/ & | ⇄ /).indexOf(st.mgr) >= 0 ? ' class="me"' : '') + '><td>' + rk + '</td><td>' + esc(x.who) + '</td><td>' + esc(r.fmt(x.v)) + '</td><td>' + esc(x.when || '') + '</td><td class="dim">' + esc(x.note || '') + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
            }).join('') + '</div>';
          });
          return (html || '<p class="dim">No records match.</p>') + '<p class="dim">' + R.length + ' records built from ' + h.years.length + ' season' + (h.years.length > 1 ? 's' : '') + ' of Sleeper data (' + h.years[0] + (h.years.length > 1 ? '–' + h.years[h.years.length - 1] : '') + ').' + (complete ? (failed ? ' Player and trade records couldn’t load.' : '') : ' Loading player, bench and trade records…') + '</p>';
        }
        el.innerHTML = '<div class="rtools"><input type="search" id="rq" placeholder="Search records" value="' + esc(st.q) + '"><select id="rm" aria-label="Manager"><option value="">All managers</option>' + Object.keys(mg).sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; }).map(function (n) { return '<option' + (st.mgr === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div>' +
          '<div class="seg" id="rc"><button type="button" data-c="" aria-pressed="' + (!st.cat) + '">All</button>' + cats.map(function (c) { return '<button type="button" data-c="' + esc(c) + '" aria-pressed="' + (st.cat === c) + '">' + esc(c) + '</button>'; }).join('') + '</div><div id="rbody">' + body() + '</div>';
        var bd = el.querySelector('#rbody');
        function redraw() { bd.innerHTML = body(); }
        el.querySelector('#rq').addEventListener('input', function (e) { st.q = e.target.value; redraw(); });
        el.querySelector('#rm').addEventListener('change', function (e) { st.mgr = e.target.value; redraw(); });
        el.querySelector('#rc').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; st.cat = b.dataset.c; [].forEach.call(el.querySelectorAll('#rc button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); redraw(); });
        bd.addEventListener('toggle', function (e) { var d = e.target; if (d.dataset && d.dataset.k) st.open[d.dataset.k] = d.open; }, true);
      }
    }).catch(function (e) { fail(el, e); });
  }

  var TITLES = { trades: 'Trade Network', h2h: 'Head-to-Head', fab: 'FAB & Sit/Start', players: 'Players', managers: 'Managers', records: 'Record Book' };
  W.DTFViews = {
    titles: TITLES,
    util: { jg: jg, names: names, injuries: injuries, esc: esc, f1: f1 },
    mount: function (el, view, L, sub) {
      ({ trades: function (e, l) { trades(e, l, sub); }, h2h: function (e, l) { h2h(e, l, sub); }, fab: function (e, l) { fab(e, l, sub); }, players: players, managers: managers, records: records }[view] || function (e) { e.innerHTML = '<p class="dim">Unknown view.</p>'; })(el, L);
    }
  };
})();
