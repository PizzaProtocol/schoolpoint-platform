"""RTMDet-tiny SchoolPoint template (Stage 2, committed).

Rendered by train.py into a runnable config: the tokens below are replaced
with absolute environment paths (the resolved copy is saved next to the
checkpoint for reproducibility).

Locked training contract:
  framework .... MMDetection 3.3.0 / mmcv-lite 2.1.0 / torch CPU
  model ........ RTMDet-tiny (P5, 640), num_classes=2 (0=CHECKBOX, 1=TEXT_FIELD)
  init ......... COCO-pretrained rtmdet_tiny_8xb32-300e_coco (Apache-2.0)
  input ........ 640x640 letterbox, pad 114 (matches ml_provider contract)
  optimizer .... AdamW lr=2e-4 (explicit, auto_scale OFF), weight_decay=0.05
  schedule ..... 24 epochs, val every 6, best-by-coco/bbox_mAP
  batch ........ 8 (CPU), workers 0 (macOS-safe)
  seed ......... 42
  augmentation . document-safe ONLY: keep-ratio resize, pad, flip 0.5,
                 photometric distortion. NO mosaic/mixup/crop/stretch —
                 they destroy thin checkboxes / dotted / short fields
                 (see docs/ai/dataset-image-fields.md and the task spec).
"""
# Tokens replaced by train.py (never edit the rendered copy by hand):
#   __MMDET_TINY_CFG__  absolute path to rtmdet_tiny_8xb32-300e_coco.py
#   __DATA_ROOT__       absolute path to ml/data
#   __WORK_DIR__        absolute path to ml/work/<run>
#   __LOAD_FROM__       init checkpoint path or URL (pinned in train.py)
#   __SEED__            int
#   __MAX_EPOCHS__      int
#   __BATCH_SIZE__      int
#   __INPUT_SIZE__      int (square model input, 640 default; 960 for Stage 3.4)

_base_ = '__MMDET_TINY_CFG__'

data_root = '__DATA_ROOT__'
work_dir = '__WORK_DIR__'

resume = False
# NOTE: no `load_from`: the pinned COCO checkpoint (80 classes) cannot load
# strictly into a 2-class head. train.py loads backbone+neck manually with
# strict=False (trusted source: pinned URL + sha256 verified) and logs
# skipped keys. Backbone ImageNet init from the base config is disabled for
# the same reason (covered by the COCO init instead).
load_from = None

randomness = dict(seed=__SEED__, deterministic=False)

model = dict(
    backbone=dict(init_cfg=None),
    bbox_head=dict(num_classes=2),
)

metainfo = dict(
    classes=('CHECKBOX', 'TEXT_FIELD'),
    palette=[(220, 20, 60), (119, 11, 32)],
)

train_pipeline = [
    dict(type='LoadImageFromFile'),
    dict(type='LoadAnnotations', with_bbox=True),
    dict(type='Resize', scale=(__INPUT_SIZE__, __INPUT_SIZE__), keep_ratio=True),
    dict(type='Pad', size=(__INPUT_SIZE__, __INPUT_SIZE__), pad_val=dict(img=(114, 114, 114))),
    dict(type='RandomFlip', prob=0.5),
    dict(type='PhotoMetricDistortion'),
    dict(type='PackDetInputs'),
]

test_pipeline = [
    dict(type='LoadImageFromFile'),
    dict(type='Resize', scale=(__INPUT_SIZE__, __INPUT_SIZE__), keep_ratio=True),
    dict(type='Pad', size=(__INPUT_SIZE__, __INPUT_SIZE__), pad_val=dict(img=(114, 114, 114))),
    dict(
        type='PackDetInputs',
        meta_keys=('img_id', 'img_path', 'ori_shape', 'img_shape',
                   'scale_factor')),
]

train_dataloader = dict(
    batch_size=__BATCH_SIZE__,
    num_workers=0,
    persistent_workers=False,
    sampler=dict(type='DefaultSampler', shuffle=True),
    dataset=dict(
        type='CocoDataset',
        data_root=data_root,
        metainfo=metainfo,
        ann_file='coco_train.json',
        data_prefix=dict(img='images/'),
        filter_cfg=dict(filter_empty_gt=True, min_size=8),
        pipeline=train_pipeline,
    ),
)

val_dataloader = dict(
    batch_size=4,
    num_workers=0,
    persistent_workers=False,
    sampler=dict(type='DefaultSampler', shuffle=False),
    dataset=dict(
        type='CocoDataset',
        data_root=data_root,
        metainfo=metainfo,
        ann_file='coco_val.json',
        data_prefix=dict(img='images/'),
        test_mode=True,
        pipeline=test_pipeline,
    ),
)

test_dataloader = val_dataloader

val_evaluator = dict(
    type='CocoMetric',
    ann_file='__DATA_ROOT__/coco_val.json',
    metric='bbox',
    format_only=False,
)
test_evaluator = dict(
    type='CocoMetric',
    ann_file='__DATA_ROOT__/coco_val.json',
    metric='bbox',
    format_only=False,
)

optim_wrapper = dict(
    optimizer=dict(type='AdamW', lr=0.0002, weight_decay=0.05),
)

auto_scale_lr = dict(enable=False)

train_cfg = dict(type='EpochBasedTrainLoop', max_epochs=__MAX_EPOCHS__, val_interval=6)
val_cfg = dict(type='ValLoop')
test_cfg = dict(type='TestLoop')

default_hooks = dict(
    checkpoint=dict(
        type='CheckpointHook',
        interval=6,
        save_best='coco/bbox_mAP',
        rule='greater',
        max_keep_ckpts=2,
    ),
    logger=dict(type='LoggerHook', interval=20),
)
