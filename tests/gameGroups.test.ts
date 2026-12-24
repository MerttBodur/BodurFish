import { expect, test } from 'vitest';
import { dayText, groupGames, nextCount } from '../src/core/gameGroups';
import type { GameSummary } from '../src/core/types';

const g = (white: string, black: string, result: string, timeControl?: string, extra = {}): GameSummary =>
  ({ white, black, result, date: '2026.12.23', pgn: '', ...(timeControl && { timeControl }), ...extra });

test('games are grouped by type, fastest first, and keep their order', () => {
  const groups = groupGames([g('Me', 'A', '1-0', '900+10'), g('B', 'me', '1-0', '60+0'), g('ME', 'C', '1/2-1/2', '120+1')], 'lichess', ' me ');
  expect(groups.map(x => x.type)).toEqual(['bullet', 'rapid']);
  expect(groups[0].games.map(x => [x.opponent, x.color, x.outcome, x.time])).toEqual([['B', 'b', 'Lost', '1+0'], ['C', 'w', 'Draw', '2+1']]);
});

test('a game without a time control goes last, as its own group', () => {
  expect(groupGames([g('me', 'A', '*'), g('me', 'B', '0-1', '60')], 'chesscom', 'me').map(x => x.type)).toEqual(['bullet', null]);
});

test('the opponent rating is the other side, and an unfinished game has no outcome', () => {
  const [group] = groupGames([g('A', 'me', '*', '60', { whiteElo: 1500, blackElo: 1400 })], 'chesscom', 'me');
  expect(group.games[0]).toMatchObject({ opponentElo: 1500, outcome: null });
});

test('a game where neither name matches shows both names', () => {
  expect(groupGames([g('A', 'B', '1-0', '60')], 'lichess', 'old name')[0].games[0])
    .toMatchObject({ color: null, opponent: 'A vs B', opponentElo: null, outcome: null });
});

test.each([[0, 60, 10], [10, 60, 25], [25, 60, 50], [0, 7, 7], [10, 18, 18], [25, 30, 30]])(
  'after %i of %i, %i are shown', (shown, total, next) => expect(nextCount(shown, total)).toBe(next));

test.each([['2026.12.23', 'Dec 23'], ['2025.01.02', 'Jan 2, 2025'], ['1858.??.??', ''], ['', ''], ['2026.02.30', ''], ['2026.13.01', '']])(
  '%s is written "%s"', (date, text) => expect(dayText(date, new Date(2026, 11, 24))).toBe(text));
