# AGENTS.md — packages/extensions/browsers

**Chess.com Companion** — open-source browser extension (Vite + TypeScript,
MV2 + MV3) that replaces Chess.com premium features with free Lichess.org
alternatives. This file is the agent entry point; the full spec lives in
`docs/`.

## Structure

- `src/background/` — service worker / MV2 background
- `src/content/` — content script: observer, navigation, `dom/selectors.ts`
- `src/features/<name>/` — one module per replacement, aggregated in
  `src/features/index.ts` (each declares `pageTypes`, `anchor`, `lichessPath`,
  `strategy`, `extract`)
- `src/integrations/lichess/` — `urls.ts` (only place Lichess URLs are built),
  `api.ts`, `importer.ts`
- `src/integrations/chess-com/` — public api.chess.com reads for online-play
  player form and peak ratings
- `src/features/floating-widget/` — Shadow DOM in-page controls; there is no
  toolbar popup
- `src/settings/`, `src/shared/`, `src/options/`
- `dist/v2` — Firefox/legacy MV2 build; `dist/v3` — Chromium MV3 build
- `download/` — `chess-com-companion-v{2,3}.{zip,xpi,crx}` artifacts
- `docs/` — spec, architecture, roadmap, commands (index below)

## Commands

```bash
pnpm install
make build          # vite x3 + assemble dist/v2 + dist/v3
make package        # + chess-com-companion-v{2,3}.{zip,xpi,crx}
pnpm run typecheck  # tsc --noEmit (strict, no any)
pnpm run test       # vitest, 80% coverage thresholds
pnpm run lint       # eslint --fix (use lint:check in CI)
pnpm run format     # prettier
```

## Conventions

- Strict TypeScript, no `any`; modular — keep feature logic out of single
  content scripts.
- Tests live in a `__tests__/` directory beside the unit they cover (for example
  `src/features/floating-widget/__tests__/widget.test.ts`).
- Lichess URLs only via `src/integrations/lichess/urls.ts` — verified
  `/analysis/{fen}` format (spaces→`_`, `/` literal) and `/paste` for PGN; do
  not invent URL params or undocumented private APIs.
- PGN extraction in `src/features/game-review/pgn-extractor.ts`, FEN extraction
  in `src/features/opening-explorer/fen-extractor.ts`; other features import
  them.
- Settings persist via `chrome.storage.sync` under `chessComCompanion.settings`;
  options page and floating widget talk to the background worker through
  `chess-com-companion:*` runtime messages.
- Scope restrictions (no account bypass, no gameplay assistance, no backend) and
  feature-mapping rules are contractual — see `docs/spec.md`.
- `web-ext lint` on v3 reports expected Firefox-incompat errors; v2 should stay
  at 0 errors.

## Validation

`pnpm run typecheck` + `pnpm run test` (80% coverage) + `web-ext lint` before
releasing; see `docs/architecture.md` §8 for the test matrix.

## Docs index

| File                   | Covers                                                     |
| ---------------------- | ---------------------------------------------------------- |
| `docs/spec.md`         | Overview, tech stack, feature mapping, settings, UX, scope |
| `docs/architecture.md` | Module architecture, reliability and testing               |
| `docs/roadmap.md`      | Development phases, deliverables, final objective          |
| `docs/commands.md`     | Vite/Makefile build details and feature-mapping internals  |
