// Asks the engine about a move that is not the lesson's. The lesson never waits for it.
import { verdictOn, type OtherMove } from '../../core/otherMove';
import { finishedScore, scoreFrom, type Scored } from '../../core/review';
import { EngineError } from '../../engine/engineClient';
import type { LineAnalyst } from '../../engine/lineAnalyst';

export interface MoveCheck {
  /** Replaces the move being checked. A theory move needs no verdict and gets none. */
  check(other: OtherMove): void;
  stop(): void;
}

export function createMoveCheck(analyst: LineAnalyst, onVerdict: (text: string) => void): MoveCheck {
  let checked: OtherMove | null = null;
  let known: ReadonlyMap<string, Scored> = new Map();

  const scoreOf = (fen: string) => known.get(fen) ?? finishedScore(fen);
  function tell() {
    const before = checked && scoreOf(checked.move.fenBefore);
    const after = checked && scoreOf(checked.move.fenAfter);
    if (!checked || !before || !after) return;
    const done = checked;
    checked = null;
    onVerdict(verdictOn(done, before, after));
  }

  analyst.listen({
    onProgress: () => {},
    onDone(fen, ev) {
      known = new Map([...known, [fen, scoreFrom(fen, ev)]]);
      tell();
    },
    // The first comment stays as it is; the next move asks the engine again.
    onError(e) {
      checked = null;
      if (!(e instanceof EngineError)) console.error(e);
    },
  });

  return {
    check(other) {
      checked = other.isTheory ? null : other;
      analyst.want(checked ? [other.move.fenBefore, other.move.fenAfter].filter(fen => !scoreOf(fen)) : []);
      tell();
    },
    stop() {
      checked = null;
      analyst.want([]);
    },
  };
}
