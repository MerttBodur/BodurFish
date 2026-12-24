import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { listGames, parseGame } from '../src/core/pgn';
import { REASON_ORDER, moveReasons, type MoveContext, type Reason } from '../src/core/reasons';

const FIXTURES = 'tests/fixtures/amateur/lichess-';
const A = '7rzcutsf';
const B = '9opx3qh7';
const C = 'z2ncoii6';

// The first game in the file.
const movesOf = (path: string) => parseGame(listGames(readFileSync(path, 'utf8'))[0].pgn).moves;
const GAMES = Object.fromEntries([A, B, C].map((game) => [game, movesOf(`${FIXTURES}${game}.pgn`)]));

function reasonsAt(moves: ReturnType<typeof movesOf>, ply: number, lineAfter: string[] = []): Reason[] {
  const move = moves[ply - 1];
  const prev = moves[ply - 2];
  const recaptureOn = prev?.captured ? (prev.uci.slice(2, 4) as MoveContext['recaptureOn']) : null;
  return moveReasons(move.fenBefore, move.uci, { ply, recaptureOn, lineAfter });
}

const at = (game: string, ply: number, lineAfter: string[] = []) => reasonsAt(GAMES[game], ply, lineAfter);
const inPosition = (fen: string, uci: string, ply = 59) => moveReasons(fen, uci, { ply, recaptureOn: null, lineAfter: [] });

test.each<[string, number, Reason[]]>([
  [A, 5, [{ kind: 'develops', piece: 'bishop' }]],
  [A, 9, [{ kind: 'captures', target: { piece: 'bishop', square: 'h6' } }]],
  [A, 14, [{ kind: 'castles' }]],
  [A, 15, [{ kind: 'attacks', targets: [{ piece: 'knight', square: 'f5' }] }, { kind: 'center' }]],
  [A, 22, []],                                                     // h5: nothing to say
  [A, 52, [{ kind: 'checks' }]],                                   // Ng4+ does not protect the queen on g2
  [A, 57, [{ kind: 'forks', targets: ['king', 'queen'] }, { kind: 'captures', target: { piece: 'pawn', square: 'h3' } }, { kind: 'checks' }]],
  [A, 68, [{ kind: 'answersCheck', how: 'king' }]],                // no attack invented for the side that was in check
  [A, 70, [{ kind: 'pins', target: { piece: 'bishop', square: 'c6' }, to: 'queen' }, { kind: 'escapes', piece: 'rook' }, { kind: 'openFile', file: 'c', isHalf: true }]],
  [B, 11, [{ kind: 'keepsOut', piece: 'bishop', square: 'b4' }]],
  [B, 46, [{ kind: 'recaptures', square: 'd8' }, { kind: 'openFile', file: 'd', isHalf: false }]],
  [B, 69, [{ kind: 'onlyMove' }]],
  [B, 82, [{ kind: 'answersCheck', how: 'block' }, { kind: 'offersTrade', piece: 'queen', for: 'queen' }]],
  [B, 90, [{ kind: 'passedPawn', isNew: false }]],
  [C, 4, [{ kind: 'defends', target: { piece: 'pawn', square: 'e5' } }, { kind: 'develops', piece: 'knight' }]],
  [C, 11, [{ kind: 'escapes', piece: 'bishop' }]],
  [C, 41, [{ kind: 'pins', target: { piece: 'knight', square: 'g6' }, to: 'king' }]],
  [C, 69, []],                                                     // checkmate has its own sentence
])('%s ply %i', (game, ply, expected) => expect(at(game, ply)).toEqual(expected));

test.each<[string, string, string, Reason[]]>([
  ['stops a mate', '3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 30', 'h2h3', [{ kind: 'stopsMate', san: 'Rd1#' }]],
  ['the king steps up', '4k3/8/8/8/8/8/8/R3K3 w Q - 0 30', 'e1e2', [{ kind: 'activeKing' }]],
  ['nothing to say', '6k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 30', 'g1f1', []],
  ['en passant names the pawn where it stood', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 30', 'e5d6',
    [{ kind: 'captures', target: { piece: 'pawn', square: 'd5' } }, { kind: 'passedPawn', isNew: true }]],
  ['castling does not defend the rook that left h1', '4k3/1b6/8/8/8/8/5P1P/4K2R w K - 0 30', 'e1g1', [{ kind: 'castles' }]],
  ['taking a defender opens no line', 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', 'b5c6',
    [{ kind: 'captures', target: { piece: 'knight', square: 'c6' } }]],
  ['an illegal move', '4k3/8/8/8/8/8/8/4K3 w - - 0 30', 'e1e8', []],
])('%s', (_name, fen, uci, expected) => expect(inPosition(fen, uci)).toEqual(expected));

test.each<[string, string, string, Reason]>([
  ['attacks two things, the bigger one first', 'r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4', 'd8g5',
    { kind: 'attacks', targets: [{ piece: 'knight', square: 'e5' }, { piece: 'pawn', square: 'g2' }] }],
  ['threatens mate', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3', 'd1h5', { kind: 'threatensMate', san: 'Qxf7#' }],
  ['promotes', '8/P7/8/7k/8/8/8/2K5 w - - 0 60', 'a7a8q', { kind: 'promotes', piece: 'queen' }],
])('%s', (_name, fen, uci, expected) => expect(inPosition(fen, uci, 8)).toContainEqual(expected));

const DEEP_BLUE = movesOf('checks/kasparov-deep-blue-1997.pgn');

test('a quiet move that makes the next one possible', () =>
  expect(reasonsAt(DEEP_BLUE, 3, ['c8g4', 'f1g2'])).toEqual([{ kind: 'prepares', san: 'Bg2' }]));

test('a recapture is not something a move prepares', () =>
  expect(at(A, 29, ['e6d5', 'c4d5']).map((reason) => reason.kind)).not.toContain('prepares'));

test('most moves have a reason even without engine lines, in the order the coach says them', () => {
  const all = [A, B, C].flatMap((game) => GAMES[game].map((move) => ({ move, reasons: at(game, move.ply) })));
  const explained = all.filter(({ move, reasons }) => reasons.length > 0 || move.san.endsWith('#'));
  expect(all).toHaveLength(232);
  expect(explained.length / all.length).toBeGreaterThanOrEqual(0.8);
  for (const { reasons } of all) {
    const places = reasons.map((reason) => REASON_ORDER.indexOf(reason.kind));
    expect(places).toEqual([...places].sort((a, b) => a - b));
  }
});
