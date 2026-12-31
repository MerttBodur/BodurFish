import { Chess, DEFAULT_POSITION } from 'chess.js';
import { pliesBefore, readFen } from './fen';
import { GameError } from './gameError';
import type { GameSummary, ParsedGame, ParsedMove } from './types';

export const MAX_FILE_BYTES = 5_000_000;
const MAX_PLIES = 600;
const TAG_LINE = /^\[\w+ "/;
// The tags before the first move, however they are spaced, and the FEN among them in any case, as chess.js reads it.
const TAG_SECTION = /^(?:\s*\[\s*\w+\s+"(?:[^"\\]|\\.)*"\s*\])*/;
const FEN_TAG = /\[\s*FEN\s+"([^"]*)"\s*\]/i;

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

/** The key a review is saved under: the same game always gets the same one. */
export function gameId(white: string, black: string, date: string, moves: readonly ParsedMove[]): string {
  const id = [white, black, date, moves.map(m => m.uci).join(' ')].join('|');
  const start = moves[0].fenBefore;
  return start === DEFAULT_POSITION ? id : `${id}|${start}`;
}

export function parseGame(pgn: string): ParsedGame {
  const text = clean(pgn).trim();
  if (!text) throw new GameError('empty');
  const tags = readTags(text);
  // Lichess marks games from a set-up position as "From Position".
  if (tags.Variant && !['standard', 'from position'].includes(tags.Variant.toLowerCase())) throw new GameError('variant');
  const tagSection = TAG_SECTION.exec(text)?.[0] ?? '';
  const fenTag = FEN_TAG.exec(tagSection)?.[1];
  const startFen = fenTag ? readFen(fenTag) : DEFAULT_POSITION;

  const chess = new Chess();
  try {
    // chess.js cannot read escaped characters in tags; it only needs the moves and Result from them.
    const checked = tagSection.replace(FEN_TAG, `[FEN "${startFen}"]`) + text.slice(tagSection.length);
    chess.loadPgn(checked.replace(/^\[.*$/gm, line => line.replace(/\\./g, '')));
  } catch {
    throw new GameError('unreadable');
  }
  const history = chess.history({ verbose: true });
  if (history.length === 0) throw new GameError('no-moves');
  if (history[0].before !== startFen) throw new GameError('unreadable');      // chess.js found another FEN, which is not checked
  if (history.length > MAX_PLIES) throw new GameError('too-long');

  const { white, black, date } = summarize(text);
  const result = chess.getHeaders().Result ?? '*';
  const movesBefore = pliesBefore(startFen);
  const moves = history.map((m, i) => ({
    ply: movesBefore + i + 1,
    color: m.color,
    san: m.san,
    uci: m.lan,
    fenBefore: m.before,
    fenAfter: m.after,
    captured: m.captured !== undefined,
  }));
  return {
    id: gameId(white, black, date, moves), white, black, date, result, moves,
    ...ratingTags(tags),
  };
}
