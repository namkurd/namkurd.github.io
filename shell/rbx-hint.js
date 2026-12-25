/* The Rum Bowl switch (My Team's "Rum Bowl", Rumble Central's "Rum Bowl") is on by default. Until a manager first taps it, it has a faint, slow glow so they notice it can be switched; after the first tap (or a week) the glow is gone and the choice is theirs. */
(function () {
  var K1 = 'dtf.rbx.seen', K0 = 'dtf.rbx.first';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  if (ls('dtf.rbx') !== null || ls('dtf.rbx.mt') !== null) ls(K1, '1');   // already chose once, before this existed
  var first = +ls(K0) || 0; if (!first) { first = Date.now(); ls(K0, String(first)); }
  var st = document.createElement('style');
  st.textContent = '@keyframes rbxhint{0%,100%{box-shadow:0 0 0 0 rgba(74,163,255,0)}50%{box-shadow:0 0 9px 2px rgba(74,163,255,.5)}}html.rbx-hint #rbt,html.rbx-hint #mu-rb{animation:rbxhint 3s ease-in-out infinite}@media (prefers-reduced-motion:reduce){html.rbx-hint #rbt,html.rbx-hint #mu-rb{animation:none;box-shadow:0 0 8px 1px rgba(74,163,255,.4)}}';
  document.head.appendChild(st);
  if (!ls(K1) && Date.now() - first < 7 * 864e5) document.documentElement.classList.add('rbx-hint');
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#rbt, #mu-rb')) { ls(K1, '1'); document.documentElement.classList.remove('rbx-hint'); } }, true);
})();
