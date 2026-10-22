package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonReadinessRequirement;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonAuthorReadinessRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonReadinessRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("LessonReadinessService: lazy default, upsert, evaluation wiring")
class LessonReadinessServiceTest {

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
    }


    private static ru.ildar.schoolpoint.education.domain.model.LessonDocument draftWithQuestionReferences(int count) {
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        com.fasterxml.jackson.databind.node.ArrayNode blocks = mapper.createArrayNode();
        for (int i = 0; i < count; i++) {
            com.fasterxml.jackson.databind.node.ObjectNode block = mapper.createObjectNode();
            block.put("type", "QUESTION_REFERENCE");
            blocks.add(block);
        }
        com.fasterxml.jackson.databind.node.ObjectNode content = mapper.createObjectNode();
        content.put("schemaVersion", 1);
        content.set("blocks", blocks);
        ru.ildar.schoolpoint.education.domain.model.LessonDocument doc =
                org.mockito.Mockito.mock(ru.ildar.schoolpoint.education.domain.model.LessonDocument.class);
        org.mockito.Mockito.lenient().when(doc.getContent()).thenReturn(content);
        return doc;
    }

    @Test

    @DisplayName("lesson without requirements row reads as minExercises=0, satisfied")
    void missingRowMeansZeroRequirement() {
        when(readinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.empty());
        when(lessonDocumentRepository.findByLessonIdAndStatusAndIsDeletedFalse(
                LESSON_ID, ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus.DRAFT))
                .thenReturn(java.util.Optional.empty());

        LessonReadinessResponse response = service.getReadiness(lesson);

        assertThat(response.getRequirements().getMinExercises()).isEqualTo(0);
        assertThat(response.getProgress().getExercises().getRequired()).isEqualTo(0);
        assertThat(response.getProgress().getExercises().getActual()).isEqualTo(0);
        assertThat(response.getProgress().getExercises().isSatisfied()).isTrue();
        assertThat(response.isSystemReady()).isTrue();
    }

    @Test
    @DisplayName("stored requirement below actual count evaluates to satisfied")
    void storedRequirementEvaluatedAgainstActual() {
        LessonReadinessRequirement requirement =
                new LessonReadinessRequirement(lesson, 5, USER_ID);
        when(readinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.of(requirement));
        var doc3 = draftWithQuestionReferences(3);
        when(lessonDocumentRepository.findByLessonIdAndStatusAndIsDeletedFalse(
                LESSON_ID, ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus.DRAFT))
                .thenReturn(java.util.Optional.of(doc3));

        LessonReadinessResponse response = service.getReadiness(lesson);

        assertThat(response.getProgress().getExercises().getRequired()).isEqualTo(5);
        assertThat(response.getProgress().getExercises().getActual()).isEqualTo(3);
        assertThat(response.getProgress().getExercises().isSatisfied()).isFalse();
        assertThat(response.isSystemReady()).isFalse();
    }

    @Test
    @DisplayName("first PUT creates the requirements row")
    void firstUpdateCreatesRow() {
        java.util.concurrent.atomic.AtomicReference<LessonReadinessRequirement> stored =
                new java.util.concurrent.atomic.AtomicReference<>();
        when(readinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenAnswer(invocation -> Optional.ofNullable(stored.get()));
        when(readinessRepository.save(any(LessonReadinessRequirement.class)))
                .thenAnswer(invocation -> {
                    LessonReadinessRequirement saved = invocation.getArgument(0);
                    stored.set(saved);
                    return saved;
                });
        when(lessonDocumentRepository.findByLessonIdAndStatusAndIsDeletedFalse(
                LESSON_ID, ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus.DRAFT))
                .thenReturn(java.util.Optional.empty());

        LessonReadinessResponse response = service.updateRequirements(lesson, 5, USER_ID);

        verify(readinessRepository).save(any(LessonReadinessRequirement.class));
        assertThat(response.getRequirements().getMinExercises()).isEqualTo(5);
        assertThat(response.getProgress().getExercises().isSatisfied()).isFalse();
    }

    @Test
    @DisplayName("second PUT updates the existing row")
    void secondUpdateMutatesRow() {
        LessonReadinessRequirement requirement =
                new LessonReadinessRequirement(lesson, 5, USER_ID);
        ReflectionTestUtils.setField(requirement, "id", 42L);
        when(readinessRepository.findByLessonIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.of(requirement));
        when(readinessRepository.save(any(LessonReadinessRequirement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        var doc5 = draftWithQuestionReferences(5);
        when(lessonDocumentRepository.findByLessonIdAndStatusAndIsDeletedFalse(
                LESSON_ID, ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus.DRAFT))
                .thenReturn(java.util.Optional.of(doc5));

        LessonReadinessResponse response = service.updateRequirements(lesson, 3, USER_ID);

        assertThat(requirement.getMinExercises()).isEqualTo(3);
        assertThat(response.getRequirements().getMinExercises()).isEqualTo(3);
        assertThat(response.getProgress().getExercises().isSatisfied()).isTrue();
        assertThat(response.isSystemReady()).isTrue();
    }

    @Test
    @DisplayName("first PUT on archived lesson is rejected without creating the row")
    void firstPutOnArchivedLessonRejected() {
        doThrow(new BusinessException("Cannot modify archived lesson"))
                .when(lesson).ensureEditable();

        assertThatThrownBy(() -> service.updateRequirements(lesson, 5, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("archived");

        verify(readinessRepository, never()).save(any(LessonReadinessRequirement.class));
    }

    @Test
    @DisplayName("PUT on archived lesson cannot change the existing requirements row")
    void putOnArchivedLessonWithExistingRowRejected() {
        LessonReadinessRequirement requirement =
                new LessonReadinessRequirement(lesson, 5, USER_ID);
        ReflectionTestUtils.setField(requirement, "id", 42L);
        doThrow(new BusinessException("Cannot modify archived lesson"))
                .when(lesson).ensureEditable();

        assertThatThrownBy(() -> service.updateRequirements(lesson, 3, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("archived");

        assertThat(requirement.getMinExercises()).isEqualTo(5);
        verify(readinessRepository, never()).save(any(LessonReadinessRequirement.class));
    }
}
