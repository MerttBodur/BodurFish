// A still board that shows a position. The text beside it says the same, so screen readers skip it.
import { DEFAULT_POSITION } from 'chess.js';
import { Chessground } from 'chessground';
import type { Key } from 'chessground/types';
import type { Color, ParsedMove } from '../../core/types';
import { el } from '../loadScreen';
import { stylePieces } from '../review/plainBoard';

/** The position after `moves`, played from the start, with `side` at the bottom. */
export function createMiniBoard(moves: readonly ParsedMove[], side: Color): HTMLElement {
  stylePieces();
  const board = el('div', { className: 'board' });
  const last = moves.at(-1);
  Chessground(board, {
    fen: last?.fenAfter ?? DEFAULT_POSITION,
    lastMove: last && [last.uci.slice(0, 2) as Key, last.uci.slice(2, 4) as Key],
    orientation: side === 'w' ? 'white' : 'black',
    viewOnly: true,
    coordinates: false,
    animation: { enabled: false },
  });
  const frame = el('div', { className: 'board-frame mini-board' }, board);
  frame.setAttribute('aria-hidden', 'true');
  return frame;
}
