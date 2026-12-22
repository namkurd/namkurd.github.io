// Every line the Rum Bowl Replay booth would say for a week's matchup reels, every cut, played straight through.
// node tools/vo_collect.js <base url> <week> [modes, default quick,q3] > lines.json   (tools/build_vo.py runs it against a local server)
const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2], week = process.argv[3], modes = process.argv[4] || 'quick,q3'; const b = await chromium.launch(); const all = new Map(); let ids = null, i = 0;
  const one = async (m) => {
    const pg = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
    await pg.route(u => /open-meteo|youtube|googlevideo|doubleclick|gstatic|google.com/.test(u.hostname), r => r.abort());   // league data from Sleeper yes; weather and video embeds no
    await pg.goto(`${base}/recap/matchup/?week=${week}&m=${m}&rr=1&vocollect=1&vomodes=${modes}`); await pg.waitForSelector('.rr-ch', { timeout: 60000 }); await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => { const x = window.__voRun(); return { x, lines: window.__voCollect }; });
    r.lines.forEach(([w, s]) => all.set(w + '|' + s, [w, s])); await pg.close(); return r.x;
  };
  const first = await one(''); ids = first.ids;
  for (const m of ids) { i++; await one(m); process.stderr.write(`matchup ${m}: ${all.size} lines so far\n`); }
  process.stdout.write(JSON.stringify({ week: first.week, lines: [...all.values()] }));
  await b.close();
})();
