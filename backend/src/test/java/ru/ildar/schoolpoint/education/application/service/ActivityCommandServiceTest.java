package ru.ildar.schoolpoint.education.application.service;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.code.ActivityCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ContentDifficulty;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ActivityCommandServiceTest {

    @Mock
    private EducationActivityRepository activityRepository;

    @Mock
    private ExerciseCommandService exerciseCommandService;

    private ActivityCommandService command;

    private static final Long USER_ID = 1L;
    private static final Long ACTIVITY_ID = 10L;

    @BeforeEach
    void setUp() {
        ActivityValidationService validation = new ActivityValidationService();
        ActivityFactory factory = new ActivityFactory(mock(ActivityCodeGenerator.class));
        ActivityPersistenceService persistence = new ActivityPersistenceService(activityRepository);
        ActivityOperationLogger logger = new ActivityOperationLogger();
        command = new ActivityCommandService(
                validation, factory, persistence,
                mock(ActivityReorderService.class), logger, exerciseCommandService,
                mock(ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort.class),
                mock(ru.ildar.schoolpoint.context.SchoolContext.class),
                mock(ExerciseSnapshotFactory.class),
                mock(ExerciseReferenceRepository.class));
    }

    @AfterEach
    void detachAppenders() {
        Logger logger = (Logger) LoggerFactory.getLogger(ActivityOperationLogger.class);
        logger.detachAndStopAllAppenders();
    }

    private Activity activityMock() {
        Activity activity = mock(Activity.class);
        lenient().when(activity.getId()).thenReturn(ACTIVITY_ID);
        lenient().when(activity.getExerciseId()).thenReturn(null);
        return activity;
    }

    private ActivityUpdateRequest baseUpdateRequest() {
        return new ActivityUpdateRequest(
                "Title", "Description", "QUIZ",
                null, null, null, null, null, 1);
    }

    private ActivityPatchRequest emptyPatchRequest() {
        return new ActivityPatchRequest();
    }

    private void stubSave(Activity activity) {
        when(activityRepository.save(activity)).thenReturn(activity);
    }

    // ═══════════════════════════════════════════════════════════════════
    // PUT update — difficulty/basePoints (null = don't change)
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class UpdateDifficulty {

        @Test
        void null_preservesExistingDifficulty() {
            Activity activity = activityMock();
            lenient().when(activity.getDifficulty()).thenReturn(ContentDifficulty.HARD);
            stubSave(activity);

            command.update(activity, baseUpdateRequest(), USER_ID);

            verify(activity, never()).setDifficulty(any());
            verify(activityRepository).save(activity);
        }

        @Test
        void easy_setsDifficulty() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, "EASY", null, 1);

            command.update(activity, request, USER_ID);

            verify(activity).setDifficulty(ContentDifficulty.EASY);
        }

        @Test
        void medium_setsDifficulty() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, "MEDIUM", null, 1);

            command.update(activity, request, USER_ID);

            verify(activity).setDifficulty(ContentDifficulty.MEDIUM);
        }

        @Test
        void hard_setsDifficulty() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, "HARD", null, 1);

            command.update(activity, request, USER_ID);

            verify(activity).setDifficulty(ContentDifficulty.HARD);
        }

        @Test
        void emptyString_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, "", null, 1);

            assertThatThrownBy(() -> command.update(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown difficulty");

            verify(activity, never()).setDifficulty(any());
            verify(activityRepository, never()).save(any());
        }

        @Test
        void invalidValue_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, "INVALID", null, 1);

            assertThatThrownBy(() -> command.update(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown difficulty");

            verify(activity, never()).setDifficulty(any());
            verify(activityRepository, never()).save(any());
        }
    }

    @Nested
    class UpdateBasePoints {

        @Test
        void null_preservesExistingBasePoints() {
            Activity activity = activityMock();
            lenient().when(activity.getBasePoints()).thenReturn(50);
            stubSave(activity);

            command.update(activity, baseUpdateRequest(), USER_ID);

            verify(activity, never()).setBasePoints(any());
            verify(activityRepository).save(activity);
        }

        @Test
        void one_setsBasePoints() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, null, 1, 1);

            command.update(activity, request, USER_ID);

            verify(activity).setBasePoints(1);
        }

        @Test
        void ten_setsBasePoints() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, null, 10, 1);

            command.update(activity, request, USER_ID);

            verify(activity).setBasePoints(10);
        }

        @Test
        void zero_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, null, 0, 1);

            assertThatThrownBy(() -> command.update(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("must be positive");

            verify(activity, never()).setBasePoints(any());
            verify(activityRepository, never()).save(any());
        }

        @Test
        void negative_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityUpdateRequest request = new ActivityUpdateRequest(
                    "Title", "Desc", "QUIZ", null, null, null, null, -1, 1);

            assertThatThrownBy(() -> command.update(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("must be positive");

            verify(activity, never()).setBasePoints(any());
            verify(activityRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // PATCH — presence-based semantics
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class PatchDifficulty {

        @Test
        void absent_preservesExistingDifficulty() {
            Activity activity = activityMock();
            lenient().when(activity.getDifficulty()).thenReturn(ContentDifficulty.HARD);
            stubSave(activity);

            command.patch(activity, emptyPatchRequest(), USER_ID);

            verify(activity).updatePartial(eq(ContentDifficulty.HARD), any(), eq(USER_ID));
            verify(activityRepository).save(activity);
        }

        @Test
        void explicitNull_clearsDifficulty() {
            Activity activity = activityMock();
            lenient().when(activity.getDifficulty()).thenReturn(ContentDifficulty.HARD);
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setDifficulty(null);

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(eq(null), any(), eq(USER_ID));
        }

        @Test
        void easy_setsDifficulty() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setDifficulty("EASY");

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(eq(ContentDifficulty.EASY), any(), eq(USER_ID));
        }

        @Test
        void medium_setsDifficulty() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setDifficulty("MEDIUM");

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(eq(ContentDifficulty.MEDIUM), any(), eq(USER_ID));
        }

        @Test
        void hard_setsDifficulty() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setDifficulty("HARD");

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(eq(ContentDifficulty.HARD), any(), eq(USER_ID));
        }

        @Test
        void emptyString_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setDifficulty("");

            assertThatThrownBy(() -> command.patch(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown difficulty");

            verify(activity, never()).updatePartial(any(), any(), any());
            verify(activityRepository, never()).save(any());
        }

        @Test
        void invalidValue_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setDifficulty("INVALID");

            assertThatThrownBy(() -> command.patch(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown difficulty");

            verify(activity, never()).updatePartial(any(), any(), any());
            verify(activityRepository, never()).save(any());
        }
    }

    @Nested
    class PatchBasePoints {

        @Test
        void absent_preservesExistingBasePoints() {
            Activity activity = activityMock();
            lenient().when(activity.getBasePoints()).thenReturn(50);
            stubSave(activity);

            command.patch(activity, emptyPatchRequest(), USER_ID);

            verify(activity).updatePartial(any(), eq(50), eq(USER_ID));
            verify(activityRepository).save(activity);
        }

        @Test
        void explicitNull_clearsBasePoints() {
            Activity activity = activityMock();
            lenient().when(activity.getBasePoints()).thenReturn(50);
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setBasePoints(null);

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(any(), eq(null), eq(USER_ID));
        }

        @Test
        void one_setsBasePoints() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setBasePoints(1);

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(any(), eq(1), eq(USER_ID));
        }

        @Test
        void ten_setsBasePoints() {
            Activity activity = activityMock();
            stubSave(activity);

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setBasePoints(10);

            command.patch(activity, request, USER_ID);

            verify(activity).updatePartial(any(), eq(10), eq(USER_ID));
        }

        @Test
        void zero_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setBasePoints(0);

            assertThatThrownBy(() -> command.patch(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("must be positive");

            verify(activity, never()).updatePartial(any(), any(), any());
            verify(activityRepository, never()).save(any());
        }

        @Test
        void negative_throwsBusinessException() {
            Activity activity = activityMock();

            ActivityPatchRequest request = new ActivityPatchRequest();
            request.setBasePoints(-1);

            assertThatThrownBy(() -> command.patch(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("must be positive");

            verify(activity, never()).updatePartial(any(), any(), any());
            verify(activityRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // PATCH — combined: both fields absent → nothing changes
    // ═══════════════════════════════════════════════════════════════════

    @Test
    void patchEmptyRequest_preservesAllFields() {
        Activity activity = activityMock();
        lenient().when(activity.getDifficulty()).thenReturn(ContentDifficulty.MEDIUM);
        lenient().when(activity.getBasePoints()).thenReturn(25);
        stubSave(activity);

        command.patch(activity, emptyPatchRequest(), USER_ID);

        verify(activity).updatePartial(eq(ContentDifficulty.MEDIUM), eq(25), eq(USER_ID));
        verify(activityRepository).save(activity);
    }

    @Test
    void patchBothPresent_updatesBoth() {
        Activity activity = activityMock();
        stubSave(activity);

        ActivityPatchRequest request = new ActivityPatchRequest();
        request.setDifficulty("HARD");
        request.setBasePoints(100);

        command.patch(activity, request, USER_ID);

        verify(activity).updatePartial(eq(ContentDifficulty.HARD), eq(100), eq(USER_ID));
    }

    @Test
    void patchDifficultyPresentBasePointsAbsent_onlyDifficultyChanges() {
        Activity activity = activityMock();
        lenient().when(activity.getBasePoints()).thenReturn(50);
        stubSave(activity);

        ActivityPatchRequest request = new ActivityPatchRequest();
        request.setDifficulty("EASY");

        command.patch(activity, request, USER_ID);

        verify(activity).updatePartial(eq(ContentDifficulty.EASY), eq(50), eq(USER_ID));
    }

    // ═══════════════════════════════════════════════════════════════════
    // ActivityPatchRequest — unknown field rejection
    // ═══════════════════════════════════════════════════════════════════

    @Test
    void patchRequest_rejectsUnknownField() {
        Activity activity = activityMock();

        assertThatThrownBy(() -> {
            ActivityPatchRequest request = new ActivityPatchRequest();
            request.rejectUnknown("title", null);
        }).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unknown field");
    }
}
