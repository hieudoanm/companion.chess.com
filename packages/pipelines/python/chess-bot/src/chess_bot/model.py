"""Policy network: board features -> masked move distribution, ONNX-exportable."""

import torch
from torch import nn

from .features import FEATURE_DIM, POLICY_DIM

HIDDEN = 512


class PolicyNet(nn.Module):
    """MLP over piece-square features with a masked-softmax policy head."""

    def __init__(self) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(FEATURE_DIM, HIDDEN),
            nn.GELU(),
            nn.Linear(HIDDEN, HIDDEN),
            nn.GELU(),
            nn.Linear(HIDDEN, POLICY_DIM),
        )

    def logits(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)

    def forward(self, x: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
        """Masked move probabilities — the ONNX contract."""
        logits = self.logits(x)
        logits = logits + torch.log(mask.clamp(min=1e-9))
        return torch.softmax(logits, dim=-1)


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
    epochs: int = 3,
    lr: float = 1e-3,
    batch_size: int = 256,
    device: str = "cpu",
    seed: int = 0,
) -> tuple[PolicyNet, list[dict]]:
    """Train PolicyNet; returns (model, per-epoch metrics)."""
    from torch.utils.data import DataLoader

    from .dataset import collate

    torch.manual_seed(seed)
    model = PolicyNet().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=lr)
    train_loader = DataLoader(
        train_ds, batch_size=batch_size, shuffle=True, collate_fn=collate
    )
    val_loader = DataLoader(
        val_ds, batch_size=batch_size * 4, shuffle=False, collate_fn=collate
    )

    history = []
    for epoch in range(epochs):
        model.train()
        total_loss = total_n = 0.0
        for xs, ys, masks in train_loader:
            xs, ys, masks = xs.to(device), ys.to(device), masks.to(device)
            loss = masked_ce_loss(model.logits(xs), ys, masks)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(ys)
            total_n += len(ys)

        model.eval()
        val_loss = val_correct = val_n = 0.0
        with torch.no_grad():
            for xs, ys, masks in val_loader:
                xs, ys, masks = xs.to(device), ys.to(device), masks.to(device)
                logits = model.logits(xs)
                val_loss += masked_ce_loss(logits, ys, masks).item() * len(ys)
                val_correct += masked_accuracy(logits, ys, masks) * len(ys)
                val_n += len(ys)

        row = {
            "epoch": epoch + 1,
            "train_loss": total_loss / max(total_n, 1),
            "val_loss": val_loss / max(val_n, 1),
            "val_acc": val_correct / max(val_n, 1),
        }
        history.append(row)
        print(
            f"epoch {row['epoch']}: train_loss={row['train_loss']:.4f} "
            f"val_loss={row['val_loss']:.4f} val_acc={row['val_acc']:.4f}"
        )
    return model, history


def export_onnx(model: PolicyNet, path: str, opset: int = 17) -> None:
    """Export the masked-policy forward as ONNX (inputs: features, mask)."""
    model = model.eval().cpu()
    dummy_x = torch.zeros(1, FEATURE_DIM)
    dummy_mask = torch.ones(1, POLICY_DIM)
    torch.onnx.export(
        model,
        (dummy_x, dummy_mask),
        path,
        input_names=["features", "mask"],
        output_names=["probs"],
        dynamic_axes={
            "features": {0: "batch"},
            "mask": {0: "batch"},
            "probs": {0: "batch"},
        },
        opset_version=opset,
    )
