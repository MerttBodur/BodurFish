# Engine check

Small engine: Stockfish 19 lite, single-threaded (the browser build). Full engine: Stockfish 19, single-threaded.
Both search 400,000 nodes per position. Run with `npm run check:engine`.

| Measure | Result |
| --- | --- |
| Moves outside the book | 218 |
| Agree on good or bad (gate 95.0%) | 91.7% |
| Exact label agreement (for information) | 69.7% |

"Bad" means Miss, Inaccuracy, Mistake or Blunder.

Games: manos68 vs jtkjtkful; adamsrj vs hamiakaz; Abd0 vs Killi.
