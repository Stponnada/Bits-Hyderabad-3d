// The playable set in the New Academic Block courtyard. It stands on the real board built by nab.js, takes the
// place of the decorative set while a game is on, and is played with the mouse or a finger: click a piece and
// then a square, or drag it there. Dragging anywhere else turns the view, the wheel moves it closer.

import * as THREE from 'three';
import { CHESS_ORIGIN, CHESS_BOARD, CHESS_BACK_RANK, chessPieceGeometry, chessPieceMaterial } from '../nab.js';
import { Position, START_FEN, STRENGTH, Searcher, chooseMove, describeMove, moveName } from './chess-engine.js';

const NAME = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
const SQ = CHESS_BOARD.size / 8;

const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

export function initialBoard() {
  const back = CHESS_BACK_RANK;
  const b = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    b[0][c] = 'b' + back[c]; b[1][c] = 'bP';
    b[6][c] = 'wP'; b[7][c] = 'w' + back[c];
  }
  return b;
}

// The rules live in chess-engine.js, so the board and the opponent can never disagree. These read a plain 8 x 8 board;
// `ep` is the square [r, c] a pawn has just jumped over, if any. Promotion is always to a queen here, so it is listed once.
let scratch = null;
function movesOn(b, col, castling, ep) {
  scratch ||= new Position(); scratch.loadBoard(b, col, castling, ep);
  return scratch.legal().map(describeMove).filter((m) => !m.promotion || m.promotion === 'Q');
}
export function legalMoves(b, r, c, castling, ep = null) {
  return b[r][c] ? movesOn(b, b[r][c][0], castling, ep).filter((m) => m.fr === r && m.fc === c).map((m) => [m.tr, m.tc]) : [];
}
export const allLegalMoves = (b, col, castling, ep = null) => movesOn(b, col, castling, ep).map(({ fr, fc, tr, tc }) => ({ fr, fc, tr, tc }));

/**
 * Decide what a click means. `line` is every square the pointer passes over, front to back: the pieces under it and
 * then the square of the board itself. Tall pieces stand in front of the ones behind them (from White's side the king
 * hides the e-pawn), so a piece that cannot move never swallows a click meant for something behind it, and neither does
 * the selected piece when it covers a square it can go to. `again`: the pointer has not moved since it was selected.
 * Returns { type: 'move' | 'select' | 'own' | 'blocked' | 'none', at }.
 */
export function resolveClick(board, line, { color, sel = null, hints = [], castling, ep = null, again = false }) {
  const is = (a, b) => a && a[0] === b[0] && a[1] === b[1];
  let blocked = null, own = null;
  for (const at of line) {
    if (is(sel, at)) { own = { type: 'own', at }; if (again) return own; continue; }
    if (sel && hints.some((h) => is(h, at))) return { type: 'move', at };
    if (own || board[at[0]][at[1]]?.[0] !== color) continue;
    if (legalMoves(board, at[0], at[1], castling, ep).length) return { type: 'select', at };
    blocked ||= at;
  }
  if (own) return own;
  return blocked ? { type: 'blocked', at: blocked } : { type: 'none', at: null };
}
/** Square centre in board space (x along the files, z along the ranks) and back again. White sits at +z. */
export const squareToLocal = (r, c) => [(c - 3.5) * SQ, (r - 3.5) * SQ];
export const localToSquare = (x, z) => { const r = Math.floor(z / SQ + 4), c = Math.floor(x / SQ + 4); return inBounds(r, c) ? [r, c] : null; };

const ease = (k) => k * k * (3 - 2 * k);
const UP = new THREE.Vector3(0, 1, 0);

const DRAWS = {
  stalemate: (turn) => (turn === 'w' ? 'Draw by stalemate: you have no legal move' : 'Draw by stalemate: Black has no legal move'),
  threefold: () => 'Draw: the same position came up three times',
  fifty: () => 'Draw: fifty moves without a capture or a pawn move',
  material: () => 'Draw: neither side has enough pieces left to mate',
};
const REPLY_MS = 900, REPLY_SPREAD = 400;     // Black never answers sooner than this after your move
const WATCHDOG_MS = STRENGTH.thinkMs + 9000;  // a worker silent for this long has failed
const PAGE_THINK_MS = 150;                    // without a worker the page itself thinks, briefly

/** A game against the engine; the visitor is White. Dispatches 'chess:won' on window when they checkmate it. */
export function startChess3D({ scene, camera, renderer, hudEl, match = {}, onExit }) {
  const { C, U, D } = CHESS_ORIGIN, canvas = renderer.domElement;
  const ang = Math.atan2(U[1], U[0]), boardY = -D + CHESS_BOARD.top;
  const home = { position: camera.position.clone(), quaternion: camera.quaternion.clone() };

  // the set that usually stands here steps aside; sun shadows are only redrawn on request
  const hiddenDeco = [], suns = [];
  scene.traverse((o) => {
    if (o.userData?.chessDeco && o.visible) { o.visible = false; hiddenDeco.push(o); }
    if (o.isDirectionalLight && o.castShadow) suns.push(o);
  });
  const redrawShadows = () => { for (const l of suns) l.shadow.needsUpdate = true; };

  // board space: x along the files, z towards White, y up from the top of the tiles
  const group = new THREE.Group(); group.name = 'Live3DChess';
  group.position.set(C[0], boardY, C[1]); group.rotation.y = -ang; group.updateMatrixWorld(true); scene.add(group);

  // ---- markers, drawn over the tiles
  const owned = [], keep = (o) => { owned.push(o); return o; };
  const flat = (geo) => keep(geo.rotateX(-Math.PI / 2));
  const frame = new THREE.Shape(), q = SQ * 0.47, w = 0.075; frame.moveTo(-q, -q); frame.lineTo(q, -q); frame.lineTo(q, q); frame.lineTo(-q, q); frame.closePath();
  const inner = new THREE.Path(); inner.moveTo(-q + w, -q + w); inner.lineTo(-q + w, q - w); inner.lineTo(q - w, q - w); inner.lineTo(q - w, -q + w); inner.closePath(); frame.holes.push(inner);
  const GEO = { frame: flat(new THREE.ShapeGeometry(frame)), fill: flat(new THREE.PlaneGeometry(SQ * 0.94, SQ * 0.94)), dot: flat(new THREE.CircleGeometry(0.2, 32)), ring: flat(new THREE.RingGeometry(0.47, 0.58, 40)), blob: flat(new THREE.PlaneGeometry(1, 1)) };
  const paint = (color, opacity) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const INK = { sel: paint('#38bdf8', 0.95), selFill: paint('#38bdf8', 0.3), hint: paint('#34d36f', 0.92), cap: paint('#ff5a4d', 0.95), last: paint('#f5c542', 0.3), hover: paint('#ffffff', 0.75), check: paint('#ff3b30', 0.5) };
  const marks = new THREE.Group(), hoverMark = new THREE.Mesh(GEO.frame, INK.hover); hoverMark.visible = false; hoverMark.position.y = 0.016; group.add(marks, hoverMark);
  const mark = (geo, ink, [r, c], y = 0.012) => { const m = new THREE.Mesh(geo, ink), [x, z] = squareToLocal(r, c); m.position.set(x, y, z); m.renderOrder = 3; marks.add(m); };

  // soft contact shadow that travels with each piece
  const blobMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vP; void main() { float d = length(vP); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * pow(max(0.0, 1.0 - d), 1.3)); }',
  }));

  // ---- pieces
  const pieces = new Map();        // "r,c" -> group; userData: { rc, code, blob }
  const fallen = [], anims = [];
  const key = (r, c) => `${r},${c}`;
  function makePiece(code) {
    const g = new THREE.Group(), body = new THREE.Mesh(chessPieceGeometry(code[1]), chessPieceMaterial(code[0])), blob = new THREE.Mesh(GEO.blob, blobMat);
    if (code[0] === 'b') body.rotation.y = Math.PI;
    body.castShadow = body.receiveShadow = true; const s = body.geometry.boundingBox.max.x * 3.3; blob.scale.set(s, 1, s); blob.position.y = 0.006; blob.renderOrder = 2;
    g.add(body); g.userData = { code, body, blob }; group.add(g, blob); return g;
  }
  const drop = (g) => { group.remove(g, g.userData.blob); };
  function put(g, r, c) { const [x, z] = squareToLocal(r, c); g.userData.rc = [r, c]; g.position.set(x, 0, z); pieces.set(key(r, c), g); }
  const animate = (g, to, o = {}) => { for (let i = anims.length - 1; i >= 0; i--) if (anims[i].g === g) anims.splice(i, 1); anims.push({ g, from: g.position.clone(), to, t: -(o.delay || 0), dur: 0.42, lift: 0, ...o }); };

  // a puff of dust where a piece lands
  const DUST = 36, dustPos = new Float32Array(DUST * 3).fill(-50), dustVel = new Float32Array(DUST * 3), dustGeo = keep(new THREE.BufferGeometry()); let dustT = 9, sparks = 0;
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = keep(new THREE.PointsMaterial({ color: '#e9ddc6', size: 0.09, transparent: true, opacity: 0, depthWrite: false })), dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; dust.visible = false; group.add(dust);
  function puff(x, z, power) {
    for (let i = 0; i < DUST; i++) { const a = (i / DUST) * 6.283 + Math.random(), v = (0.5 + Math.random()) * power; dustPos.set([x + Math.cos(a) * 0.36, 0.05, z + Math.sin(a) * 0.36], i * 3); dustVel.set([Math.cos(a) * v, 0.5 + Math.random() * power, Math.sin(a) * v], i * 3); }
    dustT = 0; sparks = power; dust.visible = true;
  }

  // ---- the game
  const myColor = 'w', startFen = match.fen || START_FEN, colourName = (c) => (c === 'w' ? 'White' : 'Black');      // match.fen: tests start from other positions
  const rules = new Position(startFen);
  let board, turn, castling, ep, sel, hints, lastMove, played, gameOver, result, checked;
  const readRules = () => { board = rules.rows(); turn = 'wb'[rules.side]; castling = rules.rights; ep = rules.epSquare; checked = rules.inCheck(); };

  hudEl.innerHTML = `
    <div class="live-hud" style="width: max-content; max-width: calc(100vw - 24px)">
      <div class="live-badge">♟️ 3D Chess Courtyard</div>
      <div class="live-status" id="c3dStatus" role="status"></div>
      <div class="live-actions">
        <button class="g-btn sm ghost" id="c3dFlip">Rotate View</button>
        <button class="g-btn sm ghost" id="c3dReset">Reset</button>
        <button class="g-btn sm ghost" data-snapshot title="Save a picture of the view (O)"><span class="say">Take snapshot</span></button>
        <button class="g-btn sm" id="c3dExit">Leave Courtyard</button>
      </div>
    </div>
  `;
  hudEl.hidden = false;
  const statusEl = hudEl.querySelector('#c3dStatus');
  const setStatus = (t) => { statusEl.textContent = t; };
  const turnText = () => `${turn === myColor ? 'White to move' : 'Black is thinking…'}${checked ? ' · Check!' : ''}`;

  function refreshMarks() {
    marks.clear();
    if (lastMove) { mark(GEO.fill, INK.last, [lastMove.fr, lastMove.fc], 0.01); mark(GEO.fill, INK.last, [lastMove.tr, lastMove.tc], 0.01); }
    if (checked) for (const g of pieces.values()) if (g.userData.code === turn + 'K') mark(GEO.fill, INK.check, g.userData.rc, 0.011);
    if (sel) { mark(GEO.fill, INK.selFill, sel); mark(GEO.frame, INK.sel, sel, 0.014); }
    for (const at of hints) { const takes = board[at[0]][at[1]] || (ep && at[0] === ep[0] && at[1] === ep[1] && board[sel[0]][sel[1]][1] === 'P'); mark(takes ? GEO.ring : GEO.dot, takes ? INK.cap : INK.hint, at, 0.014); }
  }
  function choose(at) {
    if (sel && !at) settle(sel);
    if (sel && at && key(...sel) !== key(...at)) settle(sel);
    sel = at; hints = at ? legalMoves(board, at[0], at[1], castling, ep) : [];
    if (at) { const g = pieces.get(key(...at)); animate(g, new THREE.Vector3(...[squareToLocal(...at)].flatMap(([x, z]) => [x, 0.22, z])), { dur: 0.16 }); }
    refreshMarks();
  }
  function settle(at) { const g = pieces.get(key(...at)); if (g) { const [x, z] = squareToLocal(...at); animate(g, new THREE.Vector3(x, 0, z), { dur: 0.16 }); } }

  function newGame() {
    stopThinking(); anims.length = 0; press = null; for (const g of [...pieces.values(), ...fallen]) drop(g); pieces.clear(); fallen.length = 0;
    rules.load(startFen); readRules(); played = []; sel = null; hints = []; lastMove = null; gameOver = false; result = null;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (board[r][c]) put(makePiece(board[r][c]), r, c);
    refreshMarks(); redrawShadows(); setStatus('White to move · click, tap or drag a piece');
    openWorker(); afterMove(0);
  }

  // Captured pieces are knocked off the board and stand in two rows beside it: White's on the left, Black's on the right.
  function capture(g, delay) {
    const white = g.userData.code[0] === 'w', n = fallen.filter((f) => f.userData.code[0] === g.userData.code[0]).length; fallen.push(g); g.userData.rc = null;
    const to = new THREE.Vector3((white ? -1 : 1) * (6.72 + (n >> 3) * 0.95), 0.055 - CHESS_BOARD.top, 4.9 - (n % 8) * 0.95);
    animate(g, to, { delay, dur: 0.75, lift: 2.1, spin: white ? 1 : -1 });
  }

  // `dropped`: the piece was let go over its square, so it only has to settle. `to`: what a pawn becomes on the last row.
  function applyMove(fr, fc, tr, tc, dropped = false, to = 'Q') {
    const m = rules.legal().find((k) => { const d = describeMove(k); return d.fr === fr && d.fc === fc && d.tr === tr && d.tc === tc && (!d.promotion || d.promotion === to); }); if (!m) return;
    const { capture: taken, castle, promotion } = describeMove(m), p = board[fr][fc];
    const moving = pieces.get(key(fr, fc)), victim = taken && pieces.get(key(...taken)), [tx, tz] = squareToLocal(tr, tc), dur = dropped ? 0.14 : 0.42 + 0.02 * Math.hypot(tr - fr, tc - fc);
    if (victim) { pieces.delete(key(...taken)); capture(victim, dropped ? 0 : dur * 0.62); }      // en passant: the pawn taken stands beside, not on, the square
    pieces.delete(key(fr, fc)); pieces.set(key(tr, tc), moving); moving.userData.rc = [tr, tc];
    animate(moving, new THREE.Vector3(tx, 0, tz), { dur, lift: dropped ? 0 : p[1] === 'N' ? 1.7 : 0.75, done: () => {
      puff(tx, tz, victim ? 1.5 : 0.7);
      if (promotion && pieces.get(key(tr, tc)) === moving) { drop(moving); const g = makePiece(p[0] + promotion); put(g, tr, tc); g.scale.setScalar(0.4); animate(g, new THREE.Vector3(tx, 0, tz), { dur: 0.45, grow: true, lift: 0.5 }); }
    } });
    if (castle) {                                                             // the rook follows
      const from = tc === 6 ? 7 : 0, at = tc === 6 ? 5 : 3, g = pieces.get(key(tr, from));
      if (g) { pieces.delete(key(tr, from)); pieces.set(key(tr, at), g); g.userData.rc = [tr, at]; const [x, z] = squareToLocal(tr, at); animate(g, new THREE.Vector3(x, 0, z), { delay: dur * 0.6, dur: 0.42, lift: 1.5 }); }
    }
    rules.make(m); played.push(moveName(m)); readRules(); lastMove = { fr, fc, tr, tc }; sel = null; hints = [];
    setStatus(turnText()); refreshMarks(); afterMove(dur);
  }

  // Is it over? If not and it is Black's turn, start thinking.
  function afterMove(dur) {
    result = rules.outcome(); gameOver = !!result;
    if (!gameOver) { if (turn !== myColor) think(); return; }
    if (result !== 'checkmate') { setStatus(DRAWS[result](turn)); return; }
    const won = turn !== myColor; setStatus(won ? 'Checkmate! You win!' : 'Checkmate: Black wins. Press Reset to try again');
    for (const g of pieces.values()) if (g.userData.code === turn + 'K') animate(g, g.position.clone().setY(0.36), { delay: dur + 0.25, dur: 0.8, topple: 1.5 });
    if (won) window.dispatchEvent(new CustomEvent('chess:won'));                 // a finished game takes no more moves, so this comes once per game
  }

  // ---- the opponent: chess-worker.js, or this page when workers are not to be had
  let worker = null, workerFailed = false, pageBrain = null, question = 0, thinking = false, replyTimer = 0, watchdog = 0, askedAt = 0, lastThink = null;
  function openWorker() {
    if (worker || workerFailed) return;
    try {
      worker = new Worker(new URL('./chess-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { if (!thinking || data.id !== question) return; if (data.error) failWorker(data.error); else answer(data); };
      worker.onerror = (e) => { e.preventDefault?.(); failWorker(e.message); };
    } catch (e) { failWorker(e.message); }
  }
  function closeWorker() { worker?.terminate(); worker = null; }
  function failWorker(why) { console.warn('Chess worker unavailable, thinking on the page instead.', why || ''); workerFailed = true; closeWorker(); if (thinking) thinkHere(); }
  function think() {
    thinking = true; question++; askedAt = performance.now(); openWorker();
    if (!worker) { thinkHere(); return; }
    worker.postMessage({ id: question, fen: startFen, moves: played });
    clearTimeout(watchdog); watchdog = setTimeout(() => failWorker('no answer'), WATCHDOG_MS);
  }
  function thinkHere() {
    clearTimeout(watchdog); clearTimeout(replyTimer);
    replyTimer = setTimeout(() => {                                              // once your own move has been seen to land
      const r = chooseMove(rules, pageBrain ||= new Searcher(16), { ...STRENGTH, thinkMs: PAGE_THINK_MS }); answer({ ...r, move: moveName(r.move) });
    }, 600);
  }
  function answer({ move, score, depth, ms }) {
    clearTimeout(watchdog); clearTimeout(replyTimer); lastThink = { move, score, depth, ms };
    replyTimer = setTimeout(() => {
      thinking = false; const d = describeMove(rules.find(move) || rules.legal()[0]); applyMove(d.fr, d.fc, d.tr, d.tc, false, d.promotion || 'Q');
    }, Math.max(0, askedAt + REPLY_MS + Math.random() * REPLY_SPREAD - performance.now()));
  }
  // forget the question; a worker in the middle of one cannot hear us, so it is replaced
  function stopThinking() { clearTimeout(watchdog); clearTimeout(replyTimer); question++; if (thinking) closeWorker(); thinking = false; }

  // ---- pointer
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(UP.clone(), -boardY), point = new THREE.Vector3();
  function aim(e) {
    const b = canvas.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    camera.updateMatrixWorld(); raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(plane, point) ? group.worldToLocal(point) : null;      // where the pointer meets the board, in board space
  }
  // every square under the pointer, nearest first
  function under(e) {
    const p = aim(e), list = [], add = (at) => { if (at && !list.some((o) => o[0] === at[0] && o[1] === at[1])) list.push(at); };
    group.updateMatrixWorld(true);
    for (const h of raycaster.intersectObjects([...pieces.values()].map((g) => g.userData.body), false)) add(h.object.parent.userData.rc);
    if (p) add(localToSquare(p.x, p.z)); return list;
  }
  const myTurn = () => !gameOver && turn === myColor, still = (e) => !!chosenAt && Math.hypot(e.clientX - chosenAt[0], e.clientY - chosenAt[1]) < 7,
    what = (e) => resolveClick(board, under(e), { color: myColor, sel, hints, castling, ep, again: still(e) });
  let chosenAt = null, press = null, hoverAt = null, yaw = 0, yawTo = yaw, zoom = 1, zoomTo = 1;      // press: { id, x, y, from?, moved, again, orbit }

  function onDown(e) {
    if (press) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: yawTo, moved: false }; try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    if (e.button !== 0 || !myTurn()) { press.orbit = true; return; }
    const c = what(e);
    if (c.type === 'move') { const [fr, fc] = sel; press.orbit = true; applyMove(fr, fc, c.at[0], c.at[1]); return; }
    if (c.type === 'select') { choose(c.at); chosenAt = [e.clientX, e.clientY]; press.from = c.at; setStatus(turnText()); }
    else if (c.type === 'own') { press.from = c.at; press.again = true; }
    else {
      press.orbit = true; if (sel) choose(null);
      if (c.type === 'blocked') setStatus(checked ? 'You are in check: that piece cannot help' : `That ${NAME[board[c.at[0]][c.at[1]][1]]} has no legal move yet. Try another piece`);
    }
  }
  function onMove(e) {
    if (press && e.pointerId !== press.id) return;
    if (press && !press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7) press.moved = true;
    if (press?.orbit) { if (press.moved) { yawTo = press.yaw - (e.clientX - press.x) * 0.006; canvas.style.cursor = 'grabbing'; } return; }
    if (press?.from && press.moved) {                                          // carry the piece
      const p = aim(e), g = pieces.get(key(...press.from)); if (!p || !g) return;
      for (let i = anims.length - 1; i >= 0; i--) if (anims[i].g === g) anims.splice(i, 1);
      const lim = CHESS_BOARD.dais; g.position.set(THREE.MathUtils.clamp(p.x, -lim, lim), 0.35, THREE.MathUtils.clamp(p.z, -lim, lim));
      const at = localToSquare(p.x, p.z); showHover(at && hints.some((h) => h[0] === at[0] && h[1] === at[1]) ? at : null); canvas.style.cursor = 'grabbing'; return;
    }
    if (press) return;
    if (!myTurn()) { showHover(null); canvas.style.cursor = 'grab'; return; }
    const c = what(e), live = c.type === 'move' || c.type === 'select'; showHover(live ? c.at : null); canvas.style.cursor = live || c.type === 'own' ? 'pointer' : 'grab';
  }
  function onUp(e) {
    if (!press || e.pointerId !== press.id) return;
    const was = press; press = null; canvas.style.cursor = ''; showHover(null);
    if (!was.from || !sel) return;
    if (was.moved) {
      const p = aim(e), at = e.type === 'pointerup' && p && localToSquare(p.x, p.z);
      if (at && myTurn() && hints.some((h) => h[0] === at[0] && h[1] === at[1])) applyMove(sel[0], sel[1], at[0], at[1], true); else choose(sel);      // not a legal square: back it goes, still selected
    } else if (was.again) choose(null);
  }
  function showHover(at) { hoverAt = at; hoverMark.visible = !!at; if (at) { const [x, z] = squareToLocal(...at); hoverMark.position.x = x; hoverMark.position.z = z; } }
  const onWheel = (e) => { zoomTo = THREE.MathUtils.clamp(zoomTo * Math.exp(e.deltaY * 0.001), 0.6, 1.35); }, noMenu = (e) => e.preventDefault();
  const events = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['wheel', onWheel], ['contextmenu', noMenu]];
  for (const [n, f] of events) canvas.addEventListener(n, f, n === 'wheel' ? { passive: true } : undefined);
  const touchAction = canvas.style.touchAction; canvas.style.touchAction = 'none';

  hudEl.querySelector('#c3dFlip').onclick = (e) => { yawTo += Math.PI / 2; e.currentTarget.blur(); };
  hudEl.querySelector('#c3dReset').onclick = (e) => { newGame(); e.currentTarget.blur(); };
  hudEl.querySelector('#c3dExit').onclick = onExit;
  newGame();

  const eye = new THREE.Vector3(), look = new THREE.Vector3(); let active = false;
  function update(dt) {
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i], { g } = a; a.t += dt; if (a.t < 0) continue;
      const k = Math.min(1, a.t / a.dur), s = ease(k);
      g.position.lerpVectors(a.from, a.to, s); g.position.y += Math.sin(k * Math.PI) * a.lift;
      if (a.lift && !a.spin && !a.grow) { const lean = Math.sin(k * Math.PI * 2) * 0.13, dx = a.to.x - a.from.x, dz = a.to.z - a.from.z, l = Math.hypot(dx, dz) || 1; g.rotation.set(lean * dz / l, 0, -lean * dx / l); }      // leans into the move, then back
      if (a.spin) g.rotation.set(Math.sin(k * Math.PI) * 0.5, 0, -a.spin * s * 6.28319);
      if (a.topple) g.rotation.z = a.topple * k * k;
      if (a.grow) g.scale.setScalar(0.4 + 0.6 * s);
      if (k < 1) continue;
      if (!a.topple) g.rotation.set(0, 0, 0); anims.splice(i, 1); a.done?.(); if (a.spin) puff(g.position.x, g.position.z, 0.6);
    }
    const moving = anims.length > 0 || !!(press?.from && press.moved); if (moving || active) redrawShadows(); active = moving;
    for (const g of [...pieces.values(), ...fallen]) { const { blob } = g.userData, onBoard = Math.abs(g.position.x) < CHESS_BOARD.dais && Math.abs(g.position.z) < CHESS_BOARD.dais; blob.position.set(g.position.x, (onBoard ? 0 : 0.055 - CHESS_BOARD.top) + 0.006, g.position.z); blob.visible = g.position.y < 1.2 && !g.rotation.z; }
    if (dustT < 1) {
      dustT += dt * 1.7; for (let i = 0; i < DUST; i++) { dustVel[i * 3 + 1] -= dt * 3.2; for (let j = 0; j < 3; j++) dustPos[i * 3 + j] += dustVel[i * 3 + j] * dt; if (dustPos[i * 3 + 1] < 0.02) dustPos[i * 3 + 1] = 0.02; }
      dustGeo.attributes.position.needsUpdate = true; dustMat.opacity = Math.max(0, 1 - dustT) * Math.min(0.8, 0.45 + sparks * 0.2); dust.visible = dustT < 1;
    }
    const beat = 0.5 + 0.5 * Math.sin(performance.now() * 0.005); INK.sel.opacity = 0.7 + 0.3 * beat; INK.hint.opacity = 0.7 + 0.25 * beat; INK.check.opacity = 0.35 + 0.3 * beat;
    // high enough that no piece hides the one behind it; further back on narrow screens
    const f = 1 - Math.exp(-dt * 5); yaw += (yawTo - yaw) * f; zoom += (zoomTo - zoom) * f;
    const k = zoom * Math.max(1, 1.2 / camera.aspect), at = yaw - ang;
    eye.set(Math.sin(at) * 11.4 * k, 11.6 * k, Math.cos(at) * 11.4 * k).add(group.position); look.set(Math.sin(at) * 0.9, 0.2, Math.cos(at) * 0.9).add(group.position);
    camera.position.lerp(eye, f); camera.lookAt(look);
  }

  // for tests: tools/chess-play.mjs finds it through the board in the scene
  const readState = () => ({ board: rules.rows(), turn, sel, hints, gameOver, result, hover: hoverAt, thinking, moves: [...played], fen: rules.fen(), lastThink, worker: !!worker });
  group.userData.state = readState;

  return {
    update,
    get state() { return readState(); },
    destroy() {
      stopThinking(); closeWorker(); for (const [n, f] of events) canvas.removeEventListener(n, f);
      canvas.style.cursor = ''; canvas.style.touchAction = touchAction; scene.remove(group); for (const o of owned) o.dispose();
      for (const o of hiddenDeco) o.visible = true; redrawShadows();
      camera.position.copy(home.position); camera.quaternion.copy(home.quaternion);
      hudEl.hidden = true; hudEl.innerHTML = '';
    },
  };
}
