// usage: node tools/room-shot.mjs <roomId> out_prefix ["x,y,z,yaw,pitch[,time]" | "spawn[,time]"] ...
// Standalone render of one interior (interior.html); no campus build. Through the GPU queue:
//   ../_shot.sh $PWD <port> room-shot.mjs library shots/lib "0,1.6,3,0,-5" "0,1.6,-3,180,-5,night"
// env FOV=90 for a wide view; EVAL='...' runs in the page first.
import puppeteer from 'puppeteer-core';
const [, , room, prefix, ...views] = process.argv;
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1400,820'],
});
try {
  const page = await browser.newPage(); let failed = false;
  await page.setViewport({ width: 1400, height: 820 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[' + m.type() + ']', m.text().slice(0, 1500)); });
  page.on('pageerror', (e) => { failed = true; console.log('[pageerror]', e.stack?.slice(0, 900) || e.message); });
  await page.goto(`${process.env.URL || 'http://localhost:5173'}/interior.html?shot=1&room=${room}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 150000 }).catch((e) => { throw new Error((failed ? 'page error: ' : '') + e.message); });
  if (process.env.FOV) await page.evaluate((f) => { window.__camera.fov = f; window.__camera.updateProjectionMatrix(); }, +process.env.FOV);
  if (process.env.EVAL) await page.evaluate(process.env.EVAL);
  let i = 0;
  for (const v of views.length ? views : ['spawn']) {
    await page.evaluate((a) => {
      window.__time(['day', 'evening', 'night'].includes(a[a.length - 1]) ? a.pop() : 'day');
      if (a[0] === 'spawn') window.__spawn(); else window.__go(+a[0], +a[1], +a[2], +a[3], +(a[4] || 0));
    }, v.split(','));
    await new Promise((r) => setTimeout(r, 900));
    await page.screenshot({ path: `${prefix}${i++}.jpg`, type: 'jpeg', quality: 85 });
  }
  await new Promise((r) => setTimeout(r, 1500));
  console.log(await page.evaluate(() => JSON.stringify(window.__info())));
} finally { await browser.close(); }
