// env: URL, UI=1 (keep the interface), EVAL (js run once after loading), Q (extra query, e.g. '&q=high')
// usage: node tools/shot.mjs out_prefix "x,y,z,yaw,pitch[,time]" ...   (or "place:Name[,time]")
import puppeteer from 'puppeteer-core';
const [, , prefix, ...views] = process.argv;
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1400,820'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 820 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[' + m.type() + ']', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto((process.env.URL || 'http://localhost:5173') + '/?shot=1' + (process.env.UI ? '' : '&ui=0') + (process.env.Q || ''), { waitUntil: 'load' });
// ready, or stop at once if the page reports that it could not build the scene
await page.waitForFunction(`window.__ready === true || !!document.querySelector('#log .err')`, { timeout: 400000 });
const failed = await page.evaluate(`document.querySelector('#log .err')?.textContent`);
if (failed) { console.log(failed); await browser.close(); process.exit(1); }
if (process.env.EVAL) await page.evaluate(process.env.EVAL);
let i = 0;
for (const view of views) {
  // "x,y,z,yaw,pitch[,time]|js" also runs js in the page, to compare settings within one load
  const [v, js] = view.split(/\|(.*)/s);
  const a = v.split(',');
  await page.evaluate((a) => {
    const t = ['day', 'evening', 'night'].includes(a[a.length - 1]) ? a.pop() : 'day';
    window.__time(t);
    window.__go(+a[0], +a[1], +a[2], +a[3], +a[4]);
  }, a);
  if (js) await page.evaluate(`(() => { ${js} })()`);
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: `${prefix}${i++}.jpg`, type: 'jpeg', quality: 80 });
}
const info = await page.evaluate(async () => {
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const f = () => { n++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
  return JSON.stringify({ fps: Math.round(n / 2), ...window.__info() });
});
console.log(info);
await browser.close();
