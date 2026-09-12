package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

import java.util.Collections;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Copy Authorization")
class ExerciseCopyAuthorizationTest {

    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private TopicPersistencePort topicPersistencePort;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private ExerciseMapper exerciseMapper;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private TagRepository tagRepository;

    private ExerciseCommandService commandService;

    private static final Long SCHOOL_ID = 100L;
    private static final Long USER_ID = 10L;
    private static final Long SOURCE_EXERCISE_ID = 1001L;
    private static final Long COPIED_EXERCISE_ID = 1002L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(
                exercisePersistencePort, topicPersistencePort,
                subjectRepository, exerciseMapper, schoolContext, permissionResolver,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                programGradeSubjectRepository, programGradeRepository, tagRepository);
    }

    private void stubSchoolContext() {
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
    }

    private Exercise mockSourceExercise(VisibilityScope visibility) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(SOURCE_EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getTitle()).thenReturn("Source Exercise");
        lenient().when(exercise.getDescription()).thenReturn("Description");
        lenient().when(exercise.getExerciseType()).thenReturn(ru.ildar.schoolpoint.education.domain.model.ExerciseType.QUIZ);
        lenient().when(exercise.getBasePoints()).thenReturn(10);
        lenient().when(exercise.getEstimatedTimeMinutes()).thenReturn(30);
        lenient().when(exercise.getTopicId()).thenReturn(null);
        lenient().when(exercise.getSubjectId()).thenReturn(null);
        lenient().when(exercise.getPurpose()).thenReturn(null);
        lenient().when(exercise.getLanguage()).thenReturn(null);
        lenient().when(exercise.getVisibilityScope()).thenReturn(visibility);
        return exercise;
    }

    @Test
    @DisplayName("Copy creates DRAFT exercise owned by current user")
    void copyCreatesDraftOwnedByCurrentUser() {
        stubSchoolContext();
        Exercise source = mockSourceExercise(VisibilityScope.PUBLIC);
        when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, null))
                .thenReturn(Optional.of(source));

        Exercise savedCopy = mock(Exercise.class);
        lenient().when(savedCopy.getId()).thenReturn(COPIED_EXERCISE_ID);
        when(exercisePersistencePort.save(any())).thenReturn(savedCopy);
        when(exerciseMapper.toResponse(any())).thenReturn(mock(ExerciseResponse.class));
        when(exerciseGradeRepository.findGradeIdsByExerciseId(SOURCE_EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        when(exerciseTopicRepository.findTopicIdsByExerciseId(SOURCE_EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        when(exerciseTagRepository.findTagIdsByExerciseId(SOURCE_EXERCISE_ID))
                .thenReturn(Collections.emptyList());

        commandService.copy(SOURCE_EXERCISE_ID, USER_ID);

        verify(exercisePersistencePort).save(argThat(exercise -> {
            Exercise e = (Exercise) exercise;
            return e.getStatus() == ExerciseStatus.DRAFT
                    && e.getCreatedBy().equals(USER_ID)
                    && e.getVisibilityScope() == VisibilityScope.PUBLIC;
        }));
    }

    @Test
    @DisplayName("Copy of non-existent exercise throws NotFoundException")
    void copyOfNonExistentExerciseThrows() {
        stubSchoolContext();
        lenient().when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, null))
                .thenReturn(Optional.empty());
        lenient().when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> commandService.copy(SOURCE_EXERCISE_ID, USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("Copy preserves source visibility scope")
    void copyPreservesVisibilityScope() {
        stubSchoolContext();
        Exercise source = mockSourceExercise(VisibilityScope.PRIVATE);
        lenient().when(source.getCreatedBy()).thenReturn(USER_ID);
        when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, null))
                .thenReturn(Optional.of(source));

        Exercise savedCopy = mock(Exercise.class);
        when(exercisePersistencePort.save(any())).thenReturn(savedCopy);
        when(exerciseMapper.toResponse(any())).thenReturn(mock(ExerciseResponse.class));
        when(exerciseGradeRepository.findGradeIdsByExerciseId(SOURCE_EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        when(exerciseTopicRepository.findTopicIdsByExerciseId(SOURCE_EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        when(exerciseTagRepository.findTagIdsByExerciseId(SOURCE_EXERCISE_ID))
                .thenReturn(Collections.emptyList());

        commandService.copy(SOURCE_EXERCISE_ID, USER_ID);

        verify(exercisePersistencePort).save(argThat(exercise -> {
            Exercise e = (Exercise) exercise;
            return e.getVisibilityScope() == VisibilityScope.PRIVATE;
        }));
    }

    @Test
    @DisplayName("Cannot copy another user's DRAFT exercise")
    void cannotCopyOtherUserDraft() {
        stubSchoolContext();
        Exercise source = mockSourceExercise(VisibilityScope.PRIVATE);
        lenient().when(source.getCreatedBy()).thenReturn(999L);
        lenient().when(source.getStatus()).thenReturn(ExerciseStatus.DRAFT);
        when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, null))
                .thenReturn(Optional.empty());
        when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(source));

        assertThatThrownBy(() -> commandService.copy(SOURCE_EXERCISE_ID, USER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("draft exercise");
    }

    @Test
    @DisplayName("Cannot copy a PRIVATE exercise you do not own")
    void cannotCopyPrivateExerciseNotOwned() {
        stubSchoolContext();
        Exercise source = mockSourceExercise(VisibilityScope.PRIVATE);
        lenient().when(source.getCreatedBy()).thenReturn(999L);
        lenient().when(source.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
        when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, null))
                .thenReturn(Optional.empty());
        when(exercisePersistencePort.findByIdAndSchoolId(SOURCE_EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(source));

        assertThatThrownBy(() -> commandService.copy(SOURCE_EXERCISE_ID, USER_ID))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("private exercise");
    }
}
