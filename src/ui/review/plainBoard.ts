// A chess board to play on, restyled to the design handoff: chessground with the move arrow and the promotion choice.
import type { Square } from 'chess.js';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Color, Key } from 'chessground/types';
import 'chessground/assets/chessground.base.css';
import { isPromotion } from '../../core/lines';
import { el } from '../loadScreen';
import { pieceCss } from './pieces';
import { createPromotion } from './promotion';

export interface BoardHandlers {
  /** A move the player made on the board, in UCI. Answer with `show`: the board has already moved the piece. */
  onMove(uci: string): void;
}

export interface PlainBoard {
  /** The frame around the board; what is drawn over the board goes into it. */
  readonly element: HTMLElement;
  /** Lets go of a chosen piece, and drops a promotion that waits for its piece. */
  show(fen: string, lastMove: [Key, Key] | undefined, check: Color | false): void;
  /** The moves the player can make in the position shown, all by `color`. */
  setMovable(moves: Map<Square, Square[]>, color: Color): void;
  highlightSquare(square: Key): void;
  setArrow(uci: string | null): void;
  cancelMove(): void;
  /** Puts that side at the bottom. */
  setOrientation(color: Color): void;
  orientation(): Color;
}

const BEST_BRUSH = { key: 'best', color: '#1C7F63', opacity: 0.9, lineWidth: 16 };

let piecesStyled = false;
/** Adds the piece images to the page, once. */
export function stylePieces() {
  if (piecesStyled) return;
  document.head.append(el('style', {}, pieceCss()));
  piecesStyled = true;
}

function startChessground(node: HTMLElement, onUserMove: (from: Square, to: Square) => void): Api {
  const cg = Chessground(node, {
    coordinates: true,
    animation: { duration: 150 },
    movable: { free: false, color: undefined, events: { after: (from, to) => onUserMove(from as Square, to as Square) } },
    premovable: { enabled: false },
    drawable: { enabled: false },
  });
  cg.set({ drawable: { brushes: { ...cg.state.drawable.brushes, best: BEST_BRUSH } } });
  // A board made off the page has no size yet, and an arrow drawn then stays wrong: chessground does not draw it again.
  new ResizeObserver(() => cg.state.dom.redraw()).observe(node);
  // chessground remembers where the board is until it hears of a scroll, one frame late: a click in between
  // would land on another square.
  node.addEventListener('pointerdown', () => cg.state.dom.bounds.clear(), { capture: true });
  // It also stops a swipe that starts beside a piece. Without this event the swipe scrolls the page, and
  // a tap on the square still arrives as a click.
  node.addEventListener('touchstart', e => {
    const square = cg.getKeyAtDomPos([e.touches[0].clientX, e.touches[0].clientY]);
    if (square && !cg.state.pieces.has(square)) e.stopPropagation();
  }, { capture: true, passive: true });
  return cg;
}

export function createPlainBoard({ onMove }: BoardHandlers): PlainBoard {
  stylePieces();
  const boardEl = el('div', { className: 'board' });
  // What was shown last, to go back to when a promotion is not made after all.
  let position: Config & { fen: string } = { fen: '' };
  let movable: Config['movable'] = {};
  const promotion = createPromotion(() => cg.set({ ...position, movable }));
  const cg = startChessground(boardEl, (from, to) => {
    if (isPromotion(position.fen, from, to)) promotion.open(to, orientation(), piece => onMove(from + to + piece));
    else onMove(from + to);
  });
  const orientation = () => cg.state.orientation;

  return {
    element: el('div', { className: 'board-frame' }, boardEl, promotion.element),
    show(fen, lastMove, check) {
      promotion.close();
      cg.cancelMove();
      position = { fen, turnColor: fen.split(' ')[1] === 'w' ? 'white' : 'black', lastMove, check };
      cg.set(position);
    },
    setMovable(moves, color) {
      movable = { dests: moves, color: moves.size > 0 ? color : undefined };
      cg.set({ movable });
    },
    cancelMove() {
      promotion.close();
      cg.cancelMove();
    },
    highlightSquare(square) {
      cg.setAutoShapes([{ orig: square, brush: 'best' }]);
    },
    setArrow(uci) {
      cg.setAutoShapes(uci ? [{ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush: 'best' }] : []);
    },
    setOrientation(color) {
      if (color === orientation()) return;
      promotion.cancel();
      cg.toggleOrientation();
    },
    orientation,
  };
}
