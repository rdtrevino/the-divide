// plays to Judgment Day, captures its prompt at desktop and phone
const { chromium } = require('playwright');
const [W, H, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const mob = +W < 600;
  const p = await (await b.newContext({ viewport: { width: +W, height: +H }, isMobile: mob, hasTouch: mob })).newPage();
  await p.goto('http://127.0.0.1:8787/'); await p.fill('input >> nth=0', 'Jd'+Math.floor(Math.random()*9999));
  await p.click('text=Start a new table'); await p.waitForSelector('text=Add a bot');
  for (let i = 0; i < 3; i++) { await p.locator('text=Add a bot').first().click(); await p.waitForTimeout(300); }
  await p.click('text=Start the game');
  for (let i = 0; i < 200; i++) {
    await p.waitForSelector('.prompt.yours', { timeout: 60000 }); await p.waitForTimeout(400);
    const t = await p.locator('.prompt-text').first().innerText();
    if (t.startsWith('Judgment Day')) { await p.mouse.move(5,5); await p.mouse.move(7,6); await p.waitForTimeout(300); await p.evaluate(()=>scrollTo(0,0)); await p.screenshot({ path: out + '-a.png' }); const c = p.locator('.chip-opt').nth(3); await (mob? c.tap() : c.click()); await p.waitForTimeout(400); await p.evaluate(()=>scrollTo(0,0)); await p.screenshot({ path: out + '-b.png' }); break; }
    const sel = p.locator('.card.selectable').first();
    if (await sel.count()) { await sel.dispatchEvent('click'); await p.waitForTimeout(200); const c = p.locator('.prompt-opts .confirm'); if (await c.count() && await c.isEnabled()) await c.dispatchEvent('click'); }
    else { const ab = p.locator('.prompt-opts button:not(:disabled):not(.confirm)').first(); if (await ab.count()) await ab.dispatchEvent('click'); }
    await p.waitForTimeout(300);
  }
  await b.close();
})();
