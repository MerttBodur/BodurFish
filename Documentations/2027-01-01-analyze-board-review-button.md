# Review button on the analysis board

Branch: `analyze`, made from `dev`.

## Design

**Why.** A player pastes a PGN, loads a FEN or plays moves by hand on the Analyze board, and wants the classic report that chess.com and Lichess give: the accuracy of both sides and how many moves of each type they played.

**What it does**

- A PGN from the dialog opens on the analysis board, at its start. Nothing is reviewed yet. The engine follows only the moves up to the position on the board, so a long game is not analyzed before it is asked for.
- The engine stays on while moves are entered: evaluation, arrow, marks and comments as before (the owner's choice, "A").
- **Review** stands in the moves card. It is disabled until there is a move, and hidden in a finished review.
- It reviews the line on the board to its end, taking the first choice at every branch after it. Other branches are left out.
- The result is the existing review screen, and it is saved with the others.
- When that line is exactly the loaded game, the review keeps its players, ratings, date and result. Any other line is reviewed as White vs Black, because it is not the game those players had.
- Games from a set position can be reviewed too, also from a PGN with a FEN tag. Black may move first, and the numbers count on from the FEN.
- If the engine fails, the moves come back on the analysis board with the message, so nothing entered is lost.

**Not in it:** saving a game before its review, or keeping branches in a review.

**Approaches**

1. One review for everything, with the numbering fixed for set positions (chosen). It gives the same labels, accuracy and saved reviews everywhere.
2. A summary on the analysis board made from the marks it already has. Less work, but there would be two reports to keep equal, and nothing to save.
3. Quiet board, marks only after the review. Turned down by the owner: it loses the live help.

## Plan

`Place.ply` counts moves from the start of the game; `ParsedMove.ply` is the number a move has on paper. They are equal only for a game from the normal start, so code that uses the second for the first has to change.

1. **Set positions in the core.** `gameError.ts` and `fen.ts` (moved code, so `pgn.ts` can read a FEN), `parseGame` with a FEN tag, `gameAccuracy(whitePoints, losses, first)`, `reviewGame` for Black first. Tests: `pgn`, `score`, `review`.
2. **Set positions on the review screen.** Move list rows, mistakes, titles. Tests: `format`, browser.
3. **From the board to a game.** `createAnalysis(startFen, loaded?)`, `linesOf(game)`, `gameOnBoard(review, lines, place)`, and `neededFens` without the unvisited moves of a loaded game. Tests: `analysis`, `lineReview`.
4. **The button.** Moves card, dialog button **Open on board**, coach text, return to the board after an engine failure, README. Tests: `e2e/analyze.spec.ts` and the shared helper.

## Review focus

- A FEN with Black to move: the accuracy must go to the right side.
- Review pressed in the middle of a game: the whole game is reviewed, not a part.
- A loaded game with a move changed: it must not be saved under the real players' names.
- The engine cannot start: the moves must still be there.
- The same moves from two different positions: two saved reviews, not one.
