// The board of the review screen: chessground restyled to the design handoff, with the players,
// the evaluation bar, the label sticker and the best-move arrow. The player can move the pieces on it.
import type { Square } from 'chess.js';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Color, Key } from 'chessground/types';
import 'chessground/assets/chessground.base.css';
import { isPromotion } from '../../core/lines';
import type { Label } from '../../core/types';
import { el } from '../loadScreen';
import { iconButton } from './controls';
import { MARK_COLORS, MARKS, stickerAt } from './format';
import { pieceCss } from './pieces';
import { createPromotion } from './promotion';

export interface PlayerInfo { name: string; you: boolean; accuracy: number | null; color: Color }

export interface BoardHandlers {
  /** A move the player made on the board, in UCI. Answer with `show`: the board has already moved the piece. */
  onMove(uci: string): void;
}

export interface BoardView {
  readonly element: HTMLElement;
  /** Lets go of a chosen piece, and drops a promotion that waits for its piece. */
  show(fen: string, lastMove: [Key, Key] | undefined, check: Color | false): void;
  /** The moves the player can make in the position shown, all by `color`. */
  setMovable(moves: Map<Square, Square[]>, color: Color): void;
  setArrow(uci: string | null): void;
  setSticker(square: Square | null, label: Label | null): void;
  /** Null leaves the bar where it is. `label` is its accessible name, such as "Evaluation: +1.3, White is better". */
  setEval(percentWhite: number | null, label: string): void;
  setPlayers(top: PlayerInfo, bottom: PlayerInfo): void;
  /** Puts that side at the bottom. */
  setOrientation(color: Color): void;
  orientation(): Color;
}

const BEST_BRUSH = { key: 'best', color: '#1C7F63', opacity: 0.9, lineWidth: 16 };

let piecesStyled = false;
function stylePieces() {
  if (piecesStyled) return;
  document.head.append(el('style', {}, pieceCss()));
  piecesStyled = true;
}

function fillPlayer(row: HTMLElement, p: PlayerInfo) {
  row.replaceChildren(
    el('span', { className: `player-dot ${p.color}` }),
    el('span', { className: 'player-name' }, p.you ? `${p.name} (You)` : p.name),
    ...(p.accuracy === null ? [] : [' · ', el('span', { className: 'accuracy' }, `${Math.round(p.accuracy)}%`)]));
}

// The names above and below the board; flipping swaps them.
function createPlayers() {
  const top = el('div', { className: 'player' });
  const bottom = el('div', { className: 'player' });
  let shown: [PlayerInfo, PlayerInfo] | null = null;
  const fill = (next: [PlayerInfo, PlayerInfo]) => {
    shown = next;
    fillPlayer(top, next[0]);
    fillPlayer(bottom, next[1]);
  };
  return { top, bottom, set: (t: PlayerInfo, b: PlayerInfo) => fill([t, b]), swap: () => shown && fill([shown[1], shown[0]]) };
}

function createEvalBar() {
  const white = el('div', { className: 'eval-white' });
  const bar = el('div', { className: 'eval-bar' }, white);
  bar.setAttribute('role', 'img');
  return {
    bar,
    set(percentWhite: number | null, label: string) {
      if (percentWhite !== null) white.style.height = `${Math.max(0, Math.min(100, percentWhite)).toFixed(1)}%`;
      bar.setAttribute('aria-label', label);
    },
    turn: (orientation: Color) => bar.classList.toggle('flipped', orientation === 'black'),
  };
}

// The label mark on the top right corner of a square.
function createSticker() {
  const node = el('div', { className: 'sticker', hidden: true });
  node.setAttribute('aria-hidden', 'true');
  let stuck: { square: Square; label: Label } | null = null;
  function place(orientation: Color) {
    const mark = stuck ? MARKS[stuck.label] : '';
    const colors = stuck ? MARK_COLORS[stuck.label] : null;
    node.hidden = !mark || !colors;
    if (!stuck || !mark || !colors) return;
    const at = stickerAt(stuck.square, orientation);
    Object.assign(node.style, { left: at.left, top: at.top, background: colors.bg, color: colors.ink });
    node.textContent = mark;
  }
  return {
    node,
    place,
    set(square: Square | null, label: Label | null, orientation: Color) {
      stuck = square && label ? { square, label } : null;
      place(orientation);
    },
  };
}

function flipButton(onClick: () => void): HTMLButtonElement {
  const button = iconButton('Flip board', 'M8 20V4M4 8L8 4L12 8M16 4V20M12 16L16 20L20 16', onClick, 'Flip');
  button.className = 'secondary flip';
  return button;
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

const boardArea = (players: ReturnType<typeof createPlayers>, flip: HTMLElement, frame: HTMLElement[], bar: HTMLElement) =>
  el('div', { className: 'board-area' }, el('div', { className: 'top-row' }, players.top, flip),
    el('div', { className: 'board-row' }, el('div', { className: 'board-frame' }, ...frame), bar), players.bottom);

export function createBoard({ onMove }: BoardHandlers): BoardView {
  stylePieces();
  const boardEl = el('div', { className: 'board' });
  const sticker = createSticker();
  const evalBar = createEvalBar();
  const players = createPlayers();
  // What was shown last, to go back to when a promotion is not made after all.
  let position: Config & { fen: string } = { fen: '' };
  let movable: Config['movable'] = {};
  const promotion = createPromotion(() => cg.set({ ...position, movable }));
  const flip = flipButton(() => setOrientation(orientation() === 'white' ? 'black' : 'white'));
  const cg = startChessground(boardEl, (from, to) => {
    if (isPromotion(position.fen, from, to)) promotion.open(to, orientation(), piece => onMove(from + to + piece));
    else onMove(from + to);
  });
  const orientation = () => cg.state.orientation;
  function setOrientation(color: Color) {
    if (color === orientation()) return;
    promotion.cancel();
    cg.toggleOrientation();
    evalBar.turn(color);
    players.swap();
    sticker.place(color);
  }

  return {
    element: boardArea(players, flip, [boardEl, sticker.node, promotion.element], evalBar.bar),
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
    setArrow(uci) {
      cg.setAutoShapes(uci ? [{ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush: 'best' }] : []);
    },
    setSticker: (square, label) => sticker.set(square, label, orientation()),
    setEval: evalBar.set,
    setPlayers: players.set,
    setOrientation,
    orientation,
  };
}
