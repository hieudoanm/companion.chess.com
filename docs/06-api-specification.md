# 06 — API Specification

`chess.com` has no public API — its surfaces are the extension message
protocol and the static site routes.

## Extension (internal)

- Content script ↔ background via `chrome.runtime` messages for feature
  state; settings persisted in `chrome.storage.sync`.
- Outbound: navigation/`window.open` to `lichess.org` study/puzzle/training
  URLs carrying FEN/PGN context.

## Site routes

| Route                   | Content                                                   |
| ----------------------- | --------------------------------------------------------- |
| `/`                     | Home                                                      |
| `/apps/[slug]`          | Practice app (registry `src/app/apps/apps.ts`)            |
| `/visualisation/[slug]` | Stats mini-app (registry `src/app/visualisation/apps.ts`) |
| `/blog/[slug]`          | Markdown article                                          |
| `/downloads`            | Extension install page                                    |
| `/sitemap.xml`          | Generated sitemap                                         |
