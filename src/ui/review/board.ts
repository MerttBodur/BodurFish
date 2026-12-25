// The board of the review screen: the plain board with the players, the evaluation bar and the label sticker.
import type { Square } from 'chess.js';
import type { Color } from 'chessground/types';
import type { Label } from '../../core/types';
import { el } from '../loadScreen';
import { iconButton } from './controls';
import { MARK_COLORS, MARKS, stickerAt } from './format';
import { createPlainBoard, type BoardHandlers, type PlainBoard } from './plainBoard';

export interface PlayerInfo { name: string; you: boolean; accuracy: number | null; color: Color }

export interface BoardView extends PlainBoard {
  setSticker(square: Square | null, label: Label | null): void;
  /** Null leaves the bar where it is. `label` is its accessible name, such as "Evaluation: +1.3, White is better". */
  setEval(percentWhite: number | null, label: string): void;
  setPlayers(top: PlayerInfo, bottom: PlayerInfo): void;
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

const boardArea = (players: ReturnType<typeof createPlayers>, flip: HTMLElement, frame: HTMLElement, bar: HTMLElement) =>
  el('div', { className: 'board-area' }, el('div', { className: 'top-row' }, players.top, flip),
    el('div', { className: 'board-row' }, frame, bar), players.bottom);

export function createBoard(handlers: BoardHandlers): BoardView {
  const plain = createPlainBoard(handlers);
  const sticker = createSticker();
  const evalBar = createEvalBar();
  const players = createPlayers();
  const { orientation } = plain;
  const flip = flipButton(() => setOrientation(orientation() === 'white' ? 'black' : 'white'));
  plain.element.firstElementChild!.after(sticker.node);      // below the promotion choice
  function setOrientation(color: Color) {
    if (color === orientation()) return;
    plain.setOrientation(color);
    evalBar.turn(color);
    players.swap();
    sticker.place(color);
  }

  return {
    ...plain,
    element: boardArea(players, flip, plain.element, evalBar.bar),
    setSticker: (square, label) => sticker.set(square, label, orientation()),
    setEval: evalBar.set,
    setPlayers: players.set,
    setOrientation,
  };
}
