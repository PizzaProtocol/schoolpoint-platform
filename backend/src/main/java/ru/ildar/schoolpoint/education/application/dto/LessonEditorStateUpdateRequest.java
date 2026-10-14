package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Тело PUT /api/v1/topics/{topicId}/lessons/{lessonId}/editor-state.
 * <p>
 * {@code expandedPdfBlockId} — id открываемого PDF-блока либо {@code null}
 * (свернуть панель). Формат UUID проверяется здесь (@Pattern → 400);
 * принадлежность id существующему PDF-блоку НЕ проверяется (читатели
 * толерантны к отсутствующим блокам, панель просто не открывается) —
 * строгая связка создала бы гонки порядка записи при удалении блоков.
 * <p>
 * V195 (общая панель документов, все поля опциональны и аддитивны):
 * {@code expandedBlockKind} ({@code PDF} | {@code EPUB}),
 * {@code expandedEpubBlockId} (UUID открываемого EPUB-блока),
 * {@code epubLocation} (прогресс чтения, ≤ 2048). Присутствие любого
 * нового поля переключает запрос на обобщённый путь (один активный
 * документ, взаимоисключение видов проверяет сервис); запрос только
 * с {@code expandedPdfBlockId} идёт legacy-путём без изменения поведения.
 */
@Getter
@Setter
@NoArgsConstructor
public class LessonEditorStateUpdateRequest {

    @Pattern(
            regexp = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
            message = "expandedPdfBlockId must be a valid UUID")
    private String expandedPdfBlockId;

    @Pattern(
            regexp = "PDF|EPUB",
            message = "expandedBlockKind must be PDF or EPUB")
    private String expandedBlockKind;

    @Pattern(
            regexp = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
            message = "expandedEpubBlockId must be a valid UUID")
    private String expandedEpubBlockId;

    @Size(
            max = 2048,
            message = "epubLocation exceeds max length: 2048")
    private String epubLocation;

    public boolean hasDocumentFields() {
        return expandedBlockKind != null || expandedEpubBlockId != null || epubLocation != null;
    }
}
