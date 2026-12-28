from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class DetectorConfig:
    """Configuration for dual-profile OpenCV blank field detection."""

    dpi: int = 150

    @property
    def scale(self) -> float:
        return self.dpi / 72.0

    # Adaptive binarization
    adaptive_block_size: int = 15
    adaptive_c: int = 8

    # Base geometry thresholds — allow full-width answer blanks (450-500pt on 595pt page)
    min_line_length_pt: float = 30.0
    max_line_width_ratio: float = 0.95
    min_aspect_ratio: float = 6.0
    page_margin_ratio: float = 0.04

    # T-junction detection
    vertical_min_line_len_pt: float = 18.0
    endpoint_zone_ratio: float = 0.12
    endpoint_pad_pt: float = 2.0
    t_junction_min_intersect_px: int = 3

    # Clearance scanning
    max_clearance_scan_pt: float = 24.0
    clearance_dark_pixel_threshold: int = 200
    clearance_row_density_threshold: float = 0.05
    max_clearance_dark_pixel_density: float = 0.35
    input_clearance_margin_pt: float = 1.0
    baseline_overlap_pt: float = 1.5

    # --- PROFILE 1: STANDALONE BLANKS ---
    # Clearance: three-tier model (gate / scoring_min / optimal)
    #   gate = minimum physical clearance to create a field at all
    #   scoring_min = clearance below which space_score = 0.0
    #   optimal = clearance at which space_score = 1.0
    standalone_min_clearance_gate_pt: float = 8.0
    standalone_clearance_scoring_min_pt: float = 8.0
    standalone_optimal_clearance_pt: float = 15.5
    standalone_optimal_length_pt: float = 100.0
    standalone_length_range_pt: float = 100.0
    standalone_min_input_height_pt: float = 14.0
    standalone_max_input_height_pt: float = 20.0
    standalone_isolation_window_pt: float = 16.0

    # --- WORKSHEET STACK ISOLATION ---
    # Signals a regular worksheet stack (distinct from fragments/grids)
    standalone_expected_row_height_pt: float = 14.0
    standalone_row_height_tolerance_pt: float = 4.0
    standalone_min_spacing_ratio: float = 0.5

    # --- PROFILE 2: INLINE CLOZE BLANKS ---
    # Generalized for short inline blanks (40-100pt, e.g. "_________") — not overfitted to 200pt+ long lines
    inline_min_clearance_pt: float = 2.0  # restored: <2pt on text => hard reject unless horizontal continuation
    inline_optimal_clearance_pt: float = 9.8
    inline_optimal_length_pt: float = 70.0  # centered for 40-100pt classics; long lines still score via structural path
    inline_length_range_pt: float = 90.0  # 40pt => 0.66, boosted to >=0.8 via gate below
    inline_min_input_height_pt: float = 8.0
    inline_max_input_height_pt: float = 13.0
    inline_isolation_window_pt: float = 8.0
    inline_min_length_trigger_pt: float = 40.0  # was 150 — now short inline blanks are evaluated as INLINE_CLOZE

    # Isolation and deduplication
    neighbor_min_length_ratio: float = 0.40
    max_parallel_neighbor_lines: int = 1
    self_exclusion_iou_threshold: float = 0.60
    neighbor_min_aspect_ratio: float = 4.0
    neighbor_horizontal_overlap_ratio: float = 0.30

    # Scoring weights
    score_weight_length: float = 0.35
    score_weight_space: float = 0.40
    score_weight_isolation: float = 0.25
    confidence_threshold: float = 0.70

    # --- PROFILE 3: DOTTED BLANKS ---
    # Detection mode flags
    dotted_enable_dot_sequences: bool = True
    dotted_enable_thin_lines: bool = True

    # Connected component filters
    dotted_max_dot_width_pt: float = 10.0
    dotted_max_dot_height_pt: float = 10.0
    dotted_max_dot_area_px: int = 300

    # Text rejection: sequences with high vertical spread are text, not dots
    dotted_max_component_vert_span_pt: float = 5.0
    dotted_max_component_avg_height_pt: float = 6.0
    dotted_max_component_h_cv: float = 0.5

    # Sequence assembly
    dotted_y_tolerance_pt: float = 3.0
    dotted_min_dot_count: int = 8
    dotted_min_span_pt: float = 80.0

    # Gap analysis
    dotted_min_gap_pt: float = 2.0
    dotted_max_gap_pt: float = 40.0
    dotted_max_gap_cv: float = 1.5

    # Merging fragmented segments
    dotted_merge_max_gap_pt: float = 50.0

    # Thin-line detection (solid underlines used as fill-in blanks)
    dotted_thin_line_min_h_pt: float = 1.0
    dotted_thin_line_max_h_pt: float = 4.0
    dotted_thin_line_min_w_pt: float = 80.0
    dotted_thin_line_min_aspect: float = 15.0

    # Clearance (reuse existing clearance scanning logic)
    dotted_min_clearance_pt: float = 2.0
    dotted_min_text_density_above: float = 0.02

    # --- DOTTED INLINE PATH (separate from standalone) ---
    dotted_inline_min_dot_count: int = 5
    dotted_inline_min_span_pt: float = 25.0
    # Maximum dot-to-dot spacing for an inline blank.  Printed fill-in
    # dots are tightly packed (~3.5-4pt); looser clusters are text noise.
    dotted_inline_max_gap_pt: float = 5.0
    # Gap used to SPLIT y-groups into candidate runs.  Kept looser than
    # dotted_inline_max_gap_pt so runs survive per-gap variation; stray
    # text is removed separately by the component-height outlier filter.
    dotted_inline_split_gap_pt: float = 8.0
    dotted_inline_max_gap_cv: float = 0.6
    dotted_inline_max_component_h_cv: float = 0.25
    dotted_inline_max_vert_span_pt: float = 5.0
    dotted_inline_max_avg_height_pt: float = 6.0
    dotted_inline_max_width_ratio: float = 0.80
    # Text-embedded fragment veto: dark-pixel density allowed in the ring
    # surrounding an inline dot run (8pt padding, run bbox excluded). Dot-like
    # runs inside dense text rows are glyph fragments (i-dots, punctuation,
    # diacritics), not blanks; true inline blanks sit in sparse cells/slots.
    # Measured separation: true blanks <= 0.09, text-embedded FPs >= 0.16.
    dotted_inline_max_neighborhood_density: float = 0.12

    # Dotted rules: uniform dot sequences wider than this fraction of the
    # page are structural separators, not fill-in blanks.
    dotted_separator_max_width_ratio: float = 0.30

    # Solid rulers / table lines: thin solid lines wider than this fraction
    # of the page are structural (separators, table borders), not blanks.
    thin_line_structural_max_width_ratio: float = 0.50

    # --- STRUCTURAL EXCLUSION ---
    # (uses dotted_separator_max_width_ratio / thin_line_structural_max_width_ratio above)

    # --- CSS-BORDER (retained for geometric clipping conservative gate) ---
    # Phase 6.4 CSS_BORDER profile removed; these two thresholds are kept only
    # for apply_geometric_clipping's width check (50-75pt). Not used for detection.
    css_border_min_width_pt: float = 50.0
    css_border_max_width_pt: float = 75.0
    # Text context for inline structural acceptance (Q2) — reused by _has_inline_text_context
    css_border_context_width_pt: float = 30.0
    css_border_min_text_density: float = 0.02

    # --- PDF-NATIVE VECTOR DETECTOR (Phase 2) ---
    # Vector lines that are wide and thin are considered field candidates.
    # Thresholds are configurable and validated on the regression corpus,
    # not frozen as document-specific constants.
    vector_min_length_pt: float = 30.0
    vector_max_thickness_pt: float = 4.0
    vector_min_aspect_ratio: float = 6.0
    vector_max_width_ratio: float = 0.95
    vector_min_confidence: float = 0.75

    # --- TEXT CONTEXT DETECTOR (Phase 3) ---
    # Native text layer analysis for inline blanks. Thresholds are
    # configurable and validated on the regression corpus.
    text_min_gap_pt: float = 30.0
    text_min_blank_width_pt: float = 25.0
    text_max_blank_width_pt: float = 250.0
    text_min_underscore_len: int = 2
    text_min_dot_len: int = 3
    text_context_min_confidence: float = 0.6
    text_context_gap_confidence: float = 0.7
    text_context_underscore_confidence: float = 0.85

    # --- OCR DETECTOR (Phase 5) ---
    # Adaptive heuristic: OCR only for raster pages where native text is sparse.
    # Language is configurable, not hard-coded English.
    ocr_enabled: bool = True
    ocr_language: str = "en"
    ocr_min_confidence: float = 0.5
    ocr_min_text_length: int = 5
    ocr_use_heuristic: bool = True

    # --- CANDIDATE FUSION (Phase 4) ---
    # Geometric clustering thresholds — configurable, not magic numbers
    fusion_iou_threshold: float = 0.3
    fusion_center_distance_pt: float = 10.0
    fusion_width_diff_ratio: float = 0.4
    fusion_height_diff_ratio: float = 0.5
    fusion_horizontal_overlap_ratio: float = 0.6

    # Cross-detector deduplication
    dedup_iou_threshold: float = 0.5

    # --- LOGICAL FIELD GROUPING (Phase 6.1) ---
    # Multi-line answer areas: several horizontal lines that are one logical field.
    # Grouping is per-page, never across pages, requires uniform vertical spacing
    # and strong horizontal alignment. Not document-specific.
    # To avoid merging worksheet stacks (40 lines × 14pt), grouping is capped by
    # max group size and max total height. Extended gap tier allows sparse stacks
    # like multi_line.pdf (gap 41.8pt) only when alignment and regularity are strong.
    logical_grouping_enabled: bool = True
    logical_grouping_min_group_size: int = 2
    logical_grouping_max_group_size: int = 5
    logical_grouping_min_vert_gap_pt: float = 8.0
    logical_grouping_max_vert_gap_pt: float = 32.0  # normal tier
    # Extended tier: larger gaps allowed only with stricter alignment (e.g. multi_line 41.8pt)
    logical_grouping_extended_max_vert_gap_pt: float = 50.0
    logical_grouping_extended_horiz_overlap_ratio: float = 0.85
    logical_grouping_extended_width_tolerance: float = 0.15  # => ratio 0.85
    logical_grouping_extended_max_horiz_offset_pt: float = 12.0
    logical_grouping_horiz_overlap_ratio: float = 0.6
    logical_grouping_max_horiz_offset_pt: float = 20.0
    logical_grouping_width_tolerance: float = 0.3
    logical_grouping_max_gap_cv: float = 0.35
    logical_grouping_max_gap_ratio: float = 1.8
    logical_grouping_max_group_height_pt: float = 150.0

    target_sla_ms: int = 500

    # --- CHECKBOX DETECTOR (Phase 8) ---
    # Universal checkbox detection — independent detector, not a line blank.
    # Configurable geometry, border/interior density, confidence — validated on corpus.
    checkbox_enabled: bool = True
    checkbox_min_size_pt: float = 5.0
    checkbox_max_size_pt: float = 40.0
    checkbox_min_aspect_ratio: float = 0.70
    checkbox_max_aspect_ratio: float = 1.30
    checkbox_min_border_density: float = 0.22
    checkbox_max_interior_density: float = 0.18
    checkbox_min_rectangularity: float = 0.55
    checkbox_min_confidence: float = 0.60
    checkbox_border_width_pt: float = 2.0
    checkbox_adaptive_block_size: int = 15
    checkbox_adaptive_c: int = 8
    # --- CHECKBOX RASTER ROBUSTNESS (grayscale path) ---
    # Second binarization pass (Otsu) recovers pale/thin borders lost by a
    # single adaptive threshold on textured background. Candidates from both
    # passes merge at candidate level with IoU dedup (never OR of masks).
    checkbox_enable_otsu_fallback: bool = True
    # Light Gaussian blur before thresholding suppresses JPEG speckle while
    # preserving 1px borders (sigma ~0.8, 3x3 kernel).
    checkbox_enable_blur: bool = True
    # Debug/visualization mode: collect per-contour rejection reasons and
    # allow render_checkbox_debug() overlay. Off by default (no API change).
    checkbox_debug: bool = False

    # --- RASTER SCALE REFERENCE (IMAGE branch) ---
    # Uploaded rasters carry no DPI metadata, so the px->pt scale of an input
    # image is derived from the page size the pt thresholds are written
    # against (A4). cfg.scale only describes the PDF render (dpi=150) and
    # must not be reused for images: reading a 300dpi upload at cfg.scale
    # makes every object measure ~2x larger in pt, which pushes glyph loops
    # past the small-box gate and lets them through as checkboxes.
    # Measured against the LONG side, so portrait and landscape agree.
    image_ref_page_long_pt: float = 841.9

    # --- SCAN-AWARE DETECTION (Phase 10) ---
    # Master toggle for the per-page scan-aware pipeline that runs inside
    # POST /api/pdf/detect-fields. When True, pages classified as RASTER or
    # MIXED are additionally processed by the scan composition layer
    # (app/detectors/scan/) which reuses LineBlankImageFieldDetector for
    # raster TEXT blanks and the shared grayscale checkbox raster path on a
    # shape-preserving CLAHE-enhanced render, plus OCR-as-context confidence
    # enrichment. DIGITAL pages and the vector/digital pipeline are never
    # touched. When False, detect_all behaves exactly like the pre-scan
    # baseline. The toggle itself never influences page classification.
    scan_aware_detection_enabled: bool = True

    # --- E4 INFORMAL FIELD HEURISTICS (independent feature flags) ---
    table_cell_detection_enabled: bool = True
    table_cell_padding_pt: float = 4.0
    table_cell_min_width_pt: float = 16.0
    table_cell_min_height_pt: float = 12.0
    table_cell_max_width_ratio: float = 0.60
    table_cell_max_height_ratio: float = 0.40
    table_cell_line_tolerance_pt: float = 1.5
    table_cell_min_confidence: float = 0.75
    table_cell_enable_raster_fallback: bool = True

    bracket_blank_detection_enabled: bool = True
    bracket_blank_min_width_pt: float = 12.0
    bracket_blank_min_confidence: float = 0.78

    insertion_point_detection_enabled: bool = True
    insertion_point_min_gap_pt: float = 18.0
    insertion_point_median_gap_multiplier: float = 4.0
    insertion_point_min_gap_height_ratio: float = 1.2
    insertion_point_padding_pt: float = 3.0
    insertion_point_min_confidence: float = 0.72

    long_line_decorative_filter_enabled: bool = True
    long_line_decorative_max_width_ratio: float = 0.72
    long_line_heading_gap_pt: float = 14.0
    long_line_heading_size_ratio: float = 1.12

    def __post_init__(self) -> None:
        if self.dpi <= 0:
            raise ValueError("dpi must be positive")
        if self.adaptive_block_size < 3 or self.adaptive_block_size % 2 == 0:
            raise ValueError("adaptive_block_size must be an odd integer >= 3")
        if self.min_line_length_pt <= 0 or self.vertical_min_line_len_pt <= 0:
            raise ValueError("Line lengths must be positive")
        if not (0.0 <= self.page_margin_ratio < 0.5):
            raise ValueError("page_margin_ratio must be in [0, 0.5)")
        if not (0.0 < self.max_line_width_ratio <= 1.0):
            raise ValueError("max_line_width_ratio must be in (0, 1.0]")
        if self.standalone_min_input_height_pt > self.standalone_max_input_height_pt:
            raise ValueError("standalone min_input_height cannot exceed max_input_height")
        if self.inline_min_input_height_pt > self.inline_max_input_height_pt:
            raise ValueError("inline min_input_height cannot exceed max_input_height")
        if self.standalone_clearance_scoring_min_pt > self.standalone_optimal_clearance_pt:
            raise ValueError("standalone_clearance_scoring_min_pt cannot exceed standalone_optimal_clearance_pt")
        if self.standalone_min_clearance_gate_pt <= 0:
            raise ValueError("standalone_min_clearance_gate_pt must be > 0")
        if self.standalone_clearance_scoring_min_pt <= 0:
            raise ValueError("standalone_clearance_scoring_min_pt must be > 0")
        if self.standalone_row_height_tolerance_pt <= 0:
            raise ValueError("standalone_row_height_tolerance_pt must be > 0")
        if not (0.0 < self.standalone_min_spacing_ratio <= 1.0):
            raise ValueError("standalone_min_spacing_ratio must be in (0, 1.0]")
        if not (0.0 <= self.confidence_threshold <= 1.0):
            raise ValueError("confidence_threshold must be in [0, 1.0]")
        total_w = self.score_weight_length + self.score_weight_space + self.score_weight_isolation
        if not (0.99 <= total_w <= 1.01):
            raise ValueError("Score weights must sum to 1.0 (+-0.01)")
        if not (0.0 <= self.dedup_iou_threshold <= 1.0):
            raise ValueError("dedup_iou_threshold must be in [0.0, 1.0]")
        if self.dotted_max_dot_width_pt <= 0 or self.dotted_max_dot_height_pt <= 0:
            raise ValueError("Dotted dot dimensions must be positive")
        if self.dotted_min_dot_count < 1:
            raise ValueError("dotted_min_dot_count must be >= 1")
        if self.dotted_min_span_pt <= 0:
            raise ValueError("dotted_min_span_pt must be positive")
        if self.dotted_min_gap_pt <= 0:
            raise ValueError("dotted_min_gap_pt must be positive")
        if self.dotted_max_gap_pt <= self.dotted_min_gap_pt:
            raise ValueError("dotted_max_gap_pt must be > dotted_min_gap_pt")
        if self.dotted_max_gap_cv <= 0:
            raise ValueError("dotted_max_gap_cv must be positive")
        if self.dotted_thin_line_min_h_pt <= 0:
            raise ValueError("dotted_thin_line_min_h_pt must be positive")
        if self.dotted_thin_line_max_h_pt < self.dotted_thin_line_min_h_pt:
            raise ValueError("dotted_thin_line_max_h_pt must be >= min_h_pt")
        if self.dotted_thin_line_min_w_pt <= 0:
            raise ValueError("dotted_thin_line_min_w_pt must be positive")
        if self.dotted_thin_line_min_aspect <= 0:
            raise ValueError("dotted_thin_line_min_aspect must be positive")
        if self.dotted_inline_min_dot_count < 1:
            raise ValueError("dotted_inline_min_dot_count must be >= 1")
        if self.dotted_inline_min_span_pt <= 0:
            raise ValueError("dotted_inline_min_span_pt must be positive")
        if self.dotted_inline_max_gap_pt <= 0:
            raise ValueError("dotted_inline_max_gap_pt must be positive")
        if self.dotted_inline_split_gap_pt < self.dotted_inline_max_gap_pt:
            raise ValueError("dotted_inline_split_gap_pt must be >= dotted_inline_max_gap_pt")
        if self.dotted_inline_max_gap_cv <= 0:
            raise ValueError("dotted_inline_max_gap_cv must be positive")
        if self.dotted_inline_max_component_h_cv <= 0:
            raise ValueError("dotted_inline_max_component_h_cv must be positive")
        if self.dotted_inline_max_vert_span_pt <= 0:
            raise ValueError("dotted_inline_max_vert_span_pt must be positive")
        if self.dotted_inline_max_avg_height_pt <= 0:
            raise ValueError("dotted_inline_max_avg_height_pt must be positive")
        if not (0.0 < self.dotted_inline_max_width_ratio <= 1.0):
            raise ValueError("dotted_inline_max_width_ratio must be in (0, 1.0]")
        if not (0.0 <= self.dotted_inline_max_neighborhood_density <= 1.0):
            raise ValueError("dotted_inline_max_neighborhood_density must be in [0.0, 1.0]")
        if not (0.0 < self.dotted_separator_max_width_ratio <= 1.0):
            raise ValueError("dotted_separator_max_width_ratio must be in (0, 1.0]")
        if not (0.0 < self.thin_line_structural_max_width_ratio <= 1.0):
            raise ValueError("thin_line_structural_max_width_ratio must be in (0, 1.0]")
        if self.css_border_min_width_pt <= 0:
            raise ValueError("css_border_min_width_pt must be positive")
        if self.css_border_max_width_pt <= self.css_border_min_width_pt:
            raise ValueError("css_border_max_width_pt must be > css_border_min_width_pt")
        if self.css_border_context_width_pt <= 0:
            raise ValueError("css_border_context_width_pt must be positive")
        if not (0.0 <= self.css_border_min_text_density <= 1.0):
            raise ValueError("css_border_min_text_density must be in [0.0, 1.0]")
        if self.vector_min_length_pt <= 0:
            raise ValueError("vector_min_length_pt must be positive")
        if self.vector_max_thickness_pt <= 0:
            raise ValueError("vector_max_thickness_pt must be positive")
        if self.vector_min_aspect_ratio <= 0:
            raise ValueError("vector_min_aspect_ratio must be positive")
        if not (0.0 < self.vector_max_width_ratio <= 1.0):
            raise ValueError("vector_max_width_ratio must be in (0, 1.0]")
        if not (0.0 <= self.vector_min_confidence <= 1.0):
            raise ValueError("vector_min_confidence must be in [0.0, 1.0]")
        if self.text_min_gap_pt <= 0:
            raise ValueError("text_min_gap_pt must be positive")
        if self.text_min_blank_width_pt <= 0:
            raise ValueError("text_min_blank_width_pt must be positive")
        if self.text_max_blank_width_pt <= self.text_min_blank_width_pt:
            raise ValueError("text_max_blank_width_pt must be > text_min_blank_width_pt")
        if self.text_min_underscore_len < 1:
            raise ValueError("text_min_underscore_len must be >=1")
        if self.text_min_dot_len < 1:
            raise ValueError("text_min_dot_len must be >=1")
        if not (0.0 <= self.text_context_min_confidence <= 1.0):
            raise ValueError("text_context_min_confidence must be in [0.0, 1.0]")
        if not (0.0 <= self.text_context_gap_confidence <= 1.0):
            raise ValueError("text_context_gap_confidence must be in [0.0, 1.0]")
        if not (0.0 <= self.text_context_underscore_confidence <= 1.0):
            raise ValueError("text_context_underscore_confidence must be in [0.0, 1.0]")
        if not isinstance(self.ocr_enabled, bool):
            raise ValueError("ocr_enabled must be bool")
        if not isinstance(self.ocr_language, str) or not self.ocr_language.strip():
            raise ValueError("ocr_language must be non-empty string")
        if not (0.0 <= self.ocr_min_confidence <= 1.0):
            raise ValueError("ocr_min_confidence must be in [0.0, 1.0]")
        if self.ocr_min_text_length < 0:
            raise ValueError("ocr_min_text_length must be >=0")
        if not isinstance(self.ocr_use_heuristic, bool):
            raise ValueError("ocr_use_heuristic must be bool")
        if not (0.0 <= self.fusion_iou_threshold <= 1.0):
            raise ValueError("fusion_iou_threshold must be in [0.0, 1.0]")
        if self.fusion_center_distance_pt <= 0:
            raise ValueError("fusion_center_distance_pt must be positive")
        if not (0.0 <= self.fusion_width_diff_ratio <= 1.0):
            raise ValueError("fusion_width_diff_ratio must be in [0.0, 1.0]")
        if not (0.0 <= self.fusion_height_diff_ratio <= 1.0):
            raise ValueError("fusion_height_diff_ratio must be in [0.0, 1.0]")
        if not (0.0 <= self.fusion_horizontal_overlap_ratio <= 1.0):
            raise ValueError("fusion_horizontal_overlap_ratio must be in [0.0, 1.0]")
        if not isinstance(self.logical_grouping_enabled, bool):
            raise ValueError("logical_grouping_enabled must be bool")
        if self.logical_grouping_min_group_size < 2:
            raise ValueError("logical_grouping_min_group_size must be >=2")
        if self.logical_grouping_min_vert_gap_pt < 0:
            raise ValueError("logical_grouping_min_vert_gap_pt must be >=0")
        if self.logical_grouping_max_vert_gap_pt <= self.logical_grouping_min_vert_gap_pt:
            raise ValueError("logical_grouping_max_vert_gap_pt must be > min")
        if not (0.0 <= self.logical_grouping_horiz_overlap_ratio <= 1.0):
            raise ValueError("logical_grouping_horiz_overlap_ratio must be in [0.0, 1.0]")
        if self.logical_grouping_max_horiz_offset_pt < 0:
            raise ValueError("logical_grouping_max_horiz_offset_pt must be >=0")
        if not (0.0 <= self.logical_grouping_width_tolerance <= 1.0):
            raise ValueError("logical_grouping_width_tolerance must be in [0.0, 1.0]")
        if self.logical_grouping_max_gap_cv <= 0:
            raise ValueError("logical_grouping_max_gap_cv must be positive")
        if self.logical_grouping_max_gap_ratio <= 1.0:
            raise ValueError("logical_grouping_max_gap_ratio must be >1.0")
        if self.logical_grouping_max_group_size < 2:
            raise ValueError("logical_grouping_max_group_size must be >=2")
        if self.logical_grouping_max_group_height_pt <= 0:
            raise ValueError("logical_grouping_max_group_height_pt must be positive")
        if self.logical_grouping_extended_max_vert_gap_pt <= self.logical_grouping_max_vert_gap_pt:
            raise ValueError("logical_grouping_extended_max_vert_gap_pt must be > max_vert_gap_pt")
        if not (0.0 <= self.logical_grouping_extended_horiz_overlap_ratio <= 1.0):
            raise ValueError("logical_grouping_extended_horiz_overlap_ratio must be in [0.0, 1.0]")
        if not (0.0 <= self.logical_grouping_extended_width_tolerance <= 1.0):
            raise ValueError("logical_grouping_extended_width_tolerance must be in [0.0, 1.0]")
        if self.logical_grouping_extended_max_horiz_offset_pt < 0:
            raise ValueError("logical_grouping_extended_max_horiz_offset_pt must be >=0")
        if self.checkbox_min_size_pt <= 0 or self.checkbox_max_size_pt <= self.checkbox_min_size_pt:
            raise ValueError("checkbox_min/max_size_pt must be positive and max>min")
        if self.image_ref_page_long_pt <= 0:
            raise ValueError("image_ref_page_long_pt must be positive")
        if not (0.0 < self.checkbox_min_aspect_ratio <= self.checkbox_max_aspect_ratio):
            raise ValueError("checkbox aspect ratio range must be positive and min<=max")
        if not (0.0 <= self.checkbox_min_border_density <= 1.0):
            raise ValueError("checkbox_min_border_density must be in [0,1]")
        if not (0.0 <= self.checkbox_max_interior_density <= 1.0):
            raise ValueError("checkbox_max_interior_density must be in [0,1]")
        if not (0.0 <= self.checkbox_min_rectangularity <= 1.0):
            raise ValueError("checkbox_min_rectangularity must be in [0,1]")
        if not (0.0 <= self.checkbox_min_confidence <= 1.0):
            raise ValueError("checkbox_min_confidence must be in [0,1]")
        if self.checkbox_border_width_pt <= 0:
            raise ValueError("checkbox_border_width_pt must be >0")
        if self.checkbox_adaptive_block_size < 3 or self.checkbox_adaptive_block_size % 2 == 0:
            raise ValueError("checkbox_adaptive_block_size must be odd >=3")
        if not isinstance(self.checkbox_enabled, bool):
            raise ValueError("checkbox_enabled must be bool")
        if not isinstance(self.checkbox_enable_otsu_fallback, bool):
            raise ValueError("checkbox_enable_otsu_fallback must be bool")
        if not isinstance(self.checkbox_enable_blur, bool):
            raise ValueError("checkbox_enable_blur must be bool")
        if not isinstance(self.checkbox_debug, bool):
            raise ValueError("checkbox_debug must be bool")
        if not isinstance(self.scan_aware_detection_enabled, bool):
            raise ValueError("scan_aware_detection_enabled must be bool")
        for _flag_name in (
            "table_cell_detection_enabled",
            "table_cell_enable_raster_fallback",
            "bracket_blank_detection_enabled",
            "insertion_point_detection_enabled",
            "long_line_decorative_filter_enabled",
        ):
            if not isinstance(getattr(self, _flag_name), bool):
                raise ValueError(f"{_flag_name} must be bool")
        if self.table_cell_padding_pt < 0:
            raise ValueError("table_cell_padding_pt must be >= 0")
        if self.table_cell_min_width_pt <= 0 or self.table_cell_min_height_pt <= 0:
            raise ValueError("table cell min dimensions must be positive")
        if not (0.0 < self.table_cell_max_width_ratio <= 1.0):
            raise ValueError("table_cell_max_width_ratio must be in (0, 1]")
        if not (0.0 < self.table_cell_max_height_ratio <= 1.0):
            raise ValueError("table_cell_max_height_ratio must be in (0, 1]")
        if self.table_cell_line_tolerance_pt <= 0:
            raise ValueError("table_cell_line_tolerance_pt must be positive")
        if not (0.0 <= self.table_cell_min_confidence <= 1.0):
            raise ValueError("table_cell_min_confidence must be in [0, 1]")
        if self.bracket_blank_min_width_pt <= 0:
            raise ValueError("bracket_blank_min_width_pt must be positive")
        if not (0.0 <= self.bracket_blank_min_confidence <= 1.0):
            raise ValueError("bracket_blank_min_confidence must be in [0, 1]")
        if self.insertion_point_min_gap_pt <= 0:
            raise ValueError("insertion_point_min_gap_pt must be positive")
        if self.insertion_point_median_gap_multiplier <= 1.0:
            raise ValueError("insertion_point_median_gap_multiplier must be > 1")
        if self.insertion_point_min_gap_height_ratio <= 0:
            raise ValueError("insertion_point_min_gap_height_ratio must be positive")
        if self.insertion_point_padding_pt < 0:
            raise ValueError("insertion_point_padding_pt must be >= 0")
        if not (0.0 <= self.insertion_point_min_confidence <= 1.0):
            raise ValueError("insertion_point_min_confidence must be in [0, 1]")
        if not (0.0 < self.long_line_decorative_max_width_ratio <= 1.0):
            raise ValueError("long_line_decorative_max_width_ratio must be in (0, 1]")
        if self.long_line_heading_gap_pt < 0:
            raise ValueError("long_line_heading_gap_pt must be >= 0")
        if self.long_line_heading_size_ratio <= 1.0:
            raise ValueError("long_line_heading_size_ratio must be > 1")
