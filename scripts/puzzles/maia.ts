import { InferenceSession, Tensor } from 'onnxruntime-node';
import type { Chess } from 'chess.js';
import { MAIA_MOVES, encodeBoard, moveIndex } from '../../src/maia/encoding';
import { MAIA_ID } from '../../src/maia/maia';

export function sampleMove(logits: Float32Array, moves: { uci: string; index: number }[], random: () => number): string {
  const ranked = moves.map(move => ({ uci: move.uci, score: logits[move.index] }))
    .sort((a, b) => b.score - a.score || a.uci.localeCompare(b.uci));
  if (!ranked.length || ranked.some(move => !Number.isFinite(move.score))) throw new Error('Invalid Maia legal move weights');
  const weighted = ranked.map(move => ({ uci: move.uci, weight: Math.exp(move.score - ranked[0].score) }));
  const target = weighted.reduce((sum, move) => sum + move.weight, 0) * 0.95;
  let mass = 0;
  const shortlist = weighted.filter(move => {
    if (mass >= target) return false;
    mass += move.weight;
    return true;
  });
  let cursor = random() * mass;
  for (const move of shortlist) {
    cursor -= move.weight;
    if (cursor < 0) return move.uci;
  }
  return shortlist.at(-1)!.uci;
}

export async function openMaia() {
  const session = await InferenceSession.create('public/maia/maia3-5m.fp16.onnx', {
    graphOptimizationLevel: 'basic', intraOpNumThreads: 1, interOpNumThreads: 1,
  });
  const elo = (rating: number) => new Tensor('float32', Float32Array.of(rating), [1]);
  return {
    name: MAIA_ID,
    async move(chess: Chess, own: number, opposite: number, random: () => number): Promise<string> {
      const { logits_move } = await session.run({
        tokens: new Tensor('float32', encodeBoard(chess.fen()), [1, 64, 12]),
        elo_self: elo(own), elo_oppo: elo(opposite),
      }, ['logits_move']);
      const logits = logits_move.data;
      if (!(logits instanceof Float32Array) || logits.length !== MAIA_MOVES) throw new Error('Unexpected Maia output');
      return sampleMove(logits, chess.moves({ verbose: true }).map(move => ({
        uci: move.lan, index: moveIndex(move.lan, chess.turn()),
      })), random);
    },
    close: () => session.release(),
  };
}
