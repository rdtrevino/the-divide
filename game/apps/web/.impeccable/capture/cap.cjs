// Live table captures for finish reviews. Run from a scratch folder with the dev server up (npm run dev in game/).
// node cap.cjs <outdir> <tag> <w> <h>   (env: STEPS=n shots, END=1 also plays on and shoots the end)
// Shots go to <outdir>/<tag>-NN.png; phone sizes (<600 wide) use touch. A big card in a corner is the hover preview.
// usage: node cap.cjs <outdir> <tag> [w h] [advanced]
const { chromium } = require('playwright');
const [out, tag, W = 1440, H = 900] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const mob = +W < 600; const p = await (await b.newContext({ viewport: { width: +W, height: +H }, isMobile: mob, hasTouch: mob })).newPage();
  await p.goto('http://127.0.0.1:8787/');
  await p.fill('input >> nth=0', 'Robin'+Math.floor(Math.random()*9999));
  await p.click('text=Start a new table');
  await p.waitForSelector('text=Add a bot');
  for (let i = 0; i < 3; i++) { const bt = p.locator('text=Add a bot').first(); if (await bt.count()) { await bt.click(); await p.waitForTimeout(300); } }
  const adv = p.locator('text=Advanced'); if (process.argv[6] && await adv.count()) await adv.first().click();
  await p.click('text=Start the game');
  await p.waitForSelector('.prompt', { timeout: 15000 });
  const snap = async (n) => { await p.mouse.move(5,5); await p.mouse.move(7,6); await p.waitForTimeout(250);  await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${tag}-${n}.png`, fullPage: !!process.env.FULL }); console.log('shot', n, await p.locator('.prompt-text').first().innerText().catch(()=>'')); };
  for (let step = 0; step < +(process.env.STEPS||14); step++) {
    await p.waitForSelector('.prompt.yours, .evening-foot button', { timeout: 60000 }).catch(()=>{});
    await p.waitForTimeout(600);
    await snap(String(step).padStart(2,'0'));
    if (await p.locator('.evening-foot').count()) { const nb = p.locator('.evening-foot button'); if (await nb.count()) await nb.click(); continue; }
    const sel = p.locator('.card.selectable').first();
    if (await sel.count()) { await (mob ? sel.tap() : sel.click()); await p.waitForTimeout(300); console.log('  after click:', await p.locator('.prompt-opts .confirm').innerText().catch(()=>'-'), await sel.evaluate(e=>e.className+' in '+e.parentElement.className).catch(()=>'gone')); const c = p.locator('.prompt-opts .confirm'); if (await c.count() && await c.isVisible() && await c.isEnabled()) await c.click(); await p.waitForTimeout(500); continue; }
    const ab = p.locator('.prompt-opts button:not(:disabled):not(.confirm)').first();
    if (await ab.count()) { await (mob ? ab.tap() : ab.click()); await p.waitForTimeout(300); }
    const cf = p.locator('.prompt-opts .confirm'); if (await cf.count() && await cf.isVisible() && await cf.isEnabled()) await cf.click();
    await p.waitForTimeout(500);
  }
  if (process.env.END) { for (let i = 0; i < 60 && !(await p.locator('.result-table').count()); i++) { if (await p.locator('.prompt.yours').count()) { const sel = p.locator('.card.selectable').first(); if (await sel.count()) { await sel.click().catch(()=>{}); await p.waitForTimeout(200); const c = p.locator('.prompt-opts .confirm'); if (await c.count() && await c.isEnabled()) await c.click(); } else { const ab = p.locator('.prompt-opts button:not(:disabled):not(.confirm)').first(); if (await ab.count()) await ab.click().catch(()=>{}); } } await p.waitForTimeout(1500); } await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${tag}-end.png` }); }
  await b.close();
})();
