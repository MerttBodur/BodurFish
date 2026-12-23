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
