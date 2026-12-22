// Plays the chess courtyard with real mouse events, the way a visitor does. Needs `npm run dev`; exits 1 on failure.
// usage: node tools/chess-play.mjs [out_prefix]      env: URL, Q (extra query, e.g. '?time=day'), WIN=1 (then
// play a whole game with the engine at full strength for White, to see how games end and that a win is announced)
import puppeteer from 'puppeteer-core';
import { Position, Searcher, describeMove, moveName } from '../src/games/chess-engine.js';
const prefix = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', protocolTimeout: 600000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1400,820'] });
const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 820 });
let bad = 0; const check = (name, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, extra); if (!ok) bad++; };
const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errors.push(e.message + ' ' + e.stack?.split('\n')[1]));
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('bits-player-name', 'Tester'); } catch { /* no storage */ } window.__wins = 0; window.addEventListener('chess:won', () => window.__wins++); });
await page.goto((process.env.URL || 'http://localhost:5173') + '/' + (process.env.Q || ''), { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true || !!document.querySelector("#log .err")', { timeout: 500000 });
if (await page.$('#log .err')) { console.log(errors.join('\n')); await browser.close(); process.exit(1); }
if (await page.$('#enter')) await page.click('#enter'); await wait(300);
const deco = () => page.evaluate(() => { let a = 0; window.__scene.traverse((o) => { if (o.userData.chessDeco && o.visible) a++; }); return a; }), decoBefore = await deco();
await page.evaluate(() => document.querySelector('#gamesBtn').click()); await page.waitForSelector('#vpPlay', { visible: true }); await page.click('#vpPlay'); await wait(2500);

let n = 0; const shot = async () => { if (prefix) await page.screenshot({ path: `${prefix}${n++}.jpg`, type: 'jpeg', quality: 88 }); };
const status = () => page.$eval('#c3dStatus', (e) => e.textContent);
// what stands on each square, read from the pieces in the scene ("e4" style names)
const men = () => page.evaluate(() => Object.fromEntries(window.__scene.getObjectByName('Live3DChess').children.filter((o) => o.userData.rc && Math.abs(o.position.x) < 6).map((o) => ['abcdefgh'[o.userData.rc[1]] + (8 - o.userData.rc[0]), o.userData.code])));
const xy = (sq, y) => page.evaluate((c, r, y) => {
  const g = window.__scene.getObjectByName('Live3DChess'), S = 10.7 / 8, v = g.localToWorld(new THREE.Vector3((c - 3.5) * S, y, (r - 3.5) * S)).project(window.__camera);
  return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
}, 'abcdefgh'.indexOf(sq[0]), 8 - sq[1], y);
const click = async (sq, y = 0) => page.mouse.click(...await xy(sq, y));
const state = () => page.evaluate(() => window.__scene.getObjectByName('Live3DChess').userData.state());
const settle = async () => { await page.waitForFunction(() => { const s = window.__scene.getObjectByName('Live3DChess').userData.state(); return s.gameOver || (s.turn === 'w' && !s.thinking); }, { timeout: 30000 }); await wait(1100); };
await shot();

await click('e2', 0.5); await wait(350); check('click selects the pawn behind the king', /White to move/.test(await status())); await shot();
await click('e4'); await wait(200); let m = await men(); check('click-click moves e2-e4', m.e4 === 'wP' && !m.e2, await status()); check('the status says Black is thinking', /thinking/.test(await status()), await status()); check('a worker does the thinking', (await state()).worker); await settle(); check('Black replies', /^White/.test(await status()), await status());

{ const a = await xy('g1', 0.5), b = await xy('f3', 0); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await wait(60); await shot(); await page.mouse.up(); }
await wait(400); m = await men(); check('dragging moves Ng1-f3', m.f3 === 'wN' && !m.g1, await status()); await settle();

// piece and square clicked faster than a double click
{ const a = await xy('d2', 0.4), b = await xy('d3'); await page.mouse.click(...a, { clickCount: 1 }); await page.mouse.click(...b, { clickCount: 2 }); }
await wait(300); check('quick clicks never lock the pointer', await page.evaluate(() => !document.pointerLockElement)); m = await men(); check('quick clicks move d2-d3', m.d3 === 'wP' && !m.d2, await status()); await settle();

await click('a1', 0.4); await wait(150); check('a blocked piece says so', /no legal move|in check/.test(await status()), await status());
{ const before = JSON.stringify(await men()), a = await xy('b2', 0.4), b = await xy('b6'); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 5 }); await page.mouse.up(); await wait(400); const after = JSON.stringify(await men()); check('an illegal drop goes back', before === after, before === after ? '' : before + '\n' + after); }

// play on, taking whenever it is possible, to see captures
const taken = () => page.evaluate(() => window.__scene.getObjectByName('Live3DChess').children.filter((o) => o.userData.code && Math.abs(o.position.x) > 6).length);
const sq = (r, c) => 'abcdefgh'[c] + (8 - r), V = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
async function playMove(from, to) {
  await click(from, 0.15); await wait(200); let s = await state();
  if (!s.sel || sq(...s.sel) !== from) { await click(from, 0.6); await wait(200); s = await state(); }      // a taller piece stands in front: aim higher
  await click(to, 0); s = await state(); return s.moves.at(-1)?.startsWith(from + to) || s.moves.at(-2)?.startsWith(from + to);
}
for (let i = 0; i < 6 && !(await state()).gameOver; i++) {
  const s = await state(), L = new Position(s.fen).legal().map(describeMove).filter((d) => !d.promotion || d.promotion === 'Q').map((d) => ({ ...d, s: (d.capture ? V[s.board[d.capture[0]][d.capture[1]][1]] : 0) * 10 - (s.board[d.fr][d.fc][1] === 'K' ? 4 : 0) + d.fr - d.tr }));
  L.sort((p, q) => q.s - p.s); const from = sq(L[0].fr, L[0].fc), to = sq(L[0].tr, L[0].tc);
  check(`move ${from}-${to}`, await playMove(from, to), await status()); await settle(); const t = (await state()).lastThink; console.log('     Black:', JSON.stringify(t));
}
console.log('captured:', await taken()); await shot();
{ await page.mouse.move(120, 400); await page.mouse.down(); await page.mouse.move(420, 400, { steps: 8 }); await page.mouse.up(); await wait(1200); await shot(); await page.mouse.move(420, 400); await page.mouse.down(); await page.mouse.move(120, 400, { steps: 8 }); await page.mouse.up(); await wait(1200); }      // round to the side, and back to White's
await page.click('#c3dReset'); await wait(300); check('reset sets up 32 pieces', Object.keys(await men()).length === 32);
if (process.env.WIN) {
  const p = new Position(), brain = new Searcher(20), thinks = []; let s = await state();
  while (!s.gameOver) {
    const m = brain.think(p, { ms: 2500 }).move, d = describeMove(m), name = moveName(m); p.make(m);
    if (!(await playMove(sq(d.fr, d.fc), sq(d.tr, d.tc)))) { check(`playing ${name}`, false, await status() + ' ' + (await state()).fen); break; }
    await settle(); s = await state(); if (s.moves.length % 2 === 0) { p.make(p.find(s.moves.at(-1))); thinks.push(s.lastThink); }
    if (p.fen() !== s.fen) { check('page and tool agree', false, `${p.fen()} | ${s.fen}`); break; }
  }
  await wait(1200); await shot(); await wait(1500); await shot(); await page.evaluate(() => { const d = document.querySelector('#rewardDialog'); if (d?.open) { console.log('reward shown'); d.close(); } }); const wins = await page.evaluate(() => window.__wins), won = s.result === 'checkmate' && s.turn === 'b';
  console.log(s.moves.join(' ')); console.log('ended:', s.result, '|', await status(), `| ${s.moves.length} half-moves, Black's depth ${Math.min(...thinks.map((t) => t.depth))}..${Math.max(...thinks.map((t) => t.depth))}, slowest ${Math.round(Math.max(...thinks.map((t) => t.ms || 0)))} ms`);
  check('chess:won fired once for a win and never otherwise', wins === (won ? 1 : 0), `${wins}`);
}
await page.click('#c3dExit'); await wait(300); check('leaving restores the display set', decoBefore > 0 && await deco() === decoBefore && await page.evaluate(() => !window.__scene.getObjectByName('Live3DChess')), `${decoBefore}`);
check('no page errors', !errors.length, errors.join('\n')); await browser.close(); process.exit(bad ? 1 : 0);
