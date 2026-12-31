import { Chess } from 'chess.js';
import { describe, expect, test } from 'vitest';
import { createAnalysis } from '../src/core/analysis';
import { linesOf } from '../src/core/boardGame';
import { coachMoveAt, type Coach } from '../src/core/coach';
import { TEMPLATES } from '../src/core/coachTemplates';
import { explainAt } from '../src/core/explain';
import { lineReview, judgeLines, neededFens, resultAt, scoredAt } from '../src/core/lineReview';
import type { Judged, Positions } from '../src/core/lineReview';
import { playAt, type Lines, type Place } from '../src/core/lines';
import { isBookPosition } from '../src/core/openings';
import { parseGame } from '../src/core/pgn';
import { finishedScore, judgeMove, reviewGame, scoreFrom, type Scored } from '../src/core/review';
import type { EvalCache, GameReview, PositionEval, Score } from '../src/core/types';

const cp = (value: number): Score => ({ type: 'cp', value });
const noCache: EvalCache = { get: async () => undefined, put: async () => {} };

/** Made up from the position alone, so scores differ from move to move but never from run to run. */
function madeUp(fen: string): PositionEval {
  const seed = [...fen].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7);
  const lines = new Chess(fen).moves({ verbose: true }).slice(0, 2).map((m, i) => (
    { move: m.lan, score: cp((seed % 301) - 150 - i * (seed % 90)), pv: [m.lan] }
  ));
  return { depth: 20, bestDepth: 20, lines };
}

const review = (pgn: string): Promise<GameReview> => reviewGame(parseGame(pgn),
  { engine: { evaluate: async (fen) => madeUp(fen) }, cache: noCache }, () => {}, new AbortController().signal);

const at = (ply: number, line: number | null = null): Place => ({ ply, line });

/** Plays the moves one after another from `place`. */
const play = (on: GameReview, ucis: string[], place: Place, lines: Lines = []) =>
  ucis.reduce((state, uci) => playAt(on.game, state.lines, state.place, uci)!, { lines, place });

const known = (fens: string[], scored: (fen: string) => Scored = (fen) => finishedScore(fen) ?? scoreFrom(fen, madeUp(fen))): Positions =>
  new Map(fens.map((fen) => [fen, scored(fen)]));

/** Every position of the lines, scored. */
const allOf = (lines: Lines) => known(lines.flatMap(({ move }) => [move.fenBefore, move.fenAfter]));

const NOTHING: Judged = new Map();

const ITALIAN = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 *';

/** The line 4. Ng5 d5 5. exd5, with the positions from the one it starts from to the one it ends on. */
async function ng5() {
  const game = await review(ITALIAN);
  const { lines } = play(game, ['f3g5', 'd7d5', 'e4d5'], at(6));
  const fens = [lines[0].move.fenBefore, ...lines.map((l) => l.move.fenAfter)];
  return { game, lines, fens };
}

test('judgeMove gives what the game review gives', async () => {
  const game = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
  const scored = (fen: string) => known([fen]).get(fen)!;
  let inBook = true;
  game.game.moves.forEach((move, i) => {
    inBook &&= isBookPosition(move.fenAfter);
    expect(judgeMove(move, game.moves[i - 1], scored(move.fenBefore), scored(move.fenAfter), inBook))
      .toEqual(game.moves[i]);
  });
});

test('a finished position is scored without the engine', () => {
  const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
  expect(finishedScore(mated)).toEqual({ points: 0, lines: [], whiteScore: null });
  expect(finishedScore('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual({ points: 0.5, lines: [], whiteScore: null });
  expect(finishedScore(parseGame(ITALIAN).moves[0].fenBefore)).toBeNull();
  expect(scoredAt(mated, new Map())).toEqual(finishedScore(mated));
  expect(scoredAt(parseGame(ITALIAN).moves[0].fenBefore, new Map())).toBeNull();
});

test('a score is turned to White\'s view', () => {
  const black = parseGame(ITALIAN).moves[1].fenBefore;
  expect(scoreFrom(black, { depth: 1, bestDepth: 1, lines: [{ move: 'e7e5', score: cp(30), pv: [] }] }).whiteScore)
    .toEqual(cp(-30));
});

test.each([
  ['a game that goes on', parseGame(ITALIAN).moves[0].fenBefore, '*'],
  ['White mated', 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', '0-1'],
  ['Black mated', 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4', '1-0'],
  ['stalemate', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', '1/2-1/2'],
  ['two bare kings', '7k/8/8/8/8/8/8/K7 w - - 0 1', '1/2-1/2'],
  ['the fifty-move mark', '7k/8/8/8/8/8/R7/K7 w - - 100 80', '*'],
])('resultAt reads %s', (_name, fen, result) => expect(resultAt(fen)).toBe(result));

describe('neededFens', () => {
  test('starts with the position on the board and goes back to where the line starts', async () => {
    const { game, lines, fens } = await ng5();
    expect(neededFens(game, lines, at(6, 3), new Map())).toEqual([...fens].reverse());
  });

  test('leaves out known positions', async () => {
    const { game, lines, fens } = await ng5();
    expect(neededFens(game, lines, at(6, 3), known([fens[2]]))).toEqual([fens[3], fens[1], fens[0]]);
  });

  test('leaves out finished positions', async () => {
    const game = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *');
    const { lines, place } = play(game, ['h5f7'], at(6));
    expect(neededFens(game, lines, place, new Map())).toEqual([lines[0].move.fenBefore]);
  });

  test('on a game position lists what the unjudged line moves need', async () => {
    const { game, lines, fens } = await ng5();
    const both = play(game, ['d2d4'], at(0), lines).lines;
    const { fenBefore, fenAfter } = both[3].move;
    expect(neededFens(game, both, at(2), known(fens))).toEqual([fenBefore, fenAfter]);
  });

  test('is empty without lines', async () => {
    const game = await review(ITALIAN);
    expect(neededFens(game, [], at(3), new Map())).toEqual([]);
  });

  test('in an analysis asks for the start position first', () => {
    const start = parseGame(ITALIAN).moves[0].fenBefore;
    const analysis = createAnalysis(start);
    expect(neededFens(analysis, [], at(0), new Map())).toEqual([start]);
    expect(neededFens(analysis, [], at(0), known([start]))).toEqual([]);
  });

  test('a loaded game is followed only up to the board, and the moves played beside it always', () => {
    const loaded = parseGame(ITALIAN);
    const fens = [loaded.moves[0].fenBefore, ...loaded.moves.map((m) => m.fenAfter)];
    const board = createAnalysis(fens[0], loaded);
    const lines = linesOf(loaded);
    expect(neededFens(board, lines, at(0), new Map())).toEqual([fens[0]]);
    expect(neededFens(board, lines, at(0, 2), new Map())).toEqual([fens[2], fens[1], fens[0]]);
    const own = play(board, ['f1c4'], at(0, 2), lines);
    expect(neededFens(board, own.lines, at(0), new Map())).toEqual([fens[0], fens[2], own.lines.at(-1)!.move.fenAfter]);
  });
});

describe('judgeLines', () => {
  test('judges a line as far as the positions reach', async () => {
    const { game, lines, fens } = await ng5();
    const first = judgeLines(game, lines, known(fens.slice(0, 2)), NOTHING);
    expect([...first.keys()]).toEqual([1]);
    expect(first.get(1)).toEqual(judgeMove(lines[0].move, game.moves[5], known(fens).get(fens[0])!,
      known(fens).get(fens[1])!, false));
    const all = judgeLines(game, lines, known(fens), first);
    expect([...all.keys()]).toEqual([1, 2, 3]);
    expect([...judgeLines(game, lines, known(fens), NOTHING).keys()]).toEqual([1, 2, 3]);
    expect([...first.keys()]).toEqual([1]);
    expect(NOTHING.size).toBe(0);
  });

  test('waits for the move before', async () => {
    const { game, lines, fens } = await ng5();
    expect(judgeLines(game, lines, known(fens.slice(1)), NOTHING)).toBe(NOTHING);
  });

  test('returns the same map when nothing is new', async () => {
    const { game, lines, fens } = await ng5();
    expect(judgeLines(game, lines, known(fens.slice(0, 1)), NOTHING)).toBe(NOTHING);
    const all = judgeLines(game, lines, known(fens), NOTHING);
    expect(judgeLines(game, lines, known(fens), all)).toBe(all);
  });

  test('judges a mating move without an engine result after it', async () => {
    const game = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *');
    const { lines } = play(game, ['h5f7'], at(6));
    const judged = judgeLines(game, lines, known([lines[0].move.fenBefore]), NOTHING);
    expect(judged.get(1)).toMatchObject({ san: 'Qxf7#', after: 1, evalAfter: null, lineAfter: [] });
  });

  test('sees a recapture right after a capture of the game', async () => {
    const game = await review('1. a3 a6 2. h4 b5 3. h5 g6 4. hxg6 a5 *');
    const { lines } = play(game, ['f7g6'], at(7));
    // The recapture is far better than the second move, which would otherwise make it Great.
    const gap = (fen: string): Scored => fen === lines[0].move.fenBefore
      ? scoreFrom(fen, { depth: 20, bestDepth: 20, lines: [
        { move: 'f7g6', score: cp(0), pv: ['f7g6'] }, { move: 'a6a5', score: cp(-500), pv: ['a6a5'] },
      ] })
      : scoreFrom(fen, { depth: 20, bestDepth: 20, lines: [{ move: 'a2a3', score: cp(0), pv: [] }] });
    const positions = known([lines[0].move.fenBefore, lines[0].move.fenAfter], gap);
    expect(judgeLines(game, lines, positions, NOTHING).get(1)!.label).toBe('Best');
    const { fenBefore, fenAfter } = lines[0].move;
    expect(judgeMove(lines[0].move, undefined, gap(fenBefore), gap(fenAfter), false).label).toBe('Great');
  });

  test('a line that left the book is not Book again', async () => {
    const game = await review('1. d4 d5 *');
    const { lines } = play(game, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'e2e4'], at(0));
    expect(isBookPosition(lines[4].move.fenAfter)).toBe(true);
    expect(lines.every((l) => isBookPosition(l.move.fenAfter))).toBe(false);
    const even = (fen: string) => scoreFrom(fen, { depth: 20, bestDepth: 20,
      lines: [{ move: new Chess(fen).moves({ verbose: true })[0].lan, score: cp(0), pv: [] }] });
    const positions = known(lines.flatMap(({ move }) => [move.fenBefore, move.fenAfter]), even);
    const judged = judgeLines(game, lines, positions, NOTHING);
    expect(judged.get(1)!.label).toBe('Book');
    expect(judged.get(5)!.label).not.toBe('Book');
  });
});

describe('lineReview', () => {
  test('is the game up to the line, then the line', async () => {
    const { game, lines } = await ng5();
    const copy = structuredClone(game);
    const judged = judgeLines(game, lines, allOf(lines), NOTHING);
    const line = lineReview(game, lines, judged, 2)!;
    expect(line.moves).toEqual([...game.moves.slice(0, 6), judged.get(1), judged.get(2)]);
    expect(line.game.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5']);
    expect(line.game.result).toBe('*');
    expect(line.startEval).toEqual(game.startEval);
    expect(line.accuracy).toEqual({ w: null, b: null });
    expect(game).toEqual(copy);
  });

  test('has an id of its own for every line', async () => {
    const { game, lines } = await ng5();
    const more = play(game, ['d2d4'], at(0), lines).lines;
    const judged = judgeLines(game, more, allOf(more), NOTHING);
    const ids = [1, 2, 4].map((id) => lineReview(game, more, judged, id)!.game.id);
    expect(new Set([game.game.id, ...ids]).size).toBe(4);
  });

  test('has the result of its last position', async () => {
    const game = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *');
    const { lines } = play(game, ['h5f7'], at(6));
    const judged = judgeLines(game, lines, allOf(lines), NOTHING);
    expect(lineReview(game, lines, judged, 1)!.game.result).toBe('1-0');
  });

  test('is null while a move on the path is not judged', async () => {
    const { game, lines, fens } = await ng5();
    const judged = judgeLines(game, lines, known(fens.slice(0, 2)), NOTHING);
    expect(lineReview(game, lines, judged, 1)).not.toBeNull();
    expect(lineReview(game, lines, judged, 2)).toBeNull();
    expect(lineReview(game, lines, new Map([[2, judged.get(1)!]]), 2)).toBeNull();
  });
});

// The real game goes on beside a line, so a line comment must not speak of it as over.
describe('the coach on a line that ends the game', () => {
  /** The comment on the last line move, as it reads in games of many ids; each id draws other words. */
  function comments(game: GameReview, lines: Lines, positions: Positions): Coach[] {
    const judged = judgeLines(game, lines, positions, NOTHING);
    return Array.from({ length: 60 }, (_, n) => {
      const renamed = { ...game, game: { ...game.game, id: `game ${n}` } };
      const line = lineReview(renamed, lines, judged, lines.length)!;
      const last = line.moves.length - 1;
      return coachMoveAt(line, last, explainAt(line, last), 'w');
    });
  }

  const distinct = (values: string[]) => [...new Set(values)].sort();

  const scoring = (fen: string, move: string, value: number) =>
    scoreFrom(fen, { depth: 20, bestDepth: 20, lines: [{ move, score: cp(value), pv: [move] }] });

  test('a mate is called a mate, not the end of the game', async () => {
    const game = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *');
    const { lines } = play(game, ['h5f7'], at(6));
    const said = comments(game, lines, allOf(lines));
    expect(distinct(said.map((c) => c.text))).toEqual(['This is checkmate.']);
    expect(distinct(said.map((c) => c.title))).toEqual(distinct(TEMPLATES.checkmate.titles));
  });

  // Sam Loyd's ten-move stalemate, one move short: 10. Qe6 stalemates Black.
  const LOYD = '1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 8. Qxb8 Qh7 '
    + '9. Qxc8 Kg6 *';

  /** `uci` played there, where the engine wants `best` and each side to move stands as given. */
  async function beside(uci: string, best: string, before: number, after: number) {
    const game = await review(LOYD);
    const { lines } = play(game, [uci], at(18));
    const { fenBefore, fenAfter } = lines[0].move;
    const reply = new Chess(fenAfter).moves({ verbose: true })[0]?.lan;
    const positions = new Map([[fenBefore, scoring(fenBefore, best, before)]]);
    return comments(game, lines, reply ? positions.set(fenAfter, scoring(fenAfter, reply, after)) : positions);
  }

  test('a stalemating move is stalemate', async () => {
    const said = await beside('c8e6', 'c8e6', 0, 0);
    expect(distinct(said.map((c) => c.text)))
      .toEqual(['Qe6 is stalemate.', 'This is stalemate.', 'This move is stalemate.']);
  });

  test('a stalemate that throws the win away is stalemate', async () => {
    const said = await beside('c8e6', 'c8f5', 900, 0);
    for (const { text } of said) {
      expect(text).toMatch(/^(Qe6|This|This move) is stalemate, but .*Qf5\+/);
      expect(text).not.toMatch(/\bgame\b/);
    }
  });

  test('a stalemate that was the better move is stalemate', async () => {
    const said = await beside('a2a3', 'c8e6', 0, 900);
    for (const { text } of said) {
      expect(text).toMatch(/Qe6.*: it is stalemate\b/);
      expect(text).not.toMatch(/\bgame\b/);
    }
  });
});
