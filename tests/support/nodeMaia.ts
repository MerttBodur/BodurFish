import { fileURLToPath } from 'node:url';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { MAIA_MOVES } from '../../src/maia/encoding';
import type { MaiaRuntime } from '../../src/maia/maia';

const MODEL = fileURLToPath(new URL('../../public/maia/maia3-5m.fp16.onnx', import.meta.url));

export async function nodeMaia(): Promise<MaiaRuntime> {
  const session = await InferenceSession.create(MODEL, { graphOptimizationLevel: 'basic' });
  return {
    async run(tokens, eloSelf, eloOppo, batch) {
      const out = await session.run({
        tokens: new Tensor('float32', tokens, [batch, 64, 12]),
        elo_self: new Tensor('float32', eloSelf, [batch]),
        elo_oppo: new Tensor('float32', eloOppo, [batch]),
      }, ['logits_move']);
      const logits = out.logits_move.data as Float32Array;
      if (logits.length !== batch * MAIA_MOVES) throw new Error(`logits_move has ${logits.length} values`);
      return logits;
    },
  };
}
