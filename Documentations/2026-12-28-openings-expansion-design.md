# BodurFish: 20 openings with 100 variants

2026-12-28 · design, approved by the owner on 2026-12-28

This extends [the Openings page design](2026-12-25-openings-design.md). What a lesson is, how it teaches, the sources and their licenses stay as they are there. This document replaces its section 3 (the openings), its build order and its reading in three parts.

Points marked **(my call)** were filled in by the builder. Everything else was asked for or chosen by the owner.

## Why

The first design asked for the most popular openings with their most popular variants, and rarer ones step by step. The page has one opening today. The owner now wants the 10 most common openings for White and the 10 for Black, each with its 5 most popular variants.

## Goals

- 20 openings, each with a main idea and exactly 5 variants: 120 lessons and 999 moves with a reason. 4 lessons exist, so 116 are new.
- The openings and variants are the most played ones that teach a real plan.
- The new lessons read like the Italian Game lessons.

## Non-goals

- New features on the page, such as a search box, filters or a quiz.
- Traps and unsound gambits, even popular ones: the Englund Gambit, the Stafford Gambit (8.6% of Petrov games), the Halloween Gambit (6.3% of Four Knights games) and the Blackburne-Kostić (3.4% of Italian games). The owner chose sound openings only; the Stafford and the Halloween are left out for the same reason **(my call)**.
- 1. e3 (Van't Kruijs). It is popular but has little theory to teach.

## Anti-goals: it has failed if

- A lesson says something that is not true on the board.
- A theory move is changed or called a mistake because the engine likes another move more.
- Lessons go to GitHub before the owner has read them.
- The later lessons are written with less care than the first ones.

## Approaches considered

All of them use the same texts and checks. The owner chose 3.

| Option | Gains | Costs |
| --- | --- | --- |
| 1. Main ideas first, then variants | The page looks full early; the style is corrected on 19 lessons | Each opening is visited twice |
| 2. One complete opening after another | Each opening is read once | The page grows slowly |
| **3. Everything at once** | The fewest stops; one push | Much to read; a style problem found late is in every lesson |

## How popularity was measured

- 251,828 rated blitz, rapid and classical Lichess games of 1 November 2026, both players under 2000, from the [open database](https://database.lichess.org/) (CC0). It is one day of games, so close ranks could swap on another day.
- lichess.org/opening shows the first pages, then asks for a login. Its game database is the open source for the same kind of numbers.
- A position counts however it was reached. The number beside an opening is its share of all games. "Played" is the share of that opening's games that reach the variant, so shares can overlap. For the Petrov and the Four Knights, which often turn into each other, only the direct move order counts.
- The London is counted when White has d4 and Bf4 within the first moves, in any order.

## The openings and their lines

**The lines (my call).** A variant is written from the move where it leaves the main idea. A script checked all 120: every move is legal, no two lessons end in the same position, and each lesson has 3 to 8 moves by the learner. Moves that were not found in the Lichess list or on the Wikibooks page before them got a quick check with Stockfish, and none costs more than 0.05 expected points. `npm run check:lessons` repeats this with the full search. While writing, the builder reads the Wikibooks pages in full, so some of these moves will turn out to be theory.

### You play White

**London System** (8.1%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. d4 d5 2. Bf4 e6 3. e3 Bd6 4. Bg3 Nf6 5. Nf3 O-O 6. Bd3 |
| Against 2...Nc6 | 26.7% | 2...Nc6 3. e3 Nf6 4. Nf3 Bg4 5. Be2 e6 6. O-O |
| Against 2...Nf6 | 19.4% | 2...Nf6 3. e3 c5 4. c3 Nc6 5. Nd2 e6 6. Ngf3 |
| Against 2...Bf5 | 14.9% | 2...Bf5 3. e3 e6 4. Bd3 Bxd3 5. Qxd3 Nf6 6. Nf3 |
| Against 1...Nf6 and ...g6 | 8.0% | 1...Nf6 2. Bf4 g6 3. e3 Bg7 4. Nf3 O-O 5. Be2 d6 6. h3 |
| Against 2...c5 | 4.7% | 2...c5 3. e3 Nc6 4. c3 Qb6 5. Qb3 c4 6. Qc2 |

**Italian Game** (5.0%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 |
| Two Knights Defense | 37.5% | 3...Nf6 4. d3 Be7 5. O-O O-O 6. Re1 |
| Giuoco Piano | 30.1% | 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 |
| Anti-Fried Liver | 14.3% | 3...h6 4. d4 exd4 5. Nxd4 Nf6 6. Nc3 |
| Knight Attack | 10.6% | 3...Nf6 4. Ng5 d5 5. exd5 Na5 6. Bb5+ c6 7. dxc6 bxc6 8. Be2 |
| Evans Gambit | 1.5% | 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O |

**Queen's Gambit** (3.5%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. d4 d5 2. c4 Nf6 3. cxd5 Nxd5 4. Nf3 g6 5. e4 Nb6 6. Nc3 |
| Declined | 31.3% | 2...e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 |
| Accepted | 28.4% | 2...dxc4 3. Nf3 Nf6 4. e3 e6 5. Bxc4 c5 6. O-O |
| Slav | 24.6% | 2...c6 3. Nf3 Nf6 4. Nc3 dxc4 5. a4 Bf5 6. e3 e6 7. Bxc4 |
| Baltic Defense | 3.8% | 2...Bf5 3. cxd5 Bxb1 4. Qa4+ c6 5. Rxb1 Qxd5 6. Nf3 |
| Chigorin Defense | 3.5% | 2...Nc6 3. Nc3 dxc4 4. Nf3 Nf6 5. e4 Bg4 6. Be3 |

**Bishop's Opening** (3.2%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Bc4 Nf6 3. d3 c6 4. Nf3 d5 5. Bb3 Bd6 6. Nc3 |
| Against 2...Nc6 | 31.9% | 2...Nc6 3. Nc3 Bc5 4. Qg4 g6 5. Qf3 Nf6 6. Nge2 |
| Boi Variation | 13.0% | 2...Bc5 3. Nf3 d6 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb6 |
| Against 2...d6 | 10.7% | 2...d6 3. Nf3 Be7 4. d4 exd4 5. Nxd4 Nf6 6. Nc3 |
| Philidor Counterattack | 2.4% | 2...c6 3. d4 d5 4. exd5 cxd5 5. Bb5+ Bd7 6. Bxd7+ Nxd7 7. dxe5 |
| Urusov Gambit | 0.5% | 3. d4 exd4 4. Nf3 Nxe4 5. Qxd4 Nf6 6. Bg5 Be7 7. Nc3 |

**English Opening** (2.6%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. c4 e5 2. Nc3 Nf6 3. g3 d5 4. cxd5 Nxd5 5. Bg2 Nb6 6. Nf3 Nc6 |
| Against 1...Nf6 | 13.9% | 1...Nf6 2. Nc3 e6 3. e4 d5 4. e5 d4 5. exf6 dxc3 6. bxc3 |
| Symmetrical | 10.1% | 1...c5 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7 5. Nf3 |
| Against 1...e6 | 9.6% | 1...e6 2. Nf3 d5 3. g3 Nf6 4. Bg2 Be7 5. O-O |
| Against 1...d5 | 9.5% | 1...d5 2. cxd5 Qxd5 3. Nc3 Qa5 4. g3 Nf6 5. Bg2 |
| Against 1...g6 | 5.2% | 1...g6 2. Nc3 Bg7 3. g3 Nf6 4. Bg2 O-O 5. e4 d6 6. Nge2 |

**Scotch Game** (2.2%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nxd4 5. Qxd4 d6 6. Nc3 |
| Scotch Gambit | 18.3% | 4. Bc4 Nf6 5. e5 d5 6. Bb5 Ne4 7. Nxd4 |
| Against 3...d6 | 11.9% | 3...d6 4. dxe5 dxe5 5. Qxd8+ Kxd8 6. Bc4 f6 7. Nc3 |
| Classical | 10.1% | 4...Bc5 5. Be3 Qf6 6. c3 Nge7 7. Bc4 |
| Schmidt | 5.8% | 4...Nf6 5. Nc3 Bb4 6. Nxc6 bxc6 7. Bd3 |
| Göring Gambit | 4.9% | 4. c3 dxc3 5. Nxc3 Bb4 6. Bc4 d6 7. O-O |

**Ruy Lopez** (2.2%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nf3 Nc6 3. Bb5 Bc5 4. c3 Nf6 5. O-O O-O 6. d4 Bb6 |
| Steinitz | 23.7% | 3...d6 4. d4 Bd7 5. Nc3 Nf6 6. O-O |
| Berlin | 21.1% | 3...Nf6 4. O-O Nxe4 5. d4 Nd6 6. Bxc6 dxc6 7. dxe5 |
| Morphy | 19.7% | 3...a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 |
| Exchange | 9.3% | 3...a6 4. Bxc6 dxc6 5. O-O f6 6. d4 exd4 7. Nxd4 |
| Cozio | 6.2% | 3...Nge7 4. O-O g6 5. c3 Bg7 6. d4 exd4 7. cxd4 |

**Vienna Game** (1.9%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nc3 Bc5 3. Bc4 d6 4. d3 Nf6 5. f4 |
| Max Lange | 17.1% | 2...Nc6 3. Bc4 Nf6 4. d3 Bb4 5. Ne2 |
| Stanley | 15.7% | 2...Nf6 3. Bc4 Nxe4 4. Qh5 Nd6 5. Bb3 Be7 6. Nf3 Nc6 7. Nxe5 |
| Against 2...d6 | 12.2% | 2...d6 3. Bc4 Nf6 4. d3 Be7 5. f4 O-O 6. Nf3 |
| Vienna Gambit | 9.9% | 2...Nf6 3. f4 d5 4. fxe5 Nxe4 5. Nf3 Be7 6. d4 |
| Vienna Gambit Accepted | 3.7% | 2...Nf6 3. f4 exf4 4. e5 Ng8 5. Nf3 d6 6. d4 |

**King's Gambit** (1.5%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. f4 exf4 3. Nf3 Nc6 4. d4 d5 5. exd5 Qxd5 6. Nc3 |
| Queen's Knight Defense | 12.4% | 2...Nc6 3. Nf3 d6 4. Bc4 Nf6 5. Nc3 |
| Falkbeer | 9.4% | 2...d5 3. exd5 e4 4. d3 Nf6 5. dxe4 Nxe4 6. Nf3 |
| Fischer | 7.3% | 3...d6 4. d4 g5 5. h4 g4 6. Ng1 |
| Kieseritzky | 6.9% | 3...g5 4. h4 g4 5. Ne5 Nf6 6. Bc4 d5 7. exd5 |
| Schallopp | 4.2% | 3...Nf6 4. e5 Nh5 5. d4 d5 6. Be2 |

**Four Knights Game** (1.3%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Bb5 Bb4 5. O-O O-O 6. d3 d6 7. Bg5 |
| Italian | 38.7% | 4. Bc4 Bc5 5. d3 d6 6. Bg5 h6 7. Be3 |
| Scotch | 19.9% | 4. d4 exd4 5. Nxd4 Bc5 6. Be3 Bb6 7. Qd2 |
| Italian with ...Nxe4 | 4.7% | 4. Bc4 Nxe4 5. Nxe4 d5 6. Bd3 dxe4 7. Bxe4 |
| Rubinstein | 1.4% | 4...Nd4 5. Ba4 Bc5 6. Nxe5 O-O 7. Nd3 |
| Glek | 1.0% | 4. g3 Bc5 5. Bg2 d6 6. d3 a6 7. O-O |

### You play Black against 1. e4

**Sicilian Defense** (8.9%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 Nc6 6. Be2 e5 |
| Bowdler | 12.0% | 2. Bc4 e6 3. Nf3 d5 4. exd5 exd5 5. Bb5+ Nc6 |
| Closed | 8.9% | 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7 5. d3 d6 |
| Smith-Morra Gambit | 8.8% | 2. d4 cxd4 3. c3 dxc3 4. Nxc3 Nc6 5. Nf3 d6 6. Bc4 e6 |
| Alapin | 6.3% | 2. c3 Nf6 3. e5 Nd5 4. d4 cxd4 5. Nf3 Nc6 |
| Najdorf | 2.0% | 5...a6 6. Be2 e5 7. Nb3 Be7 |

**Scandinavian Defense** (6.6%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 d5 2. exd5 Qxd5 3. Nf3 Bg4 4. Be2 Nc6 5. d4 O-O-O |
| Against 2. e5 | 15.0% | 2. e5 Bf5 3. d4 e6 4. Nf3 c5 |
| Modern | 13.8% | 2...Nf6 3. d4 Nxd5 4. Nf3 g6 |
| Queen back to d8 | 11.2% | 3. Nc3 Qd8 4. d4 Nf6 5. Nf3 Bg4 6. h3 Bxf3 7. Qxf3 c6 |
| Main line | 10.3% | 3. Nc3 Qa5 4. d4 Nf6 5. Nf3 c6 |
| Tennison Gambit | 8.5% | 2. Nf3 dxe4 3. Ng5 Nf6 4. Bc4 e6 |

**French Defense** (5.5%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e6 2. d4 d5 3. Nd2 c5 4. exd5 exd5 5. Ngf3 Nc6 |
| Advance | 16.0% | 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 |
| Exchange | 9.3% | 3. exd5 exd5 4. Nf3 Nf6 5. Bd3 Bd6 6. O-O O-O |
| Against 2. Bc4 | 5.5% | 2. Bc4 d5 3. exd5 exd5 4. Bb3 Nf6 5. d4 Bd6 |
| Classical | 2.1% | 3. Nc3 Nf6 4. e5 Nfd7 5. f4 c5 6. Nf3 Nc6 |
| Two Knights | 1.9% | 2. Nf3 d5 3. Nc3 Nf6 4. e5 Nfd7 5. d4 c5 |

**Caro-Kann Defense** (5.1%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 c6 2. Nc3 d5 3. Nf3 Bg4 4. h3 Bxf3 5. Qxf3 e6 |
| Exchange | 11.7% | 2. d4 d5 3. exd5 cxd5 4. Bd3 Nc6 5. c3 Nf6 6. Bf4 Bg4 |
| Advance | 10.7% | 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 c5 |
| Against 2. Bc4 | 8.3% | 2. Bc4 d5 3. exd5 cxd5 4. Bb3 Nf6 5. d4 Nc6 |
| Botvinnik-Carls | 5.6% | 2. d4 d5 3. e5 c5 4. dxc5 e6 5. Be3 Nd7 |
| Classical | 3.2% | 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 |

**Philidor Defense** (2.8%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nf3 d6 3. d4 Nf6 4. Nc3 Nbd7 5. Bc4 Be7 6. O-O O-O |
| Against 3. Nc3 | 15.9% | 3. Nc3 Nf6 4. Bc4 Be7 5. O-O O-O 6. d3 c6 |
| Exchange | 15.8% | 3...exd4 4. Nxd4 Nf6 5. Nc3 Be7 6. Be2 O-O |
| Against 3. Bc4 | 6.8% | 3. Bc4 Be7 4. O-O Nf6 5. d3 O-O 6. Re1 c6 |
| Bishop trade | 4.3% | 3. Bc4 Be6 4. Bxe6 fxe6 5. d4 exd4 6. Nxd4 Qd7 |
| Against 3. c3 | 4.3% | 3. c3 Nf6 4. d3 Be7 5. Be2 O-O |

**Pirc Defense** (2.5%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Nf3 Bg7 5. Be2 O-O 6. O-O c6 |
| Against 2. Bc4 | 8.0% | 2. Bc4 Nf6 3. d3 g6 4. Nf3 Bg7 5. O-O O-O |
| Against 3. Bd3 | 4.7% | 3. Bd3 g6 4. Nf3 Bg7 5. O-O O-O 6. c3 e5 |
| Byrne | 2.2% | 4. Bg5 Bg7 5. Qd2 h6 6. Bh4 g5 7. Bg3 Nh5 |
| Austrian Attack | 1.3% | 4. f4 Bg7 5. Nf3 O-O 6. Bd3 Na6 7. O-O c5 |
| 150 Attack | 1.0% | 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 |

**Petrov's Defense** (1.8%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. d4 d5 6. Bd3 Nc6 7. O-O Be7 |
| Italian | 18.2% | 3. Bc4 Nxe4 4. Nc3 Nxc3 5. dxc3 f6 6. O-O d6 |
| Four Knights | 16.0% | 3. Nc3 Nc6 4. Bb5 Bb4 5. O-O O-O 6. d3 d6 |
| Against 3. d3 | 7.4% | 3. d3 Nc6 4. Be2 d5 5. exd5 Nxd5 6. O-O Be7 |
| Modern Attack | 6.6% | 3. d4 Nxe4 4. Bd3 d5 5. Nxe5 Nd7 6. Nxd7 Bxd7 |
| Three Knights | 3.9% | 3. Nc3 Bb4 4. Nxe5 O-O 5. Be2 Re8 6. Nd3 Bxc3 7. dxc3 Nxe4 |

### You play Black against 1. d4

**Queen's Gambit Declined** (1.1%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3 Be7 5. Bf4 O-O 6. e3 c5 |
| Against 3. e3 | 13.8% | 3. e3 Nf6 4. Nf3 Be7 5. Bd3 O-O 6. O-O c5 |
| Main line with 4. Bg5 | 13.7% | 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 7. Bh4 b6 |
| Exchange | 8.8% | 4. cxd5 exd5 5. Bg5 Be7 6. e3 O-O 7. Bd3 Nbd7 |
| Ragozin | 7.5% | 4...Bb4 5. cxd5 exd5 6. Bg5 h6 7. Bh4 O-O |
| Catalan | 4.1% | 3. Nf3 Nf6 4. g3 Be7 5. Bg2 O-O 6. O-O dxc4 |

**Slav Defense** (0.9%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. d4 d5 2. c4 c6 3. Nc3 Nf6 4. Nf3 dxc4 5. a4 Bf5 6. e3 e6 7. Bxc4 Bb4 |
| Exchange | 13.5% | 3. cxd5 cxd5 4. Nc3 Nf6 5. Nf3 Nc6 6. Bf4 Bf5 |
| Semi-Slav | 11.2% | 4...e6 5. e3 Nbd7 6. Bd3 dxc4 7. Bxc4 b5 |
| Against 3. e3 | 7.1% | 3. e3 Nf6 4. Nc3 a6 5. Nf3 b5 |
| Against 4. Bg5 | 7.1% | 4. Bg5 dxc4 5. a4 Qa5 6. Bd2 e5 |
| Quiet | 3.4% | 3. Nf3 Nf6 4. e3 Bf5 5. Nc3 e6 6. Nh4 Bg6 |

**King's Indian Defense** (0.3%)

| Lesson | Played | Moves |
| --- | --- | --- |
| **The main idea** | | 1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Bd3 O-O 6. Nge2 Nc6 |
| Classical | 28.3% | 5. Nf3 O-O 6. Be2 e5 7. O-O Nc6 |
| Four Pawns Attack | 8.7% | 5. f4 O-O 6. Nf3 c5 7. d5 e6 |
| Against an early Bg5 | 8.1% | 4. Bg5 d6 5. e3 O-O 6. Nf3 h6 7. Bh4 c5 |
| Fianchetto | 5.4% | 3. Nf3 Bg7 4. g3 O-O 5. Bg2 d6 6. O-O Nc6 |
| Sämisch | 4.1% | 5. f3 O-O 6. Be3 e5 7. d5 Nh5 |

## What changed from the first design

- **New openings:** English, Bishop's Opening, Four Knights, King's Gambit, Philidor, Pirc, Petrov and Slav.
- **Left out:** the Sicilian Dragon (0.8%) and the French Winawer (1.3%). Others in their opening are played more **(my call, from the rule of 5)**.
- **King's Indian:** the Modern Defense (1.9%) and the Englund Gambit (1.8%) are played more, but the owner chose the King's Indian and the Slav in their place. Without them, Black would have one sound choice against 1. d4.
- **Kept although rarer:** the Evans Gambit, because its lesson exists **(my call)**. More popular would be 3...d6 (6.5%).
- **Corrected:** in the Vienna, Max Lange, White's move is 5. Ne2, not Nge2. The knight on c3 is pinned, so chess notation leaves the letter out.

## What is built

- 19 new files in `src/data/lessons/`, and two more lessons in `italian-game.json`. No code changes are expected. If a lesson needs one, the owner is asked first.
- `tests/courses.test.ts` gets the position of every lesson, and tests that each opening has 6 lessons.
- `e2e/openings.spec.ts`: 20 cards in three groups, "6 lessons" where it says 4 today, and one lesson played as Black to its end.
- The README names the number of openings.
- The lesson files are part of the page and grow by about 0.2 MB before compression. That is accepted; `openings.json` is 0.7 MB already **(my call)**.

## Texts

- The rules of the first design hold: one or two sentences, 160 characters at most, simple English, every chess word explained once in a lesson, Wikibooks pages listed.
- A move in neither source gets `"own": true`. A lesson gets `"partly": true` when Wikibooks says little about its moves. Thin spots are the Pirc variants, 3. c3 and 3. Nc3 in the Philidor, the Ragozin, 4. Bg5 in the Slav, and the early Bg5 in the King's Indian.
- An opening that gives something up says what, and what it gets for it. This matters most in the King's Gambit, the Evans, the Göring, the Urusov and the Modern Scandinavian.

## Checks before the owner reads

1. `npm test`, `npx tsc --noEmit` and `npm run check:lessons` pass.
2. Every text is compared with its position: each named square, piece, attack and defense. This is done opening by opening, right after writing it, so the later ones get the same care **(my call)**.
3. The browser tests pass in Chromium, Firefox, WebKit and the phone layout.

## Reading and release

- Each opening is its own commit on `main`, kept on this computer **(my call)**. A wrong one can be undone alone.
- When all are done, the owner gets the local site and one page with every new text, ordered as on the cards. It is about 23,000 words.
- The owner's changes are made, the checks run again, and everything is pushed once, after the owner's yes.

## Risks

- **Late style corrections.** This is the price of option 3. The four Italian Game lessons are the model, so the style is not open.
- **Too much to read closely.** Checks 1 and 2 find wrong squares and moves, but not a plan that is explained badly. That still needs the owner's eye.
- **A long time without a push.** The new lessons exist only on this computer until the end.

## Left to the builder

- The one-line idea on each card and the exact lesson names.
- Shortening a line, or changing a move that is not theory, as long as the variant stays and the checks pass.
