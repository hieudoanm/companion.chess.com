# crates/ — companion.chess.com Rust workspace

The Rust workspace behind the Chess.com companion — shared game/analysis logic
consumed by the CLI, wasm surface and browser extension.

Members of the root Cargo workspace. Clients (CLI, desktop, extensions, landing)
never reimplement shared logic — they consume these crates.

| Crate                               | Kind                 | Purpose                                                                      |
| ----------------------------------- | -------------------- | ---------------------------------------------------------------------------- |
| [`chess-com-cli`](chess-com-cli/)   | binary (`chess-com`) | chess-com command-line interface                                             |
| [`chess-com-core`](chess-com-core/) | library              | chess.com public-API game parsing and Wrapped-style analysis (wasm-portable) |
| [`chess-com-wasm`](chess-com-wasm/) | library              | wasm-bindgen wrapper around chess-com-core for in-browser analysis           |

## Layering

```
chess-com-cli  ──┐
chess-com-wasm ──┘
```

`chess-com-core` owns the shared logic; consumers stay thin shells over it.

## Commands

```bash
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --all -- --check
cargo run -p chess-com-cli  # run the CLI
```
