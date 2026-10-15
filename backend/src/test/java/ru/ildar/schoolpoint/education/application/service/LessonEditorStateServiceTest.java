package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.LessonEditorStateResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonEditorState;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonEditorStateRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * {@code ./mvnw -Dtest=LessonEditorStateServiceTest test}.
 *
 * Per-user editor state: lazy default, upsert round-trip, clear-by-null,
 * UUID-shape enforcement, per-(user, lesson) isolation (verified through
 * repository call arguments — userId always comes from the caller, never
 * from stored data).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("LessonEditorStateService: персональное состояние панели PDF")
class LessonEditorStateServiceTest {

    private static final Long USER_ID = 1L;
    private static final Long OTHER_USER_ID = 2L;
    private static final Long LESSON_ID = 200L;
    private static final String BLOCK_ID = "11111111-1111-4111-8111-111111111111";
    private static final String EPUB_BLOCK_ID = "22222222-2222-4222-8222-222222222222";
    private static final String EPUB_LOCATION = "epubcfi(/6/2!/4/2/1:0)";

    @Mock
    private EducationLessonEditorStateRepository repository;

    private LessonEditorStateService service;
    private Lesson lesson;

    @BeforeEach
    void setUp() {
        service = new LessonEditorStateService(repository);
        lesson = mock(Lesson.class);
        org.mockito.Mockito.lenient().when(lesson.getId()).thenReturn(LESSON_ID);
    }

    @Test
    @DisplayName("Отсутствие строки читается как null/null (lazy default, без backfill)")
    void missingRowReadsAsNull() {
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID))
                .thenReturn(Optional.empty());

        LessonEditorStateResponse response = service.getState(lesson, USER_ID);

        assertThat(response.getExpandedPdfBlockId()).isNull();
        assertThat(response.getUpdatedAt()).isNull();
        verify(repository).findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID);
    }

    @Test
    @DisplayName("PUT сохраняет значение через атомарный upsert и возвращает состояние")
    void setRoundTrip() {
        LessonEditorState stored = new LessonEditorState(lesson, USER_ID);
        stored.setExpandedPdfBlockId(BLOCK_ID, USER_ID);
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID))
                .thenReturn(Optional.of(stored));

        LessonEditorStateResponse response = service.setExpandedPdfBlockId(lesson, BLOCK_ID, USER_ID);

        verify(repository).upsert(eq(USER_ID), eq(LESSON_ID), eq(BLOCK_ID));
        assertThat(response.getExpandedPdfBlockId()).isEqualTo(BLOCK_ID);
    }

    @Test
    @DisplayName("PUT null сворачивает панель (строка остаётся, значение очищается)")
    void clearByNull() {
        LessonEditorState stored = new LessonEditorState(lesson, USER_ID);
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID))
                .thenReturn(Optional.of(stored));

        LessonEditorStateResponse response = service.setExpandedPdfBlockId(lesson, null, USER_ID);

        verify(repository).upsert(eq(USER_ID), eq(LESSON_ID), eq(null));
        assertThat(response.getExpandedPdfBlockId()).isNull();
    }

    @Test
    @DisplayName("Некорректный UUID отклоняется до обращения к репозиторию")
    void malformedUuidRejected() {
        assertThatThrownBy(() -> service.setExpandedPdfBlockId(lesson, "not-a-uuid", USER_ID))
                .isInstanceOf(BusinessException.class);
        verifyNoInteractions(repository);
    }

    @Test
    @DisplayName("Состояния разных пользователей изолированы ключом (user, lesson)")
    void perUserIsolation() {
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(OTHER_USER_ID, LESSON_ID))
                .thenReturn(Optional.empty());

        LessonEditorStateResponse response = service.getState(lesson, OTHER_USER_ID);

        assertThat(response.getExpandedPdfBlockId()).isNull();
        verify(repository).findByUserIdAndLessonIdAndIsDeletedFalse(OTHER_USER_ID, LESSON_ID);
    }

    @Test
    @DisplayName("Entity: повторная установка обновляет значение и updatedBy")
    void entityUpdate() {
        LessonEditorState state = new LessonEditorState(lesson, USER_ID);
        state.setExpandedPdfBlockId(BLOCK_ID, OTHER_USER_ID);

        assertThat(state.getExpandedPdfBlockId()).isEqualTo(BLOCK_ID);
        assertThat(state.getUpdatedBy()).isEqualTo(OTHER_USER_ID);
    }

    // ── V195: общая панель документов (PDF | EPUB) ────────────────────────

    @Test
    @DisplayName("V195: EPUB-документ сохраняется через обобщённый upsert и возвращается")
    void setEpubDocumentRoundTrip() {
        LessonEditorState stored = new LessonEditorState(lesson, USER_ID);
        stored.setExpandedDocument("EPUB", null, EPUB_BLOCK_ID, EPUB_LOCATION, USER_ID);
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID))
                .thenReturn(Optional.of(stored));

        LessonEditorStateResponse response = service.setExpandedDocument(
                lesson, "EPUB", null, EPUB_BLOCK_ID, EPUB_LOCATION, USER_ID);

        verify(repository).upsertDocument(eq(USER_ID), eq(LESSON_ID),
                eq("EPUB"), eq(null), eq(EPUB_BLOCK_ID), eq(EPUB_LOCATION));
        assertThat(response.getExpandedBlockKind()).isEqualTo("EPUB");
        assertThat(response.getExpandedEpubBlockId()).isEqualTo(EPUB_BLOCK_ID);
        assertThat(response.getEpubLocation()).isEqualTo(EPUB_LOCATION);
        assertThat(response.getExpandedPdfBlockId()).isNull();
    }

    @Test
    @DisplayName("V195: legacy-строка (kind NULL + pdf id) читается как открытый PDF")
    void legacyRowReadsAsPdf() {
        LessonEditorState stored = new LessonEditorState(lesson, USER_ID);
        stored.setExpandedPdfBlockId(BLOCK_ID, USER_ID);
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID))
                .thenReturn(Optional.of(stored));

        LessonEditorStateResponse response = service.getState(lesson, USER_ID);

        assertThat(response.getExpandedBlockKind()).isEqualTo("PDF");
        assertThat(response.getExpandedPdfBlockId()).isEqualTo(BLOCK_ID);
        assertThat(response.getExpandedEpubBlockId()).isNull();
        assertThat(response.getEpubLocation()).isNull();
    }

    @Test
    @DisplayName("V195: открытие PDF очищает EPUB-сторону (один активный документ)")
    void pdfPathClearsEpubState() {
        LessonEditorState stored = new LessonEditorState(lesson, USER_ID);
        stored.setExpandedPdfBlockId(BLOCK_ID, USER_ID);
        when(repository.findByUserIdAndLessonIdAndIsDeletedFalse(USER_ID, LESSON_ID))
                .thenReturn(Optional.of(stored));

        service.setExpandedPdfBlockId(lesson, BLOCK_ID, USER_ID);

        verify(repository).upsert(eq(USER_ID), eq(LESSON_ID), eq(BLOCK_ID));
        verify(repository).clearEpubState(eq(USER_ID), eq(LESSON_ID));
    }

    @Test
    @DisplayName("V195: kind PDF с EPUB-полями и kind EPUB с PDF-id отклоняются")
    void mixedKindStateRejected() {
        assertThatThrownBy(() -> service.setExpandedDocument(
                lesson, "PDF", BLOCK_ID, EPUB_BLOCK_ID, null, USER_ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.setExpandedDocument(
                lesson, "EPUB", BLOCK_ID, EPUB_BLOCK_ID, null, USER_ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.setExpandedDocument(
                lesson, "EPUB", null, null, EPUB_LOCATION, USER_ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.setExpandedDocument(
                lesson, "DOC", null, null, null, USER_ID))
                .isInstanceOf(BusinessException.class);
        verifyNoInteractions(repository);
    }
}
