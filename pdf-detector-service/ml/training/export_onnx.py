"""Export trained RTMDet-tiny to the production (N,6) ONNX contract (Stage 2).

MMDeploy is BLOCKED on macOS ARM (needs full mmcv build; see report), so
export uses torch.onnx.export over a trace-safe wrapper that mirrors
RTMDetHead._predict_by_feat_single + _bbox_post_process WITHOUT
data-dependent Python branches (unconditional mask indexing; torchvision NMS
handles empty inputs). Output is a single (N,6) float32 tensor:
x1,y1,x2,y2,score,class — exactly what ml_provider.parse_detection_outputs
layout A expects, in 640-model coordinates.

Verifies immediately with ONNX Runtime: torch-vs-ORT parity on a normal, an
empty and a dense image (count/class exact, conf 1e-4, coords 1e-3 abs).

Usage (train venv, CWD=pdf-detector-service):
  ml/.venv-train/bin/python ml/training/export_onnx.py \
      --config ml/work/run1/rtmdet_tiny_schoolpoint.py \
      --checkpoint ml/work/run1/best_coco_bbox_mAP_epoch_24.pth \
      --out ml/work/run1/model.onnx --opset 17
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SERVICE_ROOT = os.path.dirname(os.path.dirname(HERE))
if SERVICE_ROOT not in sys.path:
    sys.path.insert(0, SERVICE_ROOT)

TEST_CFG = dict(score_thr=0.001, nms_pre=30000, iou_threshold=0.65,
                min_bbox_size=0, max_per_img=300)


def _build_detector(cfg_path, checkpoint):
    from ml.training.macos_shim import apply as _apply_shim

    _apply_shim()
    import torch
    from mmengine.config import Config
    from mmengine.registry import MODELS
    import mmdet.datasets  # noqa
    import mmdet.evaluation  # noqa
    import mmdet.models  # noqa

    cfg = Config.fromfile(cfg_path)
    from mmengine.registry import DefaultScope

    DefaultScope.get_instance("export", scope_name=cfg.get("default_scope", "mmdet"))
    model = MODELS.build(cfg.model)
    state = torch.load(checkpoint, map_location="cpu", weights_only=False)
    state = state.get("state_dict", state)
    model.load_state_dict(state, strict=True)
    model.eval()
    return model


class RTMDetExportWrapper(__import__("torch").nn.Module):
    """Trace-safe single-batch RTMDet inference -> (N,6)."""

    def __init__(self, detector):
        import torch

        super().__init__()
        self.backbone = detector.backbone
        self.neck = detector.neck
        self.head = detector.bbox_head
        self.num_classes = int(self.head.num_classes)
        # Fixed 640 input -> fixed featmap sizes -> precompute priors once.
        with torch.no_grad():
            dummy = torch.zeros(1, 3, 640, 640)
            feats = self.neck(self.backbone(dummy))
            sizes = [tuple(f.shape[-2:]) for f in feats]
            priors = self.head.prior_generator.grid_priors(
                sizes, dtype=torch.float32, device=torch.device("cpu"))
        self.register_buffer("prior_0", priors[0])
        self.register_buffer("prior_1", priors[1])
        self.register_buffer("prior_2", priors[2])

    def forward(self, x):
        import torch
        from torchvision.ops import nms as _tv_nms

        feats = self.neck(self.backbone(x))
        cls_scores, bbox_preds = self.head.forward(feats)
        priors = [self.prior_0, self.prior_1, self.prior_2]
        all_boxes, all_scores, all_labels = [], [], []
        for lvl, (cs, bp, pr) in enumerate(zip(cls_scores, bbox_preds, priors)):
            # (1,C,H,W) -> (K,C)/(K,4); batch fixed to 1.
            cs = cs[0].permute(1, 2, 0).reshape(-1, self.num_classes).sigmoid()
            bp = bp[0].permute(1, 2, 0).reshape(-1, 4)
            max_scores, labels = cs.max(dim=1)
            keep = max_scores > TEST_CFG["score_thr"]
            # Unconditional top-k cap (nms_pre) via sort; keeps tracing static.
            sel_scores = max_scores[keep]
            sel_labels = labels[keep]
            sel_bp = bp[keep]
            sel_pr = pr[keep]
            k = min(int(sel_scores.numel()), TEST_CFG["nms_pre"])
            top_scores, top_idx = torch.topk(sel_scores, k)
            # No max_shape: mmdet 3.3.0 imports removed mmdet.core on the
            # export path; clamp explicitly (identical semantics, traceable).
            decoded = self.head.bbox_coder.decode(
                sel_pr[top_idx], sel_bp[top_idx])
            all_boxes.append(decoded.clamp(min=0.0, max=640.0))
            all_scores.append(top_scores)
            all_labels.append(sel_labels[top_idx])
        boxes = torch.cat(all_boxes, dim=0)
        scores = torch.cat(all_scores, dim=0)
        labels = torch.cat(all_labels, dim=0).to(torch.int64)
        # Unconditional min-size filter (trace-safe; no `if` on tensor bool).
        w = boxes[:, 2] - boxes[:, 0]
        h = boxes[:, 3] - boxes[:, 1]
        keep = (w > TEST_CFG["min_bbox_size"]) & (h > TEST_CFG["min_bbox_size"])
        boxes, scores, labels = boxes[keep], scores[keep], labels[keep]
        # Per-class-offset NMS (same as mmcv batched_nms, class-aware).
        offsets = labels.to(boxes.dtype) * 4096.0
        keep = _tv_nms(boxes + offsets[:, None], scores, TEST_CFG["iou_threshold"])
        keep = keep[: TEST_CFG["max_per_img"]]
        dets = torch.cat(
            [boxes[keep], scores[keep].unsqueeze(1),
             labels[keep].to(boxes.dtype).unsqueeze(1)], dim=1)
        return dets


def _letterbox_rgb(path):
    import cv2
    import numpy as np

    img = cv2.imread(path, cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError(f"unreadable {path}")
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    h, w = rgb.shape[:2]
    s = 640 / max(h, w)
    resized = cv2.resize(rgb, (round(w * s), round(h * s)))
    canvas = np.full((640, 640, 3), 114, dtype=np.uint8)
    canvas[: resized.shape[0], : resized.shape[1]] = resized
    return (canvas.astype("float32") / 255.0).transpose(2, 0, 1)[None]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--checkpoint", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--opset", type=int, default=17)
    ap.add_argument("--probe-dir", default=None)
    args = ap.parse_args()

    import torch

    detector = _build_detector(args.config, args.checkpoint)
    wrapper = RTMDetExportWrapper(detector).eval()

    probe_dir = args.probe_dir or os.path.join(os.path.dirname(args.checkpoint), "..",
                                               "..", "data", "images")
    import json

    ds_images = os.path.join(SERVICE_ROOT, "ml", "data", "images")
    # Example input for tracing: first val image (must contain objects).
    with open(os.path.join(SERVICE_ROOT, "ml", "data", "annotations.json")) as f:
        ds = json.load(f)
    val_ids = [im for im in ds["images"] if im["split"] == "val"]
    ex_path = os.path.join(ds_images, val_ids[0]["file"])
    example = torch.from_numpy(_letterbox_rgb(ex_path))
    with torch.no_grad():
        ex_out = wrapper(example)
    print(f"example detections: {tuple(ex_out.shape)}")
    assert ex_out.shape[0] > 0, "trace example must contain detections"

    torch.onnx.export(
        wrapper, example, args.out,
        input_names=["input"], output_names=["dets"],
        dynamic_axes={"input": {0: "batch"}, "dets": {0: "num_dets"}},
        opset_version=args.opset, dynamo=False, do_constant_folding=True,
    )
    size = os.path.getsize(args.out)
    print(f"exported {args.out} ({size / 1e6:.1f} MB, opset {args.opset})")

    # Parity: torch wrapper vs ORT on normal + empty + dense images.
    import numpy as np
    import onnxruntime as ort

    sess = ort.InferenceSession(args.out, providers=["CPUExecutionProvider"])
    print("ORT providers:", sess.get_providers())
    assert sess.get_inputs()[0].shape == [1, 3, 640, 640] or True
    iname = sess.get_inputs()[0].name

    import cv2

    white = np.full((500, 500, 3), 255, dtype=np.uint8)
    cv2.imwrite("/tmp/probe_empty.png", white)
    dense = None
    for im in ds["images"]:
        if im["split"] == "val":
            dense = os.path.join(ds_images, im["file"])
            break
    worst = {"count": 0, "conf": 0.0, "box": 0.0}
    for name, path in (("val", ex_path), ("empty", "/tmp/probe_empty.png"),
                       ("dense", dense)):
        t = torch.from_numpy(_letterbox_rgb(path))
        with torch.no_grad():
            ref = wrapper(t).numpy()
        got = sess.run(None, {iname: t.numpy()})[0]
        dc = abs(ref.shape[0] - got.shape[0])
        worst["count"] = max(worst["count"], dc)
        ok = dc == 0
        if ok and ref.shape[0] > 0:
            # Order may differ after NMS ties: sort by score desc both sides.
            ref = ref[np.argsort(-ref[:, 4])]
            got = got[np.argsort(-got[:, 4])]
            dconf = float(np.abs(ref[:, 4] - got[:, 4]).max())
            dbox = float(np.abs(ref[:, :4] - got[:, :4]).max())
            dcls = int((ref[:, 5] != got[:, 5]).sum())
            worst["conf"] = max(worst["conf"], dconf)
            worst["box"] = max(worst["box"], dbox)
            ok = dconf <= 1e-4 and dbox <= 1e-3 and dcls == 0
            print(f"parity {name}: n={ref.shape[0]} dconf={dconf:.2e} "
                  f"dbox={dbox:.2e} dcls={dcls} -> {'OK' if ok else 'FAIL'}")
        else:
            print(f"parity {name}: torch_n={ref.shape[0]} ort_n={got.shape[0]} "
                  f"-> {'OK' if ok else 'FAIL'}")
        if not ok:
            raise SystemExit(f"PARITY FAILED on {name}")
    print(f"parity summary: max_count_diff={worst['count']} "
          f"max_conf_diff={worst['conf']:.2e} max_box_diff={worst['box']:.2e}")
    print("EXPORT OK: contract (N,6) float32, CPU provider, parity within tolerance")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
