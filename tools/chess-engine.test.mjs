// The chess engine: rules against known move counts, draws, tactics. node --test tools/chess-engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_LINES, Position, START_FEN, STRENGTH, Searcher, chooseMove, evaluate, moveName } from '../src/games/chess-engine.js';

const play = (pos, moves) => { for (const u of moves.split(' ')) { const m = pos.find(u); assert.ok(m, `${u} is legal`); pos.make(m); } return pos; };
const line = (moves) => play(new Position(), moves);
const reply = (pos, strength = STRENGTH) => moveName(chooseMove(pos, new Searcher(), { ...strength, thinkMs: 5000 }).move);      // the depth limit decides, not the speed of the machine

test('perft: every legal move and no other', () => {
  for (const [name, fen, depth, nodes] of [
    ['start', START_FEN, 4, 197281],
    ['start', START_FEN, 5, 4865609],
    ['Kiwipete (castling, pins)', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 3, 97862],
    ['en passant along a pinned rank', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 5, 674624],
    ['promotions', 'n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1', 4, 182838],
    ['promotion with castling', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ]) assert.equal(new Position(fen).perft(depth), nodes, `${name}, depth ${depth}`);
});

test('playing and taking back keeps hash, totals and FEN exact', () => {
  let x = 7; const rnd = (n) => (x = (x * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let g = 0; g < 60; g++) {
    const p = new Position(), trail = [];
    for (let i = 0; i < 140; i++) {
      const L = p.legal(); if (!L.length) break;
      trail.push([p.fen(), p.lo, p.hi, p.mg, p.eg, p.phase]); p.make(L[rnd(L.length)]);
      const f = new Position(p.fen()); assert.deepEqual([p.lo, p.hi, p.mg, p.eg, p.phase, evaluate(p)], [f.lo, f.hi, f.mg, f.eg, f.phase, evaluate(f)], p.fen());
    }
    while (trail.length) { p.unmake(); assert.deepEqual([p.fen(), p.lo, p.hi, p.mg, p.eg, p.phase], trail.pop()); }
  }
});

test('the evaluation has no favourite colour', () => {
  for (const fen of ['r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 8', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/5k2/3P4/2K5/8/6p1/8/8 w - - 0 1', '4k3/8/8/8/8/8/8/Q3K3 w - - 0 1']) {
    const [men, side, rights] = fen.split(' '), swap = (s) => s.replace(/[a-z]/gi, (c) => (c < 'a' ? c.toLowerCase() : c.toUpperCase()));
    const mirror = `${swap(men.split('/').reverse().join('/'))} ${side === 'w' ? 'b' : 'w'} ${rights === '-' ? '-' : swap(rights)} - 0 1`;
    assert.equal(evaluate(new Position(fen)), evaluate(new Position(mirror)), fen);
  }
});

test('how games end', () => {
  const over = (fen) => new Position(fen).outcome();
  assert.equal(line('f2f3 e7e5 g2g4 d8h4').outcome(), 'checkmate');
  assert.equal(over('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'stalemate');
  assert.equal(over('4k3/8/8/8/8/8/8/4KB2 w - - 0 1'), 'material');
  assert.equal(over('4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1'), 'material', 'bishops on one colour');
  assert.equal(over('2b1k3/8/8/8/8/8/8/2B1K3 w - - 0 1'), null, 'bishops on both colours');
  assert.equal(over('4k3/8/8/8/8/8/8/3NKN2 w - - 0 1'), null);
  assert.equal(over('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'), null);
  const p = line('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'); assert.equal(p.outcome(), null); assert.equal(play(p, 'f6g8').outcome(), 'threefold');
  const q = new Position('4k3/8/8/8/8/8/8/R3K3 w - - 99 80'); assert.equal(q.outcome(), null); assert.equal(play(q, 'a1a2').outcome(), 'fifty');
  assert.equal(play(new Position('7k/8/6K1/8/8/8/8/R7 w - - 99 80'), 'a1a8').outcome(), 'checkmate', 'mate on the hundredth half-move is still mate');
});
test('en passant lasts one move, and a right nobody can use does not make a position different', () => {
  const p = line('e2e4 a7a6 e4e5 d7d5'); assert.ok(p.find('e5d6')); play(p, 'h2h3 h7h6'); assert.ok(!p.find('e5d6'));
  assert.match(line('e2e4').fen(), / - 0 1$/);                              // no black pawn beside e4
  assert.equal(new Position('8/8/8/K1pP3r/8/8/8/7k w - c6 0 1').ep, 128);  // taking would open the rank to the rook
});

test('every book line is legal and leaves neither side worse than slightly', () => {
  const s = new Searcher();
  for (const l of BOOK_LINES) { const p = line(l.join(' ')); s.forget(); const { score } = s.think(p, { ms: 5000, depth: 6 }); assert.ok(Math.abs(score) < 130, `${l.join(' ')} ${score}`); }
});

test('finds mate in one, two and three', () => {
  for (const [n, fen] of [
    [1, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'],
    [1, 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'],
    [1, 'k7/7R/1K6/8/8/8/8/8 w - - 0 1'],
    [2, 'kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1'],                               // Morphy's problem: Ra6
    [2, 'r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1'],
    [2, '6k1/pp4p1/2p5/2bp4/8/P5Pb/1P3rrP/2BRRN1K b - - 0 1'],
    [3, 'r1b1kb1r/pppp1ppp/5q2/4n3/3KP3/2N3PN/PPP4P/R1BQ1B1R b kq - 0 1'],
    [3, 'r3k2r/ppp2Npp/1b5n/4p2b/2B1P2q/BQP2P2/P5PP/RN5K w kq - 1 0'],
  ]) {
    const p = new Position(fen), us = p.side; let moves = 0;
    while (!p.outcome()) { p.make(p.find(reply(p))); if (p.side !== us) moves++; assert.ok(moves <= n, `mate in ${n}: ${fen}`); }
    assert.equal(p.outcome(), 'checkmate'); assert.equal(p.side, us ^ 1); assert.equal(moves, n, fen);
  }
});

test('wins what is offered', () => {
  const win = (fen, ...moves) => assert.ok(moves.includes(reply(new Position(fen))), `${fen} played ${reply(new Position(fen))}`);
  win('rnb1kbnr/pppp1ppp/8/4p3/4P1q1/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 3', 'g4e4');                       // a loose pawn, with check
  win('r1bqkbnr/pppp1ppp/2n5/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 3', 'c6e5');                          // a loose knight
  win('rnb1kbnr/pppp1ppp/8/4p1q1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq - 1 3', 'c1g5');                         // the queen
  win('4k3/8/8/3r4/8/5B2/8/4K1N1 w - - 0 1', 'f3d5');                                                      // a loose rook
  win('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7');                                                         // knight fork
});

test('looks after its queen in the user\'s game: 1.e4 d5 2.exd5 Qxd5 3.Nc3', () => {
  const p = line('e2e4 d7d5 e4d5 d8d5 b1c3');
  assert.ok(p.find('d5d2'));
  for (let i = 0; i < 12; i++) {
    const m = p.find(reply(p)), from = moveName(m).slice(0, 2), to = moveName(m).slice(2, 4); assert.equal(from, 'd5'); assert.notEqual(to, 'd2');
    p.make(m); assert.ok(!p.legal().some((k) => moveName(k).slice(2, 4) === to), `the queen is safe on ${to}`); p.unmake();
  }
});

test('mates with a queen and with a rook against the bare king', () => {
  for (const fen of ['8/8/8/4k3/8/8/8/Q3K3 w - - 0 1', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1']) {
    const p = new Position(fen), s = new Searcher(); while (!p.outcome()) p.make(chooseMove(p, s, { ...STRENGTH, thinkMs: 1000 }).move);
    assert.equal(p.outcome(), 'checkmate', `${fen} ended ${p.fen()}`); assert.equal(p.side, 1);
  }
});
