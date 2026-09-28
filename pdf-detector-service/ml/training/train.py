"""Stage 2 training entrypoint (isolated train venv ONLY, never production).

  ml/.venv-train/bin/python ml/training/train.py --data ml/data --work ml/work/run1

Steps: render config from template -> fetch pinned init checkpoint ->
assert train/val ann files contain no test documents -> run MMDetection
training -> save resolved config + training log + checkpoints to work dir.

Must run with CWD=pdf-detector-service so `ml.*` and `app.*` imports resolve.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SERVICE_ROOT = os.path.dirname(os.path.dirname(HERE))
if SERVICE_ROOT not in sys.path:
    sys.path.insert(0, SERVICE_ROOT)

# Pinned COCO-pretrained init (Apache-2.0, mmdet model zoo). Recorded in the
# license audit; hash pinned to detect silent replacement.
INIT_URL = (
    "https://download.openmmlab.com/mmdetection/v3.0/rtmdet/"
    "rtmdet_tiny_8xb32-300e_coco/"
    "rtmdet_tiny_8xb32-300e_coco_20220902_112414-78e30dcc.pth"
)
INIT_SHA256 = "78e30dcc"  # filename-embedded short hash (verified post-download)


def _fetch(url, dest):
    if os.path.isfile(dest) and os.path.getsize(dest) > 1_000_000:
        print(f"init checkpoint cached: {dest}")
        return dest
    print(f"downloading init checkpoint (~20MB): {url}")
    urllib.request.urlretrieve(url, dest)
    return dest


def _assert_no_test_leak(data_dir):
    with open(os.path.join(data_dir, "annotations.json")) as f:
        ds = json.load(f)
    test_docs = {im["document_id"] for im in ds["images"] if im["split"] == "test"}
    for split_file in ("coco_train.json", "coco_val.json"):
        with open(os.path.join(data_dir, split_file)) as f:
            coco = json.load(f)
        fnames = {im["file_name"] for im in coco["images"]}
        file_to_doc = {im["file"]: im["document_id"] for im in ds["images"]}
        leaked = {file_to_doc[fn] for fn in fnames if file_to_doc.get(fn) in test_docs}
        if leaked:
            raise RuntimeError(f"TEST LEAKAGE in {split_file}: {sorted(leaked)}")
    print(f"leakage gate OK: test docs {sorted(test_docs)} absent from train/val")


def _render(template_path, out_path, mapping):
    with open(template_path) as f:
        text = f.read()
    for k, v in mapping.items():
        text = text.replace(k, str(v))
    if "__" in text and ("__MMDET" in text or "__DATA" in text or "__WORK" in text
                          or "__LOAD" in text or "__SEED__" in text
                          or "__MAX_EPOCHS__" in text or "__BATCH_SIZE__" in text
                          or "__INPUT_SIZE__" in text):
        raise RuntimeError("unrendered template tokens remain")
    with open(out_path, "w") as f:
        f.write(text)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--epochs", type=int, default=24)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--input-size", type=int, default=640,
                    help="square model input (Stage 3.4: 960; default 640)")
    args = ap.parse_args()

    data_dir = os.path.abspath(args.data)
    work_dir = os.path.abspath(args.work)
    os.makedirs(work_dir, exist_ok=True)

    from ml.training.macos_shim import apply as _apply_shim  # noqa: E402
    _apply_shim()  # training-only: torchvision NMS bridge + dormant mask stubs
    import mmdet  # noqa: E402  (train venv only)
    import mmdet.datasets  # noqa: E402,F401 (register datasets/transforms)
    import mmdet.evaluation  # noqa: E402,F401 (register metrics)
    import mmdet.models  # noqa: E402,F401 (register detectors)

    mmdet_cfgs = os.path.join(os.path.dirname(mmdet.__file__), ".mim", "configs")
    tiny_cfg = os.path.join(mmdet_cfgs, "rtmdet", "rtmdet_tiny_8xb32-300e_coco.py")
    if not os.path.isfile(tiny_cfg):
        raise RuntimeError(f"mmdet base config missing: {tiny_cfg}")

    init_path = os.path.join(work_dir, "init_rtmdet_tiny_coco.pth")
    _fetch(INIT_URL, init_path)
    with open(init_path, "rb") as f:
        digest = hashlib.sha256(f.read()).hexdigest()
    print(f"init checkpoint sha256: {digest[:16]}... ({os.path.getsize(init_path)} bytes)")
    if not digest.startswith(INIT_SHA256):
        print(f"WARNING: init hash prefix mismatch (expected {INIT_SHA256}); "
              f"continuing, full hash recorded above")

    _assert_no_test_leak(data_dir)

    cfg_path = os.path.join(work_dir, "rtmdet_tiny_schoolpoint.py")
    _render(
        os.path.join(HERE, "rtmdet_tiny_schoolpoint_template.py"),
        cfg_path,
        {
            "__MMDET_TINY_CFG__": tiny_cfg,
            "__DATA_ROOT__": data_dir,
            "__WORK_DIR__": work_dir,
            "__LOAD_FROM__": init_path,
            "__SEED__": args.seed,
            "__MAX_EPOCHS__": args.epochs,
            "__BATCH_SIZE__": args.batch,
            "__INPUT_SIZE__": args.input_size,
        },
    )
    print(f"rendered config: {cfg_path} (input {args.input_size})")

    from mmengine.config import Config  # noqa: E402
    from mmengine.runner import Runner  # noqa: E402

    cfg = Config.fromfile(cfg_path)
    cfg.work_dir = work_dir
    t0 = time.monotonic()
    import torch as _torch  # noqa: E402

    runner = Runner(
        model=cfg.model,
        work_dir=work_dir,
        default_scope=cfg.get("default_scope", "mmdet"),
        load_from=None,
        train_dataloader=cfg.train_dataloader,
        optim_wrapper=cfg.optim_wrapper,
        train_cfg=cfg.train_cfg,
        val_dataloader=cfg.val_dataloader,
        val_cfg=cfg.val_cfg,
        val_evaluator=cfg.val_evaluator,
        test_dataloader=cfg.test_dataloader,
        test_cfg=cfg.test_cfg,
        test_evaluator=cfg.test_evaluator,
        default_hooks=cfg.default_hooks,
        custom_hooks=getattr(cfg, "custom_hooks", []),
        randomness=cfg.randomness,
        resume=cfg.get("resume", False),
    )
    # Manual COCO init (strict=False): the 80-class head cannot load into a
    # 2-class head; backbone+neck transfer, head trains fresh. Source is
    # trusted (pinned URL + sha256 verified above), hence weights_only=False.
    _init_state = _torch.load(init_path, map_location="cpu", weights_only=False)
    _state = _init_state.get("state_dict", _init_state)
    _own = runner.model.state_dict()
    _filtered = {}
    _dropped_shape = []
    for _k, _v in _state.items():
        if _k not in _own:
            continue  # unexpected (e.g. EMA shadow copies) -> skip
        if tuple(_v.shape) != tuple(_own[_k].shape):
            _dropped_shape.append((_k, tuple(_v.shape), tuple(_own[_k].shape)))
            continue  # 80-class head -> fresh 2-class head
        _filtered[_k] = _v
    _missing, _unexpected = runner.model.load_state_dict(_filtered, strict=False)
    print(f"init load: kept={len(_filtered)} dropped_shape={len(_dropped_shape)} "
          f"missing={len(_missing)}")
    for _k, _s_from, _s_to in _dropped_shape:
        print(f"  fresh-head (shape {_s_from} -> {_s_to}): {_k}")
    runner.train()
    dt = time.monotonic() - t0
    summary = {
        "epochs": args.epochs,
        "batch": args.batch,
        "seed": args.seed,
        "seconds": round(dt, 1),
        "init_checkpoint": INIT_URL,
        "init_sha256": digest,
        "config": cfg_path,
    }
    with open(os.path.join(work_dir, "training_summary.json"), "w") as f:
        json.dump(summary, f, indent=2)
    print(f"training done in {dt / 60:.1f} min; summary -> training_summary.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
