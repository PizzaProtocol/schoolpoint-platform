package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.LessonEditorStateResponse;
import ru.ildar.schoolpoint.education.domain.document.DocumentLimits;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonEditorState;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonEditorStateRepository;

import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Персональное UI-состояние редактора урока (per-user, per-lesson).
 * <p>
 * Принимает уже резолвленный {@link Lesson} (структурный скоуп topic/lesson
 * и school-контекст проверены вызывающим гардом + {@code @PreAuthorize} на
 * контроллере — тот же контракт, что чтение документа:
 * {@code LESSON_VIEW} + readable). Отдельного {@code LESSON_EDIT} НЕ
 * требуется: раскрытие панели — навигация, доступная и в readOnly-сессиях.
 * <p>
 * Изоляция: {@code userId} всегда берётся из аутентификации и является частью
 * ключа (user, lesson) — чужие состояния недоступны по построению (в запросе
 * нет никакого user id, IDOR невозможен). Оптимистичная блокировка не нужна:
 * единственный писатель значения — его владелец, семантика last-wins внутри
 * пользователя; конкурентные PUT одного пользователя сериализованы атомарным
 * upsert-репозитория.
 * <p>
 * Урок без строки читается как «ничего не развёрнуто» (lazy default, без
 * backfill — как authorReady=false в V191).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonEditorStateService {

    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private final EducationLessonEditorStateRepository editorStateRepository;

    public LessonEditorStateResponse getState(Lesson lesson, Long userId) {
        Objects.requireNonNull(lesson, "lesson must not be null");
        Objects.requireNonNull(userId, "userId must not be null");
        return editorStateRepository
                .findByUserIdAndLessonIdAndIsDeletedFalse(userId, lesson.getId())
                .map(this::toResponse)
                .orElseGet(() -> new LessonEditorStateResponse(null, null));
    }

    /**
     * Сохраняет развёрнутый PDF-блок текущего пользователя
     * ({@code null} — свернуть панель). Возвращает актуальное состояние.
     * <p>
     * Legacy-путь (V194): пишет только pdf-колонку тем же атомарным upsert
     * и дополнительно очищает EPUB-сторону, сохраняя инвариант «один
     * активный документ» и для старых клиентов. Поведение для PDF
     * byte-identical прежнему.
     */
    @Transactional
    public LessonEditorStateResponse setExpandedPdfBlockId(Lesson lesson, String blockId, Long userId) {
        Objects.requireNonNull(lesson, "lesson must not be null");
        Objects.requireNonNull(userId, "userId must not be null");
        if (blockId != null && !UUID_PATTERN.matcher(blockId).matches()) {
            throw new BusinessException("expandedPdfBlockId must be a valid UUID");
        }
        editorStateRepository.upsert(userId, lesson.getId(), blockId);
        editorStateRepository.clearEpubState(userId, lesson.getId());
        LessonEditorState state = editorStateRepository
                .findByUserIdAndLessonIdAndIsDeletedFalse(userId, lesson.getId())
                .orElseThrow(() -> new IllegalStateException(
                        "Editor state row missing right after upsert: user " + userId
                                + ", lesson " + lesson.getId()));
        return toResponse(state);
    }

    /**
     * Сохраняет активное состояние общей панели документов (V195, PDF | EPUB).
     * Инвариант «один активный документ»: установка одного вида очищает
     * другой; {@code kind == null} со всеми id {@code null} сворачивает
     * панель. Прогресс EPUB ({@code epubLocation}) принадлежит открытому
     * EPUB-документу: без {@code epubBlockId} он отклоняется, закрытие
     * документа очищает и прогресс. Возвращает актуальное состояние.
     */
    @Transactional
    public LessonEditorStateResponse setExpandedDocument(Lesson lesson, String kind,
                                                         String pdfBlockId, String epubBlockId,
                                                         String epubLocation, Long userId) {
        Objects.requireNonNull(lesson, "lesson must not be null");
        Objects.requireNonNull(userId, "userId must not be null");
        if (kind != null && !"PDF".equals(kind) && !"EPUB".equals(kind)) {
            throw new BusinessException("expandedBlockKind must be PDF or EPUB");
        }
        if (pdfBlockId != null && !UUID_PATTERN.matcher(pdfBlockId).matches()) {
            throw new BusinessException("expandedPdfBlockId must be a valid UUID");
        }
        if (epubBlockId != null && !UUID_PATTERN.matcher(epubBlockId).matches()) {
            throw new BusinessException("expandedEpubBlockId must be a valid UUID");
        }
        if (epubLocation != null && epubLocation.length() > DocumentLimits.MAX_EPUB_LOCATION_LENGTH) {
            throw new BusinessException("epubLocation exceeds max length: "
                    + DocumentLimits.MAX_EPUB_LOCATION_LENGTH);
        }
        if ("PDF".equals(kind)) {
            if (epubBlockId != null || epubLocation != null) {
                throw new BusinessException("EPUB state must be null when kind is PDF");
            }
        } else if ("EPUB".equals(kind)) {
            if (pdfBlockId != null) {
                throw new BusinessException("PDF state must be null when kind is EPUB");
            }
            if (epubBlockId == null && epubLocation != null) {
                throw new BusinessException("epubLocation requires expandedEpubBlockId");
            }
        } else {
            if (epubBlockId != null || epubLocation != null) {
                throw new BusinessException("expandedBlockKind is required for EPUB state");
            }
        }
        String storedKind = kind != null ? kind
                : (pdfBlockId != null ? "PDF" : null);
        editorStateRepository.upsertDocument(
                userId, lesson.getId(), storedKind, pdfBlockId, epubBlockId, epubLocation);
        LessonEditorState state = editorStateRepository
                .findByUserIdAndLessonIdAndIsDeletedFalse(userId, lesson.getId())
                .orElseThrow(() -> new IllegalStateException(
                        "Editor state row missing right after upsert: user " + userId
                                + ", lesson " + lesson.getId()));
        return toResponse(state);
    }

    private LessonEditorStateResponse toResponse(LessonEditorState state) {
        // Legacy-строки (kind NULL, до V195) читаются по pdf-колонке, как раньше:
        // pdf id установлен = открыт PDF.
        String kind = state.getExpandedBlockKind();
        if (kind == null && state.getExpandedPdfBlockId() != null) {
            kind = "PDF";
        }
        return new LessonEditorStateResponse(
                state.getExpandedPdfBlockId(), state.getUpdatedAt(),
                kind, state.getExpandedEpubBlockId(), state.getEpubLocation());
    }
}
