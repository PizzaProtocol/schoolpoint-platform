"""Debug probe: what is valid_mask in _bbox_post_process (train venv only)."""
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
SERVICE_ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, SERVICE_ROOT)

from ml.training.macos_shim import apply as _apply_shim

_apply_shim()

import torch
from mmengine.config import Config
from mmengine.registry import MODELS
import mmdet.datasets  # noqa
import mmdet.evaluation  # noqa
import mmdet.models  # noqa
from mmengine.runner import Runner

cfg = Config.fromfile(sys.argv[1])
runner = Runner(
    model=cfg.model,
    work_dir="/tmp/dbg",
    default_scope=cfg.get("default_scope", "mmdet"),
    train_dataloader=cfg.train_dataloader,
    optim_wrapper=cfg.optim_wrapper,
    train_cfg=cfg.train_cfg,
    val_dataloader=cfg.val_dataloader,
    val_cfg=cfg.val_cfg,
    val_evaluator=cfg.val_evaluator,
)
runner.call_hook("before_run")
runner.model.eval()
batch = next(iter(runner.val_dataloader))
with torch.no_grad():
    data = runner.model.data_preprocessor(batch, False)
    feats = runner.model.extract_feat(data["inputs"])
    head = runner.model.bbox_head
    cls_scores, bbox_preds = head.forward(feats)
    print("levels:", len(cls_scores), [tuple(s.shape) for s in cls_scores])
    mlvl_priors = head.prior_generator.grid_priors(
        [s.shape[-2:] for s in cls_scores], dtype=cls_scores[0].dtype,
        device=cls_scores[0].device)
    print("priors:", [tuple(p.shape) for p in mlvl_priors])
    for i, (cs, bp) in enumerate(zip(cls_scores, bbox_preds)):
        print(f"L{i} cls finite={torch.isfinite(cs).all().item()} "
              f"bbox finite={torch.isfinite(bp).all().item()} "
              f"cls_max={cs.max().item():.3f}")
    # Full predict path with mask-type probe.
    import mmdet.models.dense_heads.base_dense_head as _bdh

    _orig = _bdh.BaseDenseHead._bbox_post_process

    def _probed(self, results=None, cfg=None, **kw):
        try:
            return _orig(self, results=results, cfg=cfg, **kw)
        except AssertionError:
            import traceback

            print("PROBE: bboxes type:", type(results.bboxes),
                  "scores:", tuple(results.scores.shape),
                  "test_cfg min_bbox_size:", (cfg or {}).get("min_bbox_size"))
            raise

    _bdh.BaseDenseHead._bbox_post_process = _probed
    try:
        out = runner.model.predict(data["inputs"], data["data_samples"])
        print("predict ok:", len(out))
    except AssertionError:
        pass
    # Decisive probe: what exactly arrives at InstanceData.__getitem__?
    from mmengine.structures import instance_data as _idmod

    _orig_get = _idmod.InstanceData.__getitem__

    def _spy(self, item):
        print("SPY type():", type(item), "| __class__:", item.__class__,
              "| dtype:", item.dtype, "| device:", item.device,
              "| req_grad:", item.requires_grad,
              "| is_wrapped:", hasattr(item, "_torchdynamo_orig_callable"))
        return _orig_get(self, item)

    _idmod.InstanceData.__getitem__ = _spy
    try:
        with torch.no_grad():
            out2 = runner.model.predict(data["inputs"], data["data_samples"])
        print("predict ok on retry:", len(out2))
    finally:
        _idmod.InstanceData.__getitem__ = _orig_get
