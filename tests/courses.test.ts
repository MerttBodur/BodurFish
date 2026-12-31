// The lessons themselves: each file is read by COURSES, which already refuses illegal moves and missing texts.
import { expect, test } from 'vitest';
import { COURSES } from '../src/core/courses';
import type { Lesson } from '../src/core/lessons';
import { isBookPosition } from '../src/core/openings';

/** The position each lesson is listed with, from the design. */
const POSITIONS: Record<string, Record<string, string>> = {
  'italian-game': {
    main: 'e4 e5 Nf3 Nc6 Bc4',
    'two-knights': 'e4 e5 Nf3 Nc6 Bc4 Nf6',
    'giuoco-piano': 'e4 e5 Nf3 Nc6 Bc4 Bc5',
    'anti-fried-liver': 'e4 e5 Nf3 Nc6 Bc4 h6',
    'knight-attack': 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5',
    'evans-gambit': 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4',
  },
  'london-system': {
    main: 'd4 d5 Bf4',
    'against-2-nc6': 'd4 d5 Bf4 Nc6',
    'against-2-nf6': 'd4 d5 Bf4 Nf6 e3',
    'against-2-bf5': 'd4 d5 Bf4 Bf5',
    'against-1-nf6-and-g6': 'd4 Nf6 Bf4 g6',
    'against-2-c5': 'd4 d5 Bf4 c5',
  },
  'queens-gambit': {
    main: 'd4 d5 c4',
    declined: 'd4 d5 c4 e6',
    accepted: 'd4 d5 c4 dxc4',
    slav: 'd4 d5 c4 c6',
    'baltic-defense': 'd4 d5 c4 Bf5',
    'chigorin-defense': 'd4 d5 c4 Nc6',
  },
  'bishops-opening': {
    main: 'e4 e5 Bc4',
    'against-2-nc6': 'e4 e5 Bc4 Nc6',
    'boi-variation': 'e4 e5 Bc4 Bc5',
    'against-2-d6': 'e4 e5 Bc4 d6',
    'philidor-counterattack': 'e4 e5 Bc4 c6',
    'urusov-gambit': 'e4 e5 Bc4 Nf6 d4 exd4 Nf3',
  },
  'scotch-game': {
    main: 'e4 e5 Nf3 Nc6 d4',
    'scotch-gambit': 'e4 e5 Nf3 Nc6 d4 exd4 Bc4',
    'against-3-d6': 'e4 e5 Nf3 Nc6 d4 d6',
    classical: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5',
    schmidt: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6',
    'goring-gambit': 'e4 e5 Nf3 Nc6 d4 exd4 c3',
  },
  'sicilian-defense': {
    main: 'e4 c5',
    bowdler: 'e4 c5 Bc4',
    closed: 'e4 c5 Nc3',
    'smith-morra-gambit': 'e4 c5 d4',
    alapin: 'e4 c5 c3',
    najdorf: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
  },
  'french-defense': {
    main: 'e4 e6',
    advance: 'e4 e6 d4 d5 e5',
    exchange: 'e4 e6 d4 d5 exd5',
    'against-2-bc4': 'e4 e6 Bc4',
    classical: 'e4 e6 d4 d5 Nc3 Nf6',
    'two-knights': 'e4 e6 Nf3 d5 Nc3',
  },
  'scandinavian-defense': {
    main: 'e4 d5',
    'against-2-e5': 'e4 d5 e5',
    modern: 'e4 d5 exd5 Nf6',
    'queen-back-to-d8': 'e4 d5 exd5 Qxd5 Nc3 Qd8',
    'main-line': 'e4 d5 exd5 Qxd5 Nc3 Qa5',
    'tennison-gambit': 'e4 d5 Nf3',
  },
  'caro-kann-defense': {
    main: 'e4 c6',
    exchange: 'e4 c6 d4 d5 exd5',
    advance: 'e4 c6 d4 d5 e5 Bf5',
    'against-2-bc4': 'e4 c6 Bc4',
    'botvinnik-carls': 'e4 c6 d4 d5 e5 c5',
    classical: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5',
  },
  'philidor-defense': {
    main: 'e4 e5 Nf3 d6',
    'against-3-nc3': 'e4 e5 Nf3 d6 Nc3',
    exchange: 'e4 e5 Nf3 d6 d4 exd4',
    'against-3-bc4': 'e4 e5 Nf3 d6 Bc4 Be7',
    'bishop-trade': 'e4 e5 Nf3 d6 Bc4 Be6',
    'against-3-c3': 'e4 e5 Nf3 d6 c3',
  },
  'pirc-defense': {
    main: 'e4 d6',
    'against-2-bc4': 'e4 d6 Bc4',
    'against-3-bd3': 'e4 d6 d4 Nf6 Bd3',
    byrne: 'e4 d6 d4 Nf6 Nc3 g6 Bg5',
    'austrian-attack': 'e4 d6 d4 Nf6 Nc3 g6 f4',
    '150-attack': 'e4 d6 d4 Nf6 Nc3 g6 Be3',
  },
  'english-opening': {
    main: 'c4',
    'against-1-nf6': 'c4 Nf6',
    symmetrical: 'c4 c5',
    'against-1-e6': 'c4 e6',
    'against-1-d5': 'c4 d5',
    'against-1-g6': 'c4 g6',
  },
  'ruy-lopez': {
    main: 'e4 e5 Nf3 Nc6 Bb5',
    steinitz: 'e4 e5 Nf3 Nc6 Bb5 d6',
    berlin: 'e4 e5 Nf3 Nc6 Bb5 Nf6',
    morphy: 'e4 e5 Nf3 Nc6 Bb5 a6',
    exchange: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6',
    cozio: 'e4 e5 Nf3 Nc6 Bb5 Nge7',
  },
};

const lessons = COURSES.flatMap(c => c.lessons);
const learnerMoves = (l: Lesson) => l.moves.filter(m => m.color === l.side).length;
const sentences = (text: string) => text.split(/[.!?](?:\s|$)/).filter(Boolean).length;

test('every opening shows the positions of the design', () => {
  expect(Object.fromEntries(COURSES.map(c => [c.id, Object.fromEntries(
    c.lessons.map(l => [l.id.split('/')[1], l.shows.map(m => m.san).join(' ')]))]))).toEqual(POSITIONS);
});

test('there are 7 openings for White and 6 for Black against 1. e4', () =>
  expect((['white', 'black-e4', 'black-d4'] as const).map(g => COURSES.filter(c => c.group === g).length)).toEqual([7, 6, 0]));

test.each(COURSES.map(c => [c.id, c] as const))('%s has a main idea and five variants', (_, c) => {
  expect(c.lessons).toHaveLength(6);
  expect(c.lessons[0].name).toBe('The main idea');
});

test.each(COURSES.map(c => [c.id, c] as const))('%s lists its lessons in the order of the design', (_, c) =>
  expect(c.lessons.map(l => l.id.split('/')[1])).toEqual(Object.keys(POSITIONS[c.id])));

test.each(lessons.map(l => [l.id, l] as const))('%s keeps the rules for lessons', (_, l) => {
  expect(learnerMoves(l)).toBeGreaterThanOrEqual(3);
  expect(learnerMoves(l)).toBeLessThanOrEqual(8);
  expect(l.plan.next.length).toBeGreaterThanOrEqual(2);
  expect(l.plan.next.length).toBeLessThanOrEqual(3);
  expect(l.sources.every(s => s.startsWith('Chess Opening Theory/'))).toBe(true);
  for (const m of l.moves) {
    expect(m.why, m.san).toMatch(/^[A-Z].*\.$/);
    expect(sentences(m.why), m.san).toBeLessThanOrEqual(2);
    if (m.isOwn) expect(isBookPosition(m.fenAfter), `${m.san} is theory`).toBe(false);
  }
  for (const text of [...l.plan.next, l.plan.watch]) expect(sentences(text), text).toBeLessThanOrEqual(2);
  const intro = l.intro ?? '';
  expect(sentences(intro), intro).toBeLessThanOrEqual(3);
});
