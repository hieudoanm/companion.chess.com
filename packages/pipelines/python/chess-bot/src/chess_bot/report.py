"""Training-report plots — loss/accuracy curves from a train metrics JSON."""

import json
from pathlib import Path


def plot_history(history_path: str | Path, out_dir: str | Path) -> list[Path]:
    """Render train/val loss + accuracy curves; returns written PNG paths."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("matplotlib not installed — skipping plots")
        return []

    history = json.loads(Path(history_path).read_text())
    if isinstance(history, dict):  # tolerate {"history": [...]} wrappers
        history = history.get("history", [])
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    epochs = [h["epoch"] for h in history]

    fig, ax = plt.subplots()
    ax.plot(epochs, [h["train_loss"] for h in history], label="train")
    ax.plot(epochs, [h["val_loss"] for h in history], label="val")
    ax.set_xlabel("epoch")
    ax.set_ylabel("loss (policy CE + value)")
    ax.legend()
    loss_png = out / "loss.png"
    fig.savefig(loss_png, dpi=120, bbox_inches="tight")
    plt.close(fig)

    fig, ax = plt.subplots()
    ax.plot(epochs, [h["val_acc"] for h in history], label="top-1 val acc")
    ax.plot(epochs, [h["val_vloss"] for h in history], label="val value loss")
    ax.set_xlabel("epoch")
    ax.legend()
    acc_png = out / "accuracy.png"
    fig.savefig(acc_png, dpi=120, bbox_inches="tight")
    plt.close(fig)

    return [loss_png, acc_png]
