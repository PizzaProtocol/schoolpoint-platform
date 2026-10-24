package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("ProgramValidationService: удаление только без активного содержимого (Phase 5.7)")
class ProgramValidationServiceTest {

    private static final Long PROGRAM_ID = 100L;

    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationLessonRepository lessonRepository;

    private ProgramValidationService validation;

    @BeforeEach
    void setUp() {
        validation = new ProgramValidationService(topicRepository, lessonRepository);
    }

    private Program program(boolean published) {
        Program program = mock(Program.class);
        lenient().when(program.getId()).thenReturn(PROGRAM_ID);
        lenient().when(program.isPublished()).thenReturn(published);
        return program;
    }

    @Test
    @DisplayName("Опубликованная программа отклоняется до проверки содержимого")
    void publishedProgramRejectedFirst() {
        Program program = program(true);

        assertThatThrownBy(() -> validation.validateDelete(program))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Published programs cannot be deleted")
                .extracting("code")
                .isEqualTo(ProgramValidationService.PROGRAM_DELETE_PUBLISHED_FORBIDDEN);
    }

    @Test
    @DisplayName("Активные топики блокируют удаление")
    void activeTopicsBlockDeletion() {
        when(topicRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(true);

        assertThatThrownBy(() -> validation.validateDelete(program(false)))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active topics")
                .extracting("resource")
                .isEqualTo("Program");
    }

    @Test
    @DisplayName("Активные уроки блокируют удаление при отсутствии топиков-заглушек")
    void activeLessonsBlockDeletion() {
        when(topicRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(false);
        when(lessonRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(true);

        assertThatThrownBy(() -> validation.validateDelete(program(false)))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active lessons")
                .extracting("childResource")
                .isEqualTo("Lesson");
    }

    @Test
    @DisplayName("Программа без активного содержимого проходит валидацию")
    void cleanProgramPasses() {
        when(topicRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(false);
        when(lessonRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(false);

        assertThatCode(() -> validation.validateDelete(program(false))).doesNotThrowAnyException();
    }
}
