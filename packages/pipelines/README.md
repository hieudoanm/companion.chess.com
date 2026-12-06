# pipelines

Data downloaders and model-development pipelines. All Python — `data/`
scripts are `uv run --script` single files; `python/` holds uv projects
(`<name>-pipeline`, src layout, pytest, Makefile), mirroring the
`ploras/packages/pipelines` conventions.

| Path      | Contents                                                         |
| --------- | ---------------------------------------------------------------- |
| `data/`   | `download.py` — chess.com public-API archive fetcher by username |
| `python/` | `chess-arena/` — ONNX-vs-ONNX match series;                      |
| `python/` | `chess-bot/` — player archives → policy model → ONNX bot;        |

Downloaded game archives land in `data/players/<username>/` (gitignored —
re-fetch with `download.py`, never commit).

## Players (2800 Club)

| No. | Name                   | Chess.com username |
| --- | ---------------------- | ------------------ |
| 01  | Magnus Carlsen         | MagnusCarlsen      |
| 02  | Garry Kasparov         | GarryKasparov      |
| 03  | Fabiano Caruana        | FabianoCaruana     |
| 04  | Levon Aronian          | LevonAronian       |
| 05  | Wesley So              | GMWSO              |
| 06  | Shakhriyar Mamedyarov  | Azerichess         |
| 07  | Maxime Vachier-Lagrave | LyonBeast          |
| 08  | Viswanathan Anand      | TheVish            |
| 09  | Vladimir Kramnik       | Kramnik_Vladimir   |
| 10  | Veselin Topalov        | VESELINTOPALOV359  |
| 11  | Hikaru Nakamura        | Hikaru             |
| 12  | Ding Liren             | Grischuk           |
| 13  | Alexander Grischuk     | Grischuk           |
| 14  | Alireza Firouzja       | Firouzja2003       |
| 15  | Arjun Erigaisi         | GHANDEEVAM2003     |
