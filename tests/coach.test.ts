import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { coachGame as coachWithFacts, startCoach } from '../src/core/coach';
import { TEMPLATES, type Situation } from '../src/core/coachTemplates';
import { gameFacts, type Fact } from '../src/core/facts';
import { parseGame } from '../src/core/pgn';
import type { Color, GameReview, Label, ReviewedMove } from '../src/core/types';

type Badges = Parameters<typeof coachWithFacts>[2];
const coachGame = (review: GameReview, you: Color | null, badges: Badges) =>
  coachWithFacts(review, you, badges, gameFacts(review));

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

const BISHOP_HANGS = '4k3/8/8/3q4/8/8/8/4KB2 w - - 0 1';
const QUIET = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';

function moveFrom(fenBefore: string, uci: string, label: Label, extra: Partial<ReviewedMove> = {}): ReviewedMove {
  const chess = new Chess(fenBefore);
  const played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return {
    ply: 1, color: played.color, san: played.san, uci, fenBefore, fenAfter: chess.fen(), captured: played.captured !== undefined,
    label, loss: 0.2, before: 0.5, after: 0.3, bestSan: 'Nf3', evalAfter: { type: 'cp', value: 0 },
    lineAfter: [], bestLine: [uci], ...extra,
  };
}

function reviewOf(id: string, result: string, moves: ReviewedMove[], opening: GameReview['opening'] = null): GameReview {
  return {
    game: { id, white: 'Ann', black: 'Bob', date: '2026.01.01', result, moves },
    opening, moves, accuracy: { w: null, b: null }, engineId: 'test', createdAt: 0,
  };
}

const bishopMove = moveFrom(BISHOP_HANGS, 'f1c4', 'Blunder', {
  lineAfter: ['d5c4', 'e1d2'], evalAfter: { type: 'cp', value: -1200 }, bestSan: 'Kd2', bestLine: ['f1e2'],
});
const bishopReview = reviewOf('bishop', '*', [bishopMove]);

const foolGame = parseGame('[White "Ann"]\n[Black "Bob"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
const foolReview = reviewOf('fool', '0-1', foolGame.moves.map((m) => moveFrom(m.fenBefore, m.uci, 'Good')));
foolReview.game = foolGame;

test('every variant keeps the placeholders of its first sentence', () => {
  for (const [key, t] of Object.entries(TEMPLATES)) {
    const want = placeholders(t.texts[0]);
    for (const v of t.texts) expect(placeholders(v), key).toEqual(want);
    expect(t.texts.length, key).toBeGreaterThanOrEqual(3);
    expect(t.texts.length, key).toBeLessThanOrEqual(5);
    if (t.titles.length === 0) continue;
    const wantTitle = placeholders(t.titles[0]);
    for (const v of t.titles) expect(placeholders(v), key).toEqual(wantTitle);
    expect(t.titles.length, key).toBeGreaterThanOrEqual(3);
    expect(t.titles.length, key).toBeLessThanOrEqual(5);
  }
});

test('your blunder that loses a bishop', () => {
  const c = coachGame(bishopReview, 'w', [null])[0];
  expect(c.tag).toBe('1. Bc4: blunder');
  expect(c.text).toMatch(/bishop/);
  expect(c.text).toMatch(/Your bishop on c4/);
});

test('the other side is named by color', () => expect(coachGame(bishopReview, 'b', [null])[0].text).toMatch(/White's bishop on c4/));
test('no side known: color names', () => expect(coachGame(bishopReview, null, [null])[0].text).not.toMatch(/\byou/i));

test('a badge adds its sentence after the fact and to the tag', () => {
  const c = coachGame(bishopReview, 'w', [{ kind: 'Growth', found: false }])[0];
  expect(c.tag).toBe('1. Bc4: blunder · Growth chance');
  expect(c.text).toContain('Kd2');
  const sentences = TEMPLATES.growthChance.texts.map((t) => t.replace('{best}', 'Kd2'));
  expect(sentences.some((s) => c.text.endsWith(s))).toBe(true);
  expect(c.text.indexOf('bishop')).toBeLessThan(c.text.indexOf('Kd2'));
});

test('no fact on a bad label falls back to the label line', () => {
  const quiet = reviewOf('quiet', '*', [moveFrom(QUIET, 'g2g4', 'Inaccuracy', { bestSan: 'Nc3' })]);
  const c = coachGame(quiet, 'w', [null])[0];
  expect(c.text.toLowerCase()).toContain('inaccuracy');
  expect(c.text).toContain('Nc3');
  expect(c.title).toBe('Inaccuracy');
});

test('the same game gives the same words, and variants do not repeat before all are used', () => {
  const count = TEMPLATES.best.texts.length;
  const moves = Array.from({ length: count * 2 }, () => moveFrom(QUIET, 'g2g4', 'Best'));
  const review = reviewOf('many', '*', moves);
  const first = coachGame(review, 'w', []);
  expect(coachGame(review, 'w', [])).toEqual(first);
  for (const start of [0, count]) {
    const texts = first.slice(start, start + count).map((c) => c.text);
    expect(new Set(texts).size).toBe(count);
    expect([...texts].sort()).toEqual([...TEMPLATES.best.texts].sort());
  }
  const other = coachGame(reviewOf('another game', '*', moves), 'w', []);
  expect(other.map((c) => c.text)).not.toEqual(first.map((c) => c.text));
});

test('a black move uses the ellipsis tag', () => {
  const black = moveFrom('rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1', 'e7e5', 'Best', { ply: 2 });
  expect(coachGame(reviewOf('b', '*', [black]), 'b', [])[0].tag).toBe('1… e5: best');
});

test.each([
  // Opera, 17. Rd8#: the rook also attacks the knight on b8.
  ['White', '1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17', 'd1d8', 'Great'],
  ['Black', 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'd8h4', 'Best'],
] as const)('a mating move by %s is called checkmate', (_side, fen, uci, label) => {
  const mate = moveFrom(fen, uci, label, { evalAfter: null });
  const c = coachGame(reviewOf('mate', '*', [mate]), 'w', [])[0];
  expect(c.title).toMatch(/mate/i);
  expect(TEMPLATES.checkmate.texts).toContain(c.text);
});

test('book move names the opening when known', () => {
  const book = moveFrom(QUIET, 'g2g4', 'Book');
  const named = coachGame(reviewOf('book', '*', [book], { eco: 'A00', name: 'Fool Opening' }), 'w', [])[0];
  expect(named.text).toContain('Fool Opening.');
  expect(coachGame(reviewOf('book', '*', [book]), 'w', [])[0].text).not.toMatch(/\s$/);
});

test('start of a game you lost', () => expect(startCoach(foolReview, 'w').text).toMatch(/^You had White and lost in 2 moves\./));

test('start of a game with no side known, and of an unfinished one', () => {
  expect(startCoach(foolReview, null).text).toMatch(/^Ann vs Bob, 2 moves\./);
  const unfinished = reviewOf('quiet', '*', [moveFrom(QUIET, 'g2g4', 'Good')]);
  expect(startCoach(unfinished, 'w').text).toBe('You had White in a game of 1 move.');
  expect(startCoach(unfinished, 'w').tag).toBe('Game start');
});

test('the start of an unfinished game names the opening, and one move is not "moves"', () => {
  const one = reviewOf('one', '*', [moveFrom(QUIET, 'g2g4', 'Good')], { eco: 'C20', name: 'King Pawn' });
  expect(startCoach(one, 'w').text).toBe('You had White in a game of 1 move. King Pawn.');
  expect(startCoach(one, null).text).toBe('Ann vs Bob, 1 move. King Pawn.');
});

test('the facts are the ones for each move', () => expect(gameFacts(bishopReview).map((f) => f?.kind)).toEqual(['materialLost']));

const mateAllowedTexts = (you: Color | null) => {
  // 7rzcutsf, 32... Rd8: Black's move lets White mate in 3.
  const move = moveFrom('5r1k/1p2rp2/p1nQ2p1/2p5/2P1P3/2K2P1B/PP6/7R b - - 2 32', 'f8d8', 'Mistake', {
    ply: 64, lineAfter: ['d6f6', 'h8g8', 'h3d7', 'e7d7', 'f6h8'], evalAfter: { type: 'mate', value: 3 },
  });
  const [fact] = gameFacts({ ...reviewOf('one', '1-0', [move]), startEval: { type: 'cp', value: 583 } });
  const moves = TEMPLATES.mateAllowed.texts.map(() => move);     // every variant is drawn once
  return coachWithFacts(reviewOf('mate allowed', '1-0', moves), you, [], moves.map(() => fact)).map((c) => c.text);
};

test.each([['w', 'you'], ['b', 'White'], [null, 'White']] as const)('mate allowed by Black, you = %s: %s can mate', (you, name) => {
  for (const text of mateAllowedTexts(you)) {
    expect(text).toMatch(new RegExp(`\\b${name}\\b.*checkmate in 3`));
    expect(text).not.toMatch(/opponent|Black/);
  }
});

// The best reply can still leave the opponent losing, so the coach may only compare it with the others.
test('a Tricky comment never calls the reply good', () => {
  for (const text of TEMPLATES.tricky.texts) expect(text).not.toMatch(/\bgood\b/);
});

const mover = moveFrom(BISHOP_HANGS, 'f1c4', 'Blunder', { bestSan: 'Kd2' });
const labelled = (label: Label) => ({ ...mover, label });
const found = (kind: 'Growth' | 'Heroic', isFound: boolean) => ({ kind, found: isFound });
const FILLED: Record<Situation, { fact?: Fact; move?: ReviewedMove; badge?: Badges[number] }> = {
  checkmate: { move: moveFrom('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'd8h4', 'Best') },
  mateAllowed: { fact: { kind: 'mateAllowed', n: 3, reply: null } },
  mateAllowedInOne: { fact: { kind: 'mateAllowed', n: 1, reply: 'Qh4#' } },
  mateMissed: { fact: { kind: 'mateMissed', n: 2, best: 'Qh5+' } },
  mateMissedInOne: { fact: { kind: 'mateMissed', n: 1, best: 'Qh4#' } },
  forkAllowed: { fact: { kind: 'forkAllowed', reply: 'Nc2+', targets: ['king', 'rook'] } },
  fork: { fact: { kind: 'fork', targets: ['king', 'rook'] } },
  materialLost: { fact: { kind: 'materialLost', thing: 'bishop', reply: 'Qxc4', undefended: null } },
  undefended: { fact: { kind: 'materialLost', thing: 'bishop', reply: 'Qxc4', undefended: { piece: 'bishop', square: 'c4' } } },
  materialMissed: { fact: { kind: 'materialMissed', thing: 'material', best: 'Rxd5' } },
  materialWon: { fact: { kind: 'materialWon', thing: 'queen' } },
  fallbackBad: {},
  best: { move: labelled('Best') },
  excellent: { move: labelled('Excellent') },
  good: { move: labelled('Good') },
  tricky: { move: labelled('Tricky') },
  great: { move: labelled('Great') },
  brilliant: { move: labelled('Brilliant') },
  book: { move: labelled('Book') },
  growthChance: { badge: found('Growth', false) },
  heroicChance: { badge: found('Heroic', false) },
  growthFound: { badge: found('Growth', true) },
  heroicFound: { badge: found('Heroic', true) },
};

/** Matches a template whose every placeholder is filled with something. */
const filled = (template: string) => new RegExp(template
  .split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(' ?\\S(?:.*\\S)?'));

test.each(Object.entries(FILLED))('every %s template is filled', (situation, { fact, move, badge }) => {
  const { texts, titles } = TEMPLATES[situation as Situation];
  const count = texts.length * Math.max(1, titles.length);     // every variant is drawn at least once
  const moves = Array.from({ length: count }, () => move ?? mover);
  const review = reviewOf('filled', '*', moves, { eco: 'C20', name: 'King Pawn' });
  for (const you of ['w', 'b', null] as const) {
    const said = coachWithFacts(review, you, moves.map(() => badge ?? null), moves.map(() => fact ?? null));
    for (const text of texts) expect(said.some((c) => filled(text).test(c.text)), text).toBe(true);
    for (const title of titles) expect(said.some((c) => filled(title).test(c.title)), title).toBe(true);
    for (const c of said) expect(`${c.tag}|${c.title}|${c.text}`).not.toMatch(/[{}]| {2}| [.,]|undefined|null/);
  }
});
