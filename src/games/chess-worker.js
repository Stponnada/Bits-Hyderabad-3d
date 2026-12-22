// The courtyard opponent thinks here, off the page's thread, so the campus never stutters.
// in:  { id, fen, moves: ['e2e4', ...] }   the whole game, so that repetitions are known
// out: { id, move: 'e7e5', score, depth, nodes, ms }   or { id, error }
import { Position, Searcher, chooseMove, moveName } from './chess-engine.js';

const searcher = new Searcher();
self.onmessage = ({ data: { id, fen, moves } }) => {
  try {
    if (moves.length < 2) searcher.forget();
    const pos = new Position(fen);
    for (const u of moves) { const m = pos.find(u); if (!m || !pos.make(m)) throw new Error(`illegal move ${u}`); }
    const r = chooseMove(pos, searcher);
    self.postMessage({ id, move: moveName(r.move), score: r.score, depth: r.depth, nodes: r.nodes, ms: r.ms });
  } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
