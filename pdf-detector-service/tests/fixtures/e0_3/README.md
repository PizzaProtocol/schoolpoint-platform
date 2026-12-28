# E0.3 — контрольный корпус из 5 типов неформальных полей

Фикстуры генерируются детерминированно скриптом
`tests/generate_e0_3_fixtures.py`, ground truth лежит рядом в
`*.expected.json` (координаты — canonical PDF points, origin bottom-left,
как в API детектора).

| Тип | PDF | Позитивы | Негативы |
|---|---|---:|---|
| `UNDERLINE` | `e0_3_underlines.pdf` | текст `____` + 2 графических underline | — |
| `LONG_LINE` | `e0_3_long_lines.pdf` | 2 длинные линии для вставки фразы | декоративный разделитель, подчёркивание заголовка |
| `TABLE_CELL` | `e0_3_table_cells.pdf` | 2 пустые ячейки таблицы | полностью заполненная таблица, декоративная сетка |
| `BRACKET_BLANK` | `e0_3_brackets.pdf` | `(        )`, `[        ]` | `(см. рис. 1)`, `(2026)`, `(а)`, `[1]` |
| `INSERTION_POINT` | `e0_3_insertion_points.pdf` | 2 широких разрыва между текстовыми спанами | обычные пробелы, justification, двойные пробелы |

## Baseline до / после E4.2–E4.5

Получено через `tests/evaluate_e0_3_baseline.py` (совпадение — same page,
≥50% горизонтального перекрытия и попадание базовой линии в вертикальный
диапазон ground truth ±10pt; каждое несопоставленное предсказание — FP).
Сырые результаты: `baseline_results.json`.

| Тип | Precision до | Recall до | Precision после | Recall после |
|---|---:|---:|---:|---:|
| `UNDERLINE` | 1.00 | 1.00 | 1.00 | 1.00 |
| `LONG_LINE` | 0.50 | 1.00 | 1.00 | 1.00 |
| `TABLE_CELL` | 0.00 | 0.00 | 1.00 | 1.00 |
| `BRACKET_BLANK` | 0.00 | 0.00 | 1.00 | 1.00 |
| `INSERTION_POINT` | 0.00 | 0.00 | 1.00 | 1.00 |

После E4.2–E4.5: `TABLE_CELL`, `BRACKET_BLANK`, `INSERTION_POINT` включены
по умолчанию отдельными флагами `DetectorConfig`/`Settings` и отдают
canonical bottom-left rect + baseline; `LONG_LINE` дополнительно отсекает
полноширинные декоративные разделители и линии под крупными заголовками.
