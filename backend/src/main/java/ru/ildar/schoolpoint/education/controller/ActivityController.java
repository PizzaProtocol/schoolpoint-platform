package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.service.QuestionBankService;
import ru.ildar.schoolpoint.assessment.application.service.QuestionCommandService;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.application.service.ActivityService;

@RestController
@RequestMapping("/api/v1/lessons/{lessonId}/activities")
@RequiredArgsConstructor
@Tag(name = "Activities", description = "Activity management API (context: lesson)")
public class ActivityController {

    private static final Logger log = LoggerFactory.getLogger(ActivityController.class);

    private final ActivityService activityService;
    private final QuestionBankService questionBankService;
    private final QuestionCommandService questionCommandService;
    private final LessonAccessGuard lessonAccessGuard;

    @GetMapping
    @Operation(summary = "List activities by lesson", description = "Get paginated activities for a lesson with search")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_VIEW)")
    public Page<ActivityResponse> findByLesson(
            @PathVariable Long lessonId,
            @Parameter(description = "Search by title or code") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable,
            CurrentUser currentUser
    ) {
        lessonAccessGuard.requireLessonReadableByLessonId(lessonId, currentUser.userId());
        return activityService.findByLesson(lessonId, search, pageable);
    }

    @PostMapping("/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reorder activities", description = "Reorder activities within a lesson (full list of ids with new sortOrder)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_EDIT)")
    public void reorder(
            @PathVariable Long lessonId,
            @Valid @RequestBody ReorderRequest request,
            CurrentUser currentUser
    ) {
        activityService.reorder(lessonId, request, currentUser.userId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get activity by ID", description = "Get activity details within lesson context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_VIEW)")
    public ActivityResponse findById(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        lessonAccessGuard.requireLessonReadableByLessonId(lessonId, currentUser.userId());
        return activityService.findById(lessonId, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create activity", description = "Create a new activity within a lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_CREATE)")
    public ActivityResponse create(
            @PathVariable Long lessonId,
            @Valid @RequestBody ActivityCreateRequest request,
            CurrentUser currentUser
    ) {
        return activityService.create(lessonId, request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update activity", description = "Update an existing activity within lesson context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_EDIT)")
    public ActivityResponse update(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            @Valid @RequestBody ActivityUpdateRequest request,
            CurrentUser currentUser
    ) {
        return activityService.update(lessonId, id, request, currentUser.userId());
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Partially update activity metadata (PATCH)",
            description = "Presence-based partial save: present fields are set "
                    + "(explicit null clears), absent fields are untouched. "
                    + "Unknown fields are rejected with 400.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_EDIT)")
    public ActivityResponse patch(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            @RequestBody ActivityPatchRequest request,
            CurrentUser currentUser
    ) {
        return activityService.patch(lessonId, id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete activity", description = "Soft delete an activity")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_DELETE)")
    public void delete(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        activityService.delete(lessonId, id, currentUser.userId());
    }

    @GetMapping("/{id}/questions")
    @Operation(summary = "List questions for activity", description = "Get paginated questions for a specific activity via its exercise")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public Page<QuestionResponse> findQuestionsByActivity(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            @ParameterObject Pageable pageable,
        CurrentUser currentUser
    ) {
        lessonAccessGuard.requireLessonReadableByLessonId(lessonId, currentUser.userId());
        Long exerciseId = activityService.resolveExerciseId(lessonId, id);
        if (exerciseId == null) {
            return new org.springframework.data.domain.PageImpl<>(
                    java.util.List.of(), pageable, 0);
        }
        return questionBankService.findByExerciseId(exerciseId, pageable);
    }

    @PostMapping("/{id}/questions")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create question for activity", description = "Create a new question linked to the activity's exercise")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_CREATE)")
    public QuestionResponse createQuestionForActivity(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            @Valid @RequestBody CreateQuestionRequest request,
            CurrentUser currentUser
    ) {
        log.info("[QuestionCreate][Controller] createQuestionForActivity lessonId={} activityId={}",
                lessonId, id);

        lessonAccessGuard.requireLessonReadableByLessonId(lessonId, currentUser.userId());
        Long exerciseId = activityService.resolveExerciseId(lessonId, id);
        if (exerciseId == null) {
            throw new BusinessException("Activity " + id + " has no exercise linked");
        }

        CreateQuestionRequest exerciseRequest = new CreateQuestionRequest(
                request.title(),
                request.questionText(),
                request.explanation(),
                request.questionType(),
                request.difficultyLevel(),
                request.points(),
                request.xpReward(),
                exerciseId,
                request.tagIds(),
                request.options(),
                request.correctAnswer(),
                request.content(),
                request.sentenceBuilderContent(),
                null
        );
        log.info("[QuestionCreate][Controller] CALLING SERVICE with exerciseId={}", exerciseId);
        QuestionResponse response = questionCommandService.createQuestion(exerciseRequest);
        log.info("[QuestionCreate][Controller] SERVICE SUCCESS response={}", response);
        return response;
    }
}
