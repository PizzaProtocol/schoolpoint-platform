package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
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

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Visibility: Direct GET Bypass Prevention")
class ExerciseVisibilityDirectGetTest {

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
    private static final Long NON_OWNER_USER_ID = 20L;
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

    @Test
    @DisplayName("Non-owner GET DRAFT by ID returns not-found")
    void nonOwnerGetDraftById_returnsNotFound() {
        stubSchoolContext(SCHOOL_A_ID);
        stubCurrentUser(NON_OWNER_USER_ID);
        lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_A_ID), eq(NON_OWNER_USER_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("Non-owner GET PRIVATE by ID returns not-found")
    void nonOwnerGetPrivateById_returnsNotFound() {
        stubSchoolContext(SCHOOL_A_ID);
        stubCurrentUser(NON_OWNER_USER_ID);
        lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_A_ID), eq(NON_OWNER_USER_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("Same-school user GET SCHOOL by ID succeeds")
    void sameSchoolUserGetSchoolById_succeeds() {
        stubSchoolContext(SCHOOL_A_ID);
        stubCurrentUser(NON_OWNER_USER_ID);
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_A_ID), eq(NON_OWNER_USER_ID)))
                .thenReturn(Optional.of(exercise));
        lenient().when(exerciseStatisticsPort.getStatsForExerciseId(EXERCISE_ID))
                .thenReturn(Optional.of(ExerciseStatsProjection.empty(EXERCISE_ID)));
        lenient().when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        lenient().when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        lenient().when(exerciseTagRepository.findTagIdsByExerciseId(EXERCISE_ID))
                .thenReturn(Collections.emptyList());
        when(exerciseMapper.toResponse(any(), any(), anyList(), anyList(), anyList()))
                .thenReturn(mock(ExerciseResponse.class));

        ExerciseResponse response = queryService.findById(EXERCISE_ID);

        verify(exerciseRepository).findByIdAndSchoolIdVisible(EXERCISE_ID, SCHOOL_A_ID, NON_OWNER_USER_ID);
    }

    @Test
    @DisplayName("Different-school user GET SCHOOL by ID returns not-found")
    void differentSchoolUserGetSchoolById_returnsNotFound() {
        stubSchoolContext(SCHOOL_B_ID);
        stubCurrentUser(NON_OWNER_USER_ID);
        lenient().when(exerciseRepository.findByIdAndSchoolIdVisible(eq(EXERCISE_ID), eq(SCHOOL_B_ID), eq(NON_OWNER_USER_ID)))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> queryService.findById(EXERCISE_ID))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
