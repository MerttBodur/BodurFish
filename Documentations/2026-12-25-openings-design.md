# BodurFish: the Openings page

2026-12-25 · design, approved by the owner on 2026-12-25

Points marked **(my call)** were filled in by the builder. Everything else was asked for or chosen by the owner.

## Why

The owner wants an Openings button at the top of the page. It leads to the openings with their basic theory, taught in an interactive way. It starts with the most popular openings and their most popular variants. Rare ones are added step by step.

## Goals

- Someone who does not know an opening understands its main idea by playing it on the board.
- Every move of a lesson has its reason, in one or two simple sentences.
- 12 openings with 45 lessons in the first step.
- A new opening is added by adding one data file, without changing code.

## Non-goals

- A quiz or "find the move" mode, spaced repetition, and a free opening map. The owner saw the first and the last and chose the guided lesson.
- Win rates, live statistics, accounts, videos, or courses made from the player's own games.
- Links from a game review to the lesson of its opening, a search box, and links that open one lesson directly. They can come later.
- The "On plan" labels of stage 3 of the project design. The lessons can feed them later.

## Anti-goals: it has failed if

- A lesson says something that is not true on the board.
- A theory move is dropped, changed or called a mistake because the engine likes another move more.
- Text comes from a source that does not allow it, or a Wikibooks text has no credit.
- Someone has to wait for the engine before the lesson goes on.
- Reviews already saved in a visitor's browser are lost.

## Approaches considered

**How a lesson teaches** (the owner chose 1)

| Option | Gains | Costs |
| --- | --- | --- |
| **1. Guided lesson** | Easiest for someone new | Can be followed without thinking |
| 2. Find the move | Remembered better | Hard without knowing the opening |
| 3. Opening map | Good for finding openings | Weaker for learning one |

**How to find an opening** (the owner chose 1)

| Option | Gains | Costs |
| --- | --- | --- |
| **1. Cards with boards** | An opening is recognized by its position; works on a phone | One click more to a lesson |
| 2. List beside the board | Quick to switch | Needs the names; gets long |

**Where a lesson happens** (the owner chose 1)

| Option | Gains | Costs |
| --- | --- | --- |
| **1. Its own screen** | Calm; the Analyze board is one click away | More to build |
| 2. On the Analyze board | Every tool is there | Busy; easy to lose the lesson |

**Where the explanations come from** (the owner chose 2)

| Option | Gains | Costs |
| --- | --- | --- |
| 1. Only the coach's rules | No writing | It has nothing to say about 1. e4 c5, and misses that c3 prepares d4 |
| **2. Short texts based on Wikibooks, with the coach for other moves** | Real plans, true reasons | 45 lessons to write and check; credit and license needed |

## 1. The Openings page

```
BodurFish   [Analyze] [Openings]

Openings
You play White
[board]          [board]           [board]
Italian Game     Queen's Gambit    London System
Bring your ...   Offer a ...       One calm ...
1 of 4 done      4 lessons         3 lessons

You play Black against 1. e4
...
You play Black against 1. d4
...
```

- The Openings button stands beside Analyze on every page and is marked while an openings page is shown.
- The cards are in three groups: You play White, You play Black against 1. e4, You play Black against 1. d4. In a group, the most played opening comes first.
- A card shows the position of the opening from the learner's side, its name, its idea in one line, and the number of lessons. Once a lesson is finished it says "1 of 4 done" **(my call: this replaces the "5.0% of games" of the mockup, which comes from one day of games and would grow old)**.
- A click opens the opening: a board, the idea, and its lessons with their moves. The first unfinished lesson is chosen **(my call)**. Choosing a lesson shows its position. "Start lesson" starts it, and "All openings" goes back.
- A finished lesson has a check.

## 2. A lesson

```
[ board with the arrow ]     Italian Game · The main idea
                             Move 2 of 5  ▓▓▓░░░░░░

                             You: e4. It takes space in the center.
                             Black: e5. Black takes an equal share.

                             Now play Nf3.
                             The knight attacks the pawn on e5.

                             [Play it for me]  [Back]  [Start again]
                             Based on Wikibooks (changed), CC BY-SA 4.0
```

**Playing**

- The learner has the side the opening belongs to, at the bottom of the board. An arrow shows the move, and the coach says which move it is and why.
- The learner plays it by dragging or clicking. The other side answers after a short moment. When the learner has Black, White's first move is played for them.
- The reasons of the last two moves stay on screen until the next move is played, so nobody has to read fast **(my call)**.
- "Play it for me" plays the move, for those who cannot use the board, such as with a keyboard **(my call)**. "Back" takes back the last move of each side **(my call)**.
- The moves make the same sounds as in a review.

**The main idea and the variants**

- Each opening has one lesson called "The main idea". It starts from the first move.
- A variant starts from the last position it shares with the main idea, so the same moves are not repeated **(my call)**. Its first text says how the position came about.
- A lesson has 3 to 8 moves by the learner **(my call)**. A variant has at least 3 of them after it leaves the main idea. A line goes on past the position in the first table of section 3 until its idea can be seen on the board.
- The main idea plays against one natural answer and is not one of the variants, so no lesson repeats another **(my call)**.

**A different move**

- The piece moves, and the coach says at once what the move does, from the same rules as in a review. After a moment the piece goes back and the arrow is still there.
- If the move is theory too, the coach says so with the name of the opening it leads to, and the engine gives no verdict **(my call, from the owner's rule in section 4)**.
- Any other move is then checked by Stockfish. When it is done, one sentence is added: the move is good too (it costs 0.05 expected points at most), a little worse (0.10 at most), or a mistake. For a mistake, the coach adds what is wrong with it, in the words it uses today.
- It never names a better move, because the engine's favorite can differ from the lesson's move **(my call)**. The coach's sentences of that kind ("Nf3 was better", a missed mate or a missed win of a piece) are left out in a lesson. If nothing else is known about the mistake, only "a mistake" is said.
- The lesson does not wait for this. If the learner goes on, the check stops. If the engine cannot start, only the first comment shows, without an error **(my call)**.

**The end**

- The last text is "The plan": two or three things to do next, and one thing to watch out for.
- Buttons: "Next lesson", "Open on the Analyze board" with the last position, and "All openings". After the last lesson of an opening there is no "Next lesson".
- The lesson gets its check at this point. Checks are kept in the visitor's browser only. If the browser cannot save, they last until the page is closed.

## 3. The first openings

The popularity comes from 69,032 rated blitz, rapid and classical Lichess games of 1 November 2026, both players under 2000. The position is the one on the card or in the lesson list.

| Opening | Position | Variants |
| --- | --- | --- |
| **You play White** | | |
| Italian Game (5.0%) | e4 e5 Nf3 Nc6 Bc4 | Giuoco Piano (3...Bc5), Two Knights (3...Nf6), Evans Gambit (3...Bc5 4. b4) |
| Queen's Gambit (4.7%) | d4 d5 c4 | Declined (2...e6), Accepted (2...dxc4), Slav (2...c6) |
| London System (4.1%) | d4 d5 Bf4 | Against ...d5 (2...Nf6 3. e3), Against ...Nf6 and ...g6 (1...Nf6 2. Bf4 g6) |
| Scotch Game (2.4%) | e4 e5 Nf3 Nc6 d4 | Classical (3...exd4 4. Nxd4 Bc5), Schmidt (4...Nf6), Scotch Gambit (4. Bc4) |
| Ruy Lopez (2.0%) | e4 e5 Nf3 Nc6 Bb5 | Morphy (3...a6), Berlin (3...Nf6), Steinitz (3...d6) |
| Vienna Game (1.4%) | e4 e5 Nc3 | Vienna Gambit (2...Nf6 3. f4), Max Lange (2...Nc6) |
| **You play Black against 1. e4** | | |
| Sicilian Defense (9.5%) | e4 c5 | Najdorf (5...a6), Dragon (5...g6), Against the Alapin (2. c3), Against the Closed (2. Nc3) |
| Caro-Kann Defense (5.8%) | e4 c6 | Exchange (3. exd5 cxd5), Advance (3. e5), Classical (3. Nc3 dxe4 4. Nxe4 Bf5) |
| French Defense (5.7%) | e4 e6 | Exchange (3. exd5 exd5), Advance (3. e5), Winawer (3. Nc3 Bb4) |
| Scandinavian Defense (5.4%) | e4 d5 | Main line (2. exd5 Qxd5 3. Nc3 Qa5), Modern (2. exd5 Nf6) |
| **You play Black against 1. d4** | | |
| Queen's Gambit Declined (2.4%) | d4 d5 c4 e6 | Exchange (3. Nc3 Nf6 4. cxd5 exd5), Main line with 4. Bg5 |
| King's Indian Defense (0.6%) | d4 Nf6 c4 g6 Nc3 Bg7 | Classical (4. e4 d6 5. Nf3), Fianchetto (3. Nf3 Bg7 4. g3), Four Pawns Attack (4. e4 d6 5. f4) |

The King's Indian is rare among these players. It is here so that Black has a second choice against 1. d4. The openings after these start with the Philidor (2.8%), the English (2.7%) and the Pirc (2.0%).

**The lines (my call).** A variant is written from the move where it leaves the main idea. All 45 are legal and reach the positions above. In 26 of them every move is in the Lichess opening list. The other 19 leave the list at some point, and the builder compares those moves with the Wikibooks pages while writing. The builder may shorten a line, or change a move that is not theory. Theory moves stay as they are.

| Opening | Lesson | Moves |
| --- | --- | --- |
| Italian Game | **The main idea** | 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 |
| Italian Game | Giuoco Piano | 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 |
| Italian Game | Two Knights | 3...Nf6 4. d3 Be7 5. O-O O-O 6. Re1 |
| Italian Game | Evans Gambit | 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O |
| Queen's Gambit | **The main idea** | 1. d4 d5 2. c4 Nf6 3. cxd5 Nxd5 4. Nf3 g6 5. e4 Nb6 6. Nc3 |
| Queen's Gambit | Declined | 2...e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 |
| Queen's Gambit | Accepted | 2...dxc4 3. Nf3 Nf6 4. e3 e6 5. Bxc4 c5 6. O-O |
| Queen's Gambit | Slav | 2...c6 3. Nf3 Nf6 4. Nc3 dxc4 5. a4 Bf5 6. e3 e6 7. Bxc4 |
| London System | **The main idea** | 1. d4 d5 2. Bf4 e6 3. e3 Bd6 4. Bg3 Nf6 5. Nf3 O-O 6. Bd3 |
| London System | Against ...d5 | 2...Nf6 3. e3 c5 4. c3 Nc6 5. Nd2 e6 6. Ngf3 |
| London System | Against ...Nf6 and ...g6 | 1...Nf6 2. Bf4 g6 3. e3 Bg7 4. Nf3 O-O 5. Be2 d6 6. h3 |
| Scotch Game | **The main idea** | 1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nxd4 5. Qxd4 d6 6. Nc3 |
| Scotch Game | Classical | 4...Bc5 5. Be3 Qf6 6. c3 Nge7 7. Bc4 |
| Scotch Game | Schmidt | 4...Nf6 5. Nc3 Bb4 6. Nxc6 bxc6 7. Bd3 |
| Scotch Game | Scotch Gambit | 4. Bc4 Nf6 5. e5 d5 6. Bb5 Ne4 7. Nxd4 |
| Ruy Lopez | **The main idea** | 1. e4 e5 2. Nf3 Nc6 3. Bb5 Bc5 4. c3 Nf6 5. O-O O-O 6. d4 Bb6 |
| Ruy Lopez | Morphy | 3...a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 |
| Ruy Lopez | Berlin | 3...Nf6 4. O-O Nxe4 5. d4 Nd6 6. Bxc6 dxc6 7. dxe5 |
| Ruy Lopez | Steinitz | 3...d6 4. d4 Bd7 5. Nc3 Nf6 6. O-O |
| Vienna Game | **The main idea** | 1. e4 e5 2. Nc3 Bc5 3. Bc4 d6 4. d3 Nf6 5. f4 |
| Vienna Game | Vienna Gambit | 2...Nf6 3. f4 d5 4. fxe5 Nxe4 5. Nf3 Be7 6. d4 |
| Vienna Game | Max Lange | 2...Nc6 3. Bc4 Nf6 4. d3 Bb4 5. Nge2 |
| Sicilian Defense | **The main idea** | 1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 Nc6 6. Be2 e5 |
| Sicilian Defense | Najdorf | 5...a6 6. Be2 e5 7. Nb3 Be7 |
| Sicilian Defense | Dragon | 5...g6 6. Be3 Bg7 7. f3 O-O |
| Sicilian Defense | Against the Alapin | 2. c3 Nf6 3. e5 Nd5 4. d4 cxd4 5. Nf3 Nc6 |
| Sicilian Defense | Against the Closed | 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7 5. d3 d6 |
| Caro-Kann Defense | **The main idea** | 1. e4 c6 2. Nc3 d5 3. Nf3 Bg4 4. h3 Bxf3 5. Qxf3 e6 |
| Caro-Kann Defense | Exchange | 2. d4 d5 3. exd5 cxd5 4. Bd3 Nc6 5. c3 Nf6 6. Bf4 Bg4 |
| Caro-Kann Defense | Advance | 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 c5 |
| Caro-Kann Defense | Classical | 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 |
| French Defense | **The main idea** | 1. e4 e6 2. d4 d5 3. Nd2 c5 4. exd5 exd5 5. Ngf3 Nc6 |
| French Defense | Exchange | 3. exd5 exd5 4. Nf3 Nf6 5. Bd3 Bd6 6. O-O O-O |
| French Defense | Advance | 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 |
| French Defense | Winawer | 3. Nc3 Bb4 4. e5 c5 5. a3 Bxc3+ 6. bxc3 Ne7 |
| Scandinavian Defense | **The main idea** | 1. e4 d5 2. exd5 Qxd5 3. Nf3 Bg4 4. Be2 Nc6 5. d4 O-O-O |
| Scandinavian Defense | Main line | 3. Nc3 Qa5 4. d4 Nf6 5. Nf3 c6 |
| Scandinavian Defense | Modern | 2...Nf6 3. d4 Nxd5 4. Nf3 g6 |
| Queen's Gambit Declined | **The main idea** | 1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3 Be7 5. Bf4 O-O 6. e3 c5 |
| Queen's Gambit Declined | Exchange | 4. cxd5 exd5 5. Bg5 Be7 6. e3 O-O 7. Bd3 Nbd7 |
| Queen's Gambit Declined | Main line with 4. Bg5 | 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 7. Bh4 b6 |
| King's Indian Defense | **The main idea** | 1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Bd3 O-O 6. Nge2 Nc6 |
| King's Indian Defense | Classical | 5. Nf3 O-O 6. Be2 e5 7. O-O Nc6 |
| King's Indian Defense | Fianchetto | 3. Nf3 Bg7 4. g3 O-O 5. Bg2 d6 6. O-O Nc6 |
| King's Indian Defense | Four Pawns Attack | 5. f4 O-O 6. Nf3 c5 7. d5 e6 |

## 4. The texts

**Sources and what they allow** (checked on 2026-12-25)

| Source | Use |
| --- | --- |
| [Lichess opening list](https://github.com/lichess-org/chess-openings), [Lichess game database](https://database.lichess.org/) | Free for any use (CC0): names, moves, popularity |
| [Wikibooks, Chess Opening Theory](https://en.wikibooks.org/wiki/Chess_Opening_Theory) | Ideas and text, with a link, a note that it was changed, and the same license ([CC BY-SA 4.0](https://en.wikibooks.org/wiki/Wikibooks:Copyrights)) |
| Lichess live statistics | Not used: [requests need a login](https://github.com/lichess-org/lila/issues/19610), and BodurFish has no server to keep one |
| [Chess.com](https://www.chess.com/legal/user-agreement), [Lotus Chess](https://lotuschess.com/privacy-policy) | Nothing. Both forbid copying, and Chess.com also forbids using AI tools on its content |

The terms and privacy pages of Lichess refused the request and were not read. Nothing here depends on them.

- **Theory decides what is taught, not the engine** (the owner's rule). Many openings give something up on purpose, such as the center, a pawn or time, and the engine may like them less for it. The text explains the logic: what the move gives up, and what it gets for it.
- A move is theory when it is in the Lichess opening list or on the Wikibooks page of its opening **(my call)**.
- The builder writes the texts from the Wikibooks pages, shortened into simple English. Nothing is asked from any site while a visitor uses the lessons.
- Wikibooks has very little on a few lines: the Scotch Schmidt, 4. Bg5 in the Queen's Gambit Declined, the London against ...g6, and the King's Indian Fianchetto. There, BodurFish writes the missing reasons itself, with the same checks, and the credit line says "Partly based on Wikibooks".
- Each lesson lists the Wikibooks pages it is based on and links to them. The lesson texts are kept apart from the code, with a note that they are CC BY-SA 4.0. The README and the page footer name the source too.
- A reason has one or two sentences, 160 characters at most **(my call)**. It names squares and pieces, and explains a chess word the first time a lesson uses it.

**Checks before a lesson is shown to anyone**

1. Every move is legal, every move has a reason, and every position in the table above is reached.
2. A theory move needs no approval from Stockfish. Stockfish checks two other things: a move that is in neither source may cost 0.05 expected points at most, and a claim such as "this wins a pawn" must be true. A text does not promise an advantage that is not there.
3. The builder compares every text with the board: each named square, piece, attack and defense.
4. The owner plays the lessons on the local site and reads the texts. Lessons are pushed to GitHub only after that.

## Constraints

- Static site, all in the browser, English only. `src/core/` never imports from `src/ui/`.
- No new outside service and no new dependency.
- The existing board, coach rules, engine and sounds are reused.
- Files stay under 400 lines and functions under 50.
- Tests are written first. The full suite passes in Chromium, Firefox, WebKit and the phone layout.
- Work goes directly to `main`, as the owner asked on 2026-12-25.

## Build order

1. The Openings page, the lesson screen and the Italian Game with its 4 lessons. The owner reads and plays them. This sets the style for the rest.
2. The other five openings for White, 18 lessons.
3. The six openings for Black, 23 lessons.

Each step is checked, read by the owner and pushed before the next one starts.

## Risks

- **Wrong chess in the texts.** Anyone can edit Wikibooks, and the builder can be wrong too. Checks 1 and 2 are automatic, but whether a plan is well explained needs the owner's eye.
- **Much to read.** 45 lessons is a lot for one person to check, so it comes in three parts.
- **Openings that give something up.** The learner may see a lower number for them on the Analyze board. The lesson has already said what was given up and why, so this is no surprise.
- **Saved reviews.** The browser database creates its stores without looking at the old version (`src/storage/store.ts`). Raising its version without changing that would make it fail to open, and saved reviews would seem lost. A test with an existing version 1 database is needed if it is touched.

## Left to the builder

- The format of the data files and how checks are stored, as long as saved reviews stay.
- How the board is reused without the evaluation bar and the player names.
- The exact timing of the answers and of a piece going back.
- The look of the cards and the lesson, in the style of the current pages.
