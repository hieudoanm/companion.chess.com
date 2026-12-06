# python — model pipelines

uv projects, one per pipeline (`<name>-pipeline`, src layout, pytest,
Makefile). See each project's `README.md`/`AGENTS.md`.

| Project        | Pipeline                                                                        |
| -------------- | ------------------------------------------------------------------------------- |
| `chess-bot/`   | chess.com player archives → move-policy model → ONNX bot (`chess-bot-pipeline`) |
| `chess-arena/` | pit two `chess-bot` ONNX exports against each other (`chess-arena`)             |

`chess-arena` is inference-only (no torch) and consumes the ONNX contract
`chess-bot` exports (v2): `planes [B,26,8,8]` + `mask [B,8192]` →
`probs [B,8192]` + `value [B]`.
