# 00 — Overview

Product vision and scope for Chess.com Companion.

- **What it is:** one product, two surfaces — the **Chess.com Companion**
  browser extension swaps Chess.com premium entry points for free Lichess.org
  equivalents; the **Chess.com Companion** hub site is a static Next.js page
  with interactive stats mini-apps and Markdown articles.
- **Why it exists:** Chess.com gates analysis/training features behind paid
  tiers; Lichess offers them free — the extension bridges the two without
  modifying either service.
- **Surfaces:** `packages/extensions/browsers` (`typescript/` Vite + TypeScript
  → `typescript/dist/v2` MV2 + `typescript/dist/v3` MV3, plus `swift/` Safari
  wrapper), `packages/landing` (Next.js static export → GitHub Pages at
  `/companion.chess.com`).
- **Scope boundary:** the extension enhances chess.com pages only; it does not
  bypass Chess.com auth, scrape private data, or modify Lichess.
