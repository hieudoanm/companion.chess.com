# Chess.com Companion

A browser extension that replaces Chess.com premium features with free
[Lichess.org](https://lichess.org) alternatives. Use Chess.com for playing; use
Lichess for analysis, training, statistics and learning.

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

## Install

### Development (load unpacked)

```bash
pnpm install
make build        # produces typescript/dist/v2 (Firefox/legacy) and typescript/dist/v3 (MV3)
```

- **Chrome / Edge**: `chrome://extensions` → Developer mode → _Load unpacked_ →
  select `typescript/dist/v3`.
- **Firefox**: `about:debugging#/runtime/this-firefox` → _Load Temporary Add-on_
  → select `typescript/dist/v2/manifest.json` (temporary) or package `.xpi` for
  a permanent install.

### Packaged builds

```bash
make package      # zip + xpi + crx → download/
```

Artifacts: `@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}` in `download/`.

## Develop

```bash
pnpm install
make typecheck       # tsc --noEmit (strict, no any)
make test            # vitest
make test-coverage   # vitest, 80% coverage thresholds
make lint            # eslint --fix
make format          # prettier
make build           # full TypeScript build + assemble
make safari          # macOS: package the Swift/Safari wrapper
```

### Layout

```
typescript/
  Makefile               MV2/MV3 build + zip/xpi/crx packaging
  vite.config.mts        ENTRY=content|background|ui builds
  vitest.config.mts      80% coverage thresholds
  options.html           settings entry (→ src/options/index.ts)
  public/manifest/{v2,v3}/manifest.json
  public/icons/          16/32/48/128 png + svg
  src/
    background/index.ts  MV3 service worker / MV2 background page:
                         runtime messaging + Lichess status
    content/
      index.ts           init, scan loop, settings listener, widget host
      navigation.ts      URL → PageType detection
      players.ts         online-play username extraction
      observer.ts        MutationObserver + SPA URL watcher
      dom/
        selectors.ts     documented Chess.com selectors
        replacements.ts  anchor find, link inject, strategies
    features/            one module per Chess.com feature mapping,
                         aggregated in features/index.ts
      floating-widget/   Shadow DOM in-page status/control panel
                         (replaces the toolbar popup)
      puzzles/ puzzle-rush/ puzzle-battle/
      opening-explorer/{index,fen-extractor}.ts
      endgame/ insights/ analysis/
      game-review/{index,pgn-extractor}.ts
    integrations/lichess/
      urls.ts            documented lichess.org URL builders
      api.ts             /api/status health check
      importer.ts        PGN/FEN → ImportPlan, clipboard, open
    integrations/chess-com/api.ts  public player stats + archive form reads
    settings/{defaults,storage}.ts chrome.storage.sync persistence
    shared/{types,constants,logger}.ts
    options/index.ts
  dist/v2 dist/v3        assembled extensions (gitignored)
swift/                   SwiftUI host app + Safari web-extension wrapper
  Makefile               Safari .app/.appex packaging
  project.yml            xcodegen source for the Xcode project
  App/                   SwiftUI host app
  Handler/               SafariWebExtensionHandler
  Resources/             generated copy of typescript/dist/v3 — do not edit
download/              final shared artifacts (gitignored)
```

Dependency direction is one-way and artifact-based:
`typescript/src → typescript/dist/v3 → swift/Resources → Safari .appex/.app`.

### Chess.com selectors

Chess.com is a React SPA with unstable hashed class names. Selectors live in
`typescript/src/content/dom/selectors.ts` and pair structural CSS
(`a[href*="..."]`, roles) with text-regex fallbacks. When selectors miss, the
feature silently does not render — the extension never breaks the host page.
Update `FEATURE_ANCHORS` there when Chess.com changes its markup.

### Settings

Stored in `chrome.storage.sync` under `chessComCompanion.settings`: `enabled`,
per-feature toggles, `strategy` (`button` vs `navigation`), `openInNewTab`,
`transferContext` (PGN/FEN transfer).

## License

MIT
