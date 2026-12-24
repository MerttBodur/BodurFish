import { Chess, DEFAULT_POSITION } from 'chess.js';
import type { GameSummary, ParsedGame } from './types';

export type GameErrorCode = 'empty' | 'unreadable' | 'variant' | 'custom-start' | 'no-moves' | 'too-long' | 'file-too-big' | 'bad-fen';

const MESSAGES: Record<GameErrorCode, string> = {
  'empty': 'Paste a game or choose a PGN file first.',
  'unreadable': 'This game could not be read. Check that it is a complete PGN.',
  'variant': 'BodurFish reviews standard chess only, not variants.',
  'custom-start': 'BodurFish reviews games from the normal starting position only.',
  'no-moves': 'This game has no moves.',
  'too-long': 'This game is longer than 300 moves.',
  'file-too-big': 'This file is larger than 5 MB. Export fewer games and try again.',
  'bad-fen': 'This position cannot be analyzed. Check that it is a complete FEN.',
};

export class GameError extends Error {
  constructor(readonly code: GameErrorCode) {
    super(MESSAGES[code]);
  }
}

export const MAX_FILE_BYTES = 5_000_000;
const MAX_PLIES = 600;
const TAG_LINE = /^\[\w+ "/;

const clean = (text: string) => text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

function readTags(pgn: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const line of pgn.split('\n')) {
    const m = /^\[(\w+) "((?:[^"\\]|\\.)*)"\]\s*$/.exec(line.trim());
    if (m) tags[m[1]] = m[2].replace(/\\(.)/g, '$1');
    else if (line.trim()) break;
  }
  return tags;
}

const readElo = (tag?: string) => (tag && /^\d+$/.test(tag) ? Number(tag) : undefined);

// The tags that say what a game's ratings mean; each is left out when it has no usable value.
function ratingTags(tags: Record<string, string>) {
  const site = tags.Site || undefined;
  const whiteElo = readElo(tags.WhiteElo);
  const blackElo = readElo(tags.BlackElo);
  const timeControl = tags.TimeControl === '?' ? undefined : tags.TimeControl || undefined;
  return {
    ...(site && { site }), ...(whiteElo && { whiteElo }), ...(blackElo && { blackElo }),
    ...(timeControl && { timeControl }),
  };
}

function summarize(pgn: string): GameSummary {
  const t = readTags(pgn);
  const result = t.Result ?? /(1-0|0-1|1\/2-1\/2|\*)\s*$/.exec(pgn)?.[1] ?? '*';
  return { white: t.White || 'White', black: t.Black || 'Black', date: t.Date ?? '', result, pgn, ...ratingTags(t) };
}

export function listGames(text: string): GameSummary[] {
  const games: string[][] = [[]];
  let prevIsTag = false;
  let inComment = false;
  for (const line of clean(text).split('\n')) {
    const isTag = TAG_LINE.test(line);
    if (isTag && !prevIsTag && !inComment) games.push([]);
    games[games.length - 1].push(line);
    if (!isTag) for (const ch of line) {
      if (inComment) inComment = ch !== '}';
      else if (ch === '{') inComment = true;
      else if (ch === ';') break;    // the rest of the line is a comment
    }
    if (line.trim()) prevIsTag = isTag;
  }
  return games.map(lines => lines.join('\n').trim()).filter(Boolean).map(summarize);
}

export function parseGame(pgn: string): ParsedGame {
  const text = clean(pgn).trim();
  if (!text) throw new GameError('empty');
  const tags = readTags(text);
  // Lichess marks games from a set-up position as "From Position"; the FEN check decides those.
  if (tags.Variant && !['standard', 'from position'].includes(tags.Variant.toLowerCase())) throw new GameError('variant');
  if (tags.FEN && tags.FEN !== DEFAULT_POSITION) throw new GameError('custom-start');

  const chess = new Chess();
  try {
    // chess.js cannot read escaped characters in tags; it only needs the moves and Result from them.
    chess.loadPgn(text.replace(/^\[.*$/gm, line => line.replace(/\\./g, '')));
  } catch {
    throw new GameError('unreadable');
  }
  const history = chess.history({ verbose: true });
  if (history.length === 0) throw new GameError('no-moves');
  if (history.length > MAX_PLIES) throw new GameError('too-long');

  const { white, black, date } = summarize(text);
  const result = chess.getHeaders().Result ?? '*';
  const moves = history.map((m, i) => ({
    ply: i + 1,
    color: m.color,
    san: m.san,
    uci: m.lan,
    fenBefore: m.before,
    fenAfter: m.after,
    captured: m.captured !== undefined,
  }));
  return {
    id: [white, black, date, moves.map(m => m.uci).join(' ')].join('|'), white, black, date, result, moves,
    ...ratingTags(tags),
  };
}
