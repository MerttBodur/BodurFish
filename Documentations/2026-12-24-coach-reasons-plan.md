# Coach Reasons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The coach says why, on every move it honestly can: what the move does, what is wrong with it, and what the better move would have done.

**Architecture:** One new pure function, `moveReasons`, lists the true things a move does, checked on the board with chess.js. It is used three times per move: on the move played, on the engine's better move, and on the opponent's best reply. `explain.ts` picks what is worth saying, and `coach.ts` turns it into sentences.

**Tech Stack:** TypeScript 7, chess.js 1.4.0, vitest 5, Playwright 1.66. No new dependency.

**Spec:** The owner's request of 2026-12-24, written out under "Requirements", on top of [2026-12-23-review-screen-design.md](2026-12-23-review-screen-design.md) ("The coach").

## Why

Measured on 2026-12-24 over the three amateur test games and Deep Blue game 1 (321 moves): **263 moves (82%) get no reason**, only "The top move here." or "Inaccuracy. cxd4 was best." A throwaway prototype of the rules below brought that to **40 moves (12%)**.

How Chess.com does it (its method is not published, so this is partly inference): a forum moderator says code [translates engine lines into human explanations](https://www.chess.com/forum/view/general/game-review-no-explanation); the coach shows [the threats behind each move and whether they are prevented or allowed](https://www.chess.com/news/view/chesscom-launches-game-review-v2); users quote sentences such as ["this brings a knight off the first rank and into the action but … is best"](https://www.chess.com/forum/view/community/anybody-find-that-the-game-review-makes-no-sense-sometimes). That reads as detected facts in stock sentences, which is what BodurFish already has for losses, forks and mates.

A language model stays out: it needs a key or a server, and [a 2026 study](https://arxiv.org/abs/2608.04240) found 22% of GPT-5.4's chess sub-claims wrong when it had no tools.

## Requirements

1. **Bad moves** (Inaccuracy, Mistake, Miss, Blunder), up to 3 short sentences: what the move does, what is wrong with it, why the better move is better (owner, 2026-12-24). A badge still adds its own sentence at the end.
2. **Other moves**, 1 or 2 sentences: what the move does; Great, Brilliant and Tricky add their own sentence.
3. **Tone:** the calm grandmaster of the project design. No cheering, no "Right on target!" (owner, 2026-12-24).
4. Everything said is true on the board or in the engine line. When nothing can be confirmed, today's label sentence is used.
5. A book move names the opening of **its own position**. Today 1. d4 is called "Benoni Defense" because the whole game is.

Sample output, from the prototype on lichess-7rzcutsf:

| Move | Today | After |
| --- | --- | --- |
| 8. e4, excellent | Nearly the best move. | This attacks Black's knight on f5 and puts a pawn in the center. |
| 10. O-O, inaccuracy | Inaccuracy. Better was Be2. | This castles to get the king out of the center, but it allows Bg4, which pins White's knight on f3 to the queen. Be2 was better: it opens an attack on Black's knight on d4. |
| 26. Bf1, blunder | This gives up a rook. White's rook on h1 was left undefended. | This attacks Black's queen on g2, but it loses a rook after Qxh1. White's rook on h1 was left undefended. Nd5 was better: it attacks Black's knight on f6 and moves the knight out of danger. |

**Not in this plan:** arrows and highlights for the idea (Chess.com's "Show Idea"), opening plans (stage 3), a spoken voice, skewers, and judgements such as "weakens the king" that the board cannot prove.

## Global Constraints

- `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- Files under 400 lines, functions under 50. No mutation of shared data.
- English only. No Chess.com text copied.
- No change to labels or to the saved review format: `REVIEW_VERSION` stays 3. Explanations are computed when a review opens, so saved games get them too.
- Unit tests run from PowerShell in `C:\Users\mert_\source\BodurFish` (uppercase drive): `npx vitest run tests/<file>.test.ts`.
- End-to-end during a task: `npx playwright test e2e/review.spec.ts --project=chromium -g "<title>"`. All four browsers run once, in Task 3.
- Commits: conventional prefix, ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **A side in check:** attacks and dangers must not be invented by giving the turn to a side that cannot have it (prototype: "Ng4+ protects the queen on g2", which was false). Task 1.
2. **The longest comment on a 1440 × 1008 screen:** the pages below shrink and scroll; the step buttons stay put. Task 3.
3. **A bad move whose nice side is the thing that fails**, such as "moves the queen out of danger, but it lets Rxh3+ fork the king and queen": the nice side is not said. Task 2.
4. **Engine lines that are empty or end early** (mate, stalemate, a saved line of one move): shorter comment, no crash, no empty "after". Task 2.
5. **Side unknown:** color names everywhere, never "your". Task 3.

---

### Task 1: What a move does

**Files:**

- Create: `src/core/reasons.ts` (types, order, tactical rules), `src/core/positionalReasons.ts` (the rules from `castles` down), `tests/reasons.test.ts`
- Modify: `src/core/board.ts`, `src/core/tricky.ts` (use `passTurn` for its mate threat)

**Interfaces:**

- Consumes: `forkBy(fenBefore, uci)`, `captureGain(chess, to)` (in `board.ts`, now exported), `VALUES`, `pieceName`.
- Produces, in `board.ts`: `passTurn(fen: string, color: Color): Chess | null`, the position with `color` to move (the en passant square cleared if the turn changes); null when the other side is in check, because its turn cannot be skipped.
- Produces, in `reasons.ts`:

```ts
export interface Target { piece: PieceName; square: Square }
export type Reason =
  | { kind: 'onlyMove' }
  | { kind: 'promotes'; piece: PieceName }
  | { kind: 'forks'; targets: [PieceName, PieceName] }
  | { kind: 'recaptures'; square: Square }
  | { kind: 'captures'; target: Target }
  | { kind: 'stopsMate'; san: string }
  | { kind: 'threatensMate'; san: string }
  | { kind: 'pins'; target: Target; to: 'king' | 'queen' }
  | { kind: 'attacks'; targets: Target[] }          // 1 or 2, the most valuable win first
  | { kind: 'escapes'; piece: PieceName }
  | { kind: 'defends'; target: Target }
  | { kind: 'opensAttack'; target: Target }
  | { kind: 'answersCheck'; how: 'king' | 'capture' | 'block' }
  | { kind: 'checks' }
  | { kind: 'castles' }
  | { kind: 'develops'; piece: 'knight' | 'bishop' }
  | { kind: 'offersTrade'; piece: PieceName; for: PieceName }
  | { kind: 'center' }
  | { kind: 'openFile'; file: string; isHalf: boolean }
  | { kind: 'passedPawn'; isNew: boolean }
  | { kind: 'activeKing' }
  | { kind: 'keepsOut'; piece: 'knight' | 'bishop'; square: Square }
  | { kind: 'prepares'; san: string }
  | { kind: 'moreRoom'; piece: PieceName };
export interface MoveContext { ply: number; recaptureOn: Square | null; lineAfter: readonly string[] }
/** The order the coach mentions reasons in, which is the order of the union above. */
export const REASON_ORDER: readonly Reason['kind'][];
export const WEAK_REASONS: ReadonlySet<Reason['kind']>;   // keepsOut, prepares, moreRoom
/** Every true thing `uci` does, in REASON_ORDER. [] for checkmate and for an illegal move. */
export function moveReasons(fenBefore: string, uci: string, context: MoveContext): Reason[];
```

**Rules.** "In danger" means the other side, to move, wins material by taking there (`captureGain` above 0). "Before" and "after" are the positions around the move; `passTurn` gives the turn where needed, and a null from it means the rule does not fire.

| Reason | Fires when |
| --- | --- |
| onlyMove | One legal move; then it is the only reason |
| promotes, castles | As named |
| forks | `forkBy` finds one; then `attacks` and `opensAttack` are skipped |
| recaptures / captures | It captures, on `recaptureOn` / elsewhere |
| stopsMate | Before, the other side had a mate in one if it could move; after, it has none. Not when the move gives check or answers one. Name a mate without promotion first, then `=Q` |
| threatensMate | After, the mover would mate if it could move again, and had no mate in one before. Same naming |
| pins | A bishop, rook or queen now has, on one line, an enemy piece (not a pawn or king) and directly behind it the king, or the queen when the front piece and the pinner are not queens. It did not pin that piece before, and the pinner is not in danger |
| attacks | Enemy pieces (not the king) that the mover could now win and that are worth more to take than before, attacked by the moved piece. Not when answering a check. A piece already named in `pins` is left out |
| opensAttack | The same, but only when no such piece is attacked by the moved piece itself |
| escapes | The moved piece (not a pawn) was in danger and is not now. Not for captures or checks |
| defends | Another own piece was in danger and is not now; the most valuable one. Not for captures or checks |
| answersCheck | The mover was in check: a king move, a capture, or a block |
| checks | The move gives check |
| develops | A knight or bishop leaves its home square (files b, c, f, g of its back rank) by ply 30, not by a capture |
| offersTrade | A piece (not a pawn or king) that is not in danger now attacks, and is attacked by, a piece of the same value. Not for captures or checks, nor for a piece in `attacks` |
| center | A pawn moves (no capture) to d4, e4, d5 or e5 by ply 20 |
| openFile | A rook changes to a file with no pawns, or with none of its own (`isHalf`) |
| passedPawn | The moved pawn has no enemy pawn ahead of it on its own or a neighbour file, and did not promote. `isNew` when it captured |
| activeKing | No enemy queen, not in check, and the king gets closer to the center (the larger of its file and rank distance) |
| keepsOut | No stronger reason. A pawn moves (no capture) and now guards an empty square that an enemy knight or bishop could have moved to, and that no own pawn guarded before |
| prepares | No other reason so far. The mover's next move in `lineAfter` was not legal before this move, is not a capture, and is made by another piece |
| moreRoom | No other reason. A knight, bishop, rook or queen has at least 2 more moves than before |

- [ ] **Step 1: Write the failing tests** in `tests/reasons.test.ts`. `at(game, ply)` parses `tests/fixtures/amateur/lichess-<game>.pgn` and calls `moveReasons` with `recaptureOn` taken from the previous move and an empty `lineAfter`.

```ts
const A = '7rzcutsf', B = '9opx3qh7', C = 'z2ncoii6';
test.each([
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
] as const)('%s ply %i', (game, ply, expected) => expect(at(game, ply)).toEqual(expected));
```

Then, by position:

```ts
const NXE5 = 'r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4';
// Qg5 attacks two things: { kind: 'attacks', targets: [knight e5, pawn g2] }
['3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 30', 'h2h3']    // [{ kind: 'stopsMate', san: 'Rd1#' }]
['4k3/8/8/8/8/8/8/R3K3 w Q - 0 30', 'e1e2']           // [{ kind: 'activeKing' }]
['6k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 30', 'g1f1']     // []
```

And three with a line or a count:

- `prepares`: Deep Blue game 1 (`checks/kasparov-deep-blue-1997.pgn`), 2. g3 with `lineAfter: ['c8g4', 'f1g2']` gives `[{ kind: 'prepares', san: 'Bg2' }]`.
- not a recapture: game A ply 29 (15. Nd5) with `lineAfter: ['e6d5', 'c4d5']` contains no `prepares`.
- coverage without the engine: over all 232 moves of A, B and C with empty lines, at least 80% have a reason or are checkmate (the prototype had 200, 86%).

- [ ] **Step 2: Run** `npx vitest run tests/reasons.test.ts`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement** `passTurn`, `reasons.ts` and `positionalReasons.ts` by the table. Compute each "in danger" map once per move, not once per rule.
- [ ] **Step 4: Run** `npx vitest run tests/reasons.test.ts tests/tricky.test.ts tests/reviewTricky.test.ts tests/board.test.ts`. Expected: PASS. If a rule and a test disagree, look at the position: the truth on the board decides, and a changed expectation is reported.
- [ ] **Step 5: Commit** `feat: find what each move does`.

---

### Task 2: What is worth saying

**Files:**

- Create: `src/core/explain.ts`, `tests/explain.test.ts`
- Modify: `src/core/facts.ts`, `tests/facts.test.ts`

**Interfaces:**

- Consumes: `moveReasons`, `WEAK_REASONS`, `gameFacts`, `BAD_LABELS`, `uciToSan`.
- Produces: `Fact` of kind `materialLost` gains `reply: string`, the first move of `lineAfter` in SAN. And in `explain.ts`:

```ts
export interface Explanation {
  fact: Fact | null;
  reasons: Reason[];                                   // what the move does; at most 1 on a bad label
  allows: { reply: string; reason: Reason } | null;    // bad labels without a fact
  better: Reason[];                                    // bad labels: what the best move would have done, at most 2
}
export function explainGame(review: GameReview): Explanation[];
```

**Choices:**

- **Good labels:** all reasons; `allows` null, `better` empty.
- **Bad labels, `reasons`:** the first one that is neither weak nor `escapes`, or none.
- **`allows`:** only without a fact, when the reply is not a capture; the reply's first reason of kind `threatensMate`, `pins`, `attacks` or `opensAttack`, else null.
- **`better`:** the best move's reasons without those the played move also has (compared by value). Empty when the fact is `mateMissed` or `materialMissed`, whose sentences already name the best move.
- The best move's context has the same `ply` and `recaptureOn` as the move played, and `bestLine.slice(1)` as its line. The reply's `recaptureOn` is the move's square when it captured.

- [ ] **Step 1: Write the failing tests.** Build reviewed moves from game A with the labels and lines below (real engine output from 2026-12-24).

| Ply and move | Label | lineAfter starts | bestLine starts | Expect |
| --- | --- | --- | --- | --- |
| 19, O-O | Inaccuracy | `d7g4`, `d3e2` | `d3e2`, `e7e5` | `reasons` = castles; `allows` = Bg4, pins knight f3 to queen; `better` = opensAttack knight d4 |
| 56, Qg3 | Blunder | `h1h3`, `g3h3` | `g2h1`, `f1h3` | fact `forkAllowed`; `reasons` = [] (the queen's escape is not said) |
| 15, e4 | Excellent | `f5g7`, `d1d2` | `d1d2`, `e7e5` | `reasons` = attacks, center; `allows` null; `better` [] |

Also: a bad move with `lineAfter: []` and one with a single-move `bestLine` return without throwing, with `allows` null; a `mateMissed` fact gives `better: []`; each exact `materialLost` expectation in `facts.test.ts` gains its `reply` (`'Qxc4'` for the bishop on c4).

- [ ] **Step 2: Run** `npx vitest run tests/explain.test.ts tests/facts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `explain.ts` and the `reply` field.
- [ ] **Step 4: Run** Step 2 again. Expected: PASS.
- [ ] **Step 5: Commit** `feat: explain what went wrong and why the better move is better`.

---

### Task 3: The sentences

**Files:**

- Create: `src/core/reasonText.ts`, `tests/reasonText.test.ts`
- Modify: `src/core/coach.ts`, `src/core/coachTemplates.ts`, `src/ui/review/gameView.ts`, `src/ui/review/coachCard.ts`, `README.md`, `Documentations/2026-12-23-review-screen-design.md`
- Test: `tests/coach.test.ts`, `e2e/review.spec.ts`

**Interfaces:**

- Consumes: `Explanation`, `explainGame`, `openingAt(fen)`.
- Produces: `reasonText(reason: Reason, others: string): string`, where `others` is "your", "White's" or "Black's" for the side that did not move; `coachGame(review, you, badges, explanations: readonly Explanation[])`. `gameView.ts` and `coachCard.ts` carry `explanations` where they carried `facts`.

**Copy for each reason** (own pieces are "the", the other side's use `{others}`):

| Reason | Text |
| --- | --- |
| onlyMove | is the only legal move |
| promotes | promotes to a queen |
| forks | forks {others} king and queen |
| recaptures / captures | takes back on d8 / takes the pawn on e5 |
| stopsMate / threatensMate | stops Rd1# / threatens Qxf7# |
| pins | pins {others} knight on f3 to the queen |
| attacks | attacks {others} knight on e5 and pawn on g2 |
| escapes / defends | moves the knight out of danger / defends the pawn on e5 |
| opensAttack | opens an attack on {others} knight on d4 |
| answersCheck | moves the king out of check / stops the check / blocks the check |
| checks / castles | gives check / castles to get the king out of the center |
| develops / center | develops a knight / puts a pawn in the center |
| offersTrade | offers a trade of queens; for unlike pieces: offers to trade the bishop for a knight |
| openFile | puts the rook on the open d-file / half-open d-file |
| passedPawn / activeKing | pushes a passed pawn, or creates a passed pawn / brings the king closer to the center |
| keepsOut | keeps {others} bishop off g4 |
| prepares / moreRoom | makes Bg2 possible / gives the knight more squares |

**Sentences.** `Variants` gains `clauses?: string[]`, the wording used after ", but ". New situations: `reasons`, `allows`, `better`, `betterPlain`.

| Situation | texts | clauses |
| --- | --- | --- |
| reasons | This {reasons}. / {san} {reasons}. / This move {reasons}. | none |
| allows | This allows {reply}, which {reason}. / After this, {reply} {reason}. / Now {reply} {reason}. | it allows {reply}, which {reason} / now {reply} {reason} / after it, {reply} {reason} |
| better | {best} was better: it {reasons}. / Better was {best}: it {reasons}. / {best} was stronger: it {reasons}. | {best} was better: it {reasons} / {best} was stronger: it {reasons} / better was {best}: it {reasons} |
| betterPlain | {best} was better. / Better was {best}. / {best} was stronger. | {best} was better / {best} was stronger / better was {best} |
| materialLost | each text ends "… {thing} after {reply}." | it loses / drops / gives up {thing} after {reply} |
| mateAllowed | unchanged | it lets {winner} force checkmate in {n} / now {winner} can force checkmate in {n} / it allows {winner} a forced checkmate in {n} |
| mateAllowedInOne | unchanged | it allows {reply}, checkmate / it allows checkmate with {reply} / now {reply} is checkmate |
| mateMissed, mateMissedInOne, materialMissed | unchanged | the same texts with {owner}, without the period |
| forkAllowed | unchanged | it lets {reply} fork {owners} {piece1} and {piece2} / now {reply} can fork … / it allows {reply}, a fork of … |

**Putting them together:**

- **Checkmate** is said first and alone, as today.
- **Good labels:** `reasons` with the first two reasons joined by " and ". With a `materialWon` fact, "wins {thing}" comes first and `captures` / `recaptures` are left out. Great, Brilliant and Tricky then add their label sentence. Book adds `{opening}`, now `openingAt(fenAfter)`: nothing is added when that position has no name. No reasons and no fact: today's label sentence.
- **Bad labels:** "This {reason}, but {clause}." where the clause is the fact, else `allows`, else `better` / `betterPlain`. Without a reason, the fact or `allows` uses its full text. Then the `undefended` sentence as today, then `better` / `betterPlain`, unless the fact already names the best move or the clause already was the better move. No reason, fact, `allows` or `better`: today's `fallbackBad`.
- Badge sentence last. Titles are unchanged.

- [ ] **Step 1: Write the failing tests.**

`tests/reasonText.test.ts`: one case per row of the copy table, `others` once as "your" and once as "Black's".

`tests/coach.test.ts`: existing calls wrap a fact as `{ fact, reasons: [], allows: null, better: [] }`, the four new situations join the `FILLED` table, and the "same placeholders" test also covers `clauses` (3 to 5 each). The book test now uses the position's own name: after 1. e4 the text contains "King's Pawn Game." even when `review.opening` is the Ruy Lopez. New:

```ts
// 4. Nxe5 by you: takes the pawn on e5; Qg5 attacks knight e5 and pawn g2; Nxd4 takes the knight on d4.
expect(text).toMatch(/^(This|Nxe5|This move) takes the pawn on e5, but .*Qg5.* attacks your knight on e5 and pawn on g2\./);
expect(text).toMatch(/Nxd4.*: it takes the knight on d4\.$/);
expect(text.match(/\.(\s|$)/g)).toHaveLength(2);
```

The same move with `you = null` says "White's knight" and never `/\byour?\b/i`; a Great move with a reason ends with one of `TEMPLATES.great.texts`; a Best move with reasons does not contain "best".

- [ ] **Step 2: Run** `npx vitest run tests/reasonText.test.ts tests/coach.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run Step 2 again. Expected: PASS.
- [ ] **Step 4: Write the e2e test** `the coach says what a move does`: review `1. e4 e5 2. Nf3 Nc6`, go to ply 4, and `.coach-text` contains "defends the pawn on e5 and develops a knight". Wire `explainGame` into `gameView.ts`; run it with `-g "says what a move does|hung bishop|long mistakes list|speaks once"`. Expected: PASS. "long mistakes list" is the check that the longest comments do not move the step buttons; if it fails, shrink the coach text, not the 150px page.
- [ ] **Step 5: Measure opening a review.** The prototype added about 0.22 s per game in Node to today's 0.21 s. Time `explainGame` on game A in Chromium; if it is over 1 s, report it before going on.
- [ ] **Step 6: Read the result.** With a throwaway script (as in "Why", not committed), run the three amateur games and Deep Blue game 1 and read every comment. Expected: at most 15% of moves without a reason, and no false statement. Each false one becomes a test in `tests/reasons.test.ts` and a fix.
- [ ] **Step 7: Update the docs.** README: what the coach explains, and drop "comments" from "come in later stages". Design doc: in "The coach", a line that this plan replaces the one-fact rule and adds group B (threats, defending, pins, discoveries) and part of C.
- [ ] **Step 8: Full check.** `npm test`, `npx tsc --noEmit`, `npx playwright test` (all four browsers). Expected: PASS. `npm run check:engine` is not needed, since no label changes.
- [ ] **Step 9: Commit** `feat: the coach gives a reason for every move it can`.
