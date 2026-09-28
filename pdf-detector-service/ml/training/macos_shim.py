"""macOS ARM training shim (Stage 2, TRAINING-ONLY, never production).

Context (verified, with evidence):
  * macOS/aarch64 has no mmcv wheels; only mmcv-lite (no compiled `mmcv._ext`).
  * Building mmcv 2.1.0 from source fails: torch 2.14 ATen headers require
    C++20 while mmcv 2.1.0 forces an older standard (Apple clang 21);
    two attempts, logs in the Stage 2 report. Full mmcv/mmdeploy are BLOCKED
    on this machine (documented, not silently worked around).
  * RTMDet-tiny train/val/infer needs from mmcv.ops EXACTLY ONE runtime op:
    NMS at predict time. Everything else (backbone/neck/head/loss/assigner)
    is pure torch. Mask structures are imported but never used by RTMDet.

What this shim does (applied before any mmdet import, train.py only):
  1. `mmcv.ops` / `mmcv.ops.nms`: functional bridge — `batched_nms` and
     `nms` delegate to torchvision (ships its own ARM ops; same algorithm).
  2. `mmdet.structures.mask{,.structures,.mask_target,.utils}`: dormant
     dummies that RAISE on any instantiation/call. If RTMDet ever touched
     mask code, training would explode loudly — a green run is empirical
     proof the stubs stayed dormant.

No production file imports this module (asserted by tests).
"""
from __future__ import annotations

import sys
import types


def _unused(*args, **kwargs):
    raise RuntimeError(
        "mmdet mask structures are stubbed on macOS ARM (mmcv _ext BLOCKED); "
        "RTMDet must never call them. If you see this, the assumption broke."
    )


class _UnusedType(type):
    def __call__(cls, *args, **kwargs):
        raise RuntimeError(
            f"stubbed mask class {cls.__name__} instantiated: assumption broke."
        )


def _apply():
    import torch  # noqa: F401
    from torchvision.ops import batched_nms as _tv_batched_nms
    from torchvision.ops import nms as _tv_nms

    # ---- 1. mmcv.ops.nms functional bridge ----
    ops_pkg = types.ModuleType("mmcv.ops")
    ops_pkg.__path__ = []  # mark as package; submodules resolve via sys.modules
    nms_mod = types.ModuleType("mmcv.ops.nms")

    def batched_nms(boxes, scores, idxs, nms_cfg=None, class_agnostic=False):
        """Mirror mmcv semantics: (dets[N,5] xyxy+score, keep)."""
        cfg = dict(nms_cfg) if isinstance(nms_cfg, dict) else {}
        iou_thr = float(cfg.get("iou_threshold", 0.5))
        if class_agnostic:
            keep = _tv_nms(boxes, scores, iou_thr)
        else:
            keep = _tv_batched_nms(boxes, scores, idxs, iou_thr)
        dets = torch.cat([boxes[keep], scores[keep].unsqueeze(1)], dim=1)
        return dets, keep

    def nms(boxes, scores, iou_threshold=0.5, **kwargs):
        return _tv_nms(boxes, scores, float(iou_threshold))

    def soft_nms(*args, **kwargs):
        raise RuntimeError("soft_nms has no torchvision bridge; assumption broke.")

    nms_mod.batched_nms = batched_nms
    nms_mod.nms = nms
    nms_mod.soft_nms = soft_nms
    # `from mmcv.ops import batched_nms` pattern (evaluation metrics).
    ops_pkg.batched_nms = batched_nms
    ops_pkg.nms = nms
    ops_pkg.soft_nms = soft_nms
    sys.modules["mmcv.ops"] = ops_pkg
    sys.modules["mmcv.ops.nms"] = nms_mod

    # Dormant compiled ops (never used by RTMDet; loud on use). Covers every
    # `from mmcv.ops[.sub] import name` pattern found across mmdet 3.3.0, so
    # package-level imports succeed while real use explodes.
    dormant_flat = [
        "nms_match", "sigmoid_focal_loss", "batched_nms", "DeformConv2d",
        "MaskedConv2d", "ModulatedDeformConv2d", "MultiScaleDeformableAttention",
        "RoIPool", "roi_align", "point_sample",
        "rel_roi_point_to_rel_img_point", "CARAFEPack", "CornerPool",
        "GlobalPoolingCell", "SumCell", "ConcatCell", "deform_conv2d",
    ]
    for name in dormant_flat:
        if name not in ("batched_nms",):
            setattr(ops_pkg, name, _unused)
    dormant_subs = {
        "roi_align": ["roi_align"],
        "roi_pool": ["RoIPool"],
        "point_sample": ["point_sample", "rel_roi_point_to_rel_img_point"],
        "modulated_deform_conv": ["ModulatedDeformConv2d"],
        "deform_conv": ["DeformConv2d", "deform_conv2d"],
        "masked_conv": ["MaskedConv2d"],
        "carafe": ["CARAFEPack"],
        "merge_cells": ["GlobalPoolingCell", "SumCell", "ConcatCell"],
        "corner_pool": ["CornerPool"],
        "multi_scale_deform_attn": ["MultiScaleDeformableAttention"],
        "sigmoid_focal_loss": ["sigmoid_focal_loss"],
        "nms": ["nms_match"],
    }
    for sub, names in dormant_subs.items():
        key = f"mmcv.ops.{sub}"
        if key not in sys.modules:
            mod = types.ModuleType(key)
            for name in names:
                setattr(mod, name, _unused)
            sys.modules[key] = mod

    # ---- 2. dormant mask stubs ----
    mask_names = [
        "mask_target", "BaseInstanceMasks", "BitmapMasks", "PolygonMasks",
        "bitmap_to_polygon", "polygon_to_bitmap", "encode_mask_results",
        "mask2bbox", "split_combined_polys",
    ]
    mask_pkg = types.ModuleType("mmdet.structures.mask")
    mask_pkg.__path__ = []
    mask_pkg.__all__ = mask_names
    sys.modules["mmdet.structures.mask"] = mask_pkg
    for sub in ("structures", "mask_target", "utils"):
        mod = types.ModuleType(f"mmdet.structures.mask.{sub}")
        sys.modules[f"mmdet.structures.mask.{sub}"] = mod
    for name in mask_names:
        dummy_cls = _UnusedType(name, (), {})
        for modname in (
            "mmdet.structures.mask",
            "mmdet.structures.mask.structures",
            "mmdet.structures.mask.mask_target",
            "mmdet.structures.mask.utils",
        ):
            setattr(sys.modules[modname], name, dummy_cls if name[0].isupper() else _unused)


def _inject_dormant(module_name, names):
    """Fill names missing from a REAL module with loud dummies.

    Used for mmcv compiled ops absent from mmcv-lite (e.g.
    MultiScaleDeformableAttention). Instantiation/call raises; a green
    RTMDet run proves dormancy.
    """
    import importlib

    mod = importlib.import_module(module_name)
    for name in names:
        if not hasattr(mod, name):
            setattr(mod, name, _UnusedType(name, (), {}))


def _force_cpu():
    """Force CPU device (must run before mmengine.device is imported).

    mmengine auto-selects MPS on Apple Silicon, but MPS tensors break
    mmengine IndexType isinstance checks (legacy torch types don't cover
    MPS) and the MPS op coverage of this stack is untested. Production
    inference is ONNX CPU regardless, so CPU training is the honest,
    reproducible choice. Documented decision, not a silent default.
    """
    try:
        import mmengine.device.utils as _du

        _du.DEVICE = "cpu"  # get_device() reads this global dynamically
    except Exception:
        pass


def apply():
    """Idempotent entrypoint (call once, before importing mmdet)."""
    _force_cpu()
    if "mmcv.ops.nms" not in sys.modules:
        _apply()
    _inject_dormant("mmcv.cnn.bricks.transformer", ["MultiScaleDeformableAttention"])
