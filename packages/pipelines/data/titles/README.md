# titles — chess.com titled players → docslite

`collect.py` pulls the public chess.com API into a single
[docslite](https://github.com/hieudoanm/docslite) database
(`chess-titles.docslite`, gitignored — re-fetchable, never commit):

| Endpoint                       | Collection | Document                                               |
| ------------------------------ | ---------- | ------------------------------------------------------ |
| `/pub/titled/<TITLE>`          | `titled`   | `{title, username}` per player                         |
| `/pub/player/<username>`       | `players`  | profile JSON (name, title, country, joined, league, …) |
| `/pub/player/<username>/stats` | `stats`    | `{username, ...}` ratings per time class + records     |

Titles collected: `GM IM FM CM NM WGM WIM WFM WCM WNM`.

## Usage

```bash
./collect.py                    # everything (long — ~100k players)
./collect.py --titles GM IM     # subset
./collect.py --limit 100        # first 100 players per title
./collect.py --db test.docslite # alternate database
```

Requires the `docslite` CLI on `PATH` (`docslite insert-many` does the
writes). Re-runs resume: usernames already in `players` are skipped; the
small `titled` collection is rebuilt each run.

## Inspecting the data

```bash
docslite -d chess-titles.docslite collections
docslite -d chess-titles.docslite count players
docslite -d chess-titles.docslite find players '{"title": "GM"}'
docslite -d chess-titles.docslite studio   # web UI on :7700
```
