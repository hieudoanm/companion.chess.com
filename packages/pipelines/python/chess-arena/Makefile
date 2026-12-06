.DEFAULT_GOAL := help

.PHONY: help sync test match clean

help:
	@echo "chess-arena — ONNX bot vs ONNX bot series"
	@echo ""
	@echo "  make sync   install Python deps (uv sync)"
	@echo "  make test   pytest"
	@echo "  make match  example: A=hikaru.onnx B=carlsen.onnx, 40 games"
	@echo "  make clean  remove results/, games/, evals/, models/ + caches"

sync:
	uv sync

test:
	uv run pytest -q

match:
	uv run chess-arena match --model-a $(A) --model-b $(B) --games $(N)

clean:
	rm -rf results games evals models
	find . -name __pycache__ -type d -exec rm -rf {} + 2>/dev/null || true
	rm -rf .pytest_cache
	rm -f *.onnx *.onnx.data *.pt
