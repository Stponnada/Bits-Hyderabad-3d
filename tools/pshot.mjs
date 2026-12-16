// preview shots: node tools/pshot.mjs scene prefix "x,y,z,yaw,pitch,fov,time" ...
import puppeteer from 'puppeteer-core';
let [, , s, prefix, ...views] = process.argv;
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1440,900'] });
const page = await browser.newPage(); const [w, h] = (process.env.SIZE || '1440x900').split('x').map(Number);
await page.setViewport({ width: w, height: h });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[' + m.type() + ']', m.text().slice(0, 900)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.slice(0, 500)));
const open = async (s) => { await page.goto(process.env.URL + '/preview.html?s=' + s, { waitUntil: 'load' }); await page.waitForFunction('window.__ready === true', { timeout: 120000 }); };
await open(s);
let i = 0;
for (const v of views) {
  if (v[0] === '@') { const [a, b] = v.slice(1).split(' '); prefix = b; i = 0; await open(a); continue; }
  const a = v.split(','); const t = ['day', 'evening', 'night'].includes(a[a.length - 1]) ? a.pop() : 'day';
  await page.evaluate((a, t) => { window.__time(t); window.__go(...a.map(Number)); }, a, t);
  await new Promise((r) => setTimeout(r, 900)); await page.screenshot({ path: `${prefix}${i++}.jpg`, type: 'jpeg', quality: 85 });
  console.log(v, JSON.stringify(await page.evaluate(() => window.__info())));
}
await browser.close();
