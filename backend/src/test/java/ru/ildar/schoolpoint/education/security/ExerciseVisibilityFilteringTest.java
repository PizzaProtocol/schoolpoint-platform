package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseStatisticsPort;
import ru.ildar.schoolpoint.education.application.service.ExerciseQueryService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

import java.util.Collections;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Visibility Filtering")
class ExerciseVisibilityFilteringTest {

    @Mock
    private ExercisePersistencePort exerciseRepository;
    @Mock
    private ExerciseMapper exerciseMapper;
    @Mock
    private ExerciseStatisticsPort exerciseStatisticsPort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;

    private ExerciseQueryService queryService;

    private static final Long SCHOOL_A_ID = 100L;
    private static final Long SCHOOL_B_ID = 200L;
    private static final Long OWNER_USER_ID = 10L;
    private static final Long OTHER_USER_ID = 20L;
    private static final Long EXERCISE_ID = 1001L;

    @BeforeEach
    void setUp() {
        queryService = new ExerciseQueryService(
                exerciseRepository, exerciseMapper, exerciseStatisticsPort,
                schoolContext, exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository);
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

    private Exercise mockExercise(Long id, ExerciseStatus status, VisibilityScope visibility, Long createdBy) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(id);
        lenient().when(exercise.getStatus()).thenReturn(status);
        lenient().when(exercise.getVisibilityScope()).thenReturn(visibility);
        lenient().when(exercise.getCreatedBy()).thenReturn(createdBy);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_A_ID);
        return exercise;
    }

    private void stubRepositoryForFindById(Exercise exercise) {
        lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_A_ID), any(Long.class)))
                .thenReturn(Optional.ofNullable(exercise));
        lenient().when(exerciseStatisticsPort.getStatsForExerciseId(EXERCISE_ID))
                .thenReturn(Optional.of(ExerciseStatsProjection.empty(EXERCISE_ID)));
        lenient().when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        lenient().when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        lenient().when(exerciseTagRepository.findTagIdsByExerciseId(EXERCISE_ID))
                .thenReturn(Collections.emptyList());
    }

    // ═══════════════════════════════════════════════════════════════════════
    // DRAFT = owner-only (all visibility values)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("DRAFT exercises")
    class DraftTests {

        @Test
        @DisplayName("Owner sees their own DRAFT")
        void ownerSeesDraft() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OWNER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.DRAFT, VisibilityScope.PUBLIC, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Non-owner does not see another user's DRAFT")
        void nonOwnerDoesNotSeeDraft() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_A_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }

        @Test
        @DisplayName("Different school user does not see DRAFT")
        void differentSchoolDoesNotSeeDraft() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // PRIVATE non-DRAFT = owner-only
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("PRIVATE exercises (non-DRAFT)")
    class PrivateTests {

        @Test
        @DisplayName("Owner sees their own PRIVATE PUBLISHED exercise")
        void ownerSeesPrivatePublished() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OWNER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.PUBLISHED, VisibilityScope.PRIVATE, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Non-owner does not see PRIVATE PUBLISHED exercise")
        void nonOwnerDoesNotSeePrivatePublished() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_A_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }

        @Test
        @DisplayName("Different school user does not see PRIVATE exercise")
        void differentSchoolDoesNotSeePrivate() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // SCHOOL visibility = same-school users can read
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("SCHOOL visibility exercises")
    class SchoolVisibilityTests {

        @Test
        @DisplayName("Same-school owner sees SCHOOL exercise")
        void sameSchoolOwnerSeesSchoolExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OWNER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.PUBLISHED, VisibilityScope.SCHOOL, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Same-school non-owner sees SCHOOL exercise")
        void sameSchoolNonOwnerSeesSchoolExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OTHER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.PUBLISHED, VisibilityScope.SCHOOL, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Different-school user does not see SCHOOL exercise")
        void differentSchoolDoesNotSeeSchoolExercise() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // PUBLIC visibility = same-school users can read (Stage 2B simplified)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("PUBLIC visibility exercises")
    class PublicVisibilityTests {

        @Test
        @DisplayName("Same-school user sees PUBLIC exercise")
        void sameSchoolUserSeesPublicExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OTHER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.PUBLISHED, VisibilityScope.PUBLIC, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Different-school user does not see PUBLIC exercise")
        void differentSchoolDoesNotSeePublicExercise() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // CLASS visibility = temporarily behaves as SCHOOL (Stage 2B)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("CLASS visibility exercises (treated as SCHOOL)")
    class ClassVisibilityTests {

        @Test
        @DisplayName("Same-school user sees CLASS exercise")
        void sameSchoolUserSeesClassExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OTHER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.PUBLISHED, VisibilityScope.CLASS, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Different-school user does not see CLASS exercise")
        void differentSchoolDoesNotSeeClassExercise() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // RESTRICTED visibility = temporarily behaves as SCHOOL (Stage 2B)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("RESTRICTED visibility exercises (treated as SCHOOL)")
    class RestrictedVisibilityTests {

        @Test
        @DisplayName("Same-school user sees RESTRICTED exercise")
        void sameSchoolUserSeesRestrictedExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubCurrentUser(OTHER_USER_ID);
            Exercise exercise = mockExercise(EXERCISE_ID, ExerciseStatus.PUBLISHED, VisibilityScope.RESTRICTED, OWNER_USER_ID);
            stubRepositoryForFindById(exercise);
            when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                    .thenReturn(mock(ExerciseResponse.class));

            ExerciseResponse response = queryService.findById(EXERCISE_ID);

            assertThat(response).isNotNull();
        }

        @Test
        @DisplayName("Different-school user does not see RESTRICTED exercise")
        void differentSchoolDoesNotSeeRestrictedExercise() {
            stubSchoolContext(SCHOOL_B_ID);
            stubCurrentUser(OTHER_USER_ID);
            lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(OTHER_USER_ID)))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }
}
