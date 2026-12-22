import { Chess } from 'chess.js';
import type { HumanModel } from '../core/types';
import { MAIA_MOVES, encodeBoard, moveIndex } from './encoding';

export interface MaiaRuntime {
  /** logits_move for the batch, length batch * MAIA_MOVES */
  run(tokens: Float32Array, eloSelf: Float32Array, eloOppo: Float32Array, batch: number): Promise<Float32Array>;
}

export class MaiaError extends Error {
  constructor(message = 'Move ratings could not start in this browser. Labels and accuracy are still correct.') {
    super(message);
    this.name = 'MaiaError';
  }
}

export const MAIA_ID = 'maia3-5m-fp16';

function softmax(logits: readonly number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map(x => Math.exp(x - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map(e => e / sum);
}

/** The same board once per level, as one batch. */
function repeatBoard(board: Float32Array, times: number): Float32Array {
  const tokens = new Float32Array(times * board.length);
  for (let i = 0; i < times; i++) tokens.set(board, i * board.length);
  return tokens;
}

export class Maia implements HumanModel {
  constructor(private readonly runtime: MaiaRuntime) {}

  async chances(fen: string, levels: readonly number[], signal?: AbortSignal): Promise<Map<string, number[]>> {
    signal?.throwIfAborted();
    const chess = new Chess(fen);
    const turn = chess.turn();
    const moves = chess.moves({ verbose: true }).map(m => m.lan);
    if (moves.length === 0) return new Map();

    const batch = levels.length;
    const logits = await this.runtime.run(
      repeatBoard(encodeBoard(fen), batch), Float32Array.from(levels), Float32Array.from(levels), batch,
    );
    signal?.throwIfAborted();

    const indexes = moves.map(uci => moveIndex(uci, turn));
    const perLevel = levels.map((_, level) => softmax(indexes.map(i => logits[level * MAIA_MOVES + i])));
    return new Map(moves.map((uci, j) => [uci, perLevel.map(chances => chances[j])]));
  }
}
