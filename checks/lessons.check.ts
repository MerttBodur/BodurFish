// Checks the opening lessons with Stockfish. A theory move needs no approval from the engine; a move marked as
// BodurFish's own must be sound. The evaluation at the end of each lesson is printed, to compare with its texts.
import { expect, test } from 'vitest';
import { COURSES } from '../src/core/courses';
import type { Lesson } from '../src/core/lessons';
import { finishedScore, scoreFrom, type Scored } from '../src/core/review';
import { moveLoss } from '../src/core/score';
import { EngineClient } from '../src/engine/engineClient';
import { nodePort } from '../tests/support/nodePort';

const MAX_LOSS = 0.05;
const ENGINES = 4;

interface Result { id: string; end: number; costly: string[] }

async function checkLesson(engine: EngineClient, lesson: Lesson): Promise<Result> {
  const known = new Map<string, Scored>();
  const scoreOf = async (fen: string): Promise<Scored> => {
    const scored = known.get(fen) ?? finishedScore(fen) ?? scoreFrom(fen, await engine.evaluate(fen));
    known.set(fen, scored);
    return scored;
  };
  const costly: string[] = [];
  for (const move of lesson.moves.filter(m => m.isOwn)) {
    const before = await scoreOf(move.fenBefore);
    const after = await scoreOf(move.fenAfter);
    const loss = moveLoss(before.points, 1 - after.points, move.uci === before.lines[0]?.move);
    if (loss > MAX_LOSS) costly.push(`${lesson.id} ${move.san} costs ${loss}`);
  }
  const last = lesson.moves[lesson.moves.length - 1];
  const { points } = await scoreOf(last.fenAfter);
  return { id: lesson.id, end: last.color === lesson.side ? 1 - points : points, costly };
}

test('moves outside theory are sound', async () => {
  const waiting = COURSES.flatMap(c => c.lessons);
  const work = async (): Promise<Result[]> => {
    const engine = await EngineClient.start(nodePort());
    const results: Result[] = [];
    try {
      for (let next = waiting.shift(); next; next = waiting.shift()) results.push(await checkLesson(engine, next));
    } finally {
      engine.close();
    }
    return results;
  };
  const results = (await Promise.all(Array.from({ length: ENGINES }, work))).flat();
  for (const { id, end } of results) console.log(`${id}: ${end.toFixed(2)} expected points for the learner at the end`);
  expect(results.flatMap(r => r.costly)).toEqual([]);
}, 600_000);
