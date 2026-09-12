package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseLibraryService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseGrade;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTag;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTopic;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Association Synchronization")
class ExerciseAssociationSyncTest {

    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private TagRepository tagRepository;
    @Mock
    private TopicPersistencePort topicPersistencePort;

    private ExerciseLibraryService libraryService;

    private static final Long SCHOOL_ID = 100L;
    private static final Long USER_ID = 10L;
    private static final Long EXERCISE_ID = 1001L;

    @BeforeEach
    void setUp() {
        libraryService = new ExerciseLibraryService(
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                exercisePersistencePort, schoolContext, permissionResolver,
                programGradeRepository, tagRepository, topicPersistencePort);
    }

    private void stubAuthorized() {
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        ru.ildar.schoolpoint.auth.model.CurrentUser user =
                new ru.ildar.schoolpoint.auth.model.CurrentUser(USER_ID, "user", false, "User", Collections.emptyList());
        org.springframework.security.core.Authentication auth =
                mock(org.springframework.security.core.Authentication.class);
        lenient().when(auth.getPrincipal()).thenReturn(user);
        org.springframework.security.core.context.SecurityContext securityContext =
                mock(org.springframework.security.core.context.SecurityContext.class);
        lenient().when(securityContext.getAuthentication()).thenReturn(auth);
        org.springframework.security.core.context.SecurityContextHolder.setContext(securityContext);

        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);
        lenient().when(exercise.getSubjectId()).thenReturn(null);
        when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(exercise));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Grades synchronization
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Grades sync")
    class GradesSync {

        @Test
        @DisplayName("Diff-based sync: remove 1, keep 2, add 1")
        void diffBasedSync() {
            stubAuthorized();
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Arrays.asList(1L, 2L, 3L));
            when(programGradeRepository.existsById(2L)).thenReturn(true);
            when(programGradeRepository.existsById(3L)).thenReturn(true);
            when(programGradeRepository.existsById(4L)).thenReturn(true);

            libraryService.setGrades(EXERCISE_ID, Arrays.asList(2L, 3L, 4L));

            verify(exerciseGradeRepository).deleteByExerciseIdAndGradeIds(EXERCISE_ID, List.of(1L));
            verify(exerciseGradeRepository).save(argThat(eg -> ((ExerciseGrade) eg).getProgramGradeId().equals(4L)));
        }

        @Test
        @DisplayName("No duplicates when adding existing grade")
        void noDuplicates() {
            stubAuthorized();
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Arrays.asList(1L, 2L));
            when(programGradeRepository.existsById(1L)).thenReturn(true);
            when(programGradeRepository.existsById(2L)).thenReturn(true);

            libraryService.setGrades(EXERCISE_ID, Arrays.asList(1L, 2L));

            verify(exerciseGradeRepository, never()).deleteByExerciseIdAndGradeIds(anyLong(), anyList());
            verify(exerciseGradeRepository, never()).save(any());
        }

        @Test
        @DisplayName("Remove all grades")
        void removeAllGrades() {
            stubAuthorized();
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Arrays.asList(1L, 2L));

            libraryService.setGrades(EXERCISE_ID, Collections.emptyList());

            verify(exerciseGradeRepository).deleteByExerciseIdAndGradeIds(EXERCISE_ID, Arrays.asList(1L, 2L));
            verify(exerciseGradeRepository, never()).save(any());
        }

        @Test
        @DisplayName("Add grades to empty set")
        void addGradesToEmpty() {
            stubAuthorized();
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Collections.emptyList());
            when(programGradeRepository.existsById(1L)).thenReturn(true);
            when(programGradeRepository.existsById(2L)).thenReturn(true);

            libraryService.setGrades(EXERCISE_ID, Arrays.asList(1L, 2L));

            verify(exerciseGradeRepository, never()).deleteByExerciseIdAndGradeIds(anyLong(), anyList());
            verify(exerciseGradeRepository, times(2)).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Topics synchronization
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Topics sync")
    class TopicsSync {

        @Test
        @DisplayName("Diff-based sync for topics")
        void diffBasedSyncTopics() {
            stubAuthorized();
            when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Arrays.asList(10L, 11L));
            when(topicPersistencePort.findByIdAndSchoolId(11L, SCHOOL_ID))
                    .thenReturn(Optional.of(mock(ru.ildar.schoolpoint.education.domain.model.Topic.class)));
            when(topicPersistencePort.findByIdAndSchoolId(12L, SCHOOL_ID))
                    .thenReturn(Optional.of(mock(ru.ildar.schoolpoint.education.domain.model.Topic.class)));

            libraryService.setTopics(EXERCISE_ID, Arrays.asList(11L, 12L));

            verify(exerciseTopicRepository).deleteByExerciseIdAndTopicIds(EXERCISE_ID, List.of(10L));
            verify(exerciseTopicRepository).save(argThat(et -> ((ExerciseTopic) et).getTopicId().equals(12L)));
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Tags synchronization
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Tags sync")
    class TagsSync {

        @Test
        @DisplayName("Diff-based sync for tags")
        void diffBasedSyncTags() {
            stubAuthorized();
            UUID tagA = UUID.randomUUID();
            UUID tagB = UUID.randomUUID();
            UUID tagC = UUID.randomUUID();
            when(exerciseTagRepository.findTagIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Arrays.asList(tagA, tagB));
            when(tagRepository.existsById(tagB)).thenReturn(true);
            when(tagRepository.existsById(tagC)).thenReturn(true);

            libraryService.setTags(EXERCISE_ID, Arrays.asList(tagB, tagC));

            verify(exerciseTagRepository).deleteByExerciseIdAndTagIds(EXERCISE_ID, List.of(tagA));
            verify(exerciseTagRepository).save(argThat(et -> ((ExerciseTag) et).getTagId().equals(tagC)));
        }
    }
}
