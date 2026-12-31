# Puzzle generation

The page reads two static catalogs. The Lichess catalog has its published ratings and tags. BodurFish puzzles go through a review queue before they appear on the site. An ordinary build uses the checked-in catalogs and the puzzle screen runs without an engine.

## Refresh the catalogs

Use Node 24 and install the project dependencies. Standard PGNs can be plain text or Zstandard-compressed. The import accepts the Lichess puzzle CSV in either format. Use `--prefix` for a byte-range sample so the reader skips an incomplete final compressed frame.

```text
npm run puzzles -- import lichess_db_puzzle.csv.zst src/data/puzzles/lichess.json
npm run puzzles -- seeds games.pgn.zst opening-seeds.json --seed 71
npm run puzzles -- simulate opening-seeds.json stockfish-games.json --mode stockfish
npm run puzzles -- simulate opening-seeds.json maia-games.json --mode maia --seed 71
npm run puzzles -- generate games.pgn.zst pgn-candidates.json --games 100 --exclude src/data/puzzles/lichess.json
npm run puzzles -- generate stockfish-games.json stockfish-candidates.json --games 56 --exclude src/data/puzzles/lichess.json
npm run puzzles -- generate maia-games.json maia-candidates.json --games 18 --exclude src/data/puzzles/lichess.json
npm run puzzles -- publish reviewed.json src/data/puzzles/bodurfish.json --existing src/data/puzzles/lichess.json
```

- Use owned or rights-cleared PGNs. The opening sampler takes six plies from rated blitz games, balances the source ratings in three bands, and caps the number of lines per named opening family. Seed 71 makes the ordering and Maia move sampling repeatable.
- The simulations save PGNs with the opening, engine, and White and Black strength settings. Stockfish uses the full single-threaded build pinned in this project. Pass `--engine <executable>` to use a native Stockfish build for simulation, generation, or benchmarking. Set `--jobs`, `--ms`, or `--plies` on the simulation to adjust its resource budget. Use the saved PGNs to repeat a Stockfish generation run.
- Maia uses the pinned ONNX model in `public/maia/`. Run `node scripts/fetch-maia.mjs` if the project's regular setup scripts have yet to fetch it. Maia samples legal moves using both sides' ratings and the top 95% of the model's probability mass.
- Generation saves candidates and their source metadata. Use `--mate-only`, `--non-mates`, or `--min-mate` to focus a pass, and `--offset` to resume from a later game. The validator compares solver moves at two fixed node budgets for material tactics and checks mate distance for mating lines. The recorded response is Stockfish’s strongest defense.
- For review, replay the setup and full solution, check the tags, and add a `difficulty` of `Easy`, `Medium`, or `Hard` to each selected candidate. Put the 12 selected rows in `reviewed.json`. Publishing checks the source and difficulty quotas, the requested matchups, legal replay, and cross-catalog duplicates.

## First release

Both input samples came from the [Lichess CC0 export](https://database.lichess.org/).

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
