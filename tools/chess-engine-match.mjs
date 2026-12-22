// Measures the chess engine.
//   node tools/chess-engine-match.mjs old 30             games against the one-ply bot the courtyard had before
//   node tools/chess-engine-match.mjs depth 6 4 40 [ms]  games between two depth limits, alternating colours
//   node tools/chess-engine-match.mjs audit 12           self-play, each move judged by a much deeper search
//   node tools/chess-engine-match.mjs suite [ms]         the 24 Bratko-Kopec positions, at STRENGTH and at full depth
import { Position, STRENGTH, Searcher, chooseMove, moveName } from '../src/games/chess-engine.js';

const VAL = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 100 };
/** aiMove() as it was: capture value, centre, a bonus for check, and no look at the reply. Always promotes to a queen. */
export function oldBot(pos) {
  let best = 0, top = -1e9;
  for (const m of pos.legal()) {
    if ((m >> 18) & 7 && ((m >> 18) & 7) !== 5) continue;
    const to = (m >> 7) & 127, cap = m & (1 << 21) ? 0 : (m >> 14) & 7;
    let s = (cap ? VAL[cap] * 10 : 0) + Math.random() * 0.5 + (3.5 - Math.abs(3.5 - (to >> 4))) * 0.25 + (3.5 - Math.abs(3.5 - (to & 7))) * 0.25;
    pos.make(m); if (pos.inCheck()) s += 3; pos.unmake();
    if (s > top) { top = s; best = m; }
  }
  return best;
}
const engine = (o = {}, log) => { const s = new Searcher(), set = { ...STRENGTH, ...o }; return (pos) => { const r = chooseMove(pos, s, set); if (log && !r.book) log.push(r); return r.move; }; };
function game(white, black, seen) {
  const p = new Position(), moves = []; let end;
  while (!(end = p.outcome()) && moves.length < 400) { const m = (p.side ? black : white)(p); seen?.(p, m); moves.push(moveName(m)); p.make(m); }
  return { score: end === 'checkmate' ? (p.side ? 1 : 0) : 0.5, end: end || 'unfinished', moves };
}
function match(A, B, n) {
  const t = { won: 0, drawn: 0, lost: 0 }, ends = {}, lengths = [], distinct = new Set();
  for (let i = 0; i < n; i++) {
    const w = i % 2 === 0, g = w ? game(A(), B()) : game(B(), A()), s = w ? g.score : 1 - g.score;
    t[s === 1 ? 'won' : s ? 'drawn' : 'lost']++; ends[g.end] = (ends[g.end] || 0) + 1; lengths.push(g.moves.length); distinct.add(g.moves.join(' '));
  }
  return { ...t, ends, averagePlies: Math.round(lengths.reduce((a, b) => a + b, 0) / n), differentGames: distinct.size };
}
const spread = (list) => { const s = [...list].sort((a, b) => a - b), at = (q) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]); return { average: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(1), median: at(0.5), p95: at(0.95), max: at(1) }; };

// Bratko-Kopec test: position and accepted move(s)
const BK = `1k1r4/pp1b1R2/3q2pp/4p3/2B5/4Q3/PPP2B2/2K5 b - -|d6d1
3r1k2/4npp1/1ppr3p/p6P/P2PPPP1/1NR5/5K2/2R5 w - -|d4d5
2q1rr1k/3bbnnp/p2p1pp1/2pPp3/PpP1P1P1/1P2BNNP/2BQ1PRK/7R b - -|f6f5
rnbqkb1r/p3pppp/1p6/2ppP3/3N4/2P5/PPP1QPPP/R1B1KB1R w KQkq -|e5e6
r1b2rk1/2q1b1pp/p2ppn2/1p6/3QP3/1BN1B3/PPP3PP/R4RK1 w - -|c3d5 a2a4
2r3k1/pppR1pp1/4p3/4P1P1/5P2/1P4K1/P1P5/8 w - -|g5g6
1nk1r1r1/pp2n1pp/4p3/q2pPp1N/b1pP1P2/B1P2R2/2P1B1PP/R2Q2K1 w - -|h5f6
4b3/p3kp2/6p1/3pP2p/2pP1P2/4K1P1/P3N2P/8 w - -|f4f5
2kr1bnr/pbpq4/2n1pp2/3p3p/3P1P1B/2N2N1Q/PPP3PP/2KR1B1R w - -|f4f5
3rr1k1/pp3pp1/1qn2np1/8/3p4/PP1R1P2/2P1NQPP/R1B3K1 b - -|c6e5
2r1nrk1/p2q1ppp/bp1p4/n1pPp3/P1P1P3/2PBB1N1/4QPPP/R4RK1 w - -|f2f4
r3r1k1/ppqb1ppp/8/4p1NQ/8/2P5/PP3PPP/R3R1K1 b - -|d7f5
r2q1rk1/4bppp/p2p4/2pP4/3pP3/3Q4/PP1B1PPP/R3R1K1 w - -|b2b4
rnb2r1k/pp2p2p/2pp2p1/q2P1p2/8/1Pb2NP1/PB2PPBP/R2Q1RK1 w - -|d1d2 d1e1
2r3k1/1p2q1pp/2b1pr2/p1pp4/6Q1/1P1PP1R1/P1PN2PP/5RK1 w - -|g4g7
r1bqkb1r/4npp1/p1p4p/1p1pP1B1/8/1B6/PPPN1PPP/R2Q1RK1 w kq -|d2e4
r2q1rk1/1ppnbppp/p2p1nb1/3Pp3/2P1P1P1/2N2N1P/PPB1QP2/R1B2RK1 b - -|h7h5
r1bq1rk1/pp2ppbp/2np2p1/2n5/P3PP2/N1P2N2/1PB3PP/R1B1QRK1 b - -|c5b3
3rr3/2pq2pk/p2p1pnp/8/2QBPP2/1P6/P5PP/4RRK1 b - -|e8e4
r4k2/pb2bp1r/1p1qp2p/3pNp2/3P1P2/2N3P1/PPP1Q2P/2KRR3 w - -|g3g4
3rn2k/ppb2rpp/2ppqp2/5N2/2P1P3/1P5Q/PB3PPP/3RR1K1 w - -|f5h6
2r2rk1/1bqnbpp1/1p1ppn1p/pP6/N1P1P3/P2B1N1P/1B2QPP1/R2R2K1 b - -|b7e4
r1bqk2r/pp2bppp/2p5/3pP3/P2Q1P2/2N1B3/1PP3PP/R4RK1 b kq -|f7f6
r2qnrnk/p2b2b1/1p1p2pp/2pPpp2/1PP1P3/PRNBB3/3QNPPP/5RK1 w - -|f2f4`.split('\n').map((l) => l.split('|'));

const [mode, ...a] = process.argv[1]?.endsWith('chess-engine-match.mjs') ? process.argv.slice(2) : ['none'];
if (mode === 'old') {
  const log = []; console.log('engine against the old one-ply bot:', match(() => engine({}, log), () => oldBot, +a[0] || 30));
  console.log('ms per move', spread(log.map((r) => r.ms)), '\ndepth reached', spread(log.map((r) => r.depth)), '\nnodes', spread(log.map((r) => r.nodes)));
} else if (mode === 'depth') {
  const [x, y, n = 40, ms = 1000] = a.map(Number), r = match(() => engine({ maxDepth: x, thinkMs: ms }), () => engine({ maxDepth: y, thinkMs: ms }), n), p = (r.won + r.drawn / 2) / n;
  console.log(`depth ${x} against depth ${y}:`, JSON.stringify(r), 'score', p.toFixed(3), 'Elo difference', Math.round(-400 * Math.log10(1 / Math.min(0.995, Math.max(0.005, p)) - 1)));
} else if (mode === 'audit') {
  const judge = new Searcher(20), loss = [], log = [], worst = [], me = () => engine({}, log);
  for (let i = 0; i < (+a[0] || 12); i++) game(me(), me(), (p, m) => {
    if (p.sp < 6) return; const deep = judge.think(p, { ms: 700 }); if (Math.abs(deep.score) > 600) return;
    p.make(m); const s = p.outcome() ? 0 : -judge.think(p, { ms: 700 }).score; p.unmake(); const d = Math.max(0, deep.score - s); loss.push(d); if (d > 120) worst.push(`${d} ${p.fen()} played ${moveName(m)}, judge ${moveName(deep.move)}`);
  });
  console.log(`${loss.length} moves judged, hundredths of a pawn lost:`, spread(loss), `over 100: ${loss.filter((d) => d > 100).length}, over 200: ${loss.filter((d) => d > 200).length}`); console.log(worst.join('\n'));
  console.log('ms per move', spread(log.map((r) => r.ms)), 'depth', spread(log.map((r) => r.depth)));
} else if (mode === 'suite') {
  for (const [label, o] of [['at STRENGTH', {}], ['full depth', { maxDepth: 64, varietyCp: 0 }]]) {
    let ok = 0; const missed = []; BK.forEach(([fen, want], i) => { const p = new Position(fen), m = moveName(engine({ bookPlies: 0, thinkMs: +a[0] || 1000, ...o })(p)); if (want.split(' ').includes(m)) ok++; else missed.push(`${i + 1}:${m}`); });
    console.log(`Bratko-Kopec ${label}: ${ok}/24, missed ${missed.join(' ')}`);
  }
}
