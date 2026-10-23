package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonAuthorReadiness;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonAuthorReadinessRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonReadinessRepository;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for the Author Readiness layer.
 *
 * <p>NOT RUN in this phase (explicitly prohibited) — prepared for later execution.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("LessonReadinessService: author readiness confirm/unconfirm")
class LessonAuthorReadinessServiceTest {

    @Mock
    private EducationLessonReadinessRepository readinessRepository;
    @Mock
    private EducationLessonAuthorReadinessRepository authorReadinessRepository;
    @Mock
    private LessonDocumentRepository lessonDocumentRepository;

    private LessonReadinessService service;

    private static final Long LESSON_ID = 200L;
    private static final Long USER_ID = 1L;

    private Lesson lesson;

    @BeforeEach
    void setUp() {
        service = new LessonReadinessService(
                readinessRepository, authorReadinessRepository, lessonDocumentRepository);
        lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(lessonDocumentRepository.findByLessonIdAndStatusAndIsDeletedFalse(
                LESSON_ID, ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus.DRAFT))
                .thenReturn(java.util.Optional.empty());
    }

    @Test
    @DisplayName("absent row reads as authorReady=false with null metadata")
    void absentRowMeansNotConfirmed() {
        when(authorReadinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.empty());

        LessonReadinessResponse response = service.getReadiness(lesson);

        assertThat(response.isAuthorReady()).isFalse();
        assertThat(response.getAuthorConfirmedBy()).isNull();
        assertThat(response.getAuthorConfirmedAt()).isNull();
    }

    @Test
    @DisplayName("confirmed row reads as authorReady=true with user and timestamp")
    void confirmedRowMapped() {
        LessonAuthorReadiness author = new LessonAuthorReadiness(lesson, USER_ID);
        author.confirm(USER_ID);
        when(authorReadinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.of(author));

        LessonReadinessResponse response = service.getReadiness(lesson);

        assertThat(response.isAuthorReady()).isTrue();
        assertThat(response.getAuthorConfirmedBy()).isEqualTo(USER_ID);
        assertThat(response.getAuthorConfirmedAt()).isNotNull();
    }

    @Test
    @DisplayName("first confirm creates the row with current user and timestamp")
    void firstConfirmCreatesRow() {
        AtomicReference<LessonAuthorReadiness> stored = new AtomicReference<>();
        when(authorReadinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenAnswer(invocation -> Optional.ofNullable(stored.get()));
        when(authorReadinessRepository.save(any(LessonAuthorReadiness.class)))
                .thenAnswer(invocation -> {
                    LessonAuthorReadiness saved = invocation.getArgument(0);
                    stored.set(saved);
                    return saved;
                });

        LessonReadinessResponse response = service.confirmAuthorReadiness(lesson, USER_ID);

        verify(authorReadinessRepository).save(any(LessonAuthorReadiness.class));
        assertThat(response.isAuthorReady()).isTrue();
        assertThat(response.getAuthorConfirmedBy()).isEqualTo(USER_ID);
        assertThat(response.getAuthorConfirmedAt()).isNotNull();
    }

    @Test
    @DisplayName("repeated confirm does not create a new row (idempotent)")
    void repeatedConfirmIsIdempotent() {
        LessonAuthorReadiness author = new LessonAuthorReadiness(lesson, USER_ID);
        author.confirm(USER_ID);
        when(authorReadinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.of(author));
        when(authorReadinessRepository.save(any(LessonAuthorReadiness.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        LessonReadinessResponse response = service.confirmAuthorReadiness(lesson, USER_ID);

        assertThat(response.isAuthorReady()).isTrue();
        assertThat(response.getAuthorConfirmedBy()).isEqualTo(USER_ID);
        verify(authorReadinessRepository).save(author);
    }

    @Test
    @DisplayName("unconfirm clears confirmation metadata")
    void unconfirmClearsMetadata() {
        LessonAuthorReadiness author = new LessonAuthorReadiness(lesson, USER_ID);
        author.confirm(USER_ID);
        when(authorReadinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.of(author));
        when(authorReadinessRepository.save(any(LessonAuthorReadiness.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        LessonReadinessResponse response = service.unconfirmAuthorReadiness(lesson, USER_ID);

        assertThat(response.isAuthorReady()).isFalse();
        assertThat(response.getAuthorConfirmedBy()).isNull();
        assertThat(response.getAuthorConfirmedAt()).isNull();
    }

    @Test
    @DisplayName("unconfirm without existing row creates nothing (absence already means false)")
    void unconfirmAbsentRowCreatesNothing() {
        when(authorReadinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.empty());

        LessonReadinessResponse response = service.unconfirmAuthorReadiness(lesson, USER_ID);

        verify(authorReadinessRepository, never()).save(any(LessonAuthorReadiness.class));
        assertThat(response.isAuthorReady()).isFalse();
        assertThat(response.getAuthorConfirmedBy()).isNull();
        assertThat(response.getAuthorConfirmedAt()).isNull();
    }

    @Test
    @DisplayName("confirm on archived lesson is rejected")
    void confirmArchivedLessonRejected() {
        doThrow(new BusinessException("Cannot modify archived lesson"))
                .when(lesson).ensureEditable();

        assertThatThrownBy(() -> service.confirmAuthorReadiness(lesson, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("archived");
    }

    @Test
    @DisplayName("unconfirm on archived lesson is rejected")
    void unconfirmArchivedLessonRejected() {
        doThrow(new BusinessException("Cannot modify archived lesson"))
                .when(lesson).ensureEditable();

        assertThatThrownBy(() -> service.unconfirmAuthorReadiness(lesson, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("archived");
    }
}
