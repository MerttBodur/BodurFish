// The icon and color of every move type, Heroic and Growth included. Decoration only: the name is
// always next to it, or on the element around it.
import type { Badge } from '../../core/badges';
import type { Label } from '../../core/types';
import { el, svg } from '../loadScreen';
import { MARK_COLORS, MARKS } from './format';

interface Drawing { bg: string; ink: string; path: string; isFilled?: boolean }

// Types without a mark of their own in MARKS.
const DRAWINGS: Partial<Record<Label | Badge['kind'], Drawing>> = {
  Heroic: { bg: '#1D2321', ink: '#F2C14E',      // crossed swords
    path: 'M4 4L15 15M20 4L9 15M12.5 17.5L17.5 12.5M11.5 17.5L6.5 12.5M15 15L19.5 19.5M9 15L4.5 19.5' },
  Growth: { bg: '#4E8A1F', ink: '#FFFFFF',      // a sprout
    path: 'M12 21V11M12 13C12 8 8 6 3.5 6C3.5 11 7 13 12 13ZM12 11C12 6.5 15.5 4 20.5 4C20.5 9 17 11 12 11Z' },
  Book: { bg: '#8A6A4F', ink: '#FFFFFF',        // an open book
    path: 'M12 7C10 5.5 7 5 4 5V18C7 18 10 18.5 12 20C14 18.5 17 18 20 18V5C17 5 14 5.5 12 7ZM12 7V20' },
  Best: { bg: '#1C7F63', ink: '#FFFFFF', isFilled: true,   // a star
    path: 'M12 3L14.7 8.9L21 9.6L16.3 13.9L17.6 20.2L12 17L6.4 20.2L7.7 13.9L3 9.6L9.3 8.9Z' },
  Excellent: { bg: '#3B8F74', ink: '#FFFFFF', path: 'M2 12.5L7 17.5L16 7M12 16.5L13 17.5L22 7' },  // two checks
  Good: { bg: '#5E7A6E', ink: '#FFFFFF', path: 'M5 12.5L10 17.5L19 7' },                          // one check
};

export function moveIcon(name: Label | Badge['kind']): HTMLElement {
  const drawing = DRAWINGS[name];
  const label = name as Label;      // every type without a drawing is a label with a mark
  const { bg, ink } = drawing ?? MARK_COLORS[label]!;
  const icon = el('span', { className: 'move-icon' }, drawing
    ? svg('svg', { viewBox: '0 0 24 24', width: '16', height: '16', fill: drawing.isFilled ? ink : 'none', stroke: ink },
      svg('path', { d: drawing.path }))
    : MARKS[label]);
  Object.assign(icon.style, { background: bg, color: ink });
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}
