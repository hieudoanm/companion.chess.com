# pipelines

Data downloaders and model-development pipelines. All Python — `data/`
scripts are `uv run --script` single files; `python/` holds uv projects
(`<name>-pipeline`, src layout, pytest, Makefile), mirroring the
`ploras/packages/pipelines` conventions.

| Path      | Contents                                                                                             |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `data/`   | `download.py` — chess.com public-API archive fetcher by username                                     |
| `python/` | `chess-bot/` — player archives → policy model → ONNX bot; `chess-arena/` — ONNX-vs-ONNX match series |

Downloaded game archives land in `data/players/<username>/` (gitignored —
re-fetch with `download.py`, never commit).
