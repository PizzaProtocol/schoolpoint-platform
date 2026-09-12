package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseLibraryService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

import java.util.Collections;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Subresource Authorization")
class ExerciseSubresourceAuthorizationTest {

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

    private static final Long SCHOOL_A_ID = 100L;
    private static final Long SCHOOL_B_ID = 200L;
    private static final Long OWNER_USER_ID = 10L;
    private static final Long NON_OWNER_USER_ID = 20L;
    private static final Long EXERCISE_ID = 1001L;

    @BeforeEach
    void setUp() {
        libraryService = new ExerciseLibraryService(
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                exercisePersistencePort, schoolContext, permissionResolver,
                programGradeRepository, tagRepository, topicPersistencePort);
    }

    private void stubSchoolContext(Long schoolId) {
        if (schoolId != null) {
            SchoolContextData schoolData = mock(SchoolContextData.class);
            lenient().when(schoolData.id()).thenReturn(schoolId);
            lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
        } else {
            lenient().when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        }
    }

    private void stubCurrentUser(Long userId) {
        if (userId != null) {
            ru.ildar.schoolpoint.auth.model.CurrentUser user =
                    new ru.ildar.schoolpoint.auth.model.CurrentUser(userId, "user" + userId, false, "User " + userId, Collections.emptyList());
            org.springframework.security.core.Authentication auth =
                    mock(org.springframework.security.core.Authentication.class);
            lenient().when(auth.getPrincipal()).thenReturn(user);
            org.springframework.security.core.context.SecurityContext securityContext =
                    mock(org.springframework.security.core.context.SecurityContext.class);
            lenient().when(securityContext.getAuthentication()).thenReturn(auth);
            org.springframework.security.core.context.SecurityContextHolder.setContext(securityContext);
        } else {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
        }
    }

    private Exercise mockExercise(Long schoolId, ExerciseStatus status, VisibilityScope visibility, Long createdBy) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(schoolId);
        lenient().when(exercise.getStatus()).thenReturn(status);
        lenient().when(exercise.getVisibilityScope()).thenReturn(visibility);
        lenient().when(exercise.getCreatedBy()).thenReturn(createdBy);
        return exercise;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // GET subresource: visibility applies
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("GET subresource visibility")
    class GetSubresourceVisibility {

        @Test
        @DisplayName("Owner can GET grades of own PRIVATE exercise")
        void ownerCanGetGradesOfPrivateExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.PUBLISHED, VisibilityScope.PRIVATE, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Collections.singletonList(1L));

            libraryService.getGradeIds(EXERCISE_ID);

            verify(exerciseGradeRepository).findGradeIdsByExerciseId(EXERCISE_ID);
        }

        @Test
        @DisplayName("Non-owner cannot GET grades of PRIVATE exercise")
        void nonOwnerCannotGetGradesOfPrivateExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.PUBLISHED, VisibilityScope.PRIVATE, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));

            assertThatThrownBy(() -> libraryService.getGradeIds(EXERCISE_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("Same-school user can GET grades of SCHOOL exercise")
        void sameSchoolUserCanGetGradesOfSchoolExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.PUBLISHED, VisibilityScope.SCHOOL, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Collections.singletonList(1L));

            libraryService.getGradeIds(EXERCISE_ID);

            verify(exerciseGradeRepository).findGradeIdsByExerciseId(EXERCISE_ID);
        }

        @Test
        @DisplayName("Different-school user cannot GET grades of SCHOOL exercise")
        void differentSchoolUserCannotGetGradesOfSchoolExercise() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            lenient().when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_B_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> libraryService.getGradeIds(EXERCISE_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("Same pattern applies to topics")
        void samePatternForTopics() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.PUBLISHED, VisibilityScope.PRIVATE, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));

            assertThatThrownBy(() -> libraryService.getTopicIds(EXERCISE_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("Same pattern applies to tags")
        void samePatternForTags() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.PUBLISHED, VisibilityScope.PRIVATE, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));

            assertThatThrownBy(() -> libraryService.getTagIds(EXERCISE_ID))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // PUT subresource: mutation rules unchanged
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("PUT subresource mutation rules")
    class PutSubresourceMutation {

        @Test
        @DisplayName("Owner can set grades on own DRAFT exercise")
        void ownerCanSetGradesOnDraft() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.DRAFT, VisibilityScope.PRIVATE, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Collections.emptyList());
            when(programGradeRepository.existsById(1L)).thenReturn(true);

            libraryService.setGrades(EXERCISE_ID, Collections.singletonList(1L));

            verify(exerciseGradeRepository).save(any());
        }

        @Test
        @DisplayName("Non-owner cannot set grades on another user's DRAFT")
        void nonOwnerCannotSetGradesOnDraft() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.DRAFT, VisibilityScope.PRIVATE, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));

            assertThatThrownBy(() -> libraryService.setGrades(EXERCISE_ID, Collections.singletonList(1L)))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("Same-school non-owner can set grades on PUBLISHED exercise")
        void sameSchoolNonOwnerCanSetGradesOnPublished() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(NON_OWNER_USER_ID);
            Exercise exercise = mockExercise(SCHOOL_A_ID, ExerciseStatus.PUBLISHED, VisibilityScope.SCHOOL, OWNER_USER_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_A_ID))
                    .thenReturn(Optional.of(exercise));
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                    .thenReturn(Collections.emptyList());
            when(programGradeRepository.existsById(1L)).thenReturn(true);

            libraryService.setGrades(EXERCISE_ID, Collections.singletonList(1L));

            verify(exerciseGradeRepository).save(any());
        }
    }
}
