// Writes docs/rating-check.md for the rating check.
import { Chess } from 'chess.js';
import { badgeFor, badgeText } from '../src/core/badges';
import { formatRating, ratingValue } from '../src/core/moveRating';
import { expectedPoints } from '../src/core/score';
import type { MoveRating, PositionEval, ReviewedMove, TurnRating } from '../src/core/types';
import { ENGINE_NODES } from '../src/engine/engineClient';

export interface RatedPosition {
  name: string;
  fen: string;
  ev: PositionEval;
  bestSan: string;
  turn: TurnRating;
  puzzle?: { rating: number; solution: string };
}
export interface EqualRow { position: RatedPosition; full: MoveRating; bestOnly: MoveRating }
export interface Gate { name: string; rule: string; result: string; passed: boolean }
export interface CheckGame { name: string; moves: ReviewedMove[]; ratings: TurnRating[] }
export interface ReportData {
  gates: Gate[];
  recaptures: RatedPosition[];
  equal: EqualRow[];
  easy: RatedPosition[];
  hard: RatedPosition[];
  games: CheckGame[];
  stats: { outside: number; heroic: number; growth: number };
  growthPlayer: number;
}

export const toSan = (fen: string, uci: string) =>
  new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;
const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map(r => `| ${r.join(' | ')} |`).join('\n');
const yes = (b: boolean) => (b ? 'yes' : '');

function engineLines(p: RatedPosition): string {
  return p.ev.lines.map(l => `${toSan(p.fen, l.move)} ${expectedPoints(l.score).toFixed(3)}`).join(', ');
}

function puzzleTable(puzzles: RatedPosition[]): string {
  return table(['Puzzle', 'Puzzle rating', 'Solution', "Engine's best", 'Move rating', 'Heroic'],
    puzzles.map(p => [`[${p.name}](https://lichess.org/training/${p.name})`, String(p.puzzle?.rating),
      p.puzzle?.solution ?? '', p.bestSan, formatRating(p.turn.rating), yes(p.turn.heroic)]));
}

function gameSection(game: CheckGame, growthPlayer: number): string {
  const rows = game.moves.map((m, i) => {
    const turn = game.ratings[i];
    const badge = badgeFor(m, turn, growthPlayer);
    return [`${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '...'} ${m.san}`, m.label, formatRating(turn.rating),
      yes(turn.heroic), badge?.kind === 'Growth' ? badgeText(badge) : ''];
  });
  return `### ${game.name}\n\n${table(['Move', 'Label', 'Move rating', 'Heroic', `Growth at ${growthPlayer}`], rows)}`;
}

export function writeReport(d: ReportData): string {
  const gates = table(['Gate', 'Rule', 'Result', 'Pass'],
    d.gates.map(g => [g.name, g.rule, g.result, g.passed ? 'pass' : '**FAIL**']));
  const recaptures = table(['Position', "Engine's best", 'Move rating', 'Heroic'],
    d.recaptures.map(p => [p.name, p.bestSan, formatRating(p.turn.rating), yes(p.turn.heroic)]));
  const equal = table(['Position', 'Engine lines (expected points)', 'Move rating', 'Only the best move as good', 'Pass'],
    d.equal.map(e => [e.position.name, engineLines(e.position), formatRating(e.full), formatRating(e.bestOnly),
      ratingValue(e.full) <= ratingValue(e.bestOnly) ? 'pass' : '**FAIL**']));
  const { outside, heroic, growth } = d.stats;
  return `# Rating check

The stage 2 done test: simple recaptures rate low, known hard moves rate high, and equal moves do not inflate the
rating. Run with \`npm run check:rating\` (slow). Engine: Stockfish 19 lite, single-threaded (the browser build),
${ENGINE_NODES.toLocaleString('en-US')} nodes per position. Human model: Maia-3 (\`maia3-5m.fp16.onnx\`) in
onnxruntime-node. Each position is rated with \`rateTurn\`, with the engine's best move as the played move.
In medians and limits, \`2600+\` counts as 2600 and \`2900+\` as 2900.

## Gates

${gates}

## Simple recaptures

${recaptures}

## Equal moves

"Only the best move as good" is the rating from Maia-3's chances for the engine's best move alone, smoothed
and checked for Heroic the same way.

${equal}

## Easy puzzles

From the Lichess puzzle database (CC0), picked by \`scripts/pick-puzzles.mjs\`.

${puzzleTable(d.easy)}

## Hard puzzles

${puzzleTable(d.hard)}

## Check games

The engine check's games, both sides, in order until at least 200 moves outside the book.

| Measure | Result |
| --- | --- |
| Moves outside the book | ${outside} |
| Heroic | ${heroic} (${percent(heroic, outside)}) |
| Growth for a player rated ${d.growthPlayer} | ${growth} (${percent(growth, outside)}) |

${d.games.map(g => gameSection(g, d.growthPlayer)).join('\n\n')}
`;
}
