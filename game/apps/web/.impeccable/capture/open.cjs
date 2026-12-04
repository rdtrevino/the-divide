const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.goto('http://127.0.0.1:8787/'); await p.fill('input >> nth=0', 'Op'+Math.floor(Math.random()*9999));
  await p.click('text=Start a new table'); await p.waitForSelector('text=Add a bot');
  for (let i = 0; i < 3; i++) { await p.locator('text=Add a bot').first().click(); await p.waitForTimeout(300); }
  await p.click('text=Start the game'); await p.waitForSelector('.prompt.yours', { timeout: 60000 });
  await p.locator('.opp-toggle').tap(); await p.waitForTimeout(600);
  await p.screenshot({ path: process.argv[2] || 'open.png', fullPage: true }); await b.close();
})();
