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


class _ResBlock(nn.Module):
    """Pre-activation residual block: conv-bn-relu x2 + skip."""

    def __init__(self, channels: int) -> None:
        super().__init__()
        self.conv1 = nn.Conv2d(channels, channels, 3, padding=1, bias=False)
        self.bn1 = nn.BatchNorm2d(channels)
        self.conv2 = nn.Conv2d(channels, channels, 3, padding=1, bias=False)
        self.bn2 = nn.BatchNorm2d(channels)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        y = torch.relu(self.bn1(self.conv1(x)))
        y = self.bn2(self.conv2(y))
        return torch.relu(y + x)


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


class ResNetPolicyValueNet(nn.Module):
    """Residual-tower variant — same heads/contract as PolicyValueNet."""

    CHANNELS = 96
    BLOCKS = 6

    def __init__(self) -> None:
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv2d(N_PLANES, self.CHANNELS, 3, padding=1, bias=False),
            nn.BatchNorm2d(self.CHANNELS),
            nn.ReLU(),
        )
        self.blocks = nn.Sequential(
            *[_ResBlock(self.CHANNELS) for _ in range(self.BLOCKS)]
        )
        self.fc = nn.Sequential(
            nn.AdaptiveAvgPool2d(1),
            nn.Flatten(),
            nn.Linear(self.CHANNELS, 256),
            nn.GELU(),
        )
        self.policy = nn.Linear(256, POLICY_DIM)
        self.value_head = nn.Linear(256, 1)

    def embed(self, x: torch.Tensor) -> torch.Tensor:
        return self.fc(self.blocks(self.stem(x)))

    def logits(self, x: torch.Tensor) -> torch.Tensor:
        return self.policy(self.embed(x))

    def value(self, x: torch.Tensor) -> torch.Tensor:
        return torch.tanh(self.value_head(self.embed(x))).squeeze(-1)

    def forward(
        self, x: torch.Tensor, mask: torch.Tensor
    ) -> tuple[torch.Tensor, torch.Tensor]:
        logits = self.logits(x)
        logits = logits + torch.log(mask.clamp(min=1e-9))
        return torch.softmax(logits, dim=-1), self.value(x)


MODELS = {"cnn": PolicyValueNet, "resnet": ResNetPolicyValueNet}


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


@torch.no_grad()
def evaluate_model(
    model: nn.Module,
    dataset,
    device: str = "cpu",
    batch_size: int = 1024,
) -> dict:
    """Top-1/3/5 legal-move accuracy + mean masked CE on a dataset."""
    from torch.utils.data import DataLoader

    from .dataset import collate

    model.eval()
    loader = DataLoader(
        dataset, batch_size=batch_size, shuffle=False, collate_fn=collate
    )
    n = hits = 0
    hits3 = hits5 = 0
    ce_sum = 0.0
    for xs, ys, masks, _vs in loader:
        xs, ys, masks = xs.to(device), ys.to(device), masks.to(device)
        legal = model.logits(xs).masked_fill(masks < 0.5, float("-inf"))
        ce_sum += nn.functional.cross_entropy(
            legal, ys, reduction="sum"
        ).item()
        top5 = legal.topk(min(5, legal.shape[1]), dim=-1).indices
        match = top5 == ys.unsqueeze(1)
        hits += match[:, :1].any(dim=1).sum().item()
        hits3 += match[:, :3].any(dim=1).sum().item()
        hits5 += match[:, :5].any(dim=1).sum().item()
        n += len(ys)
    return {
        "n": n,
        "top1": hits / max(n, 1),
        "top3": hits3 / max(n, 1),
        "top5": hits5 / max(n, 1),
        "ce": ce_sum / max(n, 1),
    }


def train_model(
    train_ds,
    val_ds,
    epochs: int = 5,
    lr: float = 1e-3,
    batch_size: int = 256,
    device: str = "cpu",
    seed: int = 0,
    value_weight: float = 1.0,
    arch: str = "cnn",
    scheduler: str = "cosine",
    patience: int = 0,
    init_state: dict | None = None,
) -> tuple[nn.Module, list[dict], dict]:
    """Train policy+value jointly; returns (model, history, checkpoint).

    ``checkpoint`` is a resume-ready dict (model/opt/scheduler/epoch/
    history/config) — torch.save it for ``--resume``. Early stopping
    (``patience`` > 0, on val_loss) restores the best epoch's weights.
    """
    from torch.utils.data import DataLoader

    from .dataset import collate

    torch.manual_seed(seed)
    model_cls = MODELS[arch]
    try:
        model = model_cls().to(device)
    except RuntimeError:
        # e.g. MPS requested but unavailable (VMs without Metal GPU)
        if device == "cpu":
            raise
        print(f"device {device!r} unavailable, falling back to cpu")
        device = "cpu"
        model = model_cls().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=lr)
    train_loader = DataLoader(
        train_ds, batch_size=batch_size, shuffle=True, collate_fn=collate
    )
    val_loader = DataLoader(
        val_ds, batch_size=batch_size * 4, shuffle=False, collate_fn=collate
    )

    n_steps = len(train_loader)
    total_steps = max(1, epochs * n_steps)
    sched = None
    if scheduler == "cosine":
        sched = torch.optim.lr_scheduler.CosineAnnealingLR(
            opt, T_max=total_steps
        )
    elif scheduler == "plateau":
        sched = torch.optim.lr_scheduler.ReduceLROnPlateau(
            opt, mode="min", factor=0.5, patience=1
        )
    elif scheduler != "none":
        raise ValueError(f"unknown scheduler {scheduler!r}")

    start_epoch = 0
    history: list[dict] = []
    best_val = float("inf")
    best_state = None
    bad_epochs = 0
    if init_state is not None:
        model.load_state_dict(init_state["model"])
        opt.load_state_dict(init_state["opt"])
        for state in opt.state.values():
            for k, v in state.items():
                if isinstance(v, torch.Tensor):
                    state[k] = v.to(device)
        if sched is not None and init_state.get("sched"):
            sched.load_state_dict(init_state["sched"])
        start_epoch = init_state["epoch"]
        history = list(init_state.get("history", []))
        best_val = init_state.get("best_val", float("inf"))
        best_state = init_state.get("best_state")
        bad_epochs = init_state.get("bad_epochs", 0)
        print(f"resumed from epoch {start_epoch}")

    print(
        f"training on {device}: {len(train_ds)} train / {len(val_ds)} val, "
        f"batch={batch_size}, {n_steps} steps/epoch, {epochs} epochs"
        f" (arch={arch}, scheduler={scheduler})"
    )

    t_all = time.time()
    for epoch in range(start_epoch, epochs):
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
            if sched is not None and scheduler == "cosine":
                sched.step()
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
        if sched is not None and scheduler == "plateau":
            sched.step(row["val_loss"])
        print(
            f"epoch {row['epoch']}: train_loss={row['train_loss']:.4f} "
            f"val_loss={row['val_loss']:.4f} val_acc={row['val_acc']:.4f} "
            f"val_vloss={row['val_vloss']:.4f} ({row['epoch_s']}s)",
            flush=True,
        )

        if row["val_loss"] < best_val:
            best_val = row["val_loss"]
            best_state = {
                k: v.detach().cpu().clone() for k, v in model.state_dict().items()
            }
            bad_epochs = 0
        elif patience > 0:
            bad_epochs += 1
            if bad_epochs >= patience:
                print(f"early stop at epoch {row['epoch']} (patience {patience})")
                break

    if best_state is not None:
        model.load_state_dict(best_state)
        model.to(device)
    print(f"training done in {(time.time() - t_all) / 60:.1f}m on {device}")

    checkpoint = {
        "model": {k: v.cpu() for k, v in model.state_dict().items()},
        "opt": opt.state_dict(),
        "sched": sched.state_dict() if sched is not None else None,
        "epoch": len(history),
        "history": history,
        "best_val": best_val,
        "best_state": best_state,
        "bad_epochs": bad_epochs,
        "arch": arch,
    }
    return model, history, checkpoint


def export_onnx(model: nn.Module, path: str, opset: int = 17) -> None:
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
