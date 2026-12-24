# BodurFish: your own lines, the games list, ratings by game type, flip

2026-12-24 · design, approved by the owner on 2026-12-24

Points marked **(my call)** were filled in by the builder. Everything else was asked for or chosen by the owner.

## Why

The owner asked for four things after using the review screen:

1. There seemed to be no way to flip the board. A button exists, but it is a small icon under the graph, far from the board.
2. The board only replays the game. Players expect to try their own moves and have the engine follow, as on Lichess and Chess.com.
3. The games found for a player are one plain list. It shows neither the game type nor the time control.
4. A player can be 2000 in bullet and 1200 in rapid. The rating used must be the one for the type of game being reviewed.

## Goals

- Flip is easy to find, and the board starts from the player's side.
- Any position in a review can be played on from. The engine, the marks and the coach judge those moves as they judge the game's moves.
- Found games are grouped by type, and each game shows its time control.
- Each game type shows the player's real rating on that site, and a review uses the rating for that type.

## Non-goals

- Saving your own lines with the review. It can come later.
- Playing against the engine, or an empty analysis board without a game.
- Growth and Heroic badges on your own lines.
- More than the last 50 games.

## Anti-goals: it has failed if

- Trying a move changes the game's marks, accuracy, move counts or mistakes list.
- The coach says something about your line that is not true on the board. When unsure, it says less.
- A converted rating is shown as if it were the player's rating.
- The board waits for the engine before it lets you play the next move.

## Approaches considered

**Games list** (the owner chose 2)

| Option | Gains | Costs |
| --- | --- | --- |
| 1. Tabs, with all games first | One click fewer | Types are less prominent |
| **2. Pick the type first** | Type and rating are the first thing you see | One click more |
| 3. Every type open on one page | Nothing hidden | Long page |

**What BodurFish says about your own moves** (the owner chose 3)

| Option | Gains | Costs |
| --- | --- | --- |
| 1. Engine only | Fastest answer | No reasons |
| 2. Engine and marks | Shows good and bad | No reasons |
| **3. Full coach** | Same help as in the game | The comment comes a moment after the evaluation |

**What happens to the lines** (the owner chose 2)

| Option | Gains | Costs |
| --- | --- | --- |
| 1. One line at a time | Least work | Two ideas cannot be compared |
| **2. Several lines, which can branch** | Works like Lichess | The move list takes more work |
| 3. The same, saved | Still there next time | Changes how reviews are stored |

## 1. Flip

- The Flip button moves out of the step buttons to the right end of the name row above the board. It has a visible "Flip" text beside its icon **(my call)**.
- A review opens with the player's side at the bottom: Black when they played Black, otherwise White. Answering or changing the side turns the board too **(my call)**.
- A flip by hand stays until the side changes or another review opens.

## 2. Your own lines

```
3   Bc4     Nf6
4   d3
    | 4. Ng5 d5 5. exd5 Na5
    |      5... Nxd5
    | 4. O-O Nxe4
4   ...     Bc5
5   O-O     d6
```

**Playing**

- At every position of the review, the side to move can be moved, by dragging or by clicking the piece and then the square. Only legal moves are possible. A promotion asks for the piece.
- A move that is already the next move of the game, or of one of your lines, just steps to it. Any other move starts a line or a branch.
- You can also play on after the last move of the game, unless it ended in checkmate, stalemate or another finished position.

**Moving around**

- Clicking a move in a line goes to it. Next follows the line you are in and Previous goes back through it, then to the game move it started from. First goes to the start of the game. Last goes to the end of the current line. The keys do the same.
- "Back to game" shows while you are in a line and returns to the move where it started.
- Lines stay until you leave the review or open another one.

**Engine and coach**

- The position on the board is analyzed first. The evaluation, the bar and the best line update while the engine thinks.
- The mark and the comment appear when the search is done. It is as deep as for the game's moves, so your moves are judged by the same standard. Moves you passed quickly get their marks afterwards.
- In a line, the arrow shows the engine's best next move **(my call)**. In the game it keeps showing the better move after a mistake, as today. "Better was" also appears for your own mistakes, as text.
- A line is judged with the game moves that came before it, so opening moves and recaptures are recognized.
- The Engine switch hides the evaluation in lines as it does in the game. It also hides the arrow in lines **(my call)**.
- If Growth badges are still being calculated, that work waits while your moves are analyzed, then goes on.
- If the engine fails, you can still play moves, and a message says that there is no evaluation.

**What stays the same:** the graph, accuracy, move counts, mistakes list and PGN field are always about the game. While you are in a line, the graph marks the move where it started. The FEN field shows the position on the board.

## 3. The games list

```
Bullet      2000    27 games   ▸
Blitz       1740    15 games   ▾
   3+0   rook_and_roll (1713)   Black   Won    Dec 23
   3+2   quietmove (1750)       White   Draw   Dec 21
   ... 10 games
   [ Load more ]
Rapid       1680     8 games   ▸
```

- "Find games" loads the player's last 50 standard games in total, not 50 of each type. It loads 20 today.
- They are grouped into bars: UltraBullet, Bullet, Blitz, Rapid, Classical and Correspondence for Lichess, and Bullet, Blitz, Rapid and Daily for Chess.com. A type without a game among the 50 has no bar.
- A bar shows the type, the player's rating in it today, and how many of the 50 games it holds. All bars start closed, and more than one can be open **(my call)**.
- An open bar shows 10 games, newest first. "Load more" shows 25, then all that are left, up to 50. The button is hidden when nothing is left.
- A game shows its time control (3+0, 15+10, or days per move), the opponent and their rating, the player's color, Won, Lost or Draw, and the date.
- Chess.com only gives whole months. BodurFish goes back month by month until it has 50 games, for 12 months at most **(my call)**. It looks at 3 months today.
- If the ratings cannot be loaded, the bars show without them **(my call)**.
- A PGN file with several games keeps today's list, because it has no player to group for **(my call)**.

**Finding the type:** from the time control in the game file and the site's own limits. Expected seconds are the starting time plus 40 times the increment.

| Site | Limits |
| --- | --- |
| Lichess | under 30 UltraBullet, under 180 Bullet, under 480 Blitz, under 1500 Rapid, then Classical; no clock is Correspondence |
| Chess.com | under 180 Bullet, under 600 Blitz, then Rapid; days per move is Daily |

## 4. The rating used

- **Shown:** always the site's own number. 2000 in bullet shows as 2000.
- **Used in a review:** the player's rating in that game's file, which is their rating for that game type at that time. This stays as it is today.
- **Converted in the background:** Growth badges compare the player with move ratings, and those are on the Lichess blitz scale. Today every rating is treated as a blitz rating. A Chess.com rapid 1085 counts as about 1480, but the [ChessGoals](https://chessgoals.com/rating-comparison/) tables put it at 1290. The conversion now depends on the site and the game type.
- ChessGoals has no figures for three types, so they use the nearest one **(my call)**: UltraBullet uses Lichess Bullet, Correspondence uses Lichess Classical, and Daily uses Chess.com Rapid.
- The rating typed on the start page is now only for games from other sites and for files without a rating. Its line says so: "Rating for other games: 1640 · Change" **(my call)**.
- Reviews saved before this change have no time control. They keep today's conversion.

## Constraints

- Static site, all analysis in the browser, English only. `src/core/` never imports from `src/ui/`.
- No new outside services: only the Lichess and Chess.com addresses in use today, plus their player ratings, which the rating form already reads.
- The review format stays at version 3, so saved reviews open without a new analysis.
- Files stay under 400 lines and functions under 50.
- Tests are written first. The full suite passes in Chromium, Firefox, WebKit and the phone layout.

## Risks

- **Chess.com is not tested live.** It refuses requests from command-line tools and the test browser. Its part follows the documentation and uses made-up answers in tests, so the owner needs to try one real search.
- **Lichess games are refused to test tools too.** Its ratings can be read. The games part is tested the same way and needs one real search.
- **Long lines in the narrow move list.** The list must scroll without moving the step buttons.

## Build order

1. Flip
2. Ratings by game type
3. The games list, which uses the types from step 2
4. Your own lines

Each step works on its own and can be checked before the next one starts.

## Left to the builder

- How lines are stored in memory, and how the engine puts your position first.
- The look of the bars, the promotion picker and the lines, in the style of the current screens.
- How time controls under a minute are written.
