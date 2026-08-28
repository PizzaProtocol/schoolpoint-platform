package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.code.ActivityCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("ActivityCreateAttemptService: single transactional attempt")
class ActivityCreateAttemptServiceTest {

    @Mock
    private EducationActivityRepository activityRepository;

    @Mock
    private EducationLessonRepository lessonRepository;

    private ActivityCreateAttemptService attemptService;
    private Lesson lesson;

    private static final Long USER_ID = 1L;
    private static final Long LESSON_ID = 100L;

    private static final DataIntegrityViolationException SORT_COLLISION = new DataIntegrityViolationException(
            "ERROR: duplicate key value violates unique constraint \"uk_activity_lesson_sort\"");

    @BeforeEach
    void setUp() {
        ActivityValidationService validation = new ActivityValidationService();
        ActivityFactory factory = new ActivityFactory(mock(ActivityCodeGenerator.class));
        ActivityPersistenceService persistence = new ActivityPersistenceService(activityRepository);
        attemptService = new ActivityCreateAttemptService(validation, factory, persistence, lessonRepository);
        lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
    }

    private void stubLessonResolution() {
        lenient().when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID))
                .thenReturn(Optional.of(lesson));
    }

    private ActivityCreateRequest requestWithoutSortOrder() {
        return new ActivityCreateRequest(
                LESSON_ID, "Test Activity", "Description", "TASK",
                null, null, null, "EASY", 10, null
        );
    }

    private ActivityCreateRequest requestWithSortOrder(int sortOrder) {
        return new ActivityCreateRequest(
                LESSON_ID, "Test Activity", "Description", "TASK",
                null, null, null, "EASY", 10, sortOrder
        );
    }

    // ═══════════════════════════════════════════════════════════════════
    // Normal creation
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("sortOrder=null + no existing activities → sortOrder=1")
    void firstActivityGetsSortOrder1() {
        stubLessonResolution();
        when(activityRepository.findMaxSortOrderByLessonId(LESSON_ID)).thenReturn(0);
        when(activityRepository.save(any(Activity.class))).thenAnswer(inv -> inv.getArgument(0));

        attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        ArgumentCaptor<Activity> captor = ArgumentCaptor.forClass(Activity.class);
        verify(activityRepository).save(captor.capture());
        assertThat(captor.getValue().getSortOrder()).isEqualTo(1);
    }

    @Test
    @DisplayName("sortOrder=null + max existing=1 → sortOrder=2")
    void secondActivityGetsSortOrder2() {
        stubLessonResolution();
        when(activityRepository.findMaxSortOrderByLessonId(LESSON_ID)).thenReturn(1);
        when(activityRepository.save(any(Activity.class))).thenAnswer(inv -> inv.getArgument(0));

        attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        ArgumentCaptor<Activity> captor = ArgumentCaptor.forClass(Activity.class);
        verify(activityRepository).save(captor.capture());
        assertThat(captor.getValue().getSortOrder()).isEqualTo(2);
    }

    @Test
    @DisplayName("sortOrder=null + max existing=3 → sortOrder=4")
    void fourthActivityGetsSortOrder4() {
        stubLessonResolution();
        when(activityRepository.findMaxSortOrderByLessonId(LESSON_ID)).thenReturn(3);
        when(activityRepository.save(any(Activity.class))).thenAnswer(inv -> inv.getArgument(0));

        attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        ArgumentCaptor<Activity> captor = ArgumentCaptor.forClass(Activity.class);
        verify(activityRepository).save(captor.capture());
        assertThat(captor.getValue().getSortOrder()).isEqualTo(4);
    }

    @Test
    @DisplayName("sortOrder=null + max existing=7 → sortOrder=8")
    void eighthActivityGetsSortOrder8() {
        stubLessonResolution();
        when(activityRepository.findMaxSortOrderByLessonId(LESSON_ID)).thenReturn(7);
        when(activityRepository.save(any(Activity.class))).thenAnswer(inv -> inv.getArgument(0));

        attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        ArgumentCaptor<Activity> captor = ArgumentCaptor.forClass(Activity.class);
        verify(activityRepository).save(captor.capture());
        assertThat(captor.getValue().getSortOrder()).isEqualTo(8);
    }

    @Test
    @DisplayName("explicit sortOrder is used as-is (findMax not called)")
    void explicitSortOrderPreserved() {
        stubLessonResolution();
        when(activityRepository.save(any(Activity.class))).thenAnswer(inv -> inv.getArgument(0));

        Activity result = attemptService.createAttempt(LESSON_ID, requestWithSortOrder(5), USER_ID);

        assertThat(result).isNotNull();
        verify(activityRepository, never()).findMaxSortOrderByLessonId(any());
    }

    @Test
    @DisplayName("lesson not found → NotFoundException")
    void lessonNotFoundThrows() {
        when(lessonRepository.findByIdAndIsDeletedFalse(LESSON_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    // ═══════════════════════════════════════════════════════════════════
    // Exception propagation
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("sort-order collision exception propagates to caller")
    void sortCollisionPropagates() {
        stubLessonResolution();
        when(activityRepository.findMaxSortOrderByLessonId(LESSON_ID)).thenReturn(1);
        when(activityRepository.save(any(Activity.class))).thenThrow(SORT_COLLISION);

        assertThatThrownBy(() -> attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_activity_lesson_sort");
    }

    @Test
    @DisplayName("non-sort-order exception propagates")
    void nonSortCollisionPropagates() {
        stubLessonResolution();
        DataIntegrityViolationException otherException = new DataIntegrityViolationException(
                "ERROR: duplicate key value violates unique constraint \"uk_activity_lesson_code\"");
        when(activityRepository.save(any(Activity.class))).thenThrow(otherException);

        assertThatThrownBy(() -> attemptService.createAttempt(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_activity_lesson_code");
    }
}