# data — chess.com game archives

`download.py` fetches every monthly game archive for a chess.com player via
the public API (`api.chess.com/pub/player/<user>/games/archives`) and writes:

```
players/<username>/
├── archives.json        # archive URL list from the API
├── games-YYYY-MM.pgn    # raw PGN text per month (resumable)
├── games-YYYY-MM.json   # legacy JSON cache (still consumed)
└── games.pgn            # all months concatenated as PGN
```

`players/` is gitignored — archives are re-fetchable, never commit them.

## Usage

```bash
./download.py --player Hikaru               # everything
./download.py --player Hikaru --limit 3     # first 3 months only
./download.py --player Hikaru --out /tmp/x  # custom output dir
```

Existing `games-YYYY-MM.json` files are skipped, so re-runs resume.
