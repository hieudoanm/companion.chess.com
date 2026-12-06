.DEFAULT_GOAL := help

.PHONY: help clean

help:
	@echo "data — chess.com archive downloader"
	@echo ""
	@echo "  data is fetched via: uv run download.py --player <user>"
	@echo "  make clean   remove downloaded players/ archives"

clean:
	rm -rf players/
	find . -name __pycache__ -type d -exec rm -rf {} + 2>/dev/null || true
	rm -rf .pytest_cache .venv
