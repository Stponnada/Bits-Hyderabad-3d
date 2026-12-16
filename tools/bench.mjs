// usage: QS=low,medium,high node tools/bench.mjs "x,y,z,yaw,pitch[,time]" ...  -> GPU-synchronised frame time per quality tier
import puppeteer from 'puppeteer-core';
const views = process.argv.slice(2), tiers = (process.env.QS || 'low,medium,high').split(',');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1400,820'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 820, deviceScaleFactor: +(process.env.DPR || 1) });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto((process.env.URL || 'http://localhost:5173') + '/?shot=1&ui=0' + (process.env.Q || ''), { waitUntil: 'load' });
// ready, or stop at once if the page reports that it could not build the scene
await page.waitForFunction(`window.__ready === true || !!document.querySelector('#log .err')`, { timeout: 400000 });
const failed = await page.evaluate(`document.querySelector('#log .err')?.textContent`);
if (failed) { console.log(failed); await browser.close(); process.exit(1); }
for (const q of tiers) {
  await page.evaluate((q) => window.__quality(q), q);
  for (const v of views) {
    const a = v.split(','), t = ['day', 'evening', 'night'].includes(a.at(-1)) ? a.pop() : 'day';
    const r = await page.evaluate(async (a, t) => {
      window.__time(t); window.__go(...a); await new Promise((r) => setTimeout(r, 2500));
      const b = window.__bench(24), i = window.__info(); return { ...b, tris: i.tris, calls: i.calls };
    }, a.map(Number), t);
    console.log(`${q.padEnd(7)} ${v.padEnd(34)} median ${r.median} ms  best ${r.best} ms  ${(r.tris / 1e6).toFixed(2)}M tris  ${r.calls} calls`);
  }
}
await browser.close();
