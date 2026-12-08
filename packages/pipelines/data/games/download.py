#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["requests"]
# ///
"""Download all chess.com game archives for a player.

The public API exposes monthly archives at
https://api.chess.com/pub/player/<user>/games/archives — each entry has a
``/pgn`` endpoint returning that month's games as ready-made PGN text.
Month files already on disk are skipped, so re-running resumes an
interrupted download. Legacy ``games-YYYY-MM.json`` caches from earlier
versions are still consumed when assembling ``games.pgn``.

Usage:
    ./download.py --player Hikaru
    ./download.py --player Hikaru --limit 3
    ./download.py --player Hikaru --out /tmp/hikaru
"""

import argparse
import json
import sys
import time
from pathlib import Path

import requests

HERE = Path(__file__).resolve().parent
API = "https://api.chess.com/pub"
DELAY = 0.5  # seconds between archive requests — stay polite


def fetch(session: requests.Session, url: str) -> requests.Response | None:
    try:
        res = session.get(url, timeout=60)
    except requests.RequestException as e:
        print(f"  ! {url}: {e}", file=sys.stderr)
        return None
    if res.status_code == 404:
        print(f"  ! {url}: not found", file=sys.stderr)
        return None
    if res.status_code == 429:
        retry = int(res.headers.get("Retry-After", "10"))
        print(f"  ! rate limited — sleeping {retry}s", file=sys.stderr)
        time.sleep(retry)
        return fetch(session, url)
    res.raise_for_status()
    return res


def month_from_url(url: str) -> str:
    # .../games/2024/01 -> 2024-01
    return url.rstrip("/").rsplit("/", 2)[-2] + "-" + url.rstrip("/").rsplit("/", 1)[-1]


def month_pgn(path: Path) -> str:
    """Raw PGN text from a month cache — .pgn file or legacy .json."""
    if path.suffix == ".pgn":
        return path.read_text(encoding="utf-8", errors="replace").strip()
    games = json.loads(path.read_text()).get("games", [])
    return "\n\n".join(g["pgn"] for g in games if g.get("pgn"))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--player", required=True, help="chess.com username")
    ap.add_argument("--out", type=Path, default=HERE / "players")
    ap.add_argument("--limit", type=int, default=0, help="max archives (0 = all)")
    args = ap.parse_args()

    session = requests.Session()
    session.headers["User-Agent"] = "chess-com-pipelines/download.py"

    # resolve canonical (lowercase) username — the archives endpoint is
    # case-sensitive and 404s on mixed-case names like "MagnusCarlsen"
    profile = fetch(session, f"{API}/player/{args.player}")
    if profile is None:
        sys.exit(f"player {args.player!r} not found")
    username = profile.json().get("username")
    if not username:
        sys.exit(f"player {args.player!r} not found")
    player_dir = args.out / username
    player_dir.mkdir(parents=True, exist_ok=True)

    listing = fetch(session, f"{API}/player/{username}/games/archives")
    if listing is None:
        sys.exit(f"no archives for {username!r}")
    archives = listing.json().get("archives")
    if not archives:
        sys.exit(f"no archives for {username!r}")
    if args.limit:
        archives = archives[: args.limit]
    print(f"{username}: {len(archives)} monthly archives")

    (player_dir / "archives.json").write_text(
        json.dumps(listing.json(), indent=2) + "\n"
    )

    pgn_months = []
    fetched = skipped = failed = 0
    for url in archives:
        month = month_from_url(url)
        pgn_path = player_dir / f"games-{month}.pgn"
        json_path = player_dir / f"games-{month}.json"
        cache = pgn_path if pgn_path.exists() else json_path
        if cache.exists() and cache.stat().st_size > 2:
            skipped += 1
        else:
            res = fetch(session, url + "/pgn")
            if res is None:
                failed += 1
                continue
            tmp = pgn_path.with_suffix(".part")
            tmp.write_text(res.text, encoding="utf-8")
            tmp.rename(pgn_path)
            fetched += 1
            print(f"  fetched {month}: {pgn_path.stat().st_size} bytes")
            time.sleep(DELAY)

        try:
            text = month_pgn(cache if cache.exists() else pgn_path)
            if text:
                pgn_months.append(text)
        except (json.JSONDecodeError, UnicodeDecodeError):
            pass

    games_pgn = player_dir / "games.pgn"
    games_pgn.write_text("\n\n".join(pgn_months) + "\n")
    n_games = games_pgn.read_text().count("[Event")
    print(
        f"done: {fetched} fetched, {skipped} skipped, {failed} failed "
        f"-> {player_dir} ({n_games} games in games.pgn)"
    )


if __name__ == "__main__":
    main()
