# Puzzle generation

The trainer reads two checked-in catalogs on demand and runs without an engine in the browser. Ratings, source details, and provenance are catalog metadata. The trainer displays difficulty, and the license page credits the puzzle sources.

The 10,000-puzzle catalog has 9,000 Lichess imports and 1,000 BodurFish puzzles. The expansion keeps the first 900 imports and 100 BodurFish puzzles in their original order in each catalog. The first 1,000 included 88 additions verified with Stockfish from archived games and saved Stockfish and Maia simulations, with 82 mating lines and six material tactics.

## Refresh the catalogs

Use Node 24 and install the project dependencies. Standard PGNs can be plain text or Zstandard-compressed. The import accepts the Lichess puzzle CSV in either format. Use `--prefix` for a byte-range sample so the reader skips an incomplete final compressed frame.

```text
npm run puzzles -- import lichess_db_puzzle.csv.zst src/data/puzzles/lichess.json --limit 9000 --preserve src/data/puzzles/lichess.json --exclude src/data/puzzles/bodurfish.json
npm run puzzles -- seeds games.pgn.zst opening-seeds.json --seed 71
npm run puzzles -- simulate opening-seeds.json stockfish-games.json --mode stockfish
npm run puzzles -- simulate opening-seeds.json maia-games.json --mode maia --seed 71
npm run puzzles -- generate games.pgn.zst pgn-candidates.json --games 100 --exclude src/data/puzzles/lichess.json --exclude src/data/puzzles/bodurfish.json
npm run puzzles -- generate stockfish-games.json stockfish-candidates.json --games 56 --exclude src/data/puzzles/lichess.json --exclude src/data/puzzles/bodurfish.json
npm run puzzles -- generate maia-games.json maia-candidates.json --games 18 --exclude src/data/puzzles/lichess.json --exclude src/data/puzzles/bodurfish.json
npm run puzzles -- publish reviewed.json src/data/puzzles/bodurfish.json --existing src/data/puzzles/lichess.json --append
```

- Use owned or rights-cleared PGNs. The opening sampler takes six plies from rated blitz games, balances the source ratings in three bands, and caps the number of lines per named opening family. Seed 71 makes the ordering and Maia move sampling repeatable.
- The simulations save PGNs with the opening, engine, and White and Black strength settings. Stockfish uses the full single-threaded build pinned in this project. Pass `--engine <executable>` to use a native Stockfish build for simulation, generation, or benchmarking. Set `--jobs`, `--ms`, or `--plies` on the simulation to adjust its resource budget. Use the saved PGNs to repeat a Stockfish generation run.
- Maia uses the pinned ONNX model in `public/maia/`. Run `node scripts/fetch-maia.mjs` if the project's regular setup scripts have yet to fetch it. Maia samples legal moves using both sides' ratings and the top 95% of the model's probability mass.
- The import keeps the IDs and positions from `--preserve` and excludes positions from `--exclude`. Increase `--limit` to expand the catalog while retaining saved progress.
- Generation saves candidates and their source metadata. Use `--mate-only`, `--non-mates`, `--min-mate`, or `--max-mate` to focus a pass. Use `--offset` and `--games` to run distinct game ranges in separate batches. The validator compares solver moves at two fixed node budgets for material tactics and checks mate distance for mating lines. The recorded response is Stockfish’s strongest defense.
- For review, replay the setup and full solution, check the tags, and add a `difficulty` of `Easy`, `Medium`, or `Hard` to each selected candidate. Put the selected rows in `reviewed.json`. The append command checks legal replay and rejects duplicate IDs and positions across both catalogs and the review batch. The original 12-puzzle release can still be reproduced with the publish command without `--append`.

## 10,000-puzzle expansion

The 8,100 new Lichess imports use the existing minimum popularity of 80 and minimum play count of 100. Their FENs, setup moves, solutions, and ratings match the official CSV. The offline benchmark sampled four new puzzles per difficulty. Stockfish 19 agreed with all 26 solver moves in that sample, with equivalent mating finishes counted as matches.

The 900 new BodurFish puzzles include 678 positions from archived games, 87 from Stockfish simulations, and 135 from Maia simulations. Archived candidates came from scans of the PGNs and shortlists based on their annotations and final mates. Both paths use the same Stockfish mate-line verifier. The set has 300 mate-in-one, 298 mate-in-two, 182 mate-in-three, 118 mate-in-four, and two material tactics. The material tactics were rechecked at four and 16 million nodes. Each difficulty has 300 new puzzles, and each setup position and move was matched to its source game.

The whole catalog was replayed with the trainer's move rules. All 10,000 IDs and positions after the setup move are distinct, and every line tagged as mate ends in checkmate.

## Original starter catalog

Both input samples came from the [Lichess CC0 export](https://database.lichess.org/). The 10,000-puzzle expansion reused these ranges for the import and archived-game generation. Use `--prefix` when running the commands with these partial downloads.

| Input | Bytes read from the export | SHA-256 of downloaded range |
| --- | ---: | --- |
| Puzzle CSV | 0–16,777,215 | `195ff76614da5f4c5d05f9819ed31ebf1f34973c893306cfbb504058492a4017` |
| Standard games, November 2026 | 0–8,388,607 | `09d11099f1ae17e6bd62798cc7198f28454cc247153bd0b708bf237b634b1068` |

The import produced 190 puzzles and filled the eight category quotas in all three difficulty bands. The seeds covered 18 opening families. The first simulations used a 140-ply cap and 100 ms per Stockfish move. Output contained 56 distinct Stockfish games and 18 distinct Maia games. The mate search found 16 candidates in 33 Stockfish games, 13 in 18 Maia games, and 14 in 36 archived games. Additional passes found two material tactics per source. The reviewed starter pack includes nine mates and three material tactics, with one material tactic from each source.

## Benchmark

```text
npm run puzzles -- benchmark src/data/puzzles/lichess.json report.json --human games.pgn.zst --stockfish stockfish-games.json --maia maia-games.json
```

The first diagnostic run skipped the first 200 human games and omitted any human game matching a simulation's opening seed. It evaluated up to four positions in four games per available rating band and used a drop of 0.25 expected points to count a blunder. Stockfish matched 25 of 25 solver moves across 12 held-out Lichess puzzles.

| Games | Count | Opening families | Mean length in plies | Blunders in sampled moves |
| --- | ---: | ---: | ---: | ---: |
| Held-out human games | 12 | 9 | 71.8 | 1 of 42 |
| Stockfish | 56 | 18 | 105.0 | 0 of 48 |
| Maia-3 | 18 | 9 | 86.2 | 2 of 45 |

These small samples describe the first batch. The game ratings are engine settings or model inputs. The published puzzle bands are assigned separately during review.

## Licenses

Lichess explicitly permits commercial reuse of its CC0 exports. Stockfish is GPL-3.0 and Maia-3 is AGPL-3.0. Keep the engine and model notices, the matching Stockfish source link, and the corresponding source offer for the deployed BodurFish version. See the site's license page for the sources and notices.
