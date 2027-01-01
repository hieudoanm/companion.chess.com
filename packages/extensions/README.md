# packages/extensions — Chess.com Companion browser extension

`@companion.chess.com/browser` — open-source browser extension that replaces
Chess.com premium features with free Lichess.org alternatives. Vite +
TypeScript, MV2 + MV3 from one sourcebase. See `browsers/AGENTS.md` for the full
spec.

## Features

One module per premium replacement under `browsers/typescript/src/features/`,
aggregated in `browsers/typescript/src/features/index.ts` (each declares
`pageTypes`, `anchor`, `lichessPath`, `strategy`, `extract`):

- `puzzles`, `puzzle-rush`, `puzzle-battle` — Lichess puzzle training
- `game-review` — PGN extraction → Lichess analysis
- `opening-explorer` — FEN extraction → Lichess opening explorer
- `analysis`, `endgame`, `insights` — board analysis and stats replacements

## Layout

- `browsers/typescript/src/background/` — service worker / MV2 background
- `browsers/typescript/src/content/` — content script: observer, navigation,
  `dom/selectors.ts`
- `browsers/typescript/src/integrations/lichess/` — `urls.ts` (only place
  Lichess URLs are built), `api.ts`, `importer.ts`
- `browsers/typescript/src/integrations/chess-com/` — public Chess.com API
  player form and peak-rating reads for online play
- `browsers/typescript/src/features/floating-widget/` — in-page Shadow DOM
  controls
- `browsers/typescript/src/{settings,options,shared}/`
- `browsers/typescript/dist/v2` (Firefox/legacy MV2) +
  `browsers/typescript/dist/v3` (Chromium MV3)
- `browsers/swift/` — Swift/Xcode Safari wrapper consuming only the generated
  MV3 artifact
- `browsers/download/` — `@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}`
  artifacts

## Commands

Run inside `browsers/`:

```bash
pnpm install
make build          # vite x3 + assemble typescript/dist/v2 + typescript/dist/v3
make package        # + download/@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}
make safari         # macOS Swift/Xcode wrapper package
make typecheck && make test-coverage  # strict TS, 80% coverage thresholds
make lint-check     # eslint without --fix (CI)
```

## Conventions

- Strict TypeScript, no `any`; feature logic stays in
  `typescript/src/features/<name>/`, never inlined in content scripts.
- Lichess URLs only via `typescript/src/integrations/lichess/urls.ts` — verified
  `/analysis/{fen}` and `/paste` formats; no invented params or private APIs.
- PGN/FEN extractors (`game-review/pgn-extractor.ts`,
  `opening-explorer/fen-extractor.ts`) are shared — other features import them.
- Settings persist via `chrome.storage.sync` under `chessComCompanion.settings`;
  the floating widget and options page talk to the background through
  `@companion.chess.com/browser:*` messages.
- Scope restrictions (no account bypass, no gameplay assistance, no backend) are
  contractual — see `browsers/AGENTS.md` § Product contract.
