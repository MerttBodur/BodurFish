# BodurFish

BodurFish is a free website that reviews your chess games. Pick a game and it shows the board, the opening name, a classic label on every move (Best, Mistake, Blunder and so on) and an accuracy score for both sides. Tricky (`!?`) marks a sacrifice, fork or mate threat that is not the best move but keeps a playable position and has one reply clearly better than the rest.

Everything runs in your browser: the Stockfish engine, the analysis and the saved reviews. There is no server, no account and no limit.

This is stage 2 of the [project design](Documentations/Human-style%20chess%20analyzer%20project%20design.md). Opening plans come in a later stage.

## The coach

Every move gets a short comment. On a good move the coach says what it does: "This attacks Black's knight on f5 and puts a pawn in the center." On an inaccuracy, mistake, miss or blunder it says what the move does, what is wrong with it, and what the better move would have done.

The comments are rules and templates, not a language model. Each reason (a fork, a pin, a threat, a defended piece, an open file and so on) is checked on the board or in the engine's line, and when nothing can be confirmed the coach only names the label.

## Trying your own moves

At any position of a review you can play a move of your own, by dragging a piece or by clicking it and then its square. The move starts a line below the game in the move list, and lines can branch. Stockfish follows along: the evaluation and an arrow for the best next move show while it thinks, and then the move gets its mark and a comment from the coach, by the same rules as the game's moves. "Back to game" returns to the move where the line started. Right-click a move of a line to delete it with all that follows ("Delete move") or to delete its whole line ("Delete path").

Your lines never change the game's labels, accuracy or mistakes, and they are gone when you leave the review.

## The analysis board

**Analyze**, at the top of every page, opens a board with the engine and no game. Play moves for either side: each one gets the same evaluation, arrow, mark and coach comment as a move of your own in a review, and lines can branch and be deleted the same way.

It starts on the normal starting position. To look at another position, paste its FEN below the board and press **Load**. **Load a PGN** takes a pasted game or a PGN file and opens it on the board, where you can step through it and try other moves. A PGN may also start from a set position.

**Review**, below the moves, turns the line on the board into a full review: the accuracy of both sides, how many moves of each type they played, the graph and the coach. It takes the line you are on to its end and leaves out the other branches. A loaded game keeps its players; once you change its moves it is reviewed as White vs Black. From that review, **Analyze** leads back to the board as you left it.

Nothing on the analysis board itself is saved, only its reviews: leaving it, or loading another position, clears it. **BodurFish** at the top leads back to the main page.

## Opening lessons

**Openings**, at the top of every page, leads to guided lessons. There are 13 openings with 6 lessons each: one lesson with the main idea of the opening and one for each of five popular variants. An arrow shows the next move and the coach says why it is played; you play it, and the other side answers by itself. At the end you get a short plan and one thing to watch out for.

You can play another move at any time. The coach says what it does, and the piece goes back. If the move is theory too, it is named. Otherwise Stockfish adds whether it is good too, a little worse or a mistake. Theory decides what the lessons teach, not the engine: when an opening gives something up on purpose, the text says what it gets for it.

Finished lessons are marked, in your browser only.

To add an opening, add one file to `src/data/lessons/` and its positions to `tests/courses.test.ts`, then run `npm test` and `npm run check:lessons`. The texts there are under [CC BY-SA 4.0](src/data/lessons/LICENSE.md).

## Puzzles

Choose a game phase, endgame variation, or tactic, then pick a difficulty. Play the best move and the board plays the opponent’s reply. The first hint highlights the piece to move, and the second shows its move. A puzzle can appear in several categories and counts as solved in all of them. Solved puzzles are saved in this browser.

Lichess puzzles come from its [CC0 puzzle export](https://database.lichess.org/#puzzles). BodurFish puzzles come from archived PGNs, Stockfish games at mixed strength settings, and Maia-3 games. Full-strength Stockfish checks the solutions offline. See the [puzzle tools and validation notes](docs/puzzle-generation.md) to refresh or extend the catalog.

## Finding your games

Type a Lichess or Chess.com name and BodurFish loads the player's last 50 standard games (for Chess.com, from the last 12 months at most). They are grouped into one bar per game type, such as Bullet, Blitz or Rapid, with the player's rating in that type on that site. A bar opens to its games, each with its time control, opponent, color, result and day. Games you reviewed are listed below, to open again or delete. A game from anywhere else can be loaded as a PGN on the analysis board.

## Move ratings

After the labels, every move gets a move rating: the rating at which about half of players find a good move in that position (`≤600` up to `2600+`, and `2900+` for very rare moves). It uses the human-move model [Maia-3](https://github.com/CSSLab/maia3) together with Stockfish, both in your browser, on the Lichess blitz scale. Slow games may look slightly harder than they were.

Pick your side in a review to see badges on your own moves: Heroic (crossed swords) for a move almost no strong player finds, and Growth (a sprout) for a move at least 100 points above your rating. The rating used is the player's rating in the game's file, converted to the Lichess blitz scale. A game without a rating, or from another site, gets no Growth badges. If Maia-3 cannot start, the labels and accuracy are still shown.

## Run it

Node 22 or newer.

```sh
npm install
npm run dev            # local site with hot reload
npm run build          # static site in dist/
npx vite preview       # serve the built site
```

`dist/` is plain static files and can be hosted anywhere.

## Development and production

`main` is production: only finished work goes there. Each large feature has its own branch, made from `dev` and merged back into `dev`. Only `dev` goes into `main`.

```text
openings ──┐
           ├──> dev ──> main (production)
puzzles ───┘
```

Work on any of them on your own machine:

```sh
git switch openings    # or puzzles, or dev for small changes
npm run dev            # http://localhost:5173, updates as you save
```

When a feature is finished, bring it into `dev`:

```sh
git switch dev
git merge openings
```

Reviews, finished lessons, and solved puzzles are saved per address. The local and live sites each keep their own progress.

To release, run the tests, then bring `dev` into `main`:

```sh
npm test
npm run build
git switch main
git pull --ff-only
git merge dev
git push
git switch dev
```

## Test it

```sh
npm test               # unit tests, including some with the real engine
npx playwright install # once, to download the browsers
npx playwright test    # browser tests in Chromium, Firefox, WebKit and a phone-sized Chromium
npm run check:engine   # compares the small engine with full Stockfish (slow); writes docs/engine-check.md
npm run check:rating   # checks the move ratings against the stage 2 done test (slow); writes docs/rating-check.md
npm run check:lessons  # checks the moves of the opening lessons that are not theory with Stockfish
npm run lessons:texts  # prints every lesson text with facts about its squares; writes lesson-texts.html
```

`LESSONS`, a list of opening ids with commas such as `italian-game,london-system`, limits both lesson commands to those openings. `check:lessons` needs the internet: it also asks Wikibooks whether every page the lessons list exists.

On Windows, run the tests from a path that starts with an uppercase `C:\`. With a lowercase `c:\` Vitest loads twice and every test fails with "failed to find the current suite".

`npm run build:openings` rebuilds `src/data/openings.json` from the Lichess opening list.

`node scripts/pick-puzzles.mjs` picks the easy and hard puzzles for the rating check from the Lichess puzzle database into `checks/rating-positions.json`. Speed figures are in [docs/speed.md](docs/speed.md).

## Licenses

Copyright © 2026 the BodurFish authors. BodurFish is free software under the [GNU Affero General Public License, version 3 or later](LICENSE). It comes without any warranty.

The site shows its licenses and the privacy text on [licenses.html](licenses.html), linked at the bottom of every page. Keep that page and this list the same. The build collects the license notices of the libraries into `licenses.txt`. After an update of `onnxruntime-web`, add the `ThirdPartyNotices.txt` of its new version to `scripts/notices/`: the build stops without it.

The AGPL and the GPL ask for the source code of the version that is online, so push a version to GitHub before you publish it.

It includes:

- [Stockfish](https://github.com/official-stockfish/Stockfish) through [stockfish.js](https://github.com/nmrugg/stockfish.js), GPL-3.0
- [Maia-3](https://github.com/CSSLab/maia3) (the `maia3-5m` model, from [bqrio/maia3-onnx](https://huggingface.co/bqrio/maia3-onnx)), AGPL-3.0
- [ONNX Runtime](https://github.com/microsoft/onnxruntime) (onnxruntime-web), MIT
- [chessground](https://github.com/lichess-org/chessground), GPL-3.0-or-later
- [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause
- [idb](https://github.com/jakearchibald/idb), ISC
- Coach rules based on [lichess-puzzler](https://github.com/ornicar/lichess-puzzler), AGPL-3.0
- [Rubik](https://github.com/googlefonts/rubik), the font, SIL Open Font License 1.1
- Move sounds by [Enigmahack](https://github.com/Enigmahack), from the `sfx` set of [Lichess](https://github.com/lichess-org/lila), AGPL-3.0-or-later
- The [Lichess opening list](https://github.com/lichess-org/chess-openings), CC0
- Opening lessons based on [Chess Opening Theory](https://en.wikibooks.org/wiki/Chess_Opening_Theory) on Wikibooks, changed, [CC BY-SA 4.0](src/data/lessons/LICENSE.md)
- Puzzles, opening seed games, and test games from the [Lichess open database](https://database.lichess.org/) (CC0) and the 1997 Kasparov vs Deep Blue match file from [python-chess](https://github.com/niklasf/python-chess)

BodurFish is not affiliated with Stockfish, Lichess or Chess.com.
