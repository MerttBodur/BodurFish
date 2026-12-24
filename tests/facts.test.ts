import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { findFact } from '../src/core/facts';
import { parseGame } from '../src/core/pgn';
import type { Label, ReviewedMove, Score } from '../src/core/types';

interface Engine { lineAfter?: string[]; bestLine?: string[]; evalAfter?: Score | null }

const playUci = (chess: Chess, uci: string) =>
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

function reviewed(fenBefore: string, uci: string, label: Label, engine: Engine = {}): ReviewedMove {
  const chess = new Chess(fenBefore);
  const move = playUci(chess, uci);
  const bestLine = engine.bestLine ?? [uci];
  return {
    ply: 1, color: move.color, san: move.san, uci, fenBefore, fenAfter: chess.fen(), captured: move.captured !== undefined,
    label, loss: 0.2, before: 0.5, after: 0.3,
    bestSan: playUci(new Chess(fenBefore), bestLine[0]).san,
    evalAfter: engine.evalAfter === undefined ? { type: 'cp', value: 0 } : engine.evalAfter,
    lineAfter: engine.lineAfter ?? [],
    bestLine,
  };
}

const FOOL = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
const FOOL_BLACK = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
// White's Bc4 walks into the queen on d5 with nothing guarding c4.
const BISHOP_HANGS = '4k3/8/8/3q4/8/8/8/4KB2 w - - 0 1';
// White's rook on d1 can take the queen on d5.
const QUEEN_EN_PRISE = '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1';

test('mate allowed, in one', () => expect(findFact(
  reviewed(FOOL, 'g2g4', 'Blunder', { lineAfter: ['d8h4'], evalAfter: { type: 'mate', value: -1 } }),
  { type: 'cp', value: -30 }, undefined)).toEqual({ kind: 'mateAllowed', n: 1, reply: 'Qh4#' }));

test('mate missed', () => expect(findFact(
  reviewed(FOOL_BLACK, 'd7d6', 'Blunder', { bestLine: ['d8h4'], lineAfter: ['b1c3'], evalAfter: { type: 'cp', value: -200 } }),
  { type: 'mate', value: -1 }, undefined)).toEqual({ kind: 'mateMissed', n: 1, best: 'Qh4#' }));

test('fork allowed', () => expect(findFact(
  reviewed('4k3/8/8/8/3n4/8/3K4/R7 w - - 0 1', 'd2e1', 'Blunder', { lineAfter: ['d4c2', 'e1d1', 'c2a1'], evalAfter: { type: 'cp', value: -500 } }),
  { type: 'cp', value: -300 }, undefined)).toEqual({ kind: 'forkAllowed', reply: 'Nc2+', targets: ['king', 'rook'] }));

test('material lost, with the undefended piece', () => expect(findFact(
  reviewed(BISHOP_HANGS, 'f1c4', 'Blunder', { lineAfter: ['d5c4', 'e1d2'], evalAfter: { type: 'cp', value: -1200 } }),
  { type: 'cp', value: -900 }, undefined)).toEqual({ kind: 'materialLost', thing: 'bishop', undefended: { piece: 'bishop', square: 'c4' } }));

test('material missed', () => expect(findFact(
  reviewed(QUEEN_EN_PRISE, 'e1e2', 'Mistake', { bestLine: ['d1d5'], lineAfter: ['d5a5'], evalAfter: { type: 'cp', value: -400 } }),
  { type: 'cp', value: 900 }, undefined)).toEqual({ kind: 'materialMissed', thing: 'queen', best: 'Rxd5' }));

test('material won', () => expect(findFact(
  reviewed(QUEEN_EN_PRISE, 'd1d5', 'Best', { lineAfter: ['e8e7'], evalAfter: { type: 'cp', value: 900 } }),
  { type: 'cp', value: 900 }, undefined)).toEqual({ kind: 'materialWon', thing: 'queen' }));

test('a good move that forks', () => expect(findFact(
  reviewed('4k3/8/8/8/3n4/8/8/R3K3 b - - 1 1', 'd4c2', 'Great', { lineAfter: ['e1d1', 'c2a1'], evalAfter: { type: 'cp', value: -500 } }),
  { type: 'cp', value: 0 }, undefined)).toEqual({ kind: 'fork', targets: ['king', 'rook'] }));

test('an ordinary recapture wins nothing', () => {
  const [, , exd5, qxd5] = parseGame('1. e4 d5 2. exd5 Qxd5 *').moves;
  const move = reviewed(qxd5.fenBefore, qxd5.uci, 'Best', { lineAfter: ['b1c3'] });
  expect(findFact(move, { type: 'cp', value: -100 }, exd5)).toBeNull();
});

test('a finished exchange is not blamed on the next move', () => {
  const moves = parseGame('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. Nc3 *').moves;
  const [dxc6, nc3] = moves.slice(7);
  const move = reviewed(nc3.fenBefore, nc3.uci, 'Inaccuracy', { lineAfter: ['g8f6'] });
  expect(findFact(move, { type: 'cp', value: 0 }, dxc6)?.kind).not.toBe('materialLost');
});

test('a loss counts from before the move even after a capture', () => {
  const [, , exd5, bh3] = parseGame('1. e4 d5 2. exd5 Bh3 *').moves;
  const move = reviewed(bh3.fenBefore, bh3.uci, 'Blunder', { lineAfter: ['g2h3', 'g8f6'], evalAfter: { type: 'cp', value: 400 } });
  expect(findFact(move, { type: 'cp', value: 60 }, exd5))
    .toEqual({ kind: 'materialLost', thing: 'bishop', undefended: { piece: 'bishop', square: 'h3' } });
});

test('a Brilliant sacrifice gets no loss fact',() => expect(findFact(
  reviewed(BISHOP_HANGS, 'f1c4', 'Brilliant', { lineAfter: ['d5c4', 'e1d2'], evalAfter: { type: 'cp', value: -1200 } }),
  { type: 'cp', value: -900 }, undefined)).toBeNull());

test('an illegal engine line gives no fact', () => expect(findFact(
  reviewed(BISHOP_HANGS, 'f1c4', 'Blunder', { lineAfter: ['a1a2'], evalAfter: { type: 'cp', value: -1200 } }),
  { type: 'cp', value: -900 }, undefined)).toBeNull());

test('a mate the engine line does not reach is dropped', () => expect(findFact(
  reviewed(FOOL, 'g2g4', 'Blunder', { lineAfter: ['b8c6'], evalAfter: { type: 'mate', value: -1 } }),
  { type: 'cp', value: -30 }, undefined)).toBeNull());

test('the last move of a finished game gives no fact and does not throw', () => expect(findFact(
  reviewed(FOOL_BLACK, 'd8h4', 'Best', { lineAfter: [], evalAfter: null }),
  { type: 'mate', value: -1 }, undefined)).toBeNull());

// 9opx3qh7, 10... Nxf3+ 11. Bxf3: an even knight trade.
const [KNIGHT_TAKES, BISHOP_TAKES] = parseGame('1. d4 e5 2. dxe5 d6 3. exd6 Bxd6 4. Nf3 Nf6 5. Nc3 O-O 6. a3 Nc6 '
  + '7. e3 a6 8. Be2 h6 9. O-O Ne5 10. Bd2 Nxf3+ 11. Bxf3 *').moves.slice(-2);
// The bishop that takes on e4 stands attacked for three plies before the rook takes it back.
const LATE_RECAPTURE = ['f8e8', 'c3e2', 'f6e4', 'f3e4', 'd8h4', 'f2f4', 'e8e4', 'e2c3', 'e4e8', 'd2e1'];

test.each([
  ['is played out when the line goes on', LATE_RECAPTURE],
  ['gives no fact when the line stops before it', LATE_RECAPTURE.slice(0, 6)],
])('a recapture still to come %s', (_name, lineAfter) => {
  const move = reviewed(BISHOP_TAKES.fenBefore, BISHOP_TAKES.uci, 'Best', { lineAfter, evalAfter: { type: 'cp', value: 46 } });
  expect(findFact(move, { type: 'cp', value: 41 }, KNIGHT_TAKES)).toBeNull();
});

test('an unsettled loss is not stated', () => expect(findFact(
  // Black takes a protected knight, and the line stops before White takes back.
  reviewed('4k3/8/2n5/8/3N4/4P3/8/4K3 w - - 0 1', 'e1e2', 'Inaccuracy', { lineAfter: ['c6d4'] }),
  { type: 'cp', value: 0 }, undefined)).toBeNull());

test('an unsettled missed win is not stated', () => expect(findFact(
  // Nxc6 only trades knights, but the best line stops before bxc6.
  reviewed('4k3/1p6/2n5/8/3N4/4P3/8/4K3 w - - 0 1', 'e1e2', 'Inaccuracy', { bestLine: ['d4c6'], lineAfter: ['c6d4', 'e3d4'] }),
  { type: 'cp', value: 0 }, undefined)).toBeNull());

test('a good move that allows a forced mate wins nothing', () => {
  // Opera, 15... Nxd7 16. Qb8+ Nxb8 17. Rd8#
  const move = reviewed('4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15', 'f6d7', 'Good',
    { lineAfter: ['b3b8', 'd7b8', 'd1d8'], evalAfter: { type: 'mate', value: 2 } });
  expect(findFact(move, { type: 'cp', value: 1183 }, undefined)).toBeNull();
});

test('a good move that allows a forced mate is not praised as a fork', () => expect(findFact(
  reviewed('4k3/8/8/8/3n4/8/8/R3K3 b - - 1 1', 'd4c2', 'Good', { lineAfter: ['e1d1'], evalAfter: { type: 'mate', value: 5 } }),
  { type: 'cp', value: 0 }, undefined)).toBeNull());

test('a small capture still to come does not hide a big loss', () => {
  // Rooks are traded and the queen goes for a knight; the pawns on e4 and d5 can still take each other.
  const [nxf7] = parseGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 *').moves.slice(-1);
  const lineAfter = ['g5g2', 'b1c3', 'g2h1', 'c4f1', 'd4f3', 'd1f3', 'h1f3', 'f7h8', 'd7d5', 'd2d4'];
  const move = reviewed(nxf7.fenBefore, nxf7.uci, 'Blunder', { lineAfter, evalAfter: { type: 'cp', value: -574 } });
  expect(findFact(move, { type: 'cp', value: -44 }, undefined)).toMatchObject({ kind: 'materialLost', thing: 'material' });
});

test('a traded piece is not named as won', () => {
  // 7rzcutsf, 27... Ne5+: the queens come off, and Black keeps the rook from h1.
  const move = reviewed('4rr1k/1p2Np2/p2p2p1/2p5/2P1P1n1/3K1P1p/PP4q1/R2Q1B1R b - - 5 27', 'g4e5', 'Excellent',
    { lineAfter: ['d3e3', 'g2h1', 'f1e2', 'h1d1', 'e7g6', 'h8g7', 'a1d1', 'f7g6', 'd1h1', 'f8h8'], evalAfter: { type: 'cp', value: -647 } });
  expect(findFact(move, { type: 'cp', value: -703 }, undefined)).toEqual({ kind: 'materialWon', thing: 'rook' });
});

test('a square with many attackers is counted quickly', () => {
  const fen = '3q2k1/pp1r1ppp/1n2pn2/3p4/2P2N2/2N2BP1/PP1R1P1P/3Q2K1 w - - 0 1';
  const move = reviewed(fen, 'h2h3', 'Mistake', { lineAfter: ['h7h6', 'g1g2'], bestLine: ['a2a3', 'a7a6'] });
  const start = performance.now();
  findFact(move, { type: 'cp', value: 0 }, undefined);
  expect(performance.now() - start).toBeLessThan(2000);    // trying every order of captures takes several times longer
}, 60_000);

test('a capture still to come that promotes counts the new queen', () => expect(findFact(
  // Bxe4 takes a knight, but bxa8=Q Bxa8 is still to come and leaves Black a point down.
  reviewed('r7/1P4k1/8/3b4/4N3/8/8/4K3 b - - 0 1', 'd5e4', 'Good', { lineAfter: ['e1d2', 'g7g6'] }),
  { type: 'cp', value: 0 }, undefined)).toBeNull());

test('a missed win after a trade names the piece that was not traded', () => {
  const prev = reviewed('6k1/7p/2n5/8/b2N4/8/7P/3Q2K1 b - - 0 1', 'c6d4', 'Best');
  // Qxd4 takes the knight back, then Qxa4 wins the bishop.
  const move = reviewed(prev.fenAfter, 'h2h3', 'Miss', { bestLine: ['d1d4', 'h7h6', 'd4a4'], lineAfter: ['h7h6'] });
  expect(findFact(move, { type: 'cp', value: 500 }, prev)).toEqual({ kind: 'materialMissed', thing: 'bishop', best: 'Qxd4' });
});
