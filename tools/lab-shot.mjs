// usage: node tools/lab-shot.mjs <roomId> out_prefix [extra "x,y,z,yaw,pitch"...]
// Renders a labs/offices room from its tour panorama position at the six level headings saved in _ref (90 degree
// horizontal view, 1600x1000 shape), for side-by-side comparison. Run through the GPU queue like room-shot.mjs.
import puppeteer from 'puppeteer-core';
const [, , rooms, prefix, ...extra] = process.argv;
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1040,650'] });
try {
  for (const room of rooms.split(',').filter(Boolean)) {
    const page = await browser.newPage(); await page.setViewport({ width: 1040, height: 650 });
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(room, '[' + m.type() + ']', m.text().slice(0, 900)); });
    page.on('pageerror', (e) => console.log(room, '[pageerror]', e.stack?.slice(0, 600) || e.message));
    await page.goto(`${process.env.URL || 'http://localhost:5173'}/interior.html?shot=1&room=${room}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    try { await page.waitForFunction('window.__ready === true', { timeout: 90000 }); } catch (e) { console.log(room, e.message); continue; }
    const views = extra.length ? extra.map((v) => v.split(',').map(Number)) : await page.evaluate(() => { let d = { eye: [0, 1.5, 0], tour: 0 }; window.__scene.traverse((o) => { if (o.userData.eye) d = o.userData; }); window.__camera.fov = 2 * Math.atan(0.625) * 180 / Math.PI; window.__camera.updateProjectionMatrix(); return [-60, 0, 60, 120, 180, -120].map((y) => [...d.eye, -(y + d.tour), 0]); });
    for (let i = 0; i < views.length; i++) { await page.evaluate((a) => window.__go(...a), views[i]); await new Promise((r) => setTimeout(r, 350)); await page.screenshot({ path: `${prefix}${rooms.includes(',') ? room + '-' : ''}${i}.jpg`, type: 'jpeg', quality: 88 }); }
    await new Promise((r) => setTimeout(r, 800));
    console.log(await page.evaluate(() => { let l; window.__scene.traverse((o) => { if (o.userData.lab) l = o.userData.lab; }); return JSON.stringify({ ...window.__info(), lab: l }); })); await page.close();
  }
} finally { await browser.close(); }
