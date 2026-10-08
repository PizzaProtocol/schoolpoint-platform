from __future__ import annotations

import cv2
import numpy as np


def find_line_contours(
    gray: np.ndarray,
    adaptive_block_size: int,
    adaptive_c: int,
    v_kernel_len: int,
    h_min_len_px: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Extract clean horizontal and vertical line masks using morphological opening.

    Mathematical contract:
    - cv2.morphologyEx(..., MORPH_OPEN, (1, v_kernel_len)) mathematically eliminates any
      vertical structure whose continuous vertical height is less than v_kernel_len pixels.
    - cv2.morphologyEx(..., MORPH_OPEN, (h_min_len_px, 1)) eliminates any horizontal
      structure whose continuous horizontal width is less than h_min_len_px pixels.
    """
    # 1. Адаптивная бинаризация (инвертированная: линии белые, фон черный)
    binary = cv2.adaptiveThreshold(
        gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        adaptive_block_size,
        adaptive_c,
    )

    # 2. Выделение вертикальных линий
    # Ядро (1, v_kernel_len) стирает любые вертикальные штрихи короче v_kernel_len
    v_len = max(1, int(v_kernel_len))
    v_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, v_len))
    vertical_mask = cv2.morphologyEx(binary, cv2.MORPH_OPEN, v_kernel)

    # 3. Выделение горизонтальных линий (ФИКС ДЛЯ ПОДЧЕРКИВАНИЙ)
    # А. Сначала СКЛЕИВАЕМ горизонтальные микро-разрывы (пунктиры и символы '_').
    # Ядро 15x1 закрасит пробелы шириной до 15 пикселей между черточками.
    fuse_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 1))
    fused_binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, fuse_kernel)

    # Б. Теперь ищем длинные линии уже на склеенном изображении!
    h_len = max(1, int(h_min_len_px))
    h_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (h_len, 1))
    horizontal_mask = cv2.morphologyEx(fused_binary, cv2.MORPH_OPEN, h_kernel)

    return horizontal_mask, vertical_mask


def extract_candidates(
    horizontal_mask: np.ndarray,
    vertical_mask: np.ndarray,
    scale: float,
    page_w_pt: float,
    page_h_pt: float,
    min_length_pt: float,
    max_width_ratio: float,
    min_aspect_ratio: float,
    margin_ratio: float,
) -> list[dict[str, int]]:
    """Extract and validate raw horizontal line candidates from the horizontal mask.

    Strict geometric invariants enforced:
    0. Glyph-cavity veto: tiny AND blob-like contours (letter holes) rejected
    1. Width in PDF points >= min_length_pt
    2. Width in PDF points <= page_w_pt * max_width_ratio (excludes full-width page dividers)
    3. Aspect ratio: w / max(1, h) >= min_aspect_ratio (excludes solid blocks and text chunks)
    4. Margin: Bounding box must not touch outer page margin bands (page_w_pt * margin_ratio)
    """
    contours, _ = cv2.findContours(
        horizontal_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
    )

    min_len_px = min_length_pt * scale
    max_w_px = page_w_pt * max_width_ratio * scale
    margin_x_px = page_w_pt * margin_ratio * scale
    margin_y_px = page_h_pt * margin_ratio * scale
    img_h, img_w = horizontal_mask.shape[:2]

    candidates: list[dict[str, int]] = []

    for cnt in contours:
        x, y, w, h = cv2.boundingRect(cnt)

        # 0. Glyph-cavity gate (полости букв 'o'/'a'/'u'/'e'): замкнутые
        # контуры масштаба 5-10px. Настоящие бланки — длинные тонкие штрихи
        # (толщина штриха 1-3pt; см. Raw Thickness Gate в blank_detector),
        # поэтому безусловный min-height здесь неприменим: отсекаем только
        # объекты, которые ОДНОВРЕМЕННО крошечные (w<12pt и h<10pt) И блочные
        # (aspect<2.0). Тонкие линии любой длины этот гейт пропускает.
        # При дефолтном min_length_pt/aspect гейт избыточен (defense-in-depth),
        # но защищает вызывателей с более мягкими порогами.
        w_pt = w / scale
        h_pt = h / scale
        if w_pt < 12.0 and h_pt < 10.0 and (w / max(1, h)) < 2.0:
            continue

        # 1. Фильтр минимальной длины
        if w < min_len_px:
            continue

        # 2. Фильтр разделителей на всю ширину страницы
        if w > max_w_px:
            continue

        # 3. Фильтр соотношения сторон (защита от плашек и букв)
        if (w / max(1, h)) < min_aspect_ratio:
            continue

        # 4. Фильтр отступа от границ страницы
        if (
            x < margin_x_px
            or (x + w) > (img_w - margin_x_px)
            or y < margin_y_px
            or (y + h) > (img_h - margin_y_px)
        ):
            continue

        candidates.append({"xpx": x, "ypx": y, "wpx": w, "hpx": h})

    # Каноническая сортировка кандидатов: сверху вниз (Y ASC), затем слева направо (X ASC)
    candidates.sort(key=lambda c: (c["ypx"], c["xpx"]))
    return candidates
