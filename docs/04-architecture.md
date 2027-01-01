# 04 — Architecture

- **`packages/extensions/browsers`** — Vite + TypeScript extension. Feature
  modules detect premium DOM entry points, extract FEN/PGN, and inject Lichess
  actions; `MutationObserver` keeps it alive across SPA navigations. Builds emit
  `typescript/dist/v2` (MV2/Firefox) and `typescript/dist/v3` (MV3/Chromium);
  the Swift/Xcode Safari wrapper consumes the generated MV3 artifact from
  `swift/Resources`.
- **`packages/landing`** — Next.js 16 App Router static export. Routes: `/`,
  `/apps/[slug]`, `/visualisation/[slug]`, `/blog/[slug]`, `/downloads`. Content
  lives in `md/blog/` (Markdown + frontmatter) and `mars/posts/` (`.mars`
  notebooks); committed JSON payloads feed the mini-apps.
- **`scripts/`** — `install.sh`/`install-local.sh` fetch or build the
  `download/@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}` artifacts.

---

## Packages

| Package                        | Role                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `packages/extensions/browsers` | Chess.com Companion extension (`typescript/` Vite + TS, `swift/` Safari wrapper) |
| `packages/landing`             | Next.js 16 static site (App Router, `output: export`)                            |

## Extension pipeline

```
chess.com SPA navigation
   │ MutationObserver (route change)
   ▼
feature detectors ──► DOM entry points (premium buttons/menus)
   │                    │ structural CSS selectors
   │                    │ + text-regex fallbacks
   ▼                    ▼
context extraction (FEN/PGN from page state)
   │
   ▼
injected Lichess action (button | navigate; new-tab pref)
   │
   ▼
user settings ← chrome.storage.sync (per-feature toggles)
```

- **Silent degradation:** a missed selector means the feature doesn't render —
  the host page is never modified destructively.
- **SPA-aware:** the observer re-runs detection after client-side route changes;
  detectors are idempotent.

## Landing architecture

- Static export only (`output: "export"`,
  `basePath/assetPrefix: /companion.chess.com`).
- Content as data: Markdown → `lib/articles.ts`; mini-app payloads are committed
  JSON under `src/components/apps/`; `.mars` notebooks generate data consumed at
  build time.
- Atomic design: atoms/molecules (byte-identical shared set)/organisms/
  templates; `'use client'` only for interactive islands.

## Scripts

`scripts/install*.sh` resolve release artifacts
`download/@companion.chess.com/browser-v{2,3}.{zip,xpi,crx}` — names shared with
the extension Makefile and `packages/landing/src/app/downloads/page.tsx`.
