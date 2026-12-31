// The sound of a move. Sound is an extra: nothing here can fail in a way the player has to know about.
import type { ParsedMove } from '../../core/types';
import { defaultStorage } from '../../storage/browserStorage';

export type Sound = 'move' | 'capture' | 'check' | 'checkmate' | 'castle';
type SoundFile = Exclude<Sound, 'castle'>;

const SOUND_KEY = 'bodurfish.sound';
/** Castling is two taps of the move sound, the king and then the rook. */
const SECOND_TAP_MS = 120;

/** The sound of playing a move. */
export function soundOf({ san, captured }: Pick<ParsedMove, 'san' | 'captured'>): Sound {
  if (san.endsWith('#')) return 'checkmate';
  if (san.endsWith('+')) return 'check';
  if (san.startsWith('O-O')) return 'castle';
  return captured ? 'capture' : 'move';
}

/** The sound for going from one ply to another: the move arrived at, or a plain move when going back. */
export function soundFor(moves: readonly ParsedMove[], from: number, to: number): Sound | null {
  if (to === from) return null;
  return to < from ? 'move' : soundOf(moves[to - 1]);
}

function loadIsOn(): boolean {
  try {
    return defaultStorage()?.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

let isOn = loadIsOn();
const players = new Map<SoundFile, HTMLAudioElement>();
let playing: HTMLAudioElement | null = null;
let secondTap: ReturnType<typeof setTimeout> | undefined;

function stop() {
  clearTimeout(secondTap);
  playing?.pause();
  playing = null;
}

function start(file: SoundFile) {
  const player = players.get(file) ?? new Audio(new URL(`sounds/${file}.mp3`, document.baseURI).href);
  players.set(file, player);
  playing = player;
  player.currentTime = 0;
  // Rejected when the browser blocks sound, or when the next move's sound stopped this one.
  player.play().catch(() => {});
}

/** Plays a sound in place of the one still playing, so stepping quickly does not pile them up. */
export function playSound(sound: Sound) {
  if (!isOn) return;
  stop();
  start(sound === 'castle' ? 'move' : sound);
  if (sound === 'castle') secondTap = setTimeout(() => start('move'), SECOND_TAP_MS);
}

export const isSoundOn = (): boolean => isOn;

export function setSoundOn(on: boolean) {
  isOn = on;
  if (!on) stop();
  try {
    defaultStorage()?.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    // Not saved, but it still holds until the page is closed.
  }
}
