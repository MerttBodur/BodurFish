# BodurFish: project design

21 Ara 2026 · @Bodur

## Summary

BodurFish is a free website that reviews your chess games with the strength of an engine and the judgment of a super GM. It keeps the classic move labels and adds what engines leave out: how hard each move was to find, and whether your move followed your opening’s plan.

It is for every chess player, from beginner to master, and it adapts to each player’s rating. After a loss or a missed chance, it should let the player say: “Yeah, I missed a chance, but it was so hard to find.”

Two gaps in today’s engine analysis drive the design:

- **Plans are invisible.** An engine rates the Réti, the King’s Indian Attack or an Indian Game with a number. It never says what the setup is trying to do.
- **Difficulty is invisible.** An engine marks a missed simple recapture and a missed near-impossible quiet move the same way if they cost the same.

## Goals and limits

The first version succeeds if players of different levels trust its badges on their own games and learn something from its comments.

**Goals**

- First of all, review a game: load it, step through it, and see what went wrong and why, with a coach comment on every move.
- Show the classic labels and accuracy score you already know.
- Give every turn a move rating: how strong a player usually needs to be to find a good move there.
- Mark Heroic and Growth moves, both when you find them and when you miss them.
- Recognize your opening plan and judge small deviations from the engine by that plan.
- Suggest a human move beside the engine’s best move, and explain both in plain words.

**Not in the first version**

- Playing against the app, or help during a live game.
- Accounts, payments, a mobile app, or languages other than English.
- Training a new chess model.

**It has failed if**

- It comforts you when you made a real mistake.
- It names a piece, threat or move that is not on the board.
- Heroic shows up so often that it stops meaning anything.

## What a game review looks like

You load a game, and the app shows the board, the move list and a short comment on each key moment. This example is invented, for a 1500 player in a King’s Indian Attack.

| Move | You played | Best move | Label and badge | Move rating | What the app says |
| --- | --- | --- | --- | --- | --- |
| 14 | h4 | c3 | On plan | 1450 | “The engine slightly prefers c3. Your h4 starts the attack this setup is built for.” |
| 18 | Re2 | Nd2 | Mistake + Growth chance | 1840 | “This one is above your level today. The idea to learn: bring your worst piece into play first.” |
| 22 | Rd1 | Kh1 | Miss + Heroic chance | 2900+ | “This was the best move, but I understand why you did not find it.” |
| 27 | Bxh6 | Bxh6 | Brilliant + Growth | 1980 | “You found a sacrifice that players at your level usually miss.” |

Comments appear only on key moments: any badge, and any Inaccuracy or worse. Other moves show their label and rating without text.

The tone is a calm, honest grandmaster: short sentences, no mocking, no false praise. It is the app’s own voice and does not imitate a real player.

## Move types

Every move gets one classic label, and some moves also get a badge. The label says how good the move was. The badge adds the human side.

### Classic labels

Labels depend on expected points lost: the drop in your expected result, where a win is 1 and a draw is 0.5. The cutoffs follow [Chess.com’s published table](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-and-etc).

| Label | Expected points lost, or rule |
| --- | --- |
| Best | 0 |
| Excellent | up to 0.02 |
| Good | 0.02 to 0.05 |
| Inaccuracy | 0.05 to 0.10 |
| Mistake | 0.10 to 0.20 |
| Blunder | more than 0.20 |
| Brilliant | a best or nearly best move that is a sound piece sacrifice |
| Great | the only good move, or one that turns the game |
| Miss | the opponent’s mistake goes unpunished and a winning chance is lost |
| Book | a known opening move |

The accuracy score stays classic too. Badges never raise or lower it.

### Added badges

| Badge | When it appears | If you missed the move |
| --- | --- | --- |
| Heroic | Even a super GM would probably miss the best move, and missing it costs at least 0.05 | “Heroic chance”: you missed something, but it was too hard to blame yourself |
| Growth | The move rating is at least 100 points above your rating, it is not Heroic, and missing it costs at least 0.05 | “Growth chance”: the idea to learn next |
| On plan | Your move serves your opening plan and costs no more than 0.10 | Not used for missed moves |

- **Heroic is not Brilliant.** Brilliant needs a sacrifice. A Heroic move can be a quiet king move that almost nobody sees.
- **Growth moves with you.** As your rating rises, old Growth moves become moves you are expected to find.
- **Far above your level is still Growth.** When the gap is over 400 points, the comment says so instead of calling it your next step.
- **Easy misses get no comfort.** If the move rating is near or below your rating, the comment says you should see this one and shows how.
- **Only your moves get badges and comments.** The opponent’s moves get classic labels.

## Move rating

The move rating is the level at which about half of players would find a good move in that position. It measures difficulty, not quality. A rating of 1840 means a player around 1840 finds it about half the time.

### How it is calculated

1. Stockfish finds the best move and every move within 0.02 expected points of it. These form the **good group**.
2. Maia-3 gives the chance that a player picks each move, at every level from 600 to 2600.
3. The app adds up the chances for the good group at each level and smooths the result so it never falls as the level rises.
4. The move rating is the first level where the total reaches 50%.

Each turn has one rating. Counting the group matters: when three moves are equally good, players split between them, and rating only one would make an easy position look hard.

A move in the good group shows this rating as its own. A weaker move shows the rating of the best move you could have found. A blunder never gets a rating of its own.

### Above 2600

[Maia-3 covers 600 to 2600 on the Lichess blitz scale](https://lichess.org/@/ashtonanderson/blog/announcing-maiachesscom/DWhVq7m0), so it cannot measure super GMs. Harder moves fall into two bands instead of getting an exact number:

- **2600+**: very hard, but a super GM would probably find it. This is Growth.
- **2900+**: a super GM would probably miss it. This is Heroic.

### How Heroic is decided

A small model estimates the chance that a super GM finds the move. It learns from slow games by players rated 2700 or more, looking at positions where one move was clearly best and checking whether they played it. Opening moves are left out, because preparation is not finding.

Its inputs are Maia-3’s chance at 2600, how fast that chance grows with level, how deep Stockfish must search before it prefers the move, and whether the move is quiet or a sacrifice. Heroic starts when the estimated chance is below 25%.

Until that model exists, a temporary rule applies: under 5% at level 2600, and Stockfish needs at least depth 18 to prefer the move. Both numbers are starting guesses to tune.

### Your own rating

Every player sets a rating before the first review, because Growth depends on it.

- **With a Lichess name:** the app reads the blitz rating and uses it directly.
- **With a Chess.com name or a FIDE rating:** those scales do not match Lichess blitz, so the app suggests a converted value that the player can change.
- **With no rating:** the player picks a level from beginner to master, and can adjust it later.
- **Above 2500:** the player gets Heroic badges but no Growth badges, because the app cannot rank moves between 2600 and super GM level.

## Opening plans and human suggestions

When a move fits your plan and costs little, the plan wins. The app shows On plan instead of Inaccuracy and presents the engine’s move as another style.

### The On plan rule

- **Cost up to 0.05:** the classic label stays, and On plan appears beside it.
- **Cost from 0.05 to 0.10:** On plan replaces Inaccuracy. The real cost stays visible.
- **Cost above 0.10, or a Miss:** the classic label stands. The comment may still mention the plan.

Several small costs can add up to a lost position. The review therefore ends the opening with one line: the total your plan moves cost.

### The plan library

The library covers every opening in the open Lichess list, which has [about 3,500 named lines](https://huggingface.co/datasets/Lichess/chess-openings) and is [free to reuse](https://github.com/lichess-org/chess-openings). That list gives names and moves only. It does not explain plans, so the app adds them in two layers:

1. **Names for everything.** Every listed opening is recognized by position, so transpositions work.
2. **Plans by family.** Lines that share an idea share one plan. A line without its own plan uses the plan of the opening it belongs to.

Writing thousands of plans by hand is not realistic, so most are built from real games:

1. Code studies strong players’ games in each opening from the [open Lichess database](https://database.lichess.org/). It counts where pieces usually go, which pawn breaks are played, and where the kings castle.
2. A language model turns those counts into a short plan and may not add anything the counts do not show.
3. The plan is marked **Draft**. The most played openings are checked by hand first and become **Reviewed**.

A system such as the King’s Indian Attack is also matched by where the pieces and pawns stand, because it can arise from many move orders. One finished plan looks like this:

| Field | Example: King’s Indian Attack against a French setup |
| --- | --- |
| Your setup | Knight on f3, bishop on g2, castled short, pawns on g3, d3 and e4 |
| Opponent’s setup | Pawns on e6 and d5, usually c5 |
| Idea | Give Black space in the center, then close it with e5 and attack the king |
| Typical moves | Re1, e5, h4, Nf1 to h2 or e3, Bf4 |
| Watch out for | Black’s queenside pawn advance, and pressure on the e5 pawn |
| Plan ends when | The center opens, or the queens come off |

The first five reviewed plans are King’s Indian Attack, Réti Opening, King’s Indian Defense, Nimzo-Indian and Queen’s Indian. They set the quality standard for the rest. If an opening has too few games to show a clear plan, the app gives its name and says nothing about a plan.

### The human suggestion

Beside the engine’s best move, the app shows a **human pick**: the move that strong humans choose most often among moves costing no more than 0.05. It uses Maia-3 at 2600. While a plan is active, moves that fit the plan come first. If the human pick and the best move are the same, only one is shown.

## Approaches considered

Approach B is the chosen one: code works out the facts, and a language model only puts them into words. All three approaches share Stockfish for move quality and Maia-3 for difficulty.

| Approach | Strength | Weakness |
| --- | --- | --- |
| A. Rules and templates | Never invents anything, free to run | Sounds robotic, only knows what you wrote |
| **B. Language model on checked facts (chosen)** | Sounds human and stays honest | Small cost per game or a weaker local model, and the checker is extra work |
| C. Train a commentary model | Teaches the most machine learning | Needs a lot of annotated games and can still invent things |

B is built in A’s order. Template sentences come first and stay the free default, so the app is complete without a language model. C remains a possible later experiment.

### What already exists

- [Maia’s own site](https://lichess.org/@/ashtonanderson/blog/announcing-maiachesscom/DWhVq7m0) shows Stockfish beside human move chances by rating, and separates natural mistakes from surprising ones.
- [DecodeChess](https://decodechess.com/?p=3595) explains engine moves in plain language, including threats and plans.

This app differs in three ways: it judges your moves by your opening’s plan, it names Heroic and Growth moments, and it brings labels, difficulty and explanation into one review.

## How the parts fit together

Three sources answer three questions about each position, and a judge combines them. The language model is optional, comes last and never decides what is true.

*Diagram: Code decides every fact before a comment is written (How a game becomes a review)*

Your game · PGN file, Lichess or Chess.com name\
Stockfish · How good is each move? · Best move, lines, cost\
Maia-3 · How hard is it to find? · Human move chances by level\
Plan library · What is the setup for? · Idea, typical moves, plan end\
Judge · Labels, move rating, badges, human pick\
Fact sheet · Everything a comment is allowed to say\
Language model · Optional: the player connects a key\
Checker · Rejects claims not in the fact sheet\
Template text · Free default\
Review screen · Board, labels, ratings, comments\
passes\
fails twice\
no key\
labels and\
ratings

### Keeping comments honest

This step matters because language models get chess wrong often. In [a 2026 study](https://arxiv.org/abs/2608.04240), GPT-5.4 without tools made incorrect claims 22% of the time, and smaller open models passed 40%.

1. The fact sheet lists the label, badge, rating, cost, best line, human pick, active plan, and what the move changed on the board.
2. The language model writes at most three sentences and marks which fact supports each one.
3. The checker confirms that every move named is legal in the position or part of a supplied line. It also confirms that every piece stands where the text says, and that each sentence points to a real fact.
4. A failed comment is written once more. If it fails again, the template sentence is used.

### Technology

- **App:** a public website made only of static files, written in TypeScript. All analysis runs in the player’s browser, so there is no server to pay for.
- **Stockfish:** the small single-threaded browser build, [about 1.7 MB](https://libraries.io/npm/stockfish). It needs no special hosting setup.
- **Maia-3:** the 5M model in its [browser version, about 11 MB](https://huggingface.co/bqrio/maia3-onnx). It is a community conversion of the [official model](https://github.com/CSSLab/maia3), so its answers are compared with the original before use.
- **Chess rules and PGN:** a TypeScript chess library in the browser.
- **Storage:** reviews and analyzed positions are saved in the player’s own browser.
- **Plan library:** the Lichess opening list plus one editable text file per plan, looked up by position. Matching needs no RAG, because a position either fits a plan or does not.
- **Offline scripts:** Python programs on the owner’s computer that build draft plans and train the Heroic model. The website only ships their results.
- **Language model:** optional. A player can connect their own key, and the model can be swapped. It receives the fact sheet, never the player’s name.

Left to the builder: the front-end framework and board component, the formula that turns a Stockfish score into expected points, the smoothing method for move ratings, the accuracy formula, and engine time per move.

### Running it as a website

The site is free for players and costs the owner almost nothing, because each player’s own device does the work. More players do not mean a bigger bill.

- **No account and no limits.** Players can review as many games as they like.
- **One small download.** The first visit fetches about 13 MB of engine and model files, then the browser keeps them.
- **The page stays responsive.** Analysis runs in the background with a progress bar. Labels appear first, then ratings, badges and comments.
- **Reviews stay on the device.** Clearing the browser deletes them, so a player can download a review as a PGN file with comments.
- **Free comments sound human too.** Each situation has several template sentences in the app’s voice, so the same words do not repeat within a game.
- **Keys stay private.** A player’s language model key is saved only on their device and sent only to the provider they chose.
- **The small engine is checked.** On 200 test positions, its labels must match those of full Stockfish at least 95% of the time. If they do not, it gets more thinking time.
- **Safe input.** The site accepts only valid standard chess games of up to 300 moves, and rejects anything else with a clear message.

## Build order

The app is built in five stages, and each one leaves you with something you can use. The game review comes first, and the later stages add to it. Its redesign with the coach is done: see [the review screen design](2026-12-23-review-screen-design.md).

| Stage | What you can do after it | It is done when |
| --- | --- | --- |
| 1. Classic review | Load a game and see the board, opening name, classic labels and accuracy | Labels follow the cutoff table on a set of test positions, and special moves such as castling, en passant and promotion work |
| 2. Move rating | See a rating every turn, Growth badges and temporary Heroic badges | Simple recaptures rate low, known hard moves rate high, and equal moves do not inflate the rating |
| 3. Plans | See On plan, the human pick and template comments | Every listed opening is named correctly, including by transposition. The five reviewed plans work first, then a hand check of 50 random draft plans finds no wrong idea |
| 4. Human voice | Connect a language model key and read comments in a natural voice | No false piece, move or threat in 100 comments checked by hand |
| 5. Real Heroic | Trust that Heroic means beyond a super GM | On games the model never saw, super GMs found moves marked Heroic less than 25% of the time |

The site goes public after stage 3, when ratings and plans work. It is ready to open when a full review finishes without errors in current Chrome, Firefox and Safari, on a laptop and on a phone.

The final test is with real players. Ten players from beginner to master each review five of their own games and mark whether they agree with each badge. The target is agreement on at least 80% of them, at every level and not only on average.

Later ideas, in no fixed order: a progress view of Growth moves you now find, practice positions from your missed chances, comments in other languages, a language model paid for by the site if a budget appears, and approach C as an experiment.

## Risks and limits

The biggest risk is a badge that feels wrong, because one bad Heroic makes you doubt the rest.

| Risk | What the design does about it |
| --- | --- |
| Super GM difficulty is an estimate | Shows a band instead of an exact number, and tests it on real super GM games |
| Move ratings come from blitz habits, but slow games give more time to think | Says so in the app. Your slow games may look slightly harder than they were |
| On plan could hide a slow drift into a bad position | Keeps the cost visible and totals it at the end of the opening |
| A plan is wrong or recognized wrongly | Builds plans from real games, marks unchecked ones as Draft, and stays silent unless your setup and the opponent’s both match |
| A comment invents something | Fact sheet, checker and template fallback |
| Analysis takes too long | Shows labels first and adds comments after. The target is labels within two minutes for a 40-move game on an ordinary laptop. Phones may take longer |
| License terms when others use the app | [Maia-3’s code uses the AGPL-3.0 license](https://github.com/CSSLab/maia3), so check its terms, and Stockfish’s, before the site opens. Expect to publish the app’s source code |

## Decisions and open questions

**Decided by the project owner**

- The app is called BodurFish. It is a free public website for every player, and it should cost the owner almost nothing to run.
- English comes first.
- The opening library covers all openings in the open database.
- Heroic means beyond a super GM. Moves above your own level get a separate type.
- Classic labels stay, and the new types are additional.
- The plan wins when the cost is small.
- The move rating shows how hard a move is to find.
- Approach B: a language model on checked facts.

**Proposed in this design, change anything that feels wrong**

- The names Growth, On plan and human pick.
- The numbers: 0.10 as the On plan limit, 25% for Heroic, and 100 points for Growth.
- Games load from PGN files, or from a Lichess or Chess.com name.
- Most plans are built from real games and marked Draft until checked.
- Comments on key moments only, and badges for your moves only.
- No accounts, reviews saved on the player’s device, and an optional language model that uses the player’s own key.

**Open questions**

No question for the owner is open. Two technical points need a quick test.

- [ ] Before stage 1: can a web page load games directly from Lichess and Chess.com by player name? If one of them blocks it, players paste or upload a PGN instead.
- [x] Before stage 2: how fast do Stockfish and Maia-3 run together on an ordinary laptop and phone? The browser version of Maia-3 comes with no speed figures. Maia-3 speed on a laptop is in [docs/speed.md](../docs/speed.md). The timing of a full review (labels, then ratings) and the phone measurement are still pending.
