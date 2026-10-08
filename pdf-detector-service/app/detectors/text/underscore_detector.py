"""Underscore blank detector: extracts blank fields (___) and dotted lines (....) from PDF text layer."""
from __future__ import annotations

import re
from typing import Any

from app.detectors.models import BBox, DetectedBlank


class UnderscoreBlankDetector:
    """Detects consecutive underscore and dot sequences in PDF text layers.

    Uses PyMuPDF rawdict output to build line text and character mapping
    exclusively from individual char payloads, ignoring unreliable span text.
    """

    def __init__(self, min_underscore_len: int = 2, min_dot_len: int = 3) -> None:
        if min_underscore_len < 1:
            raise ValueError(f"min_underscore_len must be >= 1, got {min_underscore_len}")
        if min_dot_len < 1:
            raise ValueError(f"min_dot_len must be >= 1, got {min_dot_len}")
            
        self._min_len = min_underscore_len
        self._min_dot_len = min_dot_len
        
        # Ловим последовательные _, обычные точки ., центрированные точки · и знак многоточия …
        self._pattern = re.compile(
            rf"_{{{self._min_len},}}"
            rf"|"
            rf"[\.\·]{{{self._min_dot_len},}}"
            rf"|"
            rf"\u2026+"
        )

    def detect(
        self, page_data: dict[str, Any], page_num: int,
    ) -> list[DetectedBlank]:
        """Detect underscore blanks from a PyMuPDF rawdict page."""
        blanks: list[DetectedBlank] = []

        for block in page_data.get("blocks", []):
            if block.get("type", -1) != 0:
                continue

            for line in block.get("lines", []):
                self._process_line(line, page_num, blanks)

        # Применяем геометрическое отсечение от перекрывающего текста
        return self._clip_overlapping_text(blanks, page_data)

    def _process_line(
        self,
        line: dict[str, Any],
        page_num: int,
        blanks: list[DetectedBlank],
    ) -> None:
        """Process a single text line, building text and mapping from chars."""
        line_text = ""
        char_mapping: dict[int, dict[str, Any]] = {}
        idx = 0

        for span in line.get("spans", []):
            for char in span.get("chars", []):
                c = char.get("c", "")
                if not c:
                    continue
                
                # Если пришла лигатура (например, "fi" или "fl" длины 2+), 
                # мы разбиваем её на отдельные буквы.
                # Каждая буква ссылается на один и тот же bbox в char_mapping.
                for single_char in c:
                    line_text += single_char
                    char_mapping[idx] = char
                    idx += 1

        for match in self._pattern.finditer(line_text):
            self._extract_blank(
                match, line_text, char_mapping, page_num, blanks,
            )

    def _extract_blank(
        self,
        match: re.Match[str],
        line_text: str,
        char_mapping: dict[int, dict[str, Any]],
        page_num: int,
        blanks: list[DetectedBlank],
    ) -> None:
        """Extract a single DetectedBlank from a regex match."""
        matched_text = match.group()

        # ЗАЩИТА: если под маску попали буквы или обычный текст — жестко
        # отбрасываем кандидата. Настоящий бланк состоит только из
        # подчёркиваний, точек или многоточий и никогда не содержит букв
        # (латиница/кириллица). Ложные срабатывания на глифах o/u в словах
        # вроде Situation/morning/water/about отсекаются здесь.
        if any(ch.isalpha() for ch in matched_text):
            return

        start, end = match.start(), match.end()
        matched_chars = [char_mapping[i] for i in range(start, end)]

        x0 = min(ch["bbox"][0] for ch in matched_chars)
        y0 = min(ch["bbox"][1] for ch in matched_chars)
        x1 = max(ch["bbox"][2] for ch in matched_chars)
        y1 = max(ch["bbox"][3] for ch in matched_chars)

        left_ctx = line_text[:start]
        right_ctx = line_text[end:]

        blanks.append(DetectedBlank(
            page=page_num,
            type="TEXT_BLANK",
            source="UNDERSCORE",
            bbox=BBox(x=x0, y=y0, width=x1 - x0, height=y1 - y0),
            text=match.group(),
            length=end - start,
            left_context=left_ctx,
            right_context=right_ctx,
        ))

    def _clip_overlapping_text(self, blanks: list[DetectedBlank], page_data: dict[str, Any]) -> list[DetectedBlank]:
        """
        Отсекает части прямоугольника поля (BBox), если они физически
        перекрываются другим текстом на странице (наслоение в PDF).
        """
        if not blanks:
            return blanks

        # 1. Собираем BBox всех "твердых" символов на странице (исключаем _, ., пробелы)
        solid_bboxes = []
        for block in page_data.get("blocks", []):
            if block.get("type", -1) != 0:
                continue
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    for char in span.get("chars", []):
                        c = char.get("c", "")
                        if c.strip() and c not in ("_", "."):
                            solid_bboxes.append(char["bbox"]) # [x0, y0, x1, y1]

        # Дополнительный отступ в пунктах, чтобы гарантированно избежать наезда на края букв
        padding_pt = 1.5

        # 2. Проверяем пересечения и обрезаем поля
        clipped_blanks = []
        for blank in blanks:
            bx0, by0 = blank.bbox.x, blank.bbox.y
            bx1, by1 = bx0 + blank.bbox.width, by0 + blank.bbox.height

            for sx0, sy0, sx1, sy1 in solid_bboxes:
                # Проверка пересечения по вертикали (Y)
                if min(by1, sy1) - max(by0, sy0) > 0:
                    # Проверка пересечения по горизонтали (X)
                    if min(bx1, sx1) - max(bx0, sx0) > 0:
                        # Текст пересекает поле! Выясняем, с какой стороны резать
                        solid_center = (sx0 + sx1) / 2
                        blank_center = (bx0 + bx1) / 2

                        if solid_center < blank_center:
                            # Текст наехал слева -> двигаем левую границу вправо с учетом отступа
                            bx0 = max(bx0, sx1 + padding_pt)
                        else:
                            # Текст наехал справа -> двигаем правую границу влево с учетом отступа
                            bx1 = min(bx1, sx0 - padding_pt)

            # Если после обрезки ширина поля осталась адекватной (больше 5 пунктов), сохраняем его
            if bx1 - bx0 > 5:
                new_bbox = BBox(
                    x=round(bx0, 2), 
                    y=round(by0, 2), 
                    width=round(bx1 - bx0, 2), 
                    height=round(by1 - by0, 2)
                )
                clipped_blank = DetectedBlank(
                    page=blank.page,
                    type=blank.type,
                    source=blank.source,
                    bbox=new_bbox,
                    text=blank.text,
                    length=blank.length,
                    left_context=blank.left_context,
                    right_context=blank.right_context
                )
                clipped_blanks.append(clipped_blank)

        return clipped_blanks
