// Compares the small browser engine with full Stockfish on the same games.
// Gate: they agree on good or bad for enough moves outside the book. The owner approved 95% on 2026-12-21,
// then on 2026-12-22 accepted the measured 91.7% at 400,000 nodes "for now", so the gate is 90% until revisited.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { listGames, parseGame } from '../src/core/pgn';
import { reviewGame } from '../src/core/review';
import type { EvalCache, Label, PositionEval } from '../src/core/types';
import { ENGINE_NODES, EngineClient } from '../src/engine/engineClient';
import { nodePort } from '../tests/support/nodePort';

const GATE = 0.90;
const MIN_MOVES = 200;
const BAD = new Set<Label>(['Miss', 'Inaccuracy', 'Mistake', 'Blunder']);
const REPORT = 'docs/engine-check.md';
const AMATEUR_DIR = 'tests/fixtures/amateur';

const memoryCache = (): EvalCache => {
  const m = new Map<string, PositionEval>();
  return { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); } };
};
const percent = (x: number) => `${(x * 100).toFixed(1)}%`;

// Amateur games come first so they always count; Deep Blue games 1-6 follow in order until there are enough moves.
function checkGames() {
  const amateur = readdirSync(AMATEUR_DIR).filter(f => f.endsWith('.pgn'))
    .flatMap(f => listGames(readFileSync(`${AMATEUR_DIR}/${f}`, 'utf8')));
  const deepBlue = listGames(readFileSync('checks/kasparov-deep-blue-1997.pgn', 'utf8')).slice(0, 6);
  return [...amateur, ...deepBlue].map(g => parseGame(g.pgn));
}

test('the small engine agrees with full Stockfish on good or bad', async () => {
  const small = await EngineClient.start(nodePort('lite-single'));
  const full = await EngineClient.start(nodePort('single'));
  const pairs: [Label, Label][] = [];
  const used: string[] = [];
  try {
    for (const game of checkGames()) {
      if (pairs.length >= MIN_MOVES) break;
      const signal = new AbortController().signal;
      const a = await reviewGame(game, { engine: small, cache: memoryCache() }, () => {}, signal);
      const b = await reviewGame(game, { engine: full, cache: memoryCache() }, () => {}, signal);
      a.moves.forEach((m, i) => {
        if (m.label !== 'Book' && b.moves[i].label !== 'Book') pairs.push([m.label, b.moves[i].label]);
      });
      used.push(`${game.white} vs ${game.black}`);
      console.log(`${used.at(-1)}: ${pairs.length} moves so far`);
    }
  } finally {
    small.close();
    full.close();
  }

  const goodBad = pairs.filter(([x, y]) => BAD.has(x) === BAD.has(y)).length / pairs.length;
  const exact = pairs.filter(([x, y]) => x === y).length / pairs.length;
  console.log(`Good or bad agreement: ${percent(goodBad)} (gate ${percent(GATE)}). Exact label agreement: ${percent(exact)}.`);

  // Keep the speed section, which is measured by hand.
  const speed = existsSync(REPORT) ? /## Speed[\s\S]*/.exec(readFileSync(REPORT, 'utf8'))?.[0] ?? '' : '';
  writeFileSync(REPORT, `# Engine check

Small engine: Stockfish 19 lite, single-threaded (the browser build). Full engine: Stockfish 19, single-threaded.
Both search ${ENGINE_NODES.toLocaleString('en-US')} nodes per position. Run with \`npm run check:engine\`.

| Measure | Result |
| --- | --- |
| Moves outside the book | ${pairs.length} |
| Agree on good or bad (gate ${percent(GATE)}) | ${percent(goodBad)} |
| Exact label agreement (for information) | ${percent(exact)} |

"Bad" means Miss, Inaccuracy, Mistake or Blunder.

Games: ${used.join('; ')}.

${speed}`.trimEnd() + '\n');

  expect(pairs.length).toBeGreaterThanOrEqual(MIN_MOVES);
  expect(goodBad).toBeGreaterThanOrEqual(GATE);
}, 3_600_000);
