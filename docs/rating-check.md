# Rating check

The stage 2 done test: simple recaptures rate low, known hard moves rate high, and equal moves do not inflate the
rating. Run with `npm run check:rating` (slow). Engine: Stockfish 19 lite, single-threaded (the browser build),
400,000 nodes per position. Human model: Maia-3 (`maia3-5m.fp16.onnx`) in
onnxruntime-node. Each position is rated with `rateTurn`, with the engine's best move as the played move.
In medians and limits, `2600+` counts as 2600 and `2900+` as 2900.

## Gates

| Gate | Rule | Result | Pass |
| --- | --- | --- | --- |
| Simple recaptures | each 1000 or less | highest 620 | pass |
| Equal moves | each no higher than with only the best move as good | 600 vs 600; 620 vs 620 | pass |
| Easy puzzles | median 1400 or less | median 650 | pass |
| Hard puzzles | median at least 2200, none below 1600 | median 1295, lowest 600 | **FAIL** |
| Heroic is rare | Heroic on at most 2% of moves outside the book | 0 of 218 (0.0%) | pass |

## Simple recaptures

| Position | Engine's best | Move rating | Heroic |
| --- | --- | --- | --- |
| 1. e4 d5 2. exd5 | Nf6 | ≤600 |  |
| 1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nxd4 | Qxd4 | ≤600 |  |
| 1. e4 c5 2. Nf3 d6 3. d4 cxd4 | Nxd4 | ≤600 |  |
| 1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. a3 Bxc3+ | bxc3 | ≤600 |  |
| 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 | dxc6 | 620 |  |

## Equal moves

"Only the best move as good" is the rating from Maia-3's chances for the engine's best move alone, smoothed
and checked for Heroic the same way.

| Position | Engine lines (expected points) | Move rating | Only the best move as good | Pass |
| --- | --- | --- | --- | --- |
| 1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. a3 Bxc3+ | bxc3 0.516, Bd2 0.072 | ≤600 | ≤600 | pass |
| 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 | dxc6 0.491, bxc6 0.448 | 620 | 620 | pass |

## Easy puzzles

From the Lichess puzzle database (CC0), picked by `scripts/pick-puzzles.mjs`.

| Puzzle | Puzzle rating | Solution | Engine's best | Move rating | Heroic |
| --- | --- | --- | --- | --- | --- |
| [0042j](https://lichess.org/training/0042j) | 548 | Qxd8+ | Qxd8+ | 1480 |  |
| [005N7](https://lichess.org/training/005N7) | 680 | Rxa8+ | Rxa8+ | ≤600 |  |
| [008GK](https://lichess.org/training/008GK) | 651 | Rf8+ | Rf8+ | 670 |  |
| [008P4](https://lichess.org/training/008P4) | 687 | Nb3+ | Nb3+ | 780 |  |
| [00CtS](https://lichess.org/training/00CtS) | 993 | Qh8+ | Qh8+ | 820 |  |
| [00EBZ](https://lichess.org/training/00EBZ) | 818 | Qe1+ | Qe1+ | ≤600 |  |
| [00FON](https://lichess.org/training/00FON) | 911 | b3 | b3 | ≤600 |  |
| [00HEx](https://lichess.org/training/00HEx) | 906 | Rxd1+ | Rxd1+ | ≤600 |  |
| [00Htd](https://lichess.org/training/00Htd) | 943 | Bxc3+ | Bxc3+ | 1290 |  |
| [00KMV](https://lichess.org/training/00KMV) | 896 | Qh8+ | Qh8+ | 630 |  |

## Hard puzzles

| Puzzle | Puzzle rating | Solution | Engine's best | Move rating | Heroic |
| --- | --- | --- | --- | --- | --- |
| [005yO](https://lichess.org/training/005yO) | 2969 | Ba3+ | Ba3+ | 1490 |  |
| [00RPk](https://lichess.org/training/00RPk) | 2700 | Kd4 | Kd4 | 960 |  |
| [00WzB](https://lichess.org/training/00WzB) | 2715 | Ba8 | Ba8 | 2600+ |  |
| [00tlr](https://lichess.org/training/00tlr) | 2818 | h4 | h4 | 2600+ |  |
| [01dm7](https://lichess.org/training/01dm7) | 2786 | Ne7 | Ne7 | 2600+ |  |
| [01mBE](https://lichess.org/training/01mBE) | 2750 | e5 | e3 | ≤600 |  |
| [01ti6](https://lichess.org/training/01ti6) | 2831 | exd4 | exd4 | ≤600 |  |
| [02ti8](https://lichess.org/training/02ti8) | 2729 | Rf4 | Rf4 | 2600+ |  |
| [02yET](https://lichess.org/training/02yET) | 2735 | Bxc5 | Bxc5 | 1010 |  |
| [03PVp](https://lichess.org/training/03PVp) | 2783 | Ne3 | Ne3 | 1100 |  |

## Check games

The engine check's games, both sides, in order until at least 200 moves outside the book.

| Measure | Result |
| --- | --- |
| Moves outside the book | 218 |
| Heroic | 0 (0.0%) |
| Growth for a player rated 1500 | 43 (19.7%) |

### manos68 vs jtkjtkful

| Move | Label | Move rating | Heroic | Growth at 1500 |
| --- | --- | --- | --- | --- |
| 1. d4 | Book | ≤600 |  |  |
| 1... c5 | Book | ≤600 |  |  |
| 2. c4 | Book | 2240 |  |  |
| 2... d6 | Inaccuracy | 990 |  |  |
| 3. Bf4 | Mistake | 2230 |  | Growth chance |
| 3... g6 | Mistake | 1040 |  |  |
| 4. Nf3 | Inaccuracy | 2600+ |  | Growth chance |
| 4... Bh6 | Mistake | 1280 |  |  |
| 5. Bxh6 | Best | 1300 |  |  |
| 5... Nxh6 | Best | ≤600 |  |  |
| 6. Nc3 | Best | 2460 |  |  |
| 6... Nf5 | Good | 1420 |  |  |
| 7. d5 | Excellent | 690 |  |  |
| 7... O-O | Good | 2600+ |  |  |
| 8. e4 | Excellent | ≤600 |  |  |
| 8... Nd4 | Mistake | 1460 |  |  |
| 9. Bd3 | Miss | ≤600 |  |  |
| 9... Bd7 | Mistake | 1970 |  | Growth chance |
| 10. O-O | Inaccuracy | 2600+ |  | Growth chance |
| 10... a6 | Mistake | 2220 |  | Growth chance |
| 11. Ng5 | Mistake | 870 |  |  |
| 11... h5 | Mistake | 2600+ |  | Growth chance |
| 12. Re1 | Mistake | 1980 |  | Growth chance |
| 12... e6 | Inaccuracy | 2600+ |  | Growth chance |
| 13. dxe6 | Inaccuracy | 2600+ |  | Growth chance |
| 13... Nxe6 | Mistake | ≤600 |  |  |
| 14. Nxe6 | Best | 740 |  |  |
| 14... Bxe6 | Best | ≤600 |  |  |
| 15. Nd5 | Mistake | 2600+ |  | Growth chance |
| 15... h4 | Inaccuracy | 2600+ |  | Growth chance |
| 16. h3 | Inaccuracy | 2600+ |  | Growth chance |
| 16... Bxh3 | Blunder | 2600+ |  | Growth chance |
| 17. gxh3 | Best | ≤600 |  |  |
| 17... Qg5+ | Excellent | ≤600 |  |  |
| 18. Kf1 | Inaccuracy | 2600+ |  | Growth chance |
| 18... Nd7 | Excellent | ≤600 |  |  |
| 19. Qa4 | Good | 1060 |  |  |
| 19... Nf6 | Best | ≤600 |  |  |
| 20. Ne7+ | Good | 1000 |  |  |
| 20... Kh8 | Excellent | ≤600 |  |  |
| 21. f3 | Blunder | 1400 |  |  |
| 21... Qg3 | Best | ≤600 |  |  |
| 22. Ke2 | Excellent | 1760 |  | Growth |
| 22... Qxh3 | Good | 970 |  |  |
| 23. Rh1 | Inaccuracy | 2600+ |  | Growth chance |
| 23... Qg2+ | Great | 2600+ |  |  |
| 24. Ke3 | Great | 2600+ |  | Growth chance |
| 24... h3 | Blunder | 2160 |  | Growth chance |
| 25. Qd1 | Miss | 1240 |  |  |
| 25... Rae8 | Good | 2600+ |  |  |
| 26. Bf1 | Blunder | 1340 |  |  |
| 26... Ng4+ | Inaccuracy | ≤600 |  |  |
| 27. Kd3 | Inaccuracy | 1010 |  |  |
| 27... Ne5+ | Excellent | ≤600 |  |  |
| 28. Kc3 | Best | ≤600 |  |  |
| 28... Qg3 | Blunder | ≤600 |  |  |
| 29. Rxh3+ | Great | 970 |  |  |
| 29... Qxh3 | Best | ≤600 |  |  |
| 30. Bxh3 | Best | ≤600 |  |  |
| 30... Rxe7 | Best | ≤600 |  |  |
| 31. Qxd6 | Best | 1910 |  |  |
| 31... Nc6 | Inaccuracy | 610 |  |  |
| 32. Rh1 | Inaccuracy | 2600+ |  | Growth chance |
| 32... Rd8 | Mistake | 1340 |  |  |
| 33. Qxc5 | Mistake | 2600+ |  | Growth chance |
| 33... a5 | Excellent | 1070 |  |  |
| 34. Bd7+ | Best | 870 |  |  |
| 34... Kg7 | Best | ≤600 |  |  |
| 35. Bxc6 | Best | 670 |  |  |
| 35... Rc7 | Good | 2600+ |  |  |
| 36. Qe5+ | Best | 830 |  |  |
| 36... f6 | Best | ≤600 |  |  |
| 37. Qxc7+ | Best | ≤600 |  |  |

### adamsrj vs hamiakaz

| Move | Label | Move rating | Heroic | Growth at 1500 |
| --- | --- | --- | --- | --- |
| 1. d4 | Book | ≤600 |  |  |
| 1... e5 | Book | ≤600 |  |  |
| 2. dxe5 | Book | ≤600 |  |  |
| 2... d6 | Book | 920 |  |  |
| 3. exd6 | Good | 2270 |  |  |
| 3... Bxd6 | Best | 820 |  |  |
| 4. Nf3 | Good | 2600+ |  |  |
| 4... Nf6 | Best | 2600+ |  |  |
| 5. Nc3 | Best | ≤600 |  |  |
| 5... O-O | Good | 2600+ |  |  |
| 6. a3 | Good | 1710 |  |  |
| 6... Nc6 | Excellent | ≤600 |  |  |
| 7. e3 | Good | 1760 |  |  |
| 7... a6 | Best | 2600+ |  |  |
| 8. Be2 | Best | ≤600 |  |  |
| 8... h6 | Best | ≤600 |  |  |
| 9. O-O | Best | ≤600 |  |  |
| 9... Ne5 | Inaccuracy | 2020 |  | Growth chance |
| 10. Bd2 | Inaccuracy | 2600+ |  | Growth chance |
| 10... Nxf3+ | Excellent | 2600+ |  |  |
| 11. Bxf3 | Best | ≤600 |  |  |
| 11... Be5 | Best | 750 |  |  |
| 12. Rc1 | Good | 2190 |  |  |
| 12... c6 | Excellent | 1180 |  |  |
| 13. Qe2 | Excellent | 1990 |  |  |
| 13... Qd6 | Good | 1400 |  |  |
| 14. Rfd1 | Inaccuracy | 1330 |  |  |
| 14... Bxh2+ | Best | 1140 |  |  |
| 15. Kh1 | Best | ≤600 |  |  |
| 15... Be5 | Great | 2210 |  | Growth |
| 16. e4 | Inaccuracy | 2600+ |  | Growth chance |
| 16... Bxc3 | Mistake | 1240 |  |  |
| 17. Bxc3 | Best | ≤600 |  |  |
| 17... Qe6 | Inaccuracy | 2080 |  | Growth chance |
| 18. Rd3 | Best | 2600+ |  |  |
| 18... Bd7 | Blunder | 2600+ |  | Growth chance |
| 19. Rcd1 | Mistake | 2600+ |  | Growth chance |
| 19... Rad8 | Mistake | 2600+ |  | Growth chance |
| 20. Bxf6 | Best | 1880 |  |  |
| 20... gxf6 | Good | ≤600 |  |  |
| 21. Rd6 | Excellent | 1440 |  |  |
| 21... Qe7 | Excellent | ≤600 |  |  |
| 22. R1d2 | Blunder | 2600+ |  | Growth chance |
| 22... Be6 | Good | 2600+ |  |  |
| 23. Rxd8 | Good | 2600+ |  |  |
| 23... Rxd8 | Best | ≤600 |  |  |
| 24. Rxd8+ | Best | ≤600 |  |  |
| 24... Qxd8 | Best | ≤600 |  |  |
| 25. c4 | Inaccuracy | 880 |  |  |
| 25... Qd4 | Best | 1500 |  |  |
| 26. c5 | Good | 1000 |  |  |
| 26... Qxc5 | Best | 690 |  |  |
| 27. Qd2 | Good | 2600+ |  |  |
| 27... f5 | Mistake | 1270 |  |  |
| 28. exf5 | Excellent | ≤600 |  |  |
| 28... Bxf5 | Excellent | ≤600 |  |  |
| 29. Qxh6 | Good | 2600+ |  |  |
| 29... Bg6 | Good | 2600+ |  |  |
| 30. Be4 | Blunder | 2190 |  | Growth chance |
| 30... Bxe4 | Great | 630 |  |  |
| 31. Qh4 | Excellent | ≤600 |  |  |
| 31... Bg6 | Best | 620 |  |  |
| 32. Qd8+ | Excellent | ≤600 |  |  |
| 32... Kg7 | Excellent | ≤600 |  |  |
| 33. Qc7 | Good | 1710 |  |  |
| 33... b5 | Good | ≤600 |  |  |
| 34. b4 | Best | 2010 |  |  |
| 34... Qc1+ | Excellent | ≤600 |  |  |
| 35. Kh2 | Best | ≤600 |  |  |
| 35... Qxa3 | Best | 2600+ |  |  |
| 36. Qe5+ | Best | 1610 |  |  |
| 36... Kg8 | Excellent | ≤600 |  |  |
| 37. Qe8+ | Best | ≤600 |  |  |
| 37... Kg7 | Excellent | ≤600 |  |  |
| 38. Qxc6 | Good | 1060 |  |  |
| 38... Qxb4 | Best | ≤600 |  |  |
| 39. Qxa6 | Best | ≤600 |  |  |
| 39... Qh4+ | Best | 650 |  |  |
| 40. Kg1 | Best | ≤600 |  |  |
| 40... b4 | Best | ≤600 |  |  |
| 41. Qa1+ | Excellent | ≤600 |  |  |
| 41... Qf6 | Best | ≤600 |  |  |
| 42. Qa4 | Best | 1710 |  | Growth |
| 42... Qc3 | Best | 670 |  |  |
| 43. f3 | Inaccuracy | 2600+ |  | Growth chance |
| 43... b3 | Best | ≤600 |  |  |
| 44. Qa3 | Best | ≤600 |  |  |
| 44... Qc2 | Inaccuracy | 2600+ |  | Growth chance |
| 45. Kh2 | Inaccuracy | 2600+ |  | Growth chance |
| 45... b2 | Best | ≤600 |  |  |

### Abd0 vs Killi

| Move | Label | Move rating | Heroic | Growth at 1500 |
| --- | --- | --- | --- | --- |
| 1. e4 | Book | ≤600 |  |  |
| 1... e5 | Book | ≤600 |  |  |
| 2. Nf3 | Book | 920 |  |  |
| 2... Nc6 | Book | 1320 |  |  |
| 3. Bb5 | Book | ≤600 |  |  |
| 3... Nge7 | Book | ≤600 |  |  |
| 4. Nc3 | Book | 910 |  |  |
| 4... h6 | Good | ≤600 |  |  |
| 5. Nd5 | Inaccuracy | 2600+ |  | Growth chance |
| 5... a6 | Good | ≤600 |  |  |
| 6. Ba4 | Excellent | 1750 |  | Growth |
| 6... b5 | Excellent | ≤600 |  |  |
| 7. Bb3 | Best | ≤600 |  |  |
| 7... Ng6 | Excellent | ≤600 |  |  |
| 8. c4 | Mistake | 2600+ |  | Growth chance |
| 8... b4 | Mistake | 2340 |  | Growth chance |
| 9. Ba4 | Inaccuracy | 2600+ |  | Growth chance |
| 9... Nd4 | Good | 1890 |  |  |
| 10. O-O | Good | 1050 |  |  |
| 10... c6 | Excellent | 640 |  |  |
| 11. Ne3 | Great | 2600+ |  | Growth |
| 11... a5 | Inaccuracy | 900 |  |  |
| 12. Nxd4 | Best | 800 |  |  |
| 12... exd4 | Best | ≤600 |  |  |
| 13. Nf5 | Best | 610 |  |  |
| 13... Ba6 | Inaccuracy | 2600+ |  | Growth chance |
| 14. Nxd4 | Inaccuracy | 1600 |  | Growth chance |
| 14... Bxc4 | Mistake | 2600+ |  | Growth chance |
| 15. Nxc6 | Miss | 1140 |  |  |
| 15... Bxf1 | Blunder | ≤600 |  |  |
| 16. Nxd8 | Great | ≤600 |  |  |
| 16... Bxg2 | Good | 2090 |  |  |
| 17. Nxf7 | Brilliant | 2190 |  |  |
| 17... Bxe4 | Good | ≤600 |  |  |
| 18. Qe2 | Good | ≤600 |  |  |
| 18... Kxf7 | Best | ≤600 |  |  |
| 19. Qxe4 | Best | ≤600 |  |  |
| 19... Kg8 | Excellent | ≤600 |  |  |
| 20. Qxa8 | Best | ≤600 |  |  |
| 20... Kh7 | Best | ≤600 |  |  |
| 21. Qe4 | Best | ≤600 |  |  |
| 21... d5 | Best | ≤600 |  |  |
| 22. Qxd5 | Best | ≤600 |  |  |
| 22... Be7 | Best | ≤600 |  |  |
| 23. d3 | Excellent | ≤600 |  |  |
| 23... Rf8 | Best | ≤600 |  |  |
| 24. Bb3 | Excellent | ≤600 |  |  |
| 24... Nf4 | Excellent | ≤600 |  |  |
| 25. Qe4+ | Best | ≤600 |  |  |
| 25... Ng6 | Best | ≤600 |  |  |
| 26. Be3 | Best | 880 |  |  |
| 26... Bh4 | Best | ≤600 |  |  |
| 27. Rf1 | Best | ≤600 |  |  |
| 27... Bf6 | Best | ≤600 |  |  |
| 28. Bd4 | Inaccuracy | ≤600 |  |  |
| 28... Bh4 | Inaccuracy | 790 |  |  |
| 29. f4 | Best | 610 |  |  |
| 29... Bd8 | Best | 1610 |  |  |
| 30. f5 | Best | ≤600 |  |  |
| 30... Ne7 | Best | ≤600 |  |  |
| 31. f6+ | Best | ≤600 |  |  |
| 31... Ng6 | Best | ≤600 |  |  |
| 32. fxg7 | Best | ≤600 |  |  |
| 32... Rxf1+ | Best | ≤600 |  |  |
| 33. Kxf1 | Best | ≤600 |  |  |
| 33... h5 | Best | ≤600 |  |  |
| 34. g8=Q+ | Best | ≤600 |  |  |
| 34... Kh6 | Best | ≤600 |  |  |
| 35. Qexg6# | Best | ≤600 |  |  |
