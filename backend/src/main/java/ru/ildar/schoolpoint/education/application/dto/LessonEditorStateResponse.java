package ru.ildar.schoolpoint.education.application.dto;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Персональное UI-состояние редактора урока (ответ GET/PUT .../editor-state).
 * <p>
 * {@code expandedPdfBlockId} — id PDF-блока, открытого в панели текущего
 * пользователя ({@code null} = панель закрыта, в том числе lazy default при
 * отсутствии строки). Значение, указывающее на несуществующий блок, читатели
 * трактуют как отсутствие (панель не открывается).
 * <p>
 * V195 (общая панель документов): {@code expandedBlockKind} — активный вид
 * ({@code PDF} | {@code EPUB}; {@code null} = legacy-строка без kind,
 * читается по {@code expandedPdfBlockId}); {@code expandedEpubBlockId} —
 * id открытого EPUB-блока; {@code epubLocation} — персональный прогресс
 * чтения (opaque-строка frontend). Двухаргументный конструктор сохранён
 * для совместимости существующих потребителей.
 */
@Getter
@Setter
@NoArgsConstructor
public class LessonEditorStateResponse {

    private String expandedPdfBlockId;

    private Instant updatedAt;

    private String expandedBlockKind;

    private String expandedEpubBlockId;

    private String epubLocation;

    public LessonEditorStateResponse(String expandedPdfBlockId, Instant updatedAt) {
        this.expandedPdfBlockId = expandedPdfBlockId;
        this.updatedAt = updatedAt;
    }

    public LessonEditorStateResponse(String expandedPdfBlockId, Instant updatedAt,
                                     String expandedBlockKind, String expandedEpubBlockId,
                                     String epubLocation) {
        this.expandedPdfBlockId = expandedPdfBlockId;
        this.updatedAt = updatedAt;
        this.expandedBlockKind = expandedBlockKind;
        this.expandedEpubBlockId = expandedEpubBlockId;
        this.epubLocation = epubLocation;
    }
}
