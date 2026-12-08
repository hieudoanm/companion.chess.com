.DEFAULT_GOAL := help

.PHONY: help sync test train clean

help:
	@echo "chess-bot — player-mimic policy model (PGN -> ONNX)"
	@echo ""
	@echo "  make sync    install Python deps (uv sync)"
	@echo "  make test    pytest (feature/model unit tests, no dataset)"
	@echo "  make train   train a bot -> bot.onnx (needs data/games/players/<user>/)"
	@echo "  make clean   remove caches and artifacts"

sync:
	uv sync

test:
	uv run pytest -q

train:
	uv run chess-bot train --player $(PLAYER) $(ARGS)

clean:
	find . -name __pycache__ -type d -exec rm -rf {} + 2>/dev/null || true
	rm -rf .pytest_cache
	rm -f bot.onnx bot.pt features.csv
