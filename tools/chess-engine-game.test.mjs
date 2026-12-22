// The live courtyard game without a browser: real pointer events through the real camera, a stand-in canvas and HUD,
// and a stand-in worker that runs the real engine. node --test tools/chess-engine-game.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { startChess3D, squareToLocal } from '../src/games/chess3d.js';
import { Position, Searcher, chooseMove, moveName } from '../src/games/chess-engine.js';

const W = 1400, H = 820, tick = (ms) => new Promise((r) => setTimeout(r, ms));
class Canvas extends EventTarget { style = {}; getBoundingClientRect() { return { left: 0, top: 0, width: W, height: H }; } setPointerCapture() {} }
const element = () => ({ textContent: '', onclick: null, blur() {} });
globalThis.window = new EventTarget();
let wins = 0; window.addEventListener('chess:won', () => wins++);

const workers = [];
class GoodWorker {      // answers with `script` moves first, then with the engine
  constructor() { this.dead = false; this.asked = []; workers.push(this); }
  terminate() { this.dead = true; }
  postMessage(q) {
    this.asked.push(q); const p = new Position(q.fen); for (const u of q.moves) p.make(p.find(u));
    const move = GoodWorker.script.length ? GoodWorker.script.shift() : moveName(chooseMove(p, new Searcher(12), { thinkMs: 60, maxDepth: 3, endgameDepth: 0, varietyCp: 0, bookPlies: 0 }).move);
    if (move !== 'silence') setTimeout(() => this.onmessage({ data: { id: q.id, move } }), GoodWorker.delay);
  }
}
GoodWorker.script = []; GoodWorker.delay = 5;

function start(fen, { Worker = GoodWorker, script = [] } = {}) {
  globalThis.Worker = Worker; if (!Worker) delete globalThis.Worker;
  GoodWorker.script = [...script]; workers.length = 0; wins = 0;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, W / H, 0.3, 200), canvas = new Canvas(), parts = {};
  const hudEl = { hidden: true, innerHTML: '', querySelector: (id) => (parts[id] ||= element()) };
  const game = startChess3D({ scene, camera, renderer: { domElement: canvas }, hudEl, match: { role: 'solo', game: 'chess', hostName: 'Tester', fen }, onExit() {} });
  const run = (s) => { for (let i = 0; i < s * 60; i++) game.update(1 / 60); }; run(5);
  const group = scene.getObjectByName('Live3DChess'), at = (q) => [8 - q[1], 'abcdefgh'.indexOf(q[0])];
  const send = (type, q, y) => {
    const [x, z] = squareToLocal(...at(q)), v = group.localToWorld(new THREE.Vector3(x, y, z)).project(camera);
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: (v.x + 1) / 2 * W, clientY: (1 - v.y) / 2 * H }));
  };
  const click = (q, y = 0) => { send('pointerdown', q, y); send('pointerup', q, y); };
  const men = () => Object.fromEntries(group.children.filter((o) => o.userData.rc).map((o) => ['abcdefgh'[o.userData.rc[1]] + (8 - o.userData.rc[0]), o.userData.code]));
  const agrees = () => { const m = men(), b = game.state.board; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) assert.equal(m['abcdefgh'[c] + (8 - r)] ?? null, b[r][c], `piece in the scene on ${'abcdefgh'[c]}${8 - r}`); };
  return { game, group, run, men, agrees, parts, scene, status: () => parts['#c3dStatus'].textContent,
    move(a, b) { click(a, 0.1); click(b); run(3); agrees(); },
    async reply() { for (let i = 0; i < 300 && game.state.thinking; i++) await tick(20); assert.ok(!game.state.thinking, 'Black answered'); run(3); agrees(); },
    beside: () => group.children.filter((o) => o.userData.code && !o.userData.rc) };
}

test('a move, the thinking status, a natural pause and a reply', async () => {
  const g = start(); assert.match(g.status(), /^White to move/);
  const t = performance.now(); g.move('e2', 'e4'); assert.match(g.status(), /thinking/);
  await g.reply(); assert.ok(performance.now() - t > 850, 'not instantly'); assert.match(g.status(), /^White to move/); assert.equal(g.game.state.moves.length, 2); g.game.destroy();
  assert.ok(workers.every((w) => w.dead)); assert.ok(!g.scene.getObjectByName('Live3DChess'));
});

test('White takes en passant and the pawn beside leaves the board', async () => {
  const g = start('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', { script: ['d7d5'] }); await g.reply(); assert.equal(g.men().d5, 'bP');
  g.move('e5', 'd6'); assert.equal(g.men().d6, 'wP'); assert.ok(!g.men().d5 && !g.men().e5); assert.equal(g.beside().length, 1); assert.equal(g.beside()[0].userData.code, 'bP'); assert.ok(Math.abs(g.beside()[0].position.x) > 6, 'it stands beside the board'); g.game.destroy();
});
test('Black takes en passant too', async () => {
  const g = start('4k3/8/8/8/3p4/8/4P3/6K1 w - - 0 1', { script: ['d4e3'] }); g.move('e2', 'e4'); await g.reply();
  assert.equal(g.men().e3, 'bP'); assert.ok(!g.men().e4); assert.equal(g.beside().length, 1); g.game.destroy();
});
test('castling moves the rook; pawns are queened, and Black may promote to a knight', async () => {
  const g = start('4k3/P7/8/8/8/8/p7/4K2R w K - 0 1', { script: ['a2a1n'] }); g.move('e1', 'g1'); assert.equal(g.men().f1, 'wR'); assert.equal(g.men().g1, 'wK');
  await g.reply(); assert.equal(g.men().a1, 'bN'); g.move('a7', 'a8'); assert.equal(g.men().a8, 'wQ'); g.game.destroy();
});

test('checkmate by the visitor is announced exactly once per game', async () => {
  const g = start('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'); g.move('a1', 'a8'); assert.equal(g.status(), 'Checkmate! You win!'); assert.equal(wins, 1);
  g.move('a8', 'a7'); g.run(5); assert.equal(wins, 1); assert.equal(g.game.state.result, 'checkmate');
  g.parts['#c3dReset'].onclick({ currentTarget: element() }); g.run(1); assert.equal(wins, 1); g.move('a1', 'a8'); assert.equal(wins, 2, 'a second game counts again'); g.game.destroy(); assert.equal(wins, 2);
});
test('losing, and each kind of draw, says what happened and wins nothing', async () => {
  let g = start('r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', { script: ['a8a1'] }); await g.reply(); assert.match(g.status(), /^Checkmate: Black wins/); assert.equal(wins, 0); g.game.destroy();
  for (const [fen, a, b, says] of [
    ['7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', 'f2', 'f7', /stalemate: Black/],
    ['7k/8/8/8/8/8/6p1/6K1 w - - 0 1', 'g1', 'g2', /enough pieces/],
    ['4k3/8/8/8/8/8/8/R3K3 w - - 99 80', 'a1', 'a2', /fifty moves/],
  ]) { g = start(fen); g.move(a, b); assert.match(g.status(), says); assert.ok(g.game.state.gameOver); assert.equal(wins, 0); g.game.destroy(); }
  g = start(undefined, { script: ['g8f6', 'f6g8', 'g8f6', 'f6g8'] });
  for (const [a, b] of [['g1', 'f3'], ['f3', 'g1'], ['g1', 'f3'], ['f3', 'g1']]) { assert.ok(!g.game.state.gameOver); g.move(a, b); await g.reply(); }
  assert.match(g.status(), /three times/); assert.equal(wins, 0); g.game.destroy();
});

test('reset while Black is thinking drops the late answer; so does leaving', async () => {
  GoodWorker.delay = 60; const g = start(); g.move('e2', 'e4'); const first = workers.at(-1); assert.ok(g.game.state.thinking);
  g.parts['#c3dReset'].onclick({ currentTarget: element() }); assert.ok(first.dead); assert.ok(!g.game.state.thinking);
  await tick(1600); g.run(1); assert.equal(g.game.state.moves.length, 0); assert.equal(Object.keys(g.men()).length, 32);
  g.move('d2', 'd4'); await g.reply(); assert.equal(g.game.state.moves.length, 2);
  g.move('g1', 'f3'); g.game.destroy(); await tick(1600); assert.equal(g.game.state.moves.length, 3); assert.ok(workers.every((w) => w.dead)); GoodWorker.delay = 5;
});
test('without a working worker the page plays on by itself', async () => {
  const warn = console.warn; console.warn = () => {};
  class Broken { terminate() {} postMessage() { setTimeout(() => this.onerror({ message: 'blocked' }), 5); } }
  class Confused { terminate() {} postMessage(q) { setTimeout(() => this.onmessage({ data: { id: q.id, error: 'oops' } }), 5); } }
  for (const Worker of [null, Broken, Confused]) { const g = start(undefined, { Worker }); for (const [a, b] of [['e2', 'e4'], ['a2', 'a3']]) { g.move(a, b); await g.reply(); } assert.equal(g.game.state.moves.length, 4); assert.ok(!g.game.state.worker); g.game.destroy(); }
  console.warn = warn;
});
