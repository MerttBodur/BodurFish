import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { playAt, removeFrom, type Lines, type Place } from '../src/core/lines';
import { parseGame } from '../src/core/pgn';
import { reviewGame } from '../src/core/review';
import type { GameReview, PositionEval } from '../src/core/types';
import type { AnalystEvents, LineAnalyst } from '../src/engine/lineAnalyst';
import { createLineEngine, scoreOf, type Known } from '../src/ui/review/lineEngine';

/** An evaluation with up to `count` lines, all equal. */
const evalOf = (fen: string, value = 20, count = 2): PositionEval => ({
  depth: 10, bestDepth: 10,
  lines: new Chess(fen).moves({ verbose: true }).slice(0, count)
    .map(m => ({ move: m.lan, score: { type: 'cp', value }, pv: [m.lan] })),
});

const START: Place = { ply: 0, line: null };
const review = (): Promise<GameReview> => reviewGame(parseGame('1. e4 e5 *'), {
  engine: { evaluate: async fen => evalOf(fen) },
  cache: { get: async () => undefined, put: async () => {} },
}, () => {}, new AbortController().signal);

const play = (game: GameReview, ucis: string[], lines: Lines = [], place = START) =>
  ucis.reduce((at, uci) => playAt(game.game, at.lines, at.place, uci)!, { lines, place });

/** A line engine over an analyst that the test answers by hand. */
async function setup() {
  const lists: (readonly string[])[] = [];
  const news: Known[] = [];
  let events!: AnalystEvents;
  const analyst: LineAnalyst = { want: fens => { lists.push(fens); }, idle: async () => {}, listen: e => { events = e; } };
  const engine = createLineEngine(analyst, known => news.push(known));
  return { game: await review(), engine, events, lists, news };
}

test('the position on the board is wanted first, and its move is judged once both positions are known', async () => {
  const { game, engine, events, lists, news } = await setup();
  const { lines, place } = play(game, ['d2d4']);
  const { fenBefore, fenAfter } = lines[0].move;
  expect(engine.follow(game, lines, place, true).judged.size).toBe(0);
  expect(lists.at(-1)).toEqual([fenAfter, fenBefore]);

  events.onDone(fenAfter, evalOf(fenAfter));
  expect(news.at(-1)!.judged.size).toBe(0);
  expect(scoreOf(news.at(-1)!, fenAfter)?.whiteScore).toEqual({ type: 'cp', value: -20 });
  events.onDone(fenBefore, evalOf(fenBefore));
  expect(news.at(-1)!.judged.get(1)?.label).toBe('Book');
});

test('a search that is still running is shown for its own position, and never judges a move', async () => {
  const { game, engine, events, news } = await setup();
  const { lines, place } = play(game, ['d2d4']);
  const { fenBefore, fenAfter } = lines[0].move;
  engine.follow(game, lines, place, true);
  events.onDone(fenBefore, evalOf(fenBefore));
  events.onProgress(fenAfter, evalOf(fenAfter, 70, 1));
  const known = news.at(-1)!;
  expect(scoreOf(known, fenAfter)?.whiteScore).toEqual({ type: 'cp', value: -70 });
  expect(known.positions.has(fenAfter)).toBe(false);
  expect(known.judged.size).toBe(0);
  events.onProgress(fenBefore, evalOf(fenBefore, 5, 1));
  expect(scoreOf(news.at(-1)!, fenAfter)).toBeNull();         // the progress of another position
});

test('a move whose positions are known is judged at once', async () => {
  const { game, engine, events } = await setup();
  const first = play(game, ['f2f3', 'e7e5', 'g2g4']);
  engine.follow(game, first.lines, first.place, true);
  for (const { move } of first.lines) events.onDone(move.fenAfter, evalOf(move.fenAfter));
  events.onDone(first.lines[0].move.fenBefore, evalOf(first.lines[0].move.fenBefore));
  const mate = play(game, ['d8h4'], first.lines, first.place);
  expect(engine.follow(game, mate.lines, mate.place, true).judged.has(4)).toBe(true);
});

test('after a failure nothing is asked for until a move is played', async () => {
  const { game, engine, events, lists, news } = await setup();
  const { lines, place } = play(game, ['d2d4']);
  const { fenAfter } = lines[0].move;
  engine.follow(game, lines, place, true);
  events.onProgress(fenAfter, evalOf(fenAfter, 70, 1));
  events.onError(new Error('stopped'));
  expect(news.at(-1)!.hasFailed).toBe(true);
  expect(scoreOf(news.at(-1)!, fenAfter)).toBeNull();
  const asked = lists.length;
  expect(engine.follow(game, lines, START, false).hasFailed).toBe(true);
  expect(lists).toHaveLength(asked);
  expect(engine.follow(game, lines, place, true).hasFailed).toBe(false);
  expect(lists.at(-1)).toContain(fenAfter);
});

test('another review starts with nothing known and nothing wanted', async () => {
  const { game, engine, events, lists } = await setup();
  const { lines, place } = play(game, ['d2d4']);
  engine.follow(game, lines, place, true);
  events.onDone(lines[0].move.fenAfter, evalOf(lines[0].move.fenAfter));
  const known = engine.reset();
  expect(lists.at(-1)).toEqual([]);
  expect([known.positions.size, known.judged.size, known.live, known.hasFailed]).toEqual([0, 0, null, false]);
});

test('a removed move loses its mark, so a new move with its id does not get it', async () => {
  const { game, engine, events, news } = await setup();
  const { lines, place } = play(game, ['d2d4']);
  engine.follow(game, lines, place, true);
  events.onDone(lines[0].move.fenAfter, evalOf(lines[0].move.fenAfter));
  events.onDone(lines[0].move.fenBefore, evalOf(lines[0].move.fenBefore));
  expect(news.at(-1)!.judged.has(1)).toBe(true);

  const removed = removeFrom(lines, place, 1);
  expect(engine.follow(game, removed.lines, removed.place, false).judged.size).toBe(0);
  const other = play(game, ['a2a4'], removed.lines, removed.place);
  expect(other.lines[0].id).toBe(1);
  expect(engine.follow(game, other.lines, other.place, true).judged.has(1)).toBe(false);
});
