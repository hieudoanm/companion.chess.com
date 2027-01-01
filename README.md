# Chess.com Companion

[![CI](https://github.com/hieudoanm/companion.chess.com/actions/workflows/ci.yaml/badge.svg?branch=master)](https://github.com/hieudoanm/companion.chess.com/actions/workflows/ci.yaml?branch=master)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Topics: `chess`, `browser-extension`, `lichess`, `webextension`, `typescript`,
`vite`

**Chess.com Companion** — an open-source browser extension that replaces
Chess.com premium features with free [Lichess.org](https://lichess.org)
alternatives, injected directly into the Chess.com interface.

Use Chess.com for playing; use Lichess for analysis, training, statistics and
learning.

![Chess.com Companion](assets/branding/png/og.png)

**Live demo:** <https://hieudoanm.github.io/companion.chess.com/>

## Screenshots

![Terminal install and extension behavior](assets/demo/png/terminal.png)

|                                                   |                                                     |
| ------------------------------------------------- | --------------------------------------------------- |
| ![Apps](packages/landing/screenshots/01-apps.png) | ![Posts](packages/landing/screenshots/03-posts.png) |

## Features

- **Premium feature replacement** — detects Chess.com's paid entry points (Gold
  puzzles, Platinum game review, Diamond insights) and offers the free Lichess
  equivalent inline.
- **Context transfer** — extracts FEN/PGN from the current page so Lichess opens
  the exact position or game, not just the homepage.
- **Live player insights** — in online play, the floating widget shows both
  players' last-10 form (W/D/L) and peak rapid, blitz, and bullet ratings from
  the public Chess.com API.
- **SPA-aware** — watches Chess.com's client-side navigation with a
  `MutationObserver` and re-applies replacements on every route change.
- **Resilient selectors** — structural CSS paired with text-regex fallbacks;
  when selectors miss, the feature silently does not render and the host page is
  never broken.
- **Configurable** — per-feature toggles, button vs. navigation strategy,
  new-tab preference, and PGN/FEN transfer control via `chrome.storage.sync`.
- **Two builds** — Manifest V3 for Chrome/Edge and a Manifest V2 build for
  Firefox, from one TypeScript codebase.

## Get Started

### Install the extension

Prebuilt packages are attached to
[GitHub Releases](https://github.com/hieudoanm/companion.chess.com/releases):

```bash
curl -fsSL https://raw.githubusercontent.com/hieudoanm/companion.chess.com/master/scripts/install.sh | sh
```

Or build and load it unpacked:

```bash
cd packages/extensions/browsers
pnpm install
make build        # produces dist/v2 (Firefox/legacy) and dist/v3 (MV3)
make package      # zip + xpi + crx → download/
```

- **Chrome / Edge**: `chrome://extensions` → Developer mode → _Load unpacked_ →
  select `dist/v3`.
- **Firefox**: `about:debugging#/runtime/this-firefox` → _Load Temporary Add-on_
  → select `dist/v2/manifest.json`, or install the packaged `.xpi`.

### Requirements

- Node.js 26 + pnpm 12 (see `.nvmrc` / `packageManager`)
- No backend, no account, no API keys — the extension only links to Lichess

## Feature compatibility

| Chess.com feature                              | Lichess destination    | Context transferred                                             |
| ---------------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| Unlimited Puzzles (Gold)                       | `lichess.org/training` | —                                                               |
| Puzzle Rush (Gold)                             | `lichess.org/storm`    | —                                                               |
| Puzzle Battle (Gold)                           | `lichess.org/racer`    | —                                                               |
| Opening Explorer (Gold)                        | `lichess.org/opening`  | FEN extracted (Lichess explorer has no documented position URL) |
| Endgame Practice (Gold)                        | `lichess.org/practice` | FEN extracted                                                   |
| Game Review / Unlimited Game Review (Platinum) | `lichess.org/analysis` | PGN → `/paste` + clipboard, or FEN → `/analysis/{fen}`          |
| Computer Analysis (Platinum)                   | `lichess.org/analysis` | PGN → `/paste` + clipboard, or FEN → `/analysis/{fen}`          |
| Insights / Advanced Statistics (Diamond)       | `lichess.org/insights` | —                                                               |

Lichess does not provide personalised coaching equivalent to Chess.com Coach;
engine analysis on `lichess.org/analysis` is the supported alternative.

## How it works

- **Detection** — a content script identifies Chess.com page types and premium
  feature entry points, including dynamically rendered SPA content.
- **Replacement** — each feature module declares an anchor spec (CSS + optional
  text regex), a strategy (`button` | `navigation` | `enhancement`), and an
  optional extractor (`fen` | `pgn` | `none`). Mappings live in
  `src/features/<name>/index.ts`.
- **Context transfer** — PGN extraction in
  `src/features/game-review/pgn-extractor.ts`, FEN extraction in
  `src/features/opening-explorer/fen-extractor.ts`; Lichess URLs are built only
  in `src/integrations/lichess/urls.ts` using verified formats
  (`/analysis/{fen}`, `/paste`).
- **Settings** — the in-page floating widget + options page talk to the
  background worker through `@companion.chess.com/browser:*` runtime messages;
  preferences persist in `chrome.storage.sync` under
  `chessComCompanion.settings`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
