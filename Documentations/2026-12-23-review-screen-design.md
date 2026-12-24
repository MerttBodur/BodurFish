# BodurFish: the review screen

23 Ara 2026 · design for the redesign of the game review

## Why

BodurFish drifted from its purpose. The main purpose is a game review like Chess.com's or Lichess's: load a game, step through it, see what went wrong and why. On localhost today, a first visit shows only a "Your rating" form (the reviewer stays hidden until a rating is saved, [loadScreen.ts:76](../src/ui/loadScreen.ts)), and the review itself shows a move rating number on every move. It reads as a calculator for move ratings.

The move rating stays, but as background work. Its job is to decide the Growth badge (and the Heroic badge). Players never read it as a number.

## Goals

- A first visit opens on "Review a game". No step before it.
- The review screen follows the handoff in [chess-review-handoff/](chess-review-handoff/HANDOFF.md): coach card, board with evaluation bar and label sticker, engine card, move list, "Who was winning" graph, step controls. [screenshot.png](chess-review-handoff/screenshot.png) is the target look.
- Every move gets a coach comment in the Chess.com style: one clear fact from the engine and the board, in a short stock sentence, or just the label line when no fact is clear.
- Growth and Heroic badges appear on the player's own moves. Move rating numbers and rating sentences are gone from the screen.

## Non-goals

- AI-written comments, and any spoken voice. The coach is rules and templates only.
- Opening plans, On plan and the human pick (stage 3 of the project design, unchanged and still to come).
- Comment groups B and C (see "The coach") and a "learn from mistakes" or puzzle mode.
- Phone layout polish beyond columns wrapping sensibly.

## Anti-goals: it has failed if

- The coach names a piece, square, capture or mate that is not true in the position or the engine line.
- The coach comforts the player after a real mistake.
- A rating number or a rating form is the first thing a player sees.

## Approaches considered

**Board (decided by the owner: option 1).**

| Option | Gains | Costs |
| --- | --- | --- |
| **1. Keep chessground, restyle it to the handoff (chosen)** | Move animation, working flip, existing end-to-end tests keep finding the board | Arrow is chessground's thinner arrow; last-move highlight is one see-through green, not two exact shades |
| 2. Port the handoff's own 64-square SVG board | Pixel-matches the screenshot, a label for every square, one dependency fewer | No animation unless written, board tests rewritten, about 100 more lines to own |
| Adding a framework (Preact, React) | — | Ruled out: the handoff asks for the project's own conventions, and the app is plain TypeScript with the `el()` helper |

**Coach comments (decided by the owner).** Research (summarised in "Prior art" below) found that Chess.com almost certainly builds its comments from engine facts and detected motifs, filled into stock sentences. BodurFish does the same. The owner chose **group A** for this build.

## Prior art

- **Chess.com Game Review.** Its method is not published. Its coach buttons ("Show Fork", "Show Lost Piece", "Show Checkmate") and its phrasing ("This loses a rook.", "This gives away a free pawn.", "This allows the opponent to play checkmate.") point to motif detectors plus templates. When it finds no clear reason it gives none. Its known errors ("loses a knight" when a bishop was lost) look like a fact extractor reading the wrong capture, which is the failure to guard against.
- **Lichess analysis.** Fixed text only: "Mistake. X was best."
- **lichess-puzzler, `tagger/cook.py`** ([github.com/ornicar/lichess-puzzler](https://github.com/ornicar/lichess-puzzler), AGPL-3.0). Rule-based motif detectors over an engine line: fork, hanging piece, pin, skewer, discovered attack, named mates and more. BodurFish is already AGPL-3.0-or-later, so its fork logic can be ported directly, with credit in the code and the footer.

## The screen

The layout, sizes, colors, font, card shapes and behavior are as written in [HANDOFF.md](chess-review-handoff/HANDOFF.md). [Main.dc.html](chess-review-handoff/Main.dc.html) is the reference for markup and logic; it is ported, not shipped. Below is only what this design adds to or changes in the handoff.

```
┌ Coach ───────────────┐ ┌ Board ──────────────────────┐ ┌ Engine (dark) ────────┐
│ Your coach           │ │ ■ Black name · 71%          │ │ −1.0  Black is better ◉│
│ 4. Nxe5: mistake 🌱  │ │ ┌───────────────────────┐ ▐ │ │ Best line: Qg5 Bxf7+… │
│ ┌──────────────────┐ │ │ │                       │ ▐ │ └───────────────────────┘
│ │ This loses a     │ │ │ │   board, sticker "?", │ ▐ │ ┌ Moves ────────────────┐
│ │ knight           │ │ │ │   best-move arrow     │ ▐ │ │ 1 e4       e5         │
│ │ After Qg5 your … │ │ │ └───────────────────────┘ ▐ │ │ 4 Nxe5 ?🌱  Qg5 !      │
│ └──────────────────┘ │ │ □ You (White name) · 84%    │ │ Who was winning [graph]│
│ Better was Nxd4 [Hide│ │ FEN [....................]  │ │ |< < > >| ⇅            │
│ [Jump to next mistake│ │ PGN [....................]  │ └───────────────────────┘
├ Your mistakes (3) ───┤ └─────────────────────────────┘
│ ? Move 4, Nxe5       │
└──────────────────────┘
```

### Changes to the handoff

- **Name:** "[Your app]" is "BodurFish".
- **Player names:** the real names from the game, with "(You)" on the player's side and each side's accuracy after the name. The handoff has no accuracy; Chess.com shows it, and BodurFish already computes it.
- **Labels and marks:** all 10 classic labels stay. Book, Best, Excellent and Good get no mark (as the handoff's book and good). Inaccuracy `?!` yellow, Mistake `?` orange, Blunder `??` red, Great `!` and Brilliant `!!` green, as in the handoff. Miss gets `✗` in the mistake orange (my call: the handoff has no Miss). The coach tag uses the label word: "4. Nxe5: mistake".
- **Growth and Heroic badges:** on the player's own moves only, with the existing rule ([badges.ts](../src/core/badges.ts)). They show in two places: a small 🌱 or ⚔ after the mark in the move list, and in the coach tag ("18. Re2: mistake · Growth chance"). Not on the board: the sticker stays the label mark. Each badge adds one coach sentence (see "Badge sentences").
- **"Your three mistakes" becomes "Your mistakes (N)":** the player's Mistakes, Misses and Blunders, in game order. Inaccuracies are left out to keep the list short (my call). With none: "No mistakes this game." "Jump to next mistake" is hidden when the list is empty.
- **Which side the player was:** guessed from saved names as today ([badges.ts](../src/core/badges.ts) `guessSide`). When unknown, the coach card at the start position asks "Which side were you?" with two buttons (the player names) and "Neither". Until answered, the mistakes list and badges are hidden, and both sides' moves get comments.
- **Coach at the start position:** title "Ready to look back?", text "You had {color} and {won / lost / drew} in {N} moves. {Opening name}." When the side is unknown, the side question shows instead.
- **Engine switch off:** as the handoff (number and line hidden, bar centered). The best-move arrow and the graph stay; the coach stays.
- **Theme:** the whole site moves to the handoff's light theme, the load screen included, so the app looks like one thing.
- **Font:** Rubik, self-hosted from the npm package (SIL Open Font License), not from Google Fonts: the site makes no third-party requests.

### States the handoff did not design

- **Analysis in progress:** the current progress panel ("Reviewing positions: 12 of 81"), restyled. The review shows when labels are ready, as today.
- **Growth and Heroic in progress:** the move rating pass runs after the review shows, as today. A quiet line under the move list, "Finding Growth moves… 12 of 81", then badges appear. No ratings are shown.
- **Engine or Maia-3 error:** the existing messages, restyled. A Maia-3 failure only means no badges; the review stays usable.
- **Long games:** the move list scrolls in its own area; the current move stays visible.
- **Narrow screens:** columns wrap with the board first, then the coach, then the engine and moves.

### Board (chessground, restyled)

- Board squares `#F4F6F5` / `#AEB8B3`, rounded 18px corners, coordinates in the handoff's position and style.
- Pieces: the handoff's SVG pieces (paths in `Main.dc.html`, `PIECE`), turned into 12 piece images in the CSS that chessground reads.
- Last move: from and to squares in one see-through green that lands near `#BFE3D2` / `#83C7AB` on the two square colors.
- Best-move arrow: chessground's arrow in `#1C7F63`, as thick as it allows. "Hide arrow" and "Show on board" as the handoff; stepping to another move turns it back on.
- Sticker: a small layer over the board, placed on the top right corner of the destination square and rotated 9 degrees, following flip.

## The coach

> **Changed on 2026-12-24** by [the coach reasons plan](2026-12-24-coach-reasons-plan.md): a comment is no longer one fact. It says what the move does, what is wrong with it and why the better move is better, which adds comment group B (threats, defending, pins, discoveries) and part of group C. The facts below are still found the same way; the fallback sentences are now used only when there is no reason to give.

### Data each move needs

Today a saved review keeps per move the label, expected points before and after, loss and the best move in SAN. The engine already computes more, and the screen needs it, so each reviewed move also keeps:

- **evalAfter:** the engine score after the move, from White's side (centipawns or mate in N). Drives the evaluation number, bar, words ("Black is better") and graph.
- **lineAfter:** the engine's best line from the position after the move (UCI). This is the opponent's best reply and what follows: the "refutation" for a bad move, and the engine card's best line.
- **bestLine:** the engine's best line from the position before the move (UCI), starting with the best move. The "better" move and what it would have won.

The graph uses the project's expected-points function ([score.ts](../src/core/score.ts)), which is the handoff's formula (0.368 per pawn), so graph, bar and labels agree.

Reviews saved before this change lack these fields. Opening one re-runs the review; the position cache makes that fast.

### Facts (group A)

A pure function in `src/core/` takes a reviewed move and the player's side (or none) and returns at most one fact plus the squares it concerns. Every fact is checked by playing the moves with chess.js; a fact that cannot be confirmed is dropped.

**Which facts a label may get** (my call: the coach must never contradict the sticker). Bad facts go only on bad labels, good facts only on good labels:

| Labels | Facts allowed |
| --- | --- |
| Inaccuracy, Mistake, Miss, Blunder | 1 to 5 |
| Book, Best, Excellent, Good, Great, Brilliant | the good form of 3, and 6 |

A Brilliant sacrifice therefore never gets "This loses a knight"; it gets its praise sentence.

**Counting material** (my call). Pieces count 1/3/3/5/9. A line is played until it is quiet: past its first 6 plies, it continues while the last ply was a capture or the side to move can still win material by a capture, up to 10 plies. A material fact (4 to 6) is stated only when the count is **settled** there: no capture still to come would change what the sentence says. Otherwise it is dropped. The gain or loss must also still be there when the **whole stored line** is played: this count names the piece, and if only part of it is left at the end the comment says "material", if nothing is left the fact is dropped. A piece traded for the same piece is never the one named. Losses always count from before the move. Wins and missed wins start before the move, or **before the opponent's previous move when that move was a capture**, so an ordinary recapture counts as an even trade, not a win.

Checked in this order, first match wins. A move that gives **checkmate** comes before all of them, whatever its label: "This is checkmate."

1. **Mate allowed:** the score after the move is mate for the opponent, and it was not before. "This lets {the side that mates} force checkmate in {n}." With mate in 1: "This allows {move}, checkmate."
2. **Mate missed:** the best line was mate for the mover, and the move gives it up. "{Owner} missed mate in {n}, starting with {best}."
3. **Fork:** for a bad move, the opponent's reply in lineAfter forks two of the mover's pieces (ported from `cook.py`). "This lets {reply} fork {owner} {piece} and {piece}." For a good move that forks: "Fork! This attacks {other owner} {piece} and {piece}." Not when the move allows a forced mate.
4. **Material lost:** playing lineAfter, the mover ends at least a pawn down, and bestLine ends better in material (an unavoidable loss is not the move's fault). Named by the largest piece lost: "This loses a {piece}." or "This gives away a pawn." When the first capture in lineAfter takes a piece that is attacked and not defended, the second sentence says so: "{Owner} {piece} on {square} was not defended."
5. **Material missed:** playing bestLine wins at least a pawn more than the move played, and the line played does not win the named thing too. "{Owner} missed a chance to win a {piece} with {best}."
6. **Material won:** playing the move and lineAfter wins at least a pawn, counted as above. "This wins a {piece}." Not when the move allows a forced mate.

**Whose point of view** (my call). Comments go on both sides' moves, as in the handoff, always written from the player's seat. `{Owner}` is "You" / "your" for the player's side and the color name for the other side ("Black missed mate in 2", "Black's knight on c6 was not defended"). When the side is unknown or "Neither", both sides use color names.

No fact: the fallback. Bad labels: "{Label}. {best} was best." Good labels: a stock sentence per label (Best "The best move.", Excellent "Nearly the best move.", Good "A solid move.", Great "The only good move here.", Brilliant "A sound sacrifice.", Book "A known opening move. {Opening name}.").

**Variants** (my call). Each situation has 3 to 5 sentence variants and title variants. Within a game, every variant of a situation is used once before any repeats, in an order seeded by the game's id, so reopening a review shows the same words.

Badges stay on the player's moves only.

### Badge sentences

The fact sentence always comes first and states the cost. The badge sentence explains how hard the better move was and never excuses the move (my call, from the project design's "easy misses get no comfort" and its Heroic chance example):

- **Growth chance:** "The move that held, {best}, is above your level today. Worth learning."
- **Heroic chance:** "{best} was very hard to find, even for a top grandmaster."
- **Growth or Heroic found:** "You found a move that players at your level usually miss." / "Few top grandmasters would have found this."

### Titles

Each fact and fallback has a short title (the big text in the coach card), with variants: "This loses a knight", "Checkmate is coming", "A missed mate", "Fork!", "Material won". The handoff's playful titles ("You took the bait") need real understanding and are out of scope.

## Your rating, without the gate

- The load screen no longer hides behind the rating form. It opens on "Review a game", "Find games by player" and saved reviews.
- Growth needs the player's rating. Taken in this order:
  1. The rating in the game file for the player's side (`WhiteElo` / `BlackElo`), only when the `Site` header shows Lichess or Chess.com. A Lichess rating is used as it is. A Chess.com rating goes through the existing Chess.com table ([ratingScale.ts](../src/core/ratingScale.ts)) for every time control (my call: the table was made for blitz, so rapid and daily games get an approximate value).
  2. The rating the player saved, if any. Games from anywhere else use this (my call: an unknown site's rating scale cannot be trusted).
  3. Otherwise no Growth badges for that game; Heroic badges still show.
- The parsed game therefore keeps `Site`, `WhiteElo` and `BlackElo`. Saved reviews without them fall back to step 2.
- The rating form stays, reached from a quiet line on the load screen: "Your rating: not set · Set" or "Your rating: 1640 · Change".

## Constraints

- Everything from stages 1 and 2 still holds: static files only, all analysis in the browser, English only, `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- No new third-party requests from the site.
- Code ported from lichess-puzzler keeps its AGPL credit.

## Left to the builder

- How to split the review screen into files (it should stay under 400 lines each).
- Exact chessground CSS, piece image generation (build step or checked-in files), and the arrow width.
- The data format version and how old saved reviews are detected and re-run.
- Sentence variants beyond the examples here, within the facts each one is allowed to state.
- Test fixtures for the facts: real positions for each fact, including the "cannot confirm, so no fact" case.

## Follow-ups after this build

- Update the project design's goals and build order to put the review first and mark this redesign done.
- Comment groups B (ignored threats, defending, pins, skewers, discoveries) and C (trades, opening principles, purpose of the best move).
