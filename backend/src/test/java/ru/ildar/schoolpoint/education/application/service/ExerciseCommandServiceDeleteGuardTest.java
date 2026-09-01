package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ExerciseCommandServiceDeleteGuardTest {

    @Mock
    private ExercisePersistencePort exerciseRepository;

    @Mock
    private TopicPersistencePort topicPersistencePort;

    @Mock
    private ExerciseMapper exerciseMapper;

    @Mock
    private SchoolContext schoolContext;

    @Mock
    private PermissionResolver permissionResolver;

    private ExerciseCommandService commandService;

    private static final Long USER_ID = 1L;
    private static final Long EXERCISE_ID = 100L;
    private static final Long SCHOOL_ID = 10L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(exerciseRepository, topicPersistencePort, exerciseMapper, schoolContext, permissionResolver);
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
    }

    private Exercise exerciseWithUsageCount(int usageCount) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getUsageCount()).thenReturn(usageCount);
        lenient().when(exercise.isDeleted()).thenReturn(false);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        return exercise;
    }

    @Test
    @DisplayName("Allows delete when usageCount is 0")
    void allowsDeleteWhenUsageCountZero() {
        Exercise exercise = exerciseWithUsageCount(0);
        when(exerciseRepository.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID)).thenReturn(Optional.of(exercise));

        commandService.delete(EXERCISE_ID, USER_ID);

        verify(exercise).markDeleted(USER_ID);
        verify(exerciseRepository).save(exercise);
    }

    @Test
    @DisplayName("Blocks delete when usageCount > 0")
    void blocksDeleteWhenUsageCountPositive() {
        Exercise exercise = exerciseWithUsageCount(3);
        when(exerciseRepository.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID)).thenReturn(Optional.of(exercise));

        assertThatThrownBy(() -> commandService.delete(EXERCISE_ID, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Cannot delete exercise that is used in 3");

        verify(exercise, never()).markDeleted(any());
        verify(exerciseRepository, never()).save(any());
    }

    @Test
    @DisplayName("Throws when exercise not found")
    void throwsWhenExerciseNotFound() {
        when(exerciseRepository.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> commandService.delete(EXERCISE_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Exercise not found");
    }
}
