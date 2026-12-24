import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { coachGame as coachWith, coachMoveAt, startCoach } from '../src/core/coach';
import { TEMPLATES, type Situation } from '../src/core/coachTemplates';
import { explainGame, type Explanation } from '../src/core/explain';
import { gameFacts, type Fact } from '../src/core/facts';
import { parseGame } from '../src/core/pgn';
import type { Color, GameReview, Label, ReviewedMove } from '../src/core/types';

type Badges = Parameters<typeof coachWith>[2];
const coachGame = (review: GameReview, you: Color | null, badges: Badges) =>
  coachWith(review, you, badges, explainGame(review));
const only = (fact: Fact | null): Explanation => ({ fact, reasons: [], allows: null, better: [] });

// {san} is known for every move, so a variant may use it freely.
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).filter((p) => p !== '{san}').sort();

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
    if (t.clauses) {
      // A clause stands inside a sentence, so "{Owner}" is "{owner}" there.
      for (const v of t.clauses) expect(placeholders(v), key).toEqual(placeholders(t.texts[0].toLowerCase()));
      for (const v of t.clauses) expect(v, key).not.toMatch(/\.$|\{Owner/);
      expect(t.clauses.length, key).toBeGreaterThanOrEqual(3);
      expect(t.clauses.length, key).toBeLessThanOrEqual(5);
    }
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

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const RUY_LOPEZ = { eco: 'C60', name: 'Ruy Lopez' };

test('a book move names the opening of its own position, not the one the game became', () => {
  const said = coachGame(reviewOf('book', '*', [moveFrom(START, 'e2e4', 'Book')], RUY_LOPEZ), 'w', [])[0].text;
  expect(said).toMatch(/puts a pawn in the center\. King's Pawn Game\.$/);
  expect(said).not.toContain('Ruy Lopez');
});

test('a book move whose position has no name says only what it does', () => {
  const said = coachGame(reviewOf('book', '*', [moveFrom(QUIET, 'g2g4', 'Book')], RUY_LOPEZ), 'w', [])[0].text;
  expect(said).not.toMatch(/\s$|Ruy Lopez/);
});

// 4. Nxe5 in the Blackburne Shilling trap: it takes a pawn, but Qg5 hits the knight and g2. Nxd4 takes the knight.
const TRAP = 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
const trapped = moveFrom(TRAP, 'f3e5', 'Mistake', { ply: 7, lineAfter: ['d8g5'], bestLine: ['f3d4', 'e5d4'], bestSan: 'Nxd4' });

test('a bad move: what it does, what it allows, and why the better move is better', () => {
  const { text } = coachGame(reviewOf('trap', '*', [trapped]), 'w', [])[0];
  expect(text).toMatch(/^(This|Nxe5|This move) takes the pawn on e5, but .*Qg5.* attacks your knight on e5 and pawn on g2\./);
  expect(text).toMatch(/Nxd4.*: it takes the knight on d4\.$/);
  expect(text.match(/\.(\s|$)/g)).toHaveLength(2);
});

test('with no side known, a bad move is told in color names', () => {
  const { text } = coachGame(reviewOf('trap', '*', [trapped]), null, [])[0];
  expect(text).toContain("White's knight on e5");
  expect(text).not.toMatch(/\byour?\b/i);
});

const say = (move: ReviewedMove, explanation: Partial<Explanation>) =>
  coachWith(reviewOf('say', '*', [move]), 'w', [], [{ ...only(null), ...explanation }])[0].text;
const quietMove = (label: Label) => moveFrom(QUIET, 'g2g4', label, { bestSan: 'Nc3' });

test('a Great move says what it does, then why it is great', () => {
  const text = say(quietMove('Great'), { reasons: [{ kind: 'castles' }] });
  expect(text).toMatch(/castles to get the king out of the center\. /);
  expect(TEMPLATES.great.texts.some((t) => text.endsWith(t))).toBe(true);
});

test('a Best move with reasons names the first two and does not talk about its label', () => {
  const text = say(quietMove('Best'), { reasons: [{ kind: 'checks' }, { kind: 'castles' }, { kind: 'center' }] });
  expect(text).toMatch(/ gives check and castles to get the king out of the center\.$/);
  expect(text).not.toMatch(/best/i);
});

test('won material comes first and replaces the capture', () => {
  const text = say(quietMove('Best'), {
    fact: { kind: 'materialWon', thing: 'knight' },
    reasons: [{ kind: 'captures', target: { piece: 'knight', square: 'f6' } }, { kind: 'checks' }],
  });
  expect(text).toMatch(/ wins a knight and gives check\.$/);
});

test('a bad move with nothing wrong found is set against the better move', () => {
  const text = say(quietMove('Inaccuracy'), { reasons: [{ kind: 'center' }], better: [{ kind: 'castles' }] });
  expect(text).toMatch(/ puts a pawn in the center, but .*Nc3.*: it castles to get the king out of the center\.$/);
  expect(text.match(/Nc3/g)).toHaveLength(1);
});

test('a missed mate names the best move once', () => {
  const text = say(quietMove('Miss'), { fact: { kind: 'mateMissed', n: 2, best: 'Qh5+' }, reasons: [{ kind: 'checks' }] });
  expect(text).toMatch(/ gives check, but you .*mate in 2.*Qh5\+.*\.$/);
  expect(text).not.toContain('Nc3');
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
  return coachWith(reviewOf('mate allowed', '1-0', moves), you, [], moves.map(() => only(fact))).map((c) => c.text);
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
const PIN = { kind: 'pins', target: { piece: 'knight', square: 'f3' }, to: 'queen' } as const;
interface Filled extends Partial<Explanation> { move?: ReviewedMove; badge?: Badges[number] }
const FILLED: Record<Situation, Filled> = {
  reasons: { reasons: [{ kind: 'castles' }], move: labelled('Best') },
  allows: { allows: { reply: 'Bg4', reason: PIN } },
  better: { better: [{ kind: 'castles' }] },
  betterPlain: { allows: { reply: 'Bg4', reason: PIN } },
  checkmate: { move: moveFrom('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'd8h4', 'Best') },
  mateAllowed: { fact: { kind: 'mateAllowed', n: 3, reply: null } },
  mateAllowedInOne: { fact: { kind: 'mateAllowed', n: 1, reply: 'Qh4#' } },
  mateMissed: { fact: { kind: 'mateMissed', n: 2, best: 'Qh5+' } },
  mateMissedInOne: { fact: { kind: 'mateMissed', n: 1, best: 'Qh4#' } },
  forkAllowed: { fact: { kind: 'forkAllowed', reply: 'Nc2+', targets: ['king', 'rook'] } },
  fork: { fact: { kind: 'fork', targets: ['king', 'rook'] }, move: labelled('Best') },
  materialLost: { fact: { kind: 'materialLost', thing: 'bishop', reply: 'Qxc4', undefended: null } },
  undefended: { fact: { kind: 'materialLost', thing: 'bishop', reply: 'Qxc4', undefended: { piece: 'bishop', square: 'c4' } } },
  materialMissed: { fact: { kind: 'materialMissed', thing: 'material', best: 'Rxd5' } },
  materialWon: { fact: { kind: 'materialWon', thing: 'queen' }, move: labelled('Best') },
  fallbackBad: {},
  best: { move: labelled('Best') },
  excellent: { move: labelled('Excellent') },
  good: { move: labelled('Good') },
  tricky: { move: labelled('Tricky') },
  great: { move: labelled('Great') },
  brilliant: { move: labelled('Brilliant') },
  book: { move: moveFrom(START, 'e2e4', 'Book') },
  growthChance: { badge: found('Growth', false) },
  heroicChance: { badge: found('Heroic', false) },
  growthFound: { badge: found('Growth', true) },
  heroicFound: { badge: found('Heroic', true) },
};

/** Matches a template whose every placeholder is filled with something. */
const filled = (template: string) => new RegExp(template
  .split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(' ?\\S(?:.*\\S)?'));

test.each(Object.entries(FILLED))('every %s template is filled', (situation, { move, badge, ...extra }) => {
  const { texts, titles, clauses = [] } = TEMPLATES[situation as Situation];
  const count = texts.length * Math.max(1, titles.length);     // every variant is drawn at least once
  const explanation = { ...only(null), ...extra };
  const moves = Array.from({ length: count }, () => move ?? mover);
  const review = reviewOf('filled', '*', moves, { eco: 'C20', name: 'King Pawn' });
  for (const you of ['w', 'b', null] as const) {
    const speak = (explained: Explanation) => coachWith(review, you, moves.map(() => badge ?? null), moves.map(() => explained));
    const plain = speak(explanation);
    const joined = clauses.length > 0 ? speak({ ...explanation, reasons: [{ kind: 'castles' }] }) : [];
    const said = [...plain, ...joined];
    for (const text of texts) expect(plain.some((c) => filled(text).test(c.text)), text).toBe(true);
    // `better` and `betterPlain` are clauses only when nothing else is wrong; that case has its own tests.
    if (situation !== 'betterPlain') {
      for (const clause of clauses) expect(joined.some((c) => filled(`, but ${clause}`).test(c.text)), clause).toBe(true);
    }
    for (const title of titles) expect(said.some((c) => filled(title).test(c.title)), title).toBe(true);
    for (const c of said) expect(`${c.tag}|${c.title}|${c.text}`).not.toMatch(/[{}]| {2}| [.,]|undefined|null/);
  }
});

test('one move on its own gets the same words each time, and no badge', () => {
  // 4. Ng5 in the Italian Game.
  const ng5 = moveFrom('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'f3g5', 'Best', { ply: 7 });
  const review = reviewOf('line', '*', [...Array.from({ length: 6 }, () => quietMove('Good')), ng5]);
  const explanation = explainGame(review)[6];
  const said = coachMoveAt(review, 6, explanation, 'w');
  expect(said.tag).toBe('4. Ng5: best');
  expect(said.text).not.toBe('');
  expect(coachMoveAt(review, 6, explanation, 'w')).toEqual(said);
});
