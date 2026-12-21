import { expect, test } from 'vitest';
import { offersPiece } from '../src/core/sacrifice';

test.each([
  ['rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10', 'c3b5', true],   // knight for two pawns
  ['3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13', 'd1d7', true],           // rook for knight
  ['4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', 'b3b8', true],               // queen
  ['rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5b2/PPP2PPP/RNBQKB1R w KQkq - 0 5', 'd1f3', false],       // plain recapture
  ['rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11', 'c4b5', false],
  ['4k3/4n3/8/8/3N4/8/8/4R1K1 w - - 0 1', 'd4f5', false],                                  // the only attacker is pinned
  ['5k2/4n3/8/8/3N4/8/8/4R1K1 w - - 0 1', 'd4f5', true],                                   // same, not pinned
  ['4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2e4', false],
])('%s %s', (fen, uci, expected) => expect(offersPiece(fen, uci)).toBe(expected));
