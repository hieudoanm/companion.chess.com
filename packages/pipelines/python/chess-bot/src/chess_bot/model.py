"""CNN policy+value network: board planes -> move distribution + eval.

v2 ONNX contract:
    inputs : planes [B, 26, 8, 8] + mask [B, 8192]
    outputs: probs [B, 8192] (masked softmax) + value [B] (tanh, side-to-move
             expected score in [-1, 1])
"""

import time

import torch
from torch import nn

from pathlib import Path

from .features import N_PLANES, POLICY_DIM


class PolicyValueNet(nn.Module):
    """Small CNN trunk -> policy head (8192) + value head (scalar)."""

    def __init__(self) -> None:
        super().__init__()
        self.trunk = nn.Sequential(
            nn.Conv2d(N_PLANES, 64, 3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.Conv2d(64, 64, 3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.Conv2d(64, 64, 3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.AdaptiveAvgPool2d(1),
            nn.Flatten(),
            nn.Linear(64, 256),
            nn.GELU(),
        )
        self.policy = nn.Linear(256, POLICY_DIM)
        self.value_head = nn.Linear(256, 1)

    def embed(self, x: torch.Tensor) -> torch.Tensor:
        return self.trunk(x)

    def logits(self, x: torch.Tensor) -> torch.Tensor:
        return self.policy(self.embed(x))

    def value(self, x: torch.Tensor) -> torch.Tensor:
        return torch.tanh(self.value_head(self.embed(x))).squeeze(-1)

    def forward(
        self, x: torch.Tensor, mask: torch.Tensor
    ) -> tuple[torch.Tensor, torch.Tensor]:
        """(masked move probabilities, side-to-move value) — ONNX contract."""
        logits = self.logits(x)
        logits = logits + torch.log(mask.clamp(min=1e-9))
        return torch.softmax(logits, dim=-1), self.value(x)


def masked_ce_loss(
    logits: torch.Tensor, target: torch.Tensor, mask: torch.Tensor
) -> torch.Tensor:
    """Cross-entropy restricted to legal moves."""
    logits = logits.masked_fill(mask < 0.5, float("-inf"))
    return nn.functional.cross_entropy(logits, target)


def masked_accuracy(
    logits: torch.Tensor, target: torch.Tensor, mask: torch.Tensor
) -> float:
    """Top-1 accuracy over legal moves."""
    legal_logits = logits.masked_fill(mask < 0.5, float("-inf"))
    return (legal_logits.argmax(dim=-1) == target).float().mean().item()


def train_model(
    train_ds,
    val_ds,
    epochs: int = 5,
    lr: float = 1e-3,
    batch_size: int = 256,
    device: str = "cpu",
    seed: int = 0,
    value_weight: float = 1.0,
) -> tuple[PolicyValueNet, list[dict]]:
    """Train policy+value jointly; returns (model, per-epoch metrics)."""
    from torch.utils.data import DataLoader

    from .dataset import collate

    torch.manual_seed(seed)
    try:
        model = PolicyValueNet().to(device)
    except RuntimeError:
        # e.g. MPS requested but unavailable (VMs without Metal GPU)
        if device == "cpu":
            raise
        print(f"device {device!r} unavailable, falling back to cpu")
        device = "cpu"
        model = PolicyValueNet().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=lr)
    train_loader = DataLoader(
        train_ds, batch_size=batch_size, shuffle=True, collate_fn=collate
    )
    val_loader = DataLoader(
        val_ds, batch_size=batch_size * 4, shuffle=False, collate_fn=collate
    )

    n_steps = len(train_loader)
    print(
        f"training on {device}: {len(train_ds)} train / {len(val_ds)} val, "
        f"batch={batch_size}, {n_steps} steps/epoch, {epochs} epochs"
    )

    history = []
    t_all = time.time()
    for epoch in range(epochs):
        model.train()
        total_loss = total_n = 0.0
        t_epoch = time.time()
        log_every = max(1, n_steps // 20)
        for step, (xs, ys, masks, vs) in enumerate(train_loader, 1):
            xs, ys, masks = xs.to(device), ys.to(device), masks.to(device)
            vs = vs.to(device)
            logits = model.logits(xs)
            ce = masked_ce_loss(logits, ys, masks)
            vpred = model.value(xs)
            vloss = nn.functional.smooth_l1_loss(vpred, vs)
            loss = ce + value_weight * vloss
            opt.zero_grad()
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(ys)
            total_n += len(ys)
            if step % log_every == 0 or step == n_steps:
                elapsed = time.time() - t_epoch
                rate = step / max(elapsed, 1e-9)
                eta = (n_steps - step) / max(rate, 1e-9)
                print(
                    f"  epoch {epoch + 1}/{epochs} step {step}/{n_steps} "
                    f"loss={total_loss / max(total_n, 1):.4f} "
                    f"({rate:.1f} it/s, eta {eta / 60:.1f}m)",
                    flush=True,
                )

        model.eval()
        val_loss = val_correct = val_n = val_vloss = 0.0
        with torch.no_grad():
            for xs, ys, masks, vs in val_loader:
                xs, ys, masks = xs.to(device), ys.to(device), masks.to(device)
                vs = vs.to(device)
                logits = model.logits(xs)
                ce = masked_ce_loss(logits, ys, masks)
                vloss = nn.functional.smooth_l1_loss(model.value(xs), vs)
                val_loss += (ce + value_weight * vloss).item() * len(ys)
                val_vloss += vloss.item() * len(ys)
                val_correct += masked_accuracy(logits, ys, masks) * len(ys)
                val_n += len(ys)

        row = {
            "epoch": epoch + 1,
            "train_loss": total_loss / max(total_n, 1),
            "val_loss": val_loss / max(val_n, 1),
            "val_acc": val_correct / max(val_n, 1),
            "val_vloss": val_vloss / max(val_n, 1),
            "epoch_s": round(time.time() - t_epoch, 1),
        }
        history.append(row)
        print(
            f"epoch {row['epoch']}: train_loss={row['train_loss']:.4f} "
            f"val_loss={row['val_loss']:.4f} val_acc={row['val_acc']:.4f} "
            f"val_vloss={row['val_vloss']:.4f} ({row['epoch_s']}s)",
            flush=True,
        )
    print(f"training done in {(time.time() - t_all) / 60:.1f}m on {device}")
    return model, history


def export_onnx(model: PolicyValueNet, path: str, opset: int = 17) -> None:
    """Export forward as ONNX — outputs (probs, value).

    torch may emit weights as a sibling ``<path>.data`` file; the model
    is small enough to embed, so we re-save it as a single self-contained
    ``.onnx``.
    """
    import onnx

    model = model.eval().cpu()
    dummy_x = torch.zeros(1, N_PLANES, 8, 8)
    dummy_mask = torch.ones(1, POLICY_DIM)
    torch.onnx.export(
        model,
        (dummy_x, dummy_mask),
        path,
        input_names=["planes", "mask"],
        output_names=["probs", "value"],
        dynamic_axes={
            "planes": {0: "batch"},
            "mask": {0: "batch"},
            "probs": {0: "batch"},
            "value": {0: "batch"},
        },
        opset_version=opset,
    )
    data_path = path + ".data"
    if Path(data_path).exists():
        m = onnx.load(path)
        onnx.save_model(m, path)
        Path(data_path).unlink()
