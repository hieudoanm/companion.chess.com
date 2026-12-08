#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["requests"]
# ///
"""Collect chess.com titled-player data into a docslite database.

Uses three public endpoints:

  /pub/titled/<TITLE>          -> {"players": [username, ...]}
  /pub/player/<username>       -> profile (name, title, country, joined, ...)
  /pub/player/<username>/stats -> ratings per time class + records

Documents land in ``chess-titles.docslite`` (docslite CLI on PATH):

  titled    {title, username}            — refreshed wholesale each run
  players   <profile JSON>               — one doc per titled player
  stats     {username, ...stats JSON}    — one doc per titled player

Re-runs resume: usernames already in ``players`` are skipped, so an
interrupted run continues where it left off. The ``titled`` collection is
small (10 requests) and is rebuilt from scratch every run.

Usage:
    ./collect.py                      # all titles, all players
    ./collect.py --titles GM IM       # subset of titles
    ./collect.py --limit 100          # first N players per title
    ./collect.py --db other.docslite
"""

import argparse
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

import requests

HERE = Path(__file__).resolve().parent
API = "https://api.chess.com/pub"
DB = HERE / "chess-titles.docslite"
TITLES = ["GM", "IM", "FM", "CM", "NM", "WGM", "WIM", "WFM", "WCM", "WNM"]
DELAY = 0.4  # seconds between API requests — stay polite
BATCH = 200  # docs per docslite insert-many call


def docslite(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess:
    cmd = ["docslite", "-d", str(DB), *args]
    return subprocess.run(cmd, input=stdin, text=True, capture_output=True)


def insert_many(collection: str, docs: list[dict]) -> None:
    if not docs:
        return
    res = docslite("insert-many", collection, "-", stdin=json.dumps(docs))
    if res.returncode != 0:
        sys.exit(f"docslite insert-many {collection} failed: {res.stderr.strip()}")


def existing_usernames() -> set[str]:
    res = docslite("distinct", "players", "username")
    if res.returncode != 0:
        return set()  # fresh database
    return set(json.loads(res.stdout or "[]"))


def fetch(session: requests.Session, url: str) -> requests.Response | None:
    try:
        res = session.get(url, timeout=60)
    except requests.RequestException as e:
        print(f"  ! {url}: {e}", file=sys.stderr)
        return None
    if res.status_code == 404:
        return None
    if res.status_code == 429:
        retry = int(res.headers.get("Retry-After", "10"))
        print(f"  ! rate limited — sleeping {retry}s", file=sys.stderr)
        time.sleep(retry)
        return fetch(session, url)
    res.raise_for_status()
    return res


def main() -> None:
    global DB
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--titles", nargs="+", default=TITLES, choices=TITLES,
                    help="titles to collect (default: all)")
    ap.add_argument("--limit", type=int, default=0, help="max players per title (0 = all)")
    ap.add_argument("--db", type=Path, default=DB, help="docslite database path")
    ap.add_argument("--delay", type=float, default=DELAY, help="seconds between API requests")
    args = ap.parse_args()
    DB = args.db

    if shutil.which("docslite") is None:
        sys.exit("docslite CLI not found on PATH — https://github.com/hieudoanm/docslite")

    session = requests.Session()
    session.headers["User-Agent"] = "chess-com-pipelines/collect.py"

    # --- titled players -----------------------------------------------------
    titled_docs: list[dict] = []
    usernames: set[str] = set()
    for title in args.titles:
        res = fetch(session, f"{API}/titled/{title}")
        if res is None:
            print(f"  ! titled/{title}: fetch failed", file=sys.stderr)
            continue
        players = res.json().get("players", [])
        if args.limit:
            players = players[: args.limit]
        for username in players:
            titled_docs.append({"title": title, "username": username})
            usernames.add(username.lower())
        print(f"{title}: {len(players)} players")
        time.sleep(args.delay)

    # refresh the small titled collection wholesale
    res = docslite("remove", "titled", "{}")
    if res.returncode != 0:
        sys.exit(f"docslite remove failed: {res.stderr.strip()}")
    for i in range(0, len(titled_docs), BATCH):
        insert_many("titled", titled_docs[i : i + BATCH])
    print(f"titled: {len(titled_docs)} docs")

    # --- profiles + stats ---------------------------------------------------
    done = existing_usernames()
    todo = sorted(usernames - done)
    print(f"players: {len(done)} already collected, {len(todo)} to fetch")

    player_docs: list[dict] = []
    stat_docs: list[dict] = []
    fetched = failed = 0
    for i, username in enumerate(todo, 1):
        profile = fetch(session, f"{API}/player/{username}")
        time.sleep(args.delay)
        if profile is None:
            failed += 1
            continue
        pdata = profile.json()
        player_docs.append(pdata)

        stats = fetch(session, f"{API}/player/{username}/stats")
        time.sleep(args.delay)
        if stats is not None:
            sdata = stats.json()
            sdata["username"] = pdata.get("username", username)
            stat_docs.append(sdata)

        fetched += 1
        if len(player_docs) >= BATCH:
            insert_many("players", player_docs)
            insert_many("stats", stat_docs)
            player_docs, stat_docs = [], []
        if i % 100 == 0:
            print(f"  {i}/{len(todo)} fetched ({failed} failed)")

    insert_many("players", player_docs)
    insert_many("stats", stat_docs)
    print(f"done: {fetched} fetched, {failed} failed")


if __name__ == "__main__":
    main()
