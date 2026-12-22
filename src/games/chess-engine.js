// A small chess engine: the rules of chess, an evaluation and an alpha-beta search. No three.js, no DOM, no
// dependencies, so it runs the same on the page (rules), in chess-worker.js (thinking) and in node (tests).
//
// Squares are 0x88: row * 16 + file, with row 0 = the eighth rank, the same way up as the board in chess3d.js.
// Pieces are 1..6 = P N B R Q K for White, +8 for Black. Colours are 0 = White, 1 = Black.
// A move is one integer: from | to << 7 | captured << 14 | promotion << 18 | flags.

/** How strong the courtyard opponent is. Every knob is here; see tools/chess-engine-match.mjs to measure a change. */
export const STRENGTH = {
  thinkMs: 1000,       // most time spent on a move
  maxDepth: 5,         // half-moves looked ahead with all pieces on (captures and checks are followed further)
  endgameDepth: 3,     // extra half-moves, reached gradually as the pieces come off
  varietyCp: 12,       // equal moves differ by up to this many hundredths of a pawn at random, so games differ
  bookPlies: 10,       // opening book length in half-moves; 0 = no book
};

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const LETTERS = ' PNBRQK';
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const EP = 1 << 21, CASTLE = 1 << 22, DOUBLE = 1 << 23;
const FROM = (m) => m & 127, TO = (m) => (m >> 7) & 127, CAP = (m) => (m >> 14) & 15, PROMO = (m) => (m >> 18) & 7;

const DIAG = [-17, -15, 15, 17], ORTHO = [-16, -1, 1, 16], ALL8 = [...DIAG, ...ORTHO], LEAP = [-33, -31, -18, -14, 14, 18, 31, 33];
const RAYS = [null, null, null, DIAG, ORTHO, ALL8, null];
const WK = 1, WQ = 2, BK = 4, BQ = 8;
const RIGHTS = new Uint8Array(128).fill(15);                              // rights that survive a move touching the square
RIGHTS[0x74] = 15 ^ (WK | WQ); RIGHTS[0x77] = 15 ^ WK; RIGHTS[0x70] = 15 ^ WQ;
RIGHTS[0x04] = 15 ^ (BK | BQ); RIGHTS[0x07] = 15 ^ BK; RIGHTS[0x00] = 15 ^ BQ;

const name = (sq) => 'abcdefgh'[sq & 7] + (8 - (sq >> 4));
const parseSq = (s) => 'abcdefgh'.indexOf(s[0]) + (8 - +s[1]) * 16;

// ---------------------------------------------------------------- piece values and squares (White's view, eighth rank first)
const VALUE = [0, 100, 325, 335, 500, 975, 20000];                        // for exchanges and move ordering
const MG = [0, 88, 325, 338, 480, 985, 0], EG = [0, 112, 300, 315, 530, 960, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
const PST_MG = [null,
  [0,0,0,0,0,0,0,0, 60,65,60,70,70,60,65,60, 15,22,30,38,38,30,22,15, 4,8,12,26,26,12,8,4, -3,0,8,24,24,4,0,-3, 0,2,-2,6,6,-6,2,0, 0,6,4,-16,-16,8,8,0, 0,0,0,0,0,0,0,0],
  [-70,-40,-25,-20,-20,-25,-40,-70, -35,-15,8,12,12,8,-15,-35, -15,10,22,30,30,22,10,-15, -8,8,20,28,28,20,8,-8, -10,4,16,22,22,16,4,-10, -18,4,14,14,14,16,4,-18, -30,-16,0,4,4,0,-16,-30, -60,-24,-24,-18,-18,-24,-24,-60],
  [-20,-10,-12,-10,-10,-12,-10,-20, -12,4,0,0,0,0,4,-12, -6,6,12,12,12,12,6,-6, -2,10,10,20,20,10,10,-2, 0,6,14,18,18,14,6,0, 2,12,12,10,10,12,12,2, 0,18,8,4,4,8,18,0, -16,-6,-14,-10,-10,-14,-6,-16],
  [6,6,6,10,10,6,6,6, 14,16,18,20,20,18,16,14, -2,4,6,8,8,6,4,-2, -8,0,2,4,4,2,0,-8, -10,-2,0,2,2,0,-2,-10, -12,-2,0,2,2,0,-2,-12, -14,-4,0,4,4,0,-4,-14, -6,-4,6,12,12,8,-4,-8],
  [-10,0,6,8,8,8,6,4, -8,-14,2,4,4,10,6,8, -6,-2,4,8,10,14,12,10, -8,-6,0,2,4,4,2,2, -4,-4,-2,0,0,0,2,0, -6,2,0,-2,-2,2,4,0, -12,-2,6,4,4,4,-4,-10, -10,-12,-6,6,-2,-12,-14,-18],
  [-50,-50,-50,-50,-50,-50,-50,-50, -45,-45,-45,-50,-50,-45,-45,-45, -40,-40,-45,-50,-50,-45,-40,-40, -35,-40,-45,-55,-55,-45,-40,-35, -30,-32,-40,-50,-50,-40,-32,-30, -10,-14,-26,-36,-36,-26,-14,-10, 12,10,-8,-26,-26,-12,12,14, 16,34,14,-12,0,-8,36,20]];
const PST_EG = [null,
  [0,0,0,0,0,0,0,0, 80,76,70,64,64,70,76,80, 44,42,36,32,32,36,42,44, 20,16,12,8,8,12,16,20, 8,6,0,-2,-2,0,6,8, 2,2,-2,2,2,-2,2,2, 6,4,4,4,4,4,4,6, 0,0,0,0,0,0,0,0],
  [-50,-32,-20,-16,-16,-20,-32,-50, -26,-10,-4,2,2,-4,-10,-26, -16,-2,10,14,14,10,-2,-16, -10,6,16,22,22,16,6,-10, -10,4,14,20,20,14,4,-10, -16,-2,4,12,12,4,-2,-16, -26,-12,-6,0,0,-6,-12,-26, -40,-32,-16,-12,-12,-16,-32,-40],
  [-12,-8,-6,-4,-4,-6,-8,-12, -6,0,2,0,0,2,0,-6, 0,4,6,6,6,6,4,0, 0,6,10,12,12,10,6,0, -2,4,10,12,12,10,4,-2, -4,2,6,8,8,6,2,-4, -8,-6,-2,2,2,-2,-6,-8, -14,-6,-10,-4,-4,-10,-6,-14],
  [10,10,12,12,12,12,10,10, 12,12,12,10,10,8,10,10, 6,6,6,4,4,4,4,4, 4,4,6,2,2,2,2,4, 2,2,4,0,0,-2,-2,-2, -2,0,-2,0,-2,-4,-2,-6, -4,-4,0,0,-2,-2,-4,-4, -4,0,2,0,-2,-4,0,-10],
  [-6,8,12,14,14,12,8,6, -8,12,18,24,26,18,14,2, -10,4,10,26,28,20,12,6, 0,12,16,28,32,24,20,14, -8,12,12,26,20,18,16,10, -10,-12,8,4,6,8,4,0, -14,-14,-18,-8,-8,-14,-20,-20, -20,-18,-14,-24,-6,-20,-16,-26],
  [-60,-36,-24,-18,-18,-20,-28,-55, -24,4,10,14,14,16,8,-18, -4,14,22,24,24,26,18,-2, -8,16,26,32,32,28,18,-6, -14,4,22,30,30,22,6,-14, -18,0,12,22,22,12,2,-18, -26,-8,4,12,12,4,-8,-26, -50,-32,-20,-12,-22,-14,-30,-50]];
// signed (Black negative) value of a piece on a square, for the running totals
const SQ_MG = new Int16Array(16 * 128), SQ_EG = new Int16Array(16 * 128);
for (let t = P; t <= K; t++) for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
  const sq = r * 16 + c, w = r * 8 + c, b = (7 - r) * 8 + c;
  SQ_MG[t * 128 + sq] = MG[t] + PST_MG[t][w]; SQ_EG[t * 128 + sq] = EG[t] + PST_EG[t][w];
  SQ_MG[(t + 8) * 128 + sq] = -MG[t] - PST_MG[t][b]; SQ_EG[(t + 8) * 128 + sq] = -EG[t] - PST_EG[t][b];
}

// ---------------------------------------------------------------- hashing: two 32-bit halves, from a fixed seed
let seed = 0x9e3779b9;
const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const Z_LO = new Int32Array(16 * 128).map(rnd32), Z_HI = new Int32Array(16 * 128).map(rnd32);
const ZC_LO = new Int32Array(16).map(rnd32), ZC_HI = new Int32Array(16).map(rnd32), ZE_LO = new Int32Array(129).map(rnd32), ZE_HI = new Int32Array(129).map(rnd32);
const ZT_LO = rnd32(), ZT_HI = rnd32();
ZE_LO[128] = ZE_HI[128] = 0;                                              // 128 = no en passant square

const MAX_GAME = 8192;

/** A position with its history: every rule of chess lives here, for the live game and for the engine alike. */
export class Position {
  constructor(fen = START_FEN) {
    this.board = new Uint8Array(128);
    this.list = new Uint8Array(32); this.count = [0, 0]; this.slot = new Uint8Array(128);      // where each side's men stand
    this.king = [-1, -1];
    this.uMove = new Int32Array(MAX_GAME); this.uState = new Int32Array(MAX_GAME); this.uLo = new Int32Array(MAX_GAME); this.uHi = new Int32Array(MAX_GAME);
    this.load(fen);
  }
  clear() {
    this.board.fill(0); this.count[0] = this.count[1] = 0; this.king[0] = this.king[1] = -1;
    this.mg = this.eg = this.phase = this.lo = this.hi = this.sp = this.half = this.castling = this.side = 0; this.ep = 128; this.full = 1;
  }
  load(fen) {
    this.clear();
    const [men, side = 'w', rights = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
    men.split('/').forEach((row, r) => { let c = 0; for (const ch of row) { if (ch >= '1' && ch <= '8') c += +ch; else { const t = LETTERS.indexOf(ch.toUpperCase()); this.put(r * 16 + c++, ch === ch.toUpperCase() ? t : t + 8); } } });
    this.finish(side === 'w' ? 0 : 1, (rights.includes('K') ? WK : 0) | (rights.includes('Q') ? WQ : 0) | (rights.includes('k') ? BK : 0) | (rights.includes('q') ? BQ : 0), ep === '-' ? 128 : parseSq(ep));
    this.half = +half || 0; this.full = +full || 1;
    return this;
  }
  /** From the courtyard's 8 x 8 array of 'wP' / 'bK' / null, its castling flags and an en passant square [r, c]. */
  loadBoard(rows, side, castling = {}, ep = null) {
    this.clear();
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = rows[r][c]; if (p) this.put(r * 16 + c, LETTERS.indexOf(p[1]) + (p[0] === 'b' ? 8 : 0)); }
    this.finish(side === 'w' ? 0 : 1, (castling?.wK ? WK : 0) | (castling?.wQ ? WQ : 0) | (castling?.bK ? BK : 0) | (castling?.bQ ? BQ : 0), ep ? ep[0] * 16 + ep[1] : 128);
    return this;
  }
  finish(side, rights, ep) {
    const b = this.board;
    if (b[0x74] !== K) rights &= ~(WK | WQ); if (b[0x77] !== R) rights &= ~WK; if (b[0x70] !== R) rights &= ~WQ;
    if (b[0x04] !== K + 8) rights &= ~(BK | BQ); if (b[0x07] !== R + 8) rights &= ~BK; if (b[0x00] !== R + 8) rights &= ~BQ;
    this.side = side; this.castling = rights; this.ep = ep !== 128 && this.epPossible(ep) ? ep : 128;
    this.lo ^= ZC_LO[rights] ^ ZE_LO[this.ep] ^ (side ? ZT_LO : 0); this.hi ^= ZC_HI[rights] ^ ZE_HI[this.ep] ^ (side ? ZT_HI : 0);
  }
  fen() {
    let s = '';
    for (let r = 0; r < 8; r++) { let gap = 0; for (let c = 0; c < 8; c++) { const p = this.board[r * 16 + c]; if (!p) { gap++; continue; } if (gap) { s += gap; gap = 0; } const l = LETTERS[p & 7]; s += p > 8 ? l.toLowerCase() : l; } if (gap) s += gap; if (r < 7) s += '/'; }
    const k = this.castling, rights = (k & WK ? 'K' : '') + (k & WQ ? 'Q' : '') + (k & BK ? 'k' : '') + (k & BQ ? 'q' : '');
    return `${s} ${this.side ? 'b' : 'w'} ${rights || '-'} ${this.ep === 128 ? '-' : name(this.ep)} ${this.half} ${this.full}`;
  }

  /** The courtyard's view of the board, castling rights and en passant square: what loadBoard takes. */
  rows() { return Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => { const p = this.board[r * 16 + c]; return p ? 'wb'[p >> 3] + LETTERS[p & 7] : null; })); }
  get rights() { const k = this.castling; return { wK: !!(k & WK), wQ: !!(k & WQ), bK: !!(k & BK), bQ: !!(k & BQ) }; }
  get epSquare() { return this.ep === 128 ? null : [this.ep >> 4, this.ep & 7]; }

  put(sq, p) {
    const c = p >> 3, i = c * 16 + this.count[c]++, z = p * 128 + sq;
    this.board[sq] = p; this.list[i] = sq; this.slot[sq] = i; if ((p & 7) === K) this.king[c] = sq;
    this.mg += SQ_MG[z]; this.eg += SQ_EG[z]; this.phase += PHASE[p & 7]; this.lo ^= Z_LO[z]; this.hi ^= Z_HI[z];
  }
  lift(sq) {
    const p = this.board[sq], c = p >> 3, i = this.slot[sq], last = this.list[c * 16 + --this.count[c]], z = p * 128 + sq;
    this.list[i] = last; this.slot[last] = i; this.board[sq] = 0;
    this.mg -= SQ_MG[z]; this.eg -= SQ_EG[z]; this.phase -= PHASE[p & 7]; this.lo ^= Z_LO[z]; this.hi ^= Z_HI[z];
  }
  slide(from, to) {
    const p = this.board[from], i = this.slot[from], a = p * 128 + from, b = p * 128 + to;
    this.board[from] = 0; this.board[to] = p; this.list[i] = to; this.slot[to] = i; if ((p & 7) === K) this.king[p >> 3] = to;
    this.mg += SQ_MG[b] - SQ_MG[a]; this.eg += SQ_EG[b] - SQ_EG[a]; this.lo ^= Z_LO[a] ^ Z_LO[b]; this.hi ^= Z_HI[a] ^ Z_HI[b];
  }

  attacked(sq, by) {
    const b = this.board, o = by << 3, pawn = by ? -16 : 16;                 // a white pawn attacks from one row below
    let s = sq + pawn - 1; if (!(s & 0x88) && b[s] === P + o) return true;
    s = sq + pawn + 1; if (!(s & 0x88) && b[s] === P + o) return true;
    for (let i = 0; i < 8; i++) { s = sq + LEAP[i]; if (!(s & 0x88) && b[s] === N + o) return true; }
    for (let i = 0; i < 8; i++) {
      const d = ALL8[i], line = i < 4 ? B : R; s = sq + d;
      if (s & 0x88) continue;
      if (b[s] === K + o) return true;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === line + o || p === Q + o) return true; break; } s += d; }
    }
    return false;
  }
  inCheck(c = this.side) { const k = this.king[c]; return k >= 0 && this.attacked(k, c ^ 1); }

  // An en passant square only counts when the side to move can really capture there: that is what makes two
  // positions "the same" for the threefold rule.
  epPossible(ep) {
    const b = this.board, us = this.side, mine = P + (us << 3), back = us ? -16 : 16, victim = ep + back, their = P + ((us ^ 1) << 3);
    if (b[ep] || b[victim] !== their) return false;
    for (const d of [-1, 1]) {
      const from = victim + d; if (from & 0x88 || b[from] !== mine) continue;
      b[from] = 0; b[victim] = 0; b[ep] = mine; const bad = this.inCheck(us); b[from] = mine; b[victim] = their; b[ep] = 0;
      if (!bad) return true;
    }
    return false;
  }

  /** Pseudo-legal moves into out[at...]; returns the end. `loud` = captures and queening only. */
  gen(out, at, loud = false) {
    const b = this.board, us = this.side, o = us << 3, base = us * 16, n = this.count[us];
    for (let i = base; i < base + n; i++) {
      const from = this.list[i], t = b[from] & 7;
      if (t === P) {
        const d = us ? 16 : -16, last = us ? 7 : 0, one = from + d;
        if (one & 0x88) continue;
        const promo = one >> 4 === last;
        if (!b[one]) {
          if (promo) { const m = from | one << 7; out[at++] = m | Q << 18; if (!loud) { out[at++] = m | N << 18; out[at++] = m | R << 18; out[at++] = m | B << 18; } }
          else if (!loud) { out[at++] = from | one << 7; if (from >> 4 === (us ? 1 : 6) && !b[one + d]) out[at++] = from | (one + d) << 7 | DOUBLE; }
        }
        for (let k = -1; k <= 1; k += 2) {
          const to = one + k; if (to & 0x88) continue; const v = b[to];
          if (v && v >> 3 !== us) {
            const m = from | to << 7 | v << 14;
            if (promo) { out[at++] = m | Q << 18; if (!loud) { out[at++] = m | N << 18; out[at++] = m | R << 18; out[at++] = m | B << 18; } } else out[at++] = m;
          } else if (to === this.ep && !v) out[at++] = from | to << 7 | (P + (o ^ 8)) << 14 | EP;
        }
      } else if (t === N || t === K) {
        const steps = t === N ? LEAP : ALL8;
        for (let k = 0; k < 8; k++) { const to = from + steps[k]; if (to & 0x88) continue; const v = b[to]; if (v ? v >> 3 !== us : !loud) out[at++] = from | to << 7 | v << 14; }
        if (t === K && !loud) {
          const ks = this.castling & (us ? BK : WK), qs = this.castling & (us ? BQ : WQ);
          if ((ks || qs) && !this.attacked(from, us ^ 1)) {
            if (ks && !b[from + 1] && !b[from + 2] && !this.attacked(from + 1, us ^ 1)) out[at++] = from | (from + 2) << 7 | CASTLE;
            if (qs && !b[from - 1] && !b[from - 2] && !b[from - 3] && !this.attacked(from - 1, us ^ 1)) out[at++] = from | (from - 2) << 7 | CASTLE;
          }
        }
      } else {
        const rays = RAYS[t];
        for (let k = 0; k < rays.length; k++) {
          const d = rays[k];
          for (let to = from + d; !(to & 0x88); to += d) { const v = b[to]; if (v) { if (v >> 3 !== us) out[at++] = from | to << 7 | v << 14; break; } if (!loud) out[at++] = from | to << 7; }
        }
      }
    }
    return at;
  }

  /** Play a pseudo-legal move. Returns false (and takes it back) when it leaves the mover's king in check. */
  make(m) {
    const from = FROM(m), to = TO(m), cap = CAP(m), us = this.side, i = this.sp++, pawn = (this.board[from] & 7) === P;
    this.uMove[i] = m; this.uState[i] = this.castling | this.ep << 4 | this.half << 12; this.uLo[i] = this.lo; this.uHi[i] = this.hi;
    if (cap) this.lift(m & EP ? to + (us ? -16 : 16) : to);
    this.slide(from, to);
    if (PROMO(m)) { this.lift(to); this.put(to, PROMO(m) + (us << 3)); }
    if (m & CASTLE) { if (to > from) this.slide(from + 3, from + 1); else this.slide(from - 4, from - 1); }
    const rights = this.castling & RIGHTS[from] & RIGHTS[to];
    this.lo ^= ZC_LO[this.castling] ^ ZC_LO[rights] ^ ZE_LO[this.ep] ^ ZT_LO; this.hi ^= ZC_HI[this.castling] ^ ZC_HI[rights] ^ ZE_HI[this.ep] ^ ZT_HI;
    this.castling = rights; this.ep = 128; this.half = cap || pawn ? 0 : this.half + 1; this.side = us ^ 1; this.full += us;
    if (this.inCheck(us)) { this.unmake(); return false; }
    if (m & DOUBLE) { const ep = (from + to) >> 1; if (this.epPossible(ep)) { this.ep = ep; this.lo ^= ZE_LO[ep]; this.hi ^= ZE_HI[ep]; } }
    return true;
  }
  unmake() {
    const i = --this.sp, m = this.uMove[i], from = FROM(m), to = TO(m), cap = CAP(m), us = this.side ^= 1, s = this.uState[i];
    if (PROMO(m)) { this.lift(to); this.put(to, P + (us << 3)); }
    this.slide(to, from);
    if (m & CASTLE) { if (to > from) this.slide(from + 1, from + 3); else this.slide(from - 1, from - 4); }
    if (cap) this.put(m & EP ? to + (us ? -16 : 16) : to, cap);
    this.castling = s & 15; this.ep = (s >> 4) & 255; this.half = s >> 12; this.lo = this.uLo[i]; this.hi = this.uHi[i]; this.full -= us;
  }
  pass() {
    const i = this.sp++; this.uMove[i] = 0; this.uState[i] = this.castling | this.ep << 4 | this.half << 12; this.uLo[i] = this.lo; this.uHi[i] = this.hi;
    this.lo ^= ZE_LO[this.ep] ^ ZT_LO; this.hi ^= ZE_HI[this.ep] ^ ZT_HI; this.ep = 128; this.half = 0; this.side ^= 1;
  }
  unpass() { const i = --this.sp, s = this.uState[i]; this.ep = (s >> 4) & 255; this.half = s >> 12; this.lo = this.uLo[i]; this.hi = this.uHi[i]; this.side ^= 1; }

  legal() { const list = []; list.length = this.gen(list, 0); return list.filter((m) => { if (!this.make(m)) return false; this.unmake(); return true; }); }
  perft(d) { let n = 0; for (const m of this.legal()) { if (d === 1) { n++; continue; } this.make(m); n += this.perft(d - 1); this.unmake(); } return n; }

  /** How often this position stood on the board before. */
  repeats() { let n = 0; for (let i = this.sp - 2, end = Math.max(0, this.sp - this.half); i >= end; i -= 2) if (this.uLo[i] === this.lo && this.uHi[i] === this.hi) n++; return n; }
  /** Neither side can ever give mate: bare kings, one minor piece, or bishops that all stand on one colour. */
  deadMaterial() {
    if (this.count[0] + this.count[1] <= 2) return true;
    let knights = 0, light = 0, dark = 0;
    for (let c = 0; c < 2; c++) for (let i = c * 16; i < c * 16 + this.count[c]; i++) {
      const sq = this.list[i], t = this.board[sq] & 7;
      if (t === K) continue; if (t === N) knights++; else if (t === B) { if ((sq + (sq >> 4)) & 1) dark++; else light++; } else return false;
    }
    return knights ? knights === 1 && !light && !dark : !light || !dark;
  }
  /** null while the game goes on, else 'checkmate' | 'stalemate' | 'material' | 'threefold' | 'fifty'. Checkmate comes first. */
  outcome() {
    if (!this.legal().length) return this.inCheck() ? 'checkmate' : 'stalemate';
    return this.deadMaterial() ? 'material' : this.repeats() >= 2 ? 'threefold' : this.half >= 100 ? 'fifty' : null;
  }
  /** The legal move written as 'e2e4' or 'e7e8q', or 0. */
  find(uci) { return this.legal().find((m) => moveName(m) === uci) || 0; }

  // ---- what the exchange on the target square is worth to the side playing m
  see(m) {
    const b = this.board, to = TO(m), from = FROM(m), gain = SEE_GAIN, gone = SEE_GONE, men = SEE_MEN; let n = 0, side = this.side, sq = from, held = b[from] & 7;
    gain[0] = VALUE[CAP(m) & 7]; let taken = 0, epSq = -1;
    if (m & EP) { epSq = to + (side ? -16 : 16); taken = b[epSq]; b[epSq] = 0; }
    for (;;) {
      gone[n] = sq; men[n] = b[sq]; b[sq] = 0; n++; side ^= 1;
      sq = this.weakest(to, side); if (sq < 0) break;
      gain[n] = VALUE[held] - gain[n - 1]; held = b[sq] & 7;
      if (held === K && this.weakest(to, side ^ 1) >= 0) break;              // a king may not take a defended piece
      if (n > 30) break;
    }
    for (let i = n - 1; i >= 0; i--) b[gone[i]] = men[i];
    if (epSq >= 0) b[epSq] = taken;
    while (--n > 0) gain[n - 1] = -Math.max(-gain[n - 1], gain[n]);
    return gain[0];
  }
  weakest(to, side) {
    const b = this.board, o = side << 3, d = side ? -16 : 16;
    let s = to + d - 1; if (!(s & 0x88) && b[s] === P + o) return s;
    s = to + d + 1; if (!(s & 0x88) && b[s] === P + o) return s;
    for (let i = 0; i < 8; i++) { s = to + LEAP[i]; if (!(s & 0x88) && b[s] === N + o) return s; }
    let best = 9, at = -1;
    for (let i = 0; i < 8; i++) {
      const step = ALL8[i], line = i < 4 ? B : R; s = to + step; let near = true;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p >> 3 === side) { const t = p & 7; if ((t === line || t === Q || (t === K && near)) && t < best) { best = t; at = s; } } break; } s += step; near = false; }
    }
    return at;
  }
}
const SEE_GAIN = new Int32Array(40), SEE_GONE = new Int32Array(40), SEE_MEN = new Int32Array(40);

export const moveName = (m) => name(FROM(m)) + name(TO(m)) + (PROMO(m) ? LETTERS[PROMO(m)].toLowerCase() : '');
/** The move as the courtyard sees it: rows and files, the square of the piece taken, and what happens besides. */
export const describeMove = (m) => {
  const from = FROM(m), to = TO(m), ep = !!(m & EP);
  return { fr: from >> 4, fc: from & 7, tr: to >> 4, tc: to & 7, capture: CAP(m) ? [ep ? from >> 4 : to >> 4, to & 7] : null, enPassant: ep, castle: !!(m & CASTLE), promotion: PROMO(m) ? LETTERS[PROMO(m)] : null };
};

// ---------------------------------------------------------------- evaluation, in hundredths of a pawn for the side to move
const DIST = new Uint8Array(240);                                          // king steps between two squares, by difference
for (let a = 0; a < 128; a++) for (let b = 0; b < 128; b++) if (!((a | b) & 0x88)) DIST[a - b + 119] = Math.max(Math.abs((a >> 4) - (b >> 4)), Math.abs((a & 7) - (b & 7)));
const PASS_MG = [0, 2, 4, 10, 22, 45, 80, 0], PASS_EG = [0, 8, 14, 28, 52, 90, 150, 0];      // by rows already travelled
const MOB_MG = [0, 0, 4, 4, 2, 1], MOB_EG = [0, 0, 4, 4, 4, 2], MOB_MID = [0, 0, 4, 6, 6, 12], HIT = [0, 0, 2, 2, 3, 5];
const pawnsOn = new Uint8Array(20), front = new Uint8Array(20), rear = new Uint8Array(20);     // per colour and file, files shifted by one

export function evaluate(pos) {
  const b = pos.board, list = pos.list;
  let mg = pos.mg, eg = pos.eg;
  // pawns first: how many on each file, the most and the least advanced
  pawnsOn.fill(0); for (let f = 0; f < 10; f++) { front[f] = 9; rear[f] = 0; front[10 + f] = 0; rear[10 + f] = 9; }
  for (let c = 0; c < 2; c++) for (let i = c * 16, e = i + pos.count[c]; i < e; i++) {
    const sq = list[i]; if ((b[sq] & 7) !== P) continue;
    const f = c * 10 + (sq & 7) + 1, r = sq >> 4; pawnsOn[f]++;
    if (c ? r > front[f] : r < front[f]) front[f] = r; if (c ? r < rear[f] : r > rear[f]) rear[f] = r;
  }
  for (let c = 0; c < 2; c++) {
    const s = c ? -1 : 1, us = c * 10, them = 10 - us, o = c << 3, foe = P + (o ^ 8), mine = P + o, ek = pos.king[c ^ 1], ok = pos.king[c], ahead = c ? 16 : -16;
    let m = 0, g = 0, bishops = 0, hits = 0, units = 0;
    for (let i = c * 16, e = i + pos.count[c]; i < e; i++) {
      const sq = list[i], t = b[sq] & 7, f = (sq & 7) + 1, r = sq >> 4;
      if (t === P) {
        const alone = !pawnsOn[us + f - 1] && !pawnsOn[us + f + 1];
        if (alone) { m -= pawnsOn[them + f] ? 10 : 16; g -= 14; }
        if (pawnsOn[us + f] > 1 && front[us + f] !== r) { m -= 8; g -= 20; }
        const held = (!((sq - ahead - 1) & 0x88) && b[sq - ahead - 1] === mine) || (!((sq - ahead + 1) & 0x88) && b[sq - ahead + 1] === mine);
        if (held) { m += 6; g += 5; }
        // passed: no enemy pawn ahead of it on this file or the next ones
        const past = c ? rear[them + f - 1] <= r && rear[them + f] <= r && rear[them + f + 1] <= r : rear[them + f - 1] >= r && rear[them + f] >= r && rear[them + f + 1] >= r;
        if (past && front[us + f] === r) {
          const gone = c ? r : 7 - r; let bonus = PASS_EG[gone]; m += PASS_MG[gone];
          if (b[sq + ahead]) bonus = bonus * 0.6 | 0; if (held) bonus = bonus * 1.2 | 0;
          if (gone >= 3 && ek >= 0 && ok >= 0) bonus += (DIST[ek - (sq + ahead) + 119] * 5 - DIST[ok - (sq + ahead) + 119] * 2) * (gone - 2);
          g += bonus;
        }
      } else if (t === K) {
        // pawns in front of the castled king, and files that lie open beside him
        for (let k = f - 1; k <= f + 1; k++) {
          if (k < 1 || k > 8) continue;
          const at = rear[us + k], gap = !pawnsOn[us + k] ? 9 : c ? at - r : r - at;
          m -= gap === 1 ? 0 : gap === 2 ? 8 : gap > 0 && gap < 9 ? 18 : 26; if (!pawnsOn[us + k] && !pawnsOn[them + k]) m -= 14;
        }
      } else {
        // squares it can go to, not counting those held by enemy pawns; and pressure on the enemy king
        let moves = 0, hit = 0; const steps = t === N ? LEAP : RAYS[t];
        for (let k = 0; k < steps.length; k++) {
          const d = steps[k];
          for (let to = sq + d; !(to & 0x88); to += d) {
            const v = b[to];
            if (ek >= 0 && DIST[to - ek + 119] <= 1) hit++;
            if (!v || v >> 3 !== c) { const a = to + ahead; if (!((!((a - 1) & 0x88) && b[a - 1] === foe) || (!((a + 1) & 0x88) && b[a + 1] === foe))) moves++; }
            if (v || t === N) break;
          }
        }
        m += (moves - MOB_MID[t]) * MOB_MG[t]; g += (moves - MOB_MID[t]) * MOB_EG[t];
        if (hit) { hits++; units += HIT[t] * hit; }
        if (t === B) bishops++;
        else if (t === R) {
          if (!pawnsOn[us + f]) { m += pawnsOn[them + f] ? 10 : 22; g += pawnsOn[them + f] ? 6 : 10; }
          if (r === (c ? 6 : 1)) { m += 10; g += 18; }
        }
        // a piece an enemy pawn attacks usually has to move
        const a = sq + ahead; if ((!((a - 1) & 0x88) && b[a - 1] === foe) || (!((a + 1) & 0x88) && b[a + 1] === foe)) { m -= 22; g -= 18; }
      }
    }
    if (bishops > 1) { m += 28; g += 45; }
    if (hits > 1) m += Math.min(320, units * units * 0.35 + units * 3 | 0);
    mg += s * m; eg += s * g;
  }
  const phase = Math.min(24, pos.phase); let v = (mg * phase + eg * (24 - phase)) / 24;
  // driving a bare-ish king to the edge, and endings that cannot be won for want of pawns
  const win = v > 0 ? 0 : 1, wk = pos.king[win], lk = pos.king[win ^ 1];
  if (phase <= 12 && wk >= 0 && lk >= 0) {
    let own = 0, other = 0; for (let f = 1; f < 9; f++) { own += pawnsOn[win * 10 + f]; other += pawnsOn[(win ^ 1) * 10 + f]; }
    if (!own && Math.abs(pos.eg) < 420) v *= 0.25;
    else if (!other && pos.count[win ^ 1] <= 2 && Math.abs(v) > 350) {
      const r = lk >> 4, f = lk & 7, edge = Math.max(3 - r, r - 4) + Math.max(3 - f, f - 4);
      v += (win ? -1 : 1) * (edge * 12 + (7 - DIST[wk - lk + 119]) * 8);
    }
  }
  v = Math.round(v * (1 - Math.max(0, pos.half - 20) / 160));              // nothing happening for long: closer to a draw
  return (pos.side ? -v : v) + 10;
}

// ---------------------------------------------------------------- search
const MATE = 30000, NEAR_MATE = MATE - 500, MAX_PLY = 100, STRIDE = 256, INF = 32000;
const REDUCE = new Uint8Array(64 * 64); for (let d = 1; d < 64; d++) for (let n = 1; n < 64; n++) REDUCE[d * 64 + n] = 0.6 + Math.log(d) * Math.log(n) / 2.1;

export class Searcher {
  constructor(bits = 19) {
    const n = 1 << bits; this.mask = n - 1;
    this.tKey = new Int32Array(n); this.tMove = new Int32Array(n); this.tScore = new Int16Array(n); this.tDepth = new Int8Array(n); this.tKind = new Uint8Array(n);
    this.moves = new Int32Array(STRIDE * (MAX_PLY + 2)); this.rank = new Int32Array(STRIDE * (MAX_PLY + 2));
    this.killers = new Int32Array(2 * (MAX_PLY + 2)); this.history = new Int32Array(16 * 128);
  }
  forget() { this.tKind.fill(0); this.history.fill(0); }

  /**
   * Think about a position. Returns { move, score, depth, nodes, ms }: `score` for the side to move, in hundredths of
   * a pawn, or beyond +-29500 when a mate is in sight.
   */
  think(pos, { ms = STRENGTH.thinkMs, depth = 64, variety = 0, random = Math.random } = {}) {
    const start = performance.now(), root = pos.legal();
    this.pos = pos; this.nodes = 0; this.stop = false; this.deadline = start + ms; this.killers.fill(0);
    for (let i = 0; i < this.history.length; i++) this.history[i] >>= 3;
    if (!root.length) return { move: 0, score: pos.inCheck() ? -MATE : 0, depth: 0, nodes: 0, ms: 0 };
    let line = root.map((m) => ({ m, extra: variety ? Math.floor(random() * (variety + 1)) : 0, s: CAP(m) ? pos.see(m) : 0 })).sort((a, b) => b.s - a.s);
    let best = line[0].m, score = 0, reached = 0;
    for (let d = 1; d <= Math.min(depth, 64); d++) {
      let alpha = -INF, top = null;
      for (let i = 0; i < line.length; i++) {
        const o = line[i]; pos.make(o.m); let s;
        const lo = Math.max(-INF, alpha - o.extra);
        if (!i) s = -this.search(d - 1, -INF, INF, 1, true);
        else { s = -this.search(d - 1, -lo - 1, -lo, 1, true); if (s > lo && !this.stop) s = -this.search(d - 1, -INF, -lo, 1, true); }
        pos.unmake(); if (this.stop) break;
        if (Math.abs(s) < NEAR_MATE) s += o.extra;
        if (s > alpha) { alpha = s; top = o; }
      }
      if (top) { best = top.m; score = alpha; line = [top, ...line.filter((o) => o !== top)]; }      // a half-finished pass still counts: it looked at the old best move first
      if (this.stop) break;
      reached = d;
      if (line.length === 1 || (Math.abs(score) > NEAR_MATE && MATE - Math.abs(score) <= d) || performance.now() - start > ms * 0.6) break;
    }
    return { move: best, score, depth: reached, nodes: this.nodes, ms: performance.now() - start };
  }

  tick() { if ((++this.nodes & 1023) === 0 && performance.now() > this.deadline) this.stop = true; return this.stop; }

  order(from, end, hashMove, ply) {
    const { moves, rank, pos } = this, k = ply * 2;
    for (let i = from; i < end; i++) {
      const m = moves[i], cap = CAP(m) & 7;
      if (m === hashMove) rank[i] = 2e9;
      else if (cap || PROMO(m)) {
        const mover = pos.board[FROM(m)] & 7, fair = PROMO(m) ? PROMO(m) === Q : VALUE[cap] >= VALUE[mover] || pos.see(m) >= 0;
        rank[i] = (fair ? 1e9 : -1e9) + VALUE[cap] * 16 + VALUE[PROMO(m)] - mover;
      } else rank[i] = m === this.killers[k] ? 9e8 : m === this.killers[k + 1] ? 8e8 : this.history[pos.board[FROM(m)] * 128 + TO(m)];
    }
  }
  pick(i, end) {
    const { moves, rank } = this; let b = i; for (let j = i + 1; j < end; j++) if (rank[j] > rank[b]) b = j;
    const m = moves[b], r = rank[b]; moves[b] = moves[i]; rank[b] = rank[i]; moves[i] = m; rank[i] = r; return m;
  }

  search(depth, alpha, beta, ply, mayPass) {
    const { pos } = this;
    if (this.tick()) return 0;
    if (pos.repeats() || pos.deadMaterial()) return 0;
    const check = pos.inCheck();
    if (pos.half >= 100 && !(check && !pos.legal().length)) return 0;
    if (check && ply < 40) depth++;
    if (depth <= 0 || ply >= MAX_PLY - 1) return this.quiet(alpha, beta, ply, 0);
    if (alpha < -MATE + ply) alpha = -MATE + ply; if (beta > MATE - ply - 1) beta = MATE - ply - 1; if (alpha >= beta) return alpha;

    const slot = pos.lo & this.mask, pv = beta - alpha > 1; let hashMove = 0;
    if (this.tKind[slot] && this.tKey[slot] === pos.hi) {
      hashMove = this.tMove[slot];
      if (!pv && this.tDepth[slot] >= depth) {
        let s = this.tScore[slot]; const kind = this.tKind[slot]; if (s > NEAR_MATE) s -= ply; else if (s < -NEAR_MATE) s += ply;
        if (kind === 1 || (kind === 2 && s >= beta) || (kind === 3 && s <= alpha)) return s;
      }
    }
    const still = check ? -INF : evaluate(pos), us = pos.side;
    if (!pv && !check && Math.abs(beta) < NEAR_MATE) {
      if (depth <= 3 && still - 90 * depth >= beta) return still;           // far ahead already
      if (mayPass && depth >= 3 && still >= beta && this.pieces(us)) {      // even doing nothing holds
        pos.pass(); const s = -this.search(depth - 3 - (depth >> 2), -beta, -beta + 1, ply + 1, false); pos.unpass();
        if (this.stop) return 0; if (s >= beta) return s > NEAR_MATE ? beta : s;
      }
    }
    const hopeless = !pv && !check && depth <= 2 && still + 110 + 110 * depth <= alpha && Math.abs(alpha) < NEAR_MATE;

    const from = ply * STRIDE, end = pos.gen(this.moves, from); this.order(from, end, hashMove, ply);
    let best = -INF, bestMove = 0, played = 0; const alpha0 = alpha;
    for (let i = from; i < end; i++) {
      const m = this.pick(i, end), calm = !CAP(m) && !PROMO(m), piece = pos.board[FROM(m)];
      if (!pos.make(m)) continue;
      played++;
      const gives = pos.inCheck();
      if (hopeless && calm && !gives && played > 1) { pos.unmake(); if (still > best) best = still; continue; }
      let s;
      if (played === 1) s = -this.search(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let cut = 0;
        if (depth >= 3 && played > 3 && calm && !check && !gives) { cut = REDUCE[Math.min(63, depth) * 64 + Math.min(63, played)]; if (pv && cut) cut--; if (this.rank[i] >= 8e8 && cut) cut--; cut = Math.min(cut, depth - 2); }
        s = -this.search(depth - 1 - cut, -alpha - 1, -alpha, ply + 1, true);
        if (cut && s > alpha) s = -this.search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && s < beta) s = -this.search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmake(); if (this.stop) return 0;
      if (s > best) { best = s; bestMove = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) {
        if (calm) {
          const k = ply * 2; if (this.killers[k] !== m) { this.killers[k + 1] = this.killers[k]; this.killers[k] = m; }
          const h = piece * 128 + TO(m); this.history[h] = Math.min(7e8, this.history[h] + depth * depth);
        }
        break;
      }
    }
    if (!played) return check ? -MATE + ply : 0;
    this.tKey[slot] = pos.hi; this.tMove[slot] = bestMove; this.tDepth[slot] = Math.min(120, depth); this.tKind[slot] = best >= beta ? 2 : best > alpha0 ? 1 : 3;
    this.tScore[slot] = best > NEAR_MATE ? best + ply : best < -NEAR_MATE ? best - ply : best;
    return best;
  }
  pieces(c) { const { pos } = this; for (let i = c * 16, e = i + pos.count[c]; i < e; i++) { const t = pos.board[pos.list[i]] & 7; if (t !== P && t !== K) return true; } return false; }

  // Play out captures until the position is quiet, so nothing is judged in the middle of an exchange.
  quiet(alpha, beta, ply, deep) {
    const { pos } = this;
    if (this.tick()) return 0;
    if (ply >= MAX_PLY - 1) return evaluate(pos);
    const check = deep < 6 && pos.inCheck(); let best = -INF;
    if (!check) { best = evaluate(pos); if (best >= beta) return best; if (best > alpha) alpha = best; }
    const floor = best, from = ply * STRIDE, end = pos.gen(this.moves, from, !check); this.order(from, end, 0, ply);
    let played = 0;
    for (let i = from; i < end; i++) {
      const m = this.pick(i, end);
      if (!check && (this.rank[i] < 0 || (!PROMO(m) && floor + VALUE[CAP(m) & 7] + 150 <= alpha))) continue;      // loses material, or cannot catch up
      if (!pos.make(m)) continue;
      played++; const s = -this.quiet(-beta, -alpha, ply + 1, deep + 1); pos.unmake(); if (this.stop) return 0;
      if (s > best) best = s; if (s > alpha) alpha = s; if (alpha >= beta) break;
    }
    return check && !played ? -MATE + ply : best;
  }
}

// ---------------------------------------------------------------- opening book: sound main lines, one picked at random
export const BOOK_LINES = `
e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7
e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4 e4d6
e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6
e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 e1g1 d7d6
e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4
e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5 f8b4 e1g1 e8g8
e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5
e2e4 e7e5 b1c3 g8f6 f1c4 b8c6 d2d3 f8b4
e2e4 e7e5 f1c4 g8f6 d2d3 c7c6 g1f3 d7d5
e2e4 e7e5 f2f4 e5f4 g1f3 d7d6 d2d4 g7g5
e2e4 e7e5 d2d4 e5d4 d1d4 b8c6 d4e3 g8f6
e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6
e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 d7d6
e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6
e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7
e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4
e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7
e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6
e2e4 e7e6 d2d4 d7d5 e4d5 e6d5 g1f3 g8f6
e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6
e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6
e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4 g8f6
d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8
d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5
d2d4 d7d5 c2c4 e7e6 g1f3 g8f6 g2g3 f8e7 f1g2 e8g8
d2d4 d7d5 g1f3 g8f6 c1f4 c7c5 e2e3 b8c6 c2c3 e7e6
d2d4 d7d5 c1f4 g8f6 e2e3 c7c5 c2c3 b8c6
d2d4 d7d5 g1f3 g8f6 e2e3 e7e6 f1d3 c7c5
d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5
d2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3 f8e7
d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8
d2d4 g8f6 c1g5 d7d5 e2e3 e7e6
d2d4 g8f6 g1f3 d7d5 c2c4 e7e6
c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5
c2c4 g8f6 b1c3 e7e6 d2d4 d7d5
g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7
g1f3 d7d5 d2d4 g8f6 c2c4 e7e6
g1f3 g8f6 c2c4 e7e6 d2d4 d7d5
b2b3 e7e5 c1b2 b8c6 e2e3 g8f6
f2f4 d7d5 g1f3 g8f6 e2e3 g7g6
g2g3 d7d5 f1g2 g8f6 g1f3 c7c6
b1c3 d7d5 d2d4 g8f6
e2e3 d7d5 d2d4 g8f6
d2d3 d7d5 g1f3 g8f6`.trim().split('\n').map((l) => l.split(' '));
let book = null;
function bookMove(pos, plies, random) {
  if (pos.sp >= plies) return 0;
  if (!book) {
    book = new Map(); const p = new Position();
    for (const l of BOOK_LINES) { p.load(START_FEN); for (const u of l) { const m = p.find(u), k = p.lo + ':' + p.hi; if (!m) throw new Error(`bad book line ${l.join(' ')} at ${u}`); if (!book.has(k)) book.set(k, []); book.get(k).push(m); p.make(m); } }
  }
  const list = book.get(pos.lo + ':' + pos.hi); return list ? list[Math.floor(random() * list.length)] : 0;
}

/** The courtyard opponent's move, at STRENGTH. `searcher` carries what it learned from one move to the next. */
export function chooseMove(pos, searcher, strength = STRENGTH, random = Math.random) {
  const known = bookMove(pos, strength.bookPlies, random);
  if (known) return { move: known, score: 0, depth: 0, nodes: 0, ms: 0, book: true };
  const depth = strength.maxDepth + Math.round(strength.endgameDepth * (1 - Math.min(24, pos.phase) / 24));
  return searcher.think(pos, { ms: strength.thinkMs, depth, variety: strength.varietyCp, random });
}
