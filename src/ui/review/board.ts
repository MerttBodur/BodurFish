// The board of the review screen: chessground restyled to the design handoff, with the players,
// the evaluation bar, the label sticker and the best-move arrow.
import type { Square } from 'chess.js';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Color, Key } from 'chessground/types';
import 'chessground/assets/chessground.base.css';
import type { Label } from '../../core/types';
import { el } from '../loadScreen';
import { iconButton } from './controls';
import { MARK_COLORS, MARKS, stickerAt } from './format';
import { pieceCss } from './pieces';

export interface PlayerInfo { name: string; you: boolean; accuracy: number | null; color: Color }

export interface BoardView {
  readonly element: HTMLElement;
  show(fen: string, lastMove: [Key, Key] | undefined, check: Color | false): void;
  setArrow(uci: string | null): void;
  setSticker(square: Square | null, label: Label | null): void;
  /** `label` is the bar's accessible name, such as "Evaluation: +1.3, White is better". */
  setEval(percentWhite: number, label: string): void;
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
    set(percentWhite: number, label: string) {
      white.style.height = `${Math.max(0, Math.min(100, percentWhite)).toFixed(1)}%`;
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

export function createBoard(): BoardView {
  stylePieces();
  const boardEl = el('div', { className: 'board' });
  const sticker = createSticker();
  const evalBar = createEvalBar();
  const players = createPlayers();
  const flip = flipButton(() => setOrientation(orientation() === 'white' ? 'black' : 'white'));
  const topRow = el('div', { className: 'top-row' }, players.top, flip);
  const element = el('div', { className: 'board-area' }, topRow, el('div', { className: 'board-row' },
    el('div', { className: 'board-frame' }, boardEl, sticker.node), evalBar.bar), players.bottom);

  const cg: Api = Chessground(boardEl, { viewOnly: true, coordinates: true, animation: { duration: 150 } });
  cg.set({ drawable: { brushes: { ...cg.state.drawable.brushes, best: BEST_BRUSH } } });
  const orientation = () => cg.state.orientation;
  function setOrientation(color: Color) {
    if (color === orientation()) return;
    cg.toggleOrientation();
    evalBar.turn(color);
    players.swap();
    sticker.place(color);
  }

  return {
    element,
    show(fen, lastMove, check) {
      cg.set({ fen, turnColor: fen.split(' ')[1] === 'w' ? 'white' : 'black', lastMove, check });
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
