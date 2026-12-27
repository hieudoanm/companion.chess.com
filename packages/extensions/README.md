# packages/extensions — Chess.com Companion browser extension

`chess-com-companion` — open-source browser extension that replaces Chess.com
premium features with free Lichess.org alternatives. Vite + TypeScript, MV2 +
MV3 from one sourcebase. See `browsers/AGENTS.md` and `browsers/docs/` for the
full spec.

## Features

One module per premium replacement under `src/features/`, aggregated in
`src/features/index.ts` (each declares `pageTypes`, `anchor`, `lichessPath`,
`strategy`, `extract`):

- `puzzles`, `puzzle-rush`, `puzzle-battle` — Lichess puzzle training
- `game-review` — PGN extraction → Lichess analysis
- `opening-explorer` — FEN extraction → Lichess opening explorer
- `analysis`, `endgame`, `insights` — board analysis and stats replacements

## Layout

- `browsers/src/background/` — service worker / MV2 background
- `browsers/src/content/` — content script: observer, navigation,
  `dom/selectors.ts`
- `browsers/src/integrations/lichess/` — `urls.ts` (only place Lichess URLs are
  built), `api.ts`, `importer.ts`
- `browsers/src/integrations/chess-com/` — public Chess.com API player form and
  peak-rating reads for online play
- `browsers/src/features/floating-widget/` — in-page Shadow DOM controls
- `browsers/src/{settings,options,shared}/`
- `browsers/dist/v2` (Firefox/legacy MV2) + `dist/v3` (Chromium MV3);
  `download/` — `chess-com-companion-v{2,3}.{zip,xpi,crx}` artifacts

## Commands

Run inside `browsers/`:

```bash
pnpm install
make build          # vite x3 + assemble dist/v2 + dist/v3
make package        # + download/chess-com-companion-v{2,3}.{zip,xpi,crx}
pnpm run typecheck && pnpm run test   # strict TS, 80% coverage thresholds
pnpm run lint:check # eslint without --fix (CI)
```

## Conventions

- Strict TypeScript, no `any`; feature logic stays in `src/features/<name>/`,
  never inlined in content scripts.
- Lichess URLs only via `src/integrations/lichess/urls.ts` — verified
  `/analysis/{fen}` and `/paste` formats; no invented params or private APIs.
- PGN/FEN extractors (`game-review/pgn-extractor.ts`,
  `opening-explorer/fen-extractor.ts`) are shared — other features import them.
- Settings persist via `chrome.storage.sync` under `chessComCompanion.settings`;
  the floating widget and options page talk to the background through
  `chess-com-companion:*` messages.
- Scope restrictions (no account bypass, no gameplay assistance, no backend) are
  contractual — see `docs/spec.md`.
