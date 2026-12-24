import { expect, test } from 'vitest';
import type { Badge } from '../src/core/badges';
import { countBadge, countLabel, LABEL_ORDER } from '../src/core/moveCounts';
import type { Color, Label, ReviewedMove } from '../src/core/types';

const moves = (...played: [Color, Label][]) => played.map(([color, label]) => ({ color, label }) as ReviewedMove);
const badge = (kind: Badge['kind'], found: boolean): Badge => ({ kind, found });

test('countLabel counts each side on its own', () =>
  expect(countLabel(moves(['w', 'Best'], ['b', 'Best'], ['w', 'Best'], ['b', 'Miss']), 'Best')).toEqual({ w: 2, b: 1 }));
test('LABEL_ORDER has all 11 labels once', () => {
  expect(LABEL_ORDER).toHaveLength(11);
  expect(new Set(LABEL_ORDER).size).toBe(11);
});
test('countBadge splits found from all chances', () =>
  expect(countBadge([null, badge('Growth', true), badge('Growth', false), badge('Heroic', false)], 'Growth'))
    .toEqual({ found: 1, total: 2 }));
