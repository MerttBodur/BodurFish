"""Writes tests/fixtures/maia-reference.json with the original Maia-3 5M (PyTorch).

Setup (outside the repo):
    pip install torch --index-url https://download.pytorch.org/whl/cpu
    pip install git+https://github.com/CSSLab/maia3@1e13597c42d4858b7cfd7cfdae01e297263364b2
Run:
    python scripts/maia_reference.py

Each position goes through the same path as the maia3-5m UCI engine: `position fen`,
`setoption name Elo`, then `score_moves`. Without --use_uci_history the engine repeats
the current board as all 8 history slots, which is what the ONNX export does too.
With include_time_info off, the only scalar column is clk_ponder (0), and the model
drops it before the first layer.
"""

import json
from pathlib import Path

import chess
import chess.pgn

from maia3.uci import Maia3UCIEngine, parse_args

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "tests" / "fixtures"
OUTPUT = FIXTURES / "maia-reference.json"
LEVELS = (600, 1500, 2600)
TOP = 10

# (file, plies whose position before the move is used); ply 1 is White's first move.
SOURCES = (
    ("opera.pgn", (1, 2, 9, 10, 19, 20, 25, 26)),
    ("special-moves.pgn", tuple(range(2, 16))),
    ("amateur/lichess-7rzcutsf.pgn", (20, 21)),
)


def positions_before(name, plies):
    with open(FIXTURES / name, encoding="utf-8") as handle:
        game = chess.pgn.read_game(handle)
    board = game.board()
    fens = {}
    for ply, move in enumerate(game.mainline_moves(), start=1):
        if ply in plies:
            fens[ply] = board.fen()
        board.push(move)
    missing = set(plies) - set(fens)
    if missing:
        raise SystemExit(f"{name} has no plies {sorted(missing)}")
    return [fens[ply] for ply in plies]


def main():
    engine = Maia3UCIEngine(parse_args(["--model", "maia3-5m", "--device", "cpu", "--multipv", str(TOP)]))
    engine.ensure_model_loaded()
    rows = []
    for name, plies in SOURCES:
        for fen in positions_before(name, plies):
            engine.cmd_position(f"position fen {fen}")
            for elo in LEVELS:
                engine.cmd_setoption(f"setoption name Elo value {elo}")
                _, top_moves = engine.score_moves()
                top = [[item["move"].uci(), round(item["policy"], 6)] for item in top_moves]
                rows.append({"fen": fen, "elo": elo, "top": top})
    OUTPUT.write_text("[\n" + ",\n".join(json.dumps(row) for row in rows) + "\n]\n", encoding="utf-8")
    print(f"wrote {len(rows)} rows to {OUTPUT}")


if __name__ == "__main__":
    main()
