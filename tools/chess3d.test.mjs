// The rules, the board mapping and what a click means in the courtyard chess game: node --test tools/chess3d.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHESS_ORIGIN, CHESS_BOARD, chessPieceGeometry } from '../src/nab.js';
import { allLegalMoves, initialBoard, legalMoves, localToSquare, resolveClick, squareToLocal } from '../src/games/chess3d.js';

const rights = { wK: true, wQ: true, bK: true, bQ: true };
const empty = () => Array.from({ length: 8 }, () => Array(8).fill(null));
const has = (moves, r, c) => moves.some((m) => m[0] === r && m[1] === c);

test('twenty opening moves for each side', () => {
  for (const side of ['w', 'b']) assert.equal(allLegalMoves(initialBoard(), side, rights).length, 20);
});
test('squares and board positions map both ways', () => {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) assert.deepEqual(localToSquare(...squareToLocal(r, c)), [r, c]);
  assert.equal(localToSquare(CHESS_BOARD.size, 0), null);
});
test('board space lines up with the surveyed courtyard axes', () => {
  const { C, U, V } = CHESS_ORIGIN, g = new THREE.Group(); g.position.set(C[0], 0, C[1]); g.rotation.y = -Math.atan2(U[1], U[0]); g.updateMatrixWorld();
  const [x, z] = squareToLocal(6, 4), p = g.localToWorld(new THREE.Vector3(x, 0, z));
  assert.ok(Math.hypot(p.x - (C[0] + U[0] * x + V[0] * z), p.z - (C[1] + U[1] * x + V[1] * z)) < 0.01);
});
test('from the playing camera a ray through any pawn or piece selects something that can move there', () => {
  // the same camera as chess3d.js, White's side
  const cam = new THREE.PerspectiveCamera(62, 1400 / 820, 0.3, 100), board = initialBoard(), ray = new THREE.Raycaster(); cam.position.set(0, 11.6, 11.4); cam.lookAt(0, 0.2, 0.9); cam.updateMatrixWorld();
  const men = []; board.forEach((row, r) => row.forEach((p, c) => { if (!p) return; const m = new THREE.Mesh(chessPieceGeometry(p[1])), [x, z] = squareToLocal(r, c); m.position.set(x, 0, z); if (p[0] === 'b') m.rotation.y = Math.PI; m.updateMatrixWorld(); m.userData.rc = [r, c]; men.push(m); }));
  for (let c = 0; c < 8; c++) for (const y of [0.1, 0.5, 0.95]) {
    const [x, z] = squareToLocal(6, c), v = new THREE.Vector3(x, y, z).project(cam); ray.setFromCamera(new THREE.Vector2(v.x, v.y), cam);
    const line = ray.intersectObjects(men).map((h) => h.object.userData.rc), got = resolveClick(board, line, { color: 'w', castling: rights });
    assert.deepEqual(got, { type: 'select', at: [6, c] }, `pawn on file ${c} at height ${y}`);
  }
});
test('a piece that cannot move does not swallow the click', () => {
  const b = initialBoard();
  assert.deepEqual(resolveClick(b, [[7, 4], [6, 4]], { color: 'w', castling: rights }), { type: 'select', at: [6, 4] });
  assert.equal(resolveClick(b, [[7, 4]], { color: 'w', castling: rights }).type, 'blocked');
  assert.equal(resolveClick(b, [[1, 4]], { color: 'w', castling: rights }).type, 'none');
  const hints = legalMoves(b, 6, 4, rights);
  assert.deepEqual(resolveClick(b, [[4, 4]], { color: 'w', sel: [6, 4], hints, castling: rights }), { type: 'move', at: [4, 4] });
  assert.equal(resolveClick(b, [[6, 3]], { color: 'w', sel: [6, 4], hints, castling: rights }).type, 'select');
  assert.equal(resolveClick(b, [[6, 4]], { color: 'w', sel: [6, 4], hints, castling: rights }).type, 'own');
});
test('the selected piece does not hide the square it can go to', () => {
  const b = initialBoard(), hints = legalMoves(b, 6, 4, rights), click = (line, more) => resolveClick(b, line, { color: 'w', sel: [6, 4], hints, castling: rights, ...more });
  assert.deepEqual(click([[6, 4], [5, 4]]), { type: 'move', at: [5, 4] });
  assert.equal(click([[6, 4], [5, 4]], { again: true }).type, 'own', 'a second click on the same spot lets go of the piece');
  assert.equal(click([[6, 4], [3, 4]]).type, 'own', 'nothing legal behind it');
  assert.equal(click([[6, 4], [6, 3]]).type, 'own', 'another piece behind it is not picked up instead');
});
test('castling needs its rook and a safe path', () => {
  const b = empty(); b[7][4] = 'wK'; b[7][7] = 'wR'; b[7][0] = 'wR'; b[0][0] = 'bK';
  assert.ok(has(legalMoves(b, 7, 4, rights), 7, 6)); assert.ok(has(legalMoves(b, 7, 4, rights), 7, 2));
  b[0][5] = 'bR'; assert.ok(!has(legalMoves(b, 7, 4, rights), 7, 6)); assert.ok(has(legalMoves(b, 7, 4, rights), 7, 2));
  b[0][5] = null; b[7][7] = null; assert.ok(!has(legalMoves(b, 7, 4, rights), 7, 6));
});
