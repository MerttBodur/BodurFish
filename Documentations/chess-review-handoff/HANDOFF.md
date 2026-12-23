# Chess game review screen: build spec

Build this screen in the existing project, using the project's own framework, components and conventions.

## Files

- `screenshot.png`: the target look at 1440 × 1008.
- `Main.dc.html`: the design source. Exact markup, inline styles, SVG piece paths and working logic. It needs a design-tool runtime (`support.js`) that is not included, so it will not run on its own. Read it as a reference and port it; do not ship it.

How to read `Main.dc.html`: `{{ name }}` is a value returned by `renderVals()`, `<sc-for list as>` is a loop, `<sc-if value>` is a condition. State is `{ ply, flip, best, engine }`.

## Scope

One screen: review of a finished game. No site menu, and no puzzle or "learn from mistakes" mode. The board is view-only.

## Layout (desktop first)

Max width 1392px, 24px side padding, three columns with a 20px gap.

| Column | Size | Contents |
|---|---|---|
| Left | 300px basis | Coach card, then "Your three mistakes" |
| Center | takes the remaining width | Opponent name, board with 22px evaluation bar, your name, FEN, PGN |
| Right | 320px basis | Engine card, then moves, graph and step controls |

Columns wrap when there is not enough room. Phone widths have not been checked.

## Behavior

- **Current move:** one `ply` value (0 = start position) drives the board, coach, evaluation, FEN, move list and graph marker.
- **Step controls:** first, previous, next, last, flip board. Clamp at both ends.
- **Move list:** clicking a move goes to it. The current move is dark.
- **Mistakes list:** clicking one goes to that move. "Jump to next mistake" wraps to the first after the last.
- **Board:** highlight the from and to squares. Put the rating sticker on the top right corner of the destination square, rotated 9 degrees.
- **Better move:** shown only when the current move has a better alternative. The button shows or hides the arrow. Stepping to another move turns the arrow back on.
- **Engine switch:** off hides the number and line, and centers the evaluation bar.
- **Flip:** also swaps the player names and the evaluation bar direction.
- **Graph:** White's winning chance after each move, using `100 / (1 + exp(-0.368 * pawns))`.

## Colors

| Use | Value |
|---|---|
| Page background | `#E9EDEB` |
| Cards | `#FFFFFF` |
| Inner boxes / quiet buttons | `#EEF2F0` / `#E1E8E4` |
| Text, dark cards, black pieces | `#1D2321` |
| Secondary text | `#4B5651` |
| Accent (main buttons, coach, arrow, good moves) | `#1C7F63` |
| Board light / dark | `#F4F6F5` / `#AEB8B3` |
| Last move on light / dark square | `#BFE3D2` / `#83C7AB` |
| Dubious `?!` / mistake `?` / blunder `??` | `#F2C14E` / `#F08A3C` / `#C8322B` |

Font: Rubik (400, 500, 700, 800, 900). Card radius 24px, buttons 14 to 16px. Buttons are at least 44px tall.

## Data the screen needs

```ts
type Rating = 'book' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'great' | 'brilliant';

interface ReviewedMove {
  san: string;             // "Nxe5"
  uci: string;             // "f3e5"
  fenAfter: string;
  rating: Rating;
  evalPawns: number | null; // from White's side
  mateIn: number | null;    // negative = Black mates
  bestLine: string[];       // engine's best continuation after this move
  better?: { san: string; uci: string };
  coach: { title: string; text: string };
}
```

## Replace before release

- **Sample content:** evaluations, best lines, ratings and coach texts in the source are hand-written, not engine output.
- **Moves and FEN:** the source has a minimal move player for one sample game. It does not handle promotion or en passant. Use a chess library such as chess.js.
- **Evaluation:** use Stockfish, for example as WebAssembly in a worker or on the server.
- **Coach:** generate `title` and `text` with a language model. Give it the FEN, the move played, the better move and the engine lines, and tell it to state only what those support.
- **Name:** `[Your app]` is a placeholder.
- **States not designed yet:** loading, analysis in progress, engine error, and long games (the move list needs its own scroll area).
