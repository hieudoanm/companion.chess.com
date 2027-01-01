# AGENTS.md — packages/extensions/browsers

**Chess.com Companion** — open-source browser extension (Vite + TypeScript,
MV2 + MV3) that replaces Chess.com premium features with free Lichess.org
alternatives. The Safari wrapper is Swift/Xcode. This file is the agent entry
point and the normative spec; product-level documentation lives in the
repository-root `docs/` series.

Core philosophy: use Chess.com for playing chess; use Lichess for analysis,
training, statistics and learning. Replace paid workflows with free alternatives
wherever a strong functional match exists, integrated seamlessly into the
existing Chess.com interface — this is not a simple PGN importer.

## Structure

- `typescript/` — WebExtension package, Vite builds, tests and manifests
- `typescript/src/background/` — service worker / MV2 background
- `typescript/src/content/` — content script: observer, navigation,
  `dom/selectors.ts`
- `typescript/src/features/<name>/` — one module per replacement, aggregated in
  `typescript/src/features/index.ts` (each declares `pageTypes`, `anchor`,
  `lichessPath`, `strategy`, `extract`)
- `typescript/src/integrations/lichess/` — `urls.ts` (only place Lichess URLs
  are built), `api.ts`, `importer.ts`
- `typescript/src/integrations/chess-com/` — public api.chess.com reads for
  online-play player form and peak ratings
- `typescript/src/features/floating-widget/` — Shadow DOM in-page controls;
  there is no toolbar popup
- `typescript/src/{settings,shared,options}/`
- `swift/` — SwiftUI host app, Safari web-extension handler and Xcode project
- `swift/Resources/` — generated copy of `typescript/dist/v3`; do not edit it
- `download/` — final shared artifacts:
  `@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}` plus Safari zip

Dependency direction is artifact-based:
`typescript/src → typescript/dist/v3 → swift/Resources → Safari .appex/.app`.

## Commands

Run from `packages/extensions/browsers`:

```bash
make build          # TypeScript vite x3 + assemble typescript/dist/v2 + dist/v3
make package        # + download/@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}
make safari         # refresh TypeScript build, copy to swift/Resources, xcodebuild
```

The TypeScript build is Vite (not raw tsc): `ENTRY=content|background` produce
IIFE bundles, the default entry builds the options page into `.build/ui/`.
`make build` assembles both variants; the root Makefile delegates into
`typescript/` and `swift/`.

TypeScript package commands (run inside `typescript/` or through the root
Makefile delegates):

```bash
pnpm install
pnpm run typecheck  # tsc --noEmit (strict, no any)
pnpm run test       # vitest, 80% coverage thresholds
pnpm run lint       # eslint --fix (use lint:check in CI)
pnpm run format     # prettier
```

## Conventions

- Strict TypeScript, no `any`; modular — keep feature logic out of single
  content scripts. No unnecessary dependencies; no backend.
- Tests live in a `__tests__/` directory beside the unit they cover (for example
  `typescript/src/features/floating-widget/__tests__/widget.test.ts`).
- Lichess URLs only via `typescript/src/integrations/lichess/urls.ts` — verified
  `/analysis/{fen}` format (spaces→`_`, `/` literal) and `/paste` for PGN; do
  not invent URL params or undocumented private APIs.
- Feature mappings live in `typescript/src/features/<name>/index.ts`; each
  declares `pageTypes`, an `anchor` spec (CSS + optional text regex — see
  `typescript/src/content/dom/selectors.ts`), a `lichessPath`, a `strategy`
  (`button` | `navigation` | `enhancement`) and an optional `extract` mode
  (`fen` | `pgn` | `none`).
- PGN extraction in `typescript/src/features/game-review/pgn-extractor.ts`, FEN
  extraction in `typescript/src/features/opening-explorer/fen-extractor.ts`;
  other features import them for context transfer.
- Settings persist via `chrome.storage.sync` under `chessComCompanion.settings`;
  options page and floating widget talk to the background worker through
  `@companion.chess.com/browser:*` runtime messages.
- `typescript/dist/v3` is the Chromium MV3 build; `typescript/dist/v2` is the
  Firefox/legacy MV2 build. `web-ext lint` on v3 reports expected
  Firefox-incompat errors; v2 should stay at 0 errors.
- Swift packaging consumes only `typescript/dist/v3`. Do not make Xcode depend
  on TypeScript sources, and do not edit generated `swift/Resources` files.

## Product contract

These rules are contractual — do not violate them when extending the extension.

**Scope restrictions — never implement:**

- Chess.com account bypasses or subscription circumvention.
- Automated gameplay or move assistance during live games.
- Unrelated cosmetic modifications of Chess.com.
- Features without a meaningful Lichess equivalent.
- An alternative video course library.
- A new chess engine when Stockfish already meets the requirement.
- A backend service unless genuinely necessary.

Do not claim to replace a paid feature unless the alternative has been verified.

**Feature replacement rules:**

- Only implement features with strong functional equivalents; preserve access to
  original Chess.com features where no meaningful alternative exists.
- Three strategies: `button` (replace the Chess.com button), `navigation`
  (intercept and redirect), `enhancement` (inject additional actions without
  removing existing functionality). Preserve the original interface wherever
  possible.
- Never redirect users to the Lichess homepage indiscriminately — extract
  context (FEN, PGN, move sequence, result, player names, game id) and build the
  most specific destination. Provide a fallback when extraction fails.
- Do not claim Lichess provides personalised coaching equivalent to Chess.com
  Coach; engine analysis on `lichess.org/analysis` is the supported alternative.
- Use official Lichess APIs and documented URL formats only.

**UX requirements:**

- Preserve Chess.com's visual hierarchy; replacement buttons must look native.
- Clearly indicate when an action opens Lichess; avoid excessive notifications.
- Keyboard accessibility; light and dark interfaces; never obstruct gameplay.
- When selectors miss, the feature silently does not render — the extension must
  never break the host page.

## Validation

`(cd typescript && pnpm run typecheck && pnpm run test)` (80% coverage) +
`web-ext lint` before releasing. Run `make package` and, on macOS, `make safari`
before publishing artifacts.

Tests must cover: page detection, feature mapping, PGN/FEN extraction, Lichess
URL construction, settings persistence, dynamic DOM replacement, SPA navigation,
duplicate-button prevention and fallback behaviour. Do not assume selectors are
stable — isolate and document them in `content/dom/selectors.ts`.
