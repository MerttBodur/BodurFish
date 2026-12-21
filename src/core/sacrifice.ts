import { Chess, type Square } from 'chess.js';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

// What the side to move wins by capturing on `square` with its cheapest piece, letting the other side recapture.
function exchangeGain(c: Chess, square: Square): number {
  const cheapest = c.moves({ verbose: true }).filter(m => m.to === square && m.captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece])[0];
  if (!cheapest) return 0;
  c.move(cheapest);
  const gain = VALUE[cheapest.captured!] - exchangeGain(c, square);
  c.undo();
  return Math.max(0, gain);
}

export function offersPiece(fenBefore: string, uci: string): boolean {
  const c = new Chess(fenBefore);
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const won = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0);
  const targets = new Set(c.moves({ verbose: true }).filter(x => x.captured && x.captured !== 'p').map(x => x.to));
  const lost = Math.max(0, ...[...targets].map(sq => exchangeGain(c, sq)));
  return lost - won >= 1;
}
