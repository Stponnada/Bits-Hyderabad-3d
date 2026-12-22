// npm run dev, then node tools/monsoon.mjs /tmp/monsoon
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true, args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({width:1400,height:820});
  const errors = [];
  page.on('pageerror', e=>{console.error(e); errors.push(e.message);});
  page.on('console', m=>{if(['error','warning'].includes(m.type())) {
    console.log(m.text().slice(0,1400)); if(m.type()==='error') errors.push(m.text().slice(0,300));
  }});
  const wait = ms=>new Promise(r=>setTimeout(r,ms));
  const shot = async id=>{
    await wait(900);
    if(process.argv[2]) await page.screenshot({path:process.argv[2]+id+'.jpg',quality:90});
    console.log(id, await page.evaluate(()=>[__where(),__info().fps,window.__sound?.state]));
  };
  await page.goto((process.env.URL || 'http://localhost:5173')+'/?place=Main%20Gate&q='+(process.env.QUALITY || 'medium'),{timeout:90000});
  await page.waitForFunction(()=>window.__ready || document.querySelector('#log .err'),{timeout:360000});
  assert.equal(await page.evaluate(()=>document.querySelector('#log .err')?.textContent),undefined);
  await shot('title'); await page.keyboard.press('Enter'); await shot('gate');
  const hide = () => page.keyboard.press('h');
  await hide();
  await page.keyboard.down('w');
  await page.waitForFunction(()=>__where().z>-406,{timeout:30000});
  await page.keyboard.up('w'); await shot('walk'); await hide();
  assert.equal(await page.evaluate(()=>window.__sound?.state),'running');
  await page.click('#soundSwitch'); await shot('mute');
  assert.equal(await page.evaluate(()=>__sound.state),'suspended');
  await page.click('#soundSwitch');
  await page.click('#nextStop');
  await hide(); await shot('drive');
  if (!process.env.QUALITY) {
    await page.evaluate(()=>__quality('low')); await shot('low');
    await page.evaluate(()=>__quality('high')); await shot('high');
  }
  await hide(); await page.click('#nextStop'); await hide(); await shot('lawn');
  await page.keyboard.press('t'); await shot('blue'); await hide();
  await page.click('#nextStop'); await hide(); await shot('library'); await hide();
  await page.keyboard.down('w');
  await page.waitForFunction(()=>__where().z < -221,{timeout:30000});
  await page.keyboard.up('w');
  await shot('door');
  await page.keyboard.press('e'); await page.waitForFunction(()=>document.body.classList.contains('inside'),{timeout:45000});
  await wait(1500); await shot('inside');
  assert.equal(await page.evaluate(()=>document.body.classList.contains('inside')),true);
  await page.keyboard.press('x'); await wait(1100);
  assert.equal(await page.evaluate(()=>document.body.classList.contains('inside')),false);
  await page.keyboard.press('i');
  await page.locator('::-p-text(Settings)').click();
  await page.locator('::-p-text(Clear)').click();
  await page.keyboard.press('Escape'); await shot('dry');
  await page.keyboard.press('f'); await shot('fly');
  assert.equal(await page.evaluate(()=>__where().mode),'fly');
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
