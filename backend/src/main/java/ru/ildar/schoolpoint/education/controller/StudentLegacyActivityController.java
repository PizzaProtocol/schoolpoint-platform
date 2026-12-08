package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLegacyActivityQuestionsResponse;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.application.service.StudentLegacyExerciseService;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

/**
 * Student endpoint for legacy Activities (without ExerciseReference).
 *
 * <p>Provides access to published questions from the live Exercise/Question tables
 * for Activities created before the ExerciseReference system was introduced.
 *
 * <p><b>Data route:</b> Activity (no ExerciseReference) → Exercise → published Questions → student-safe DTO.
 *
 * <p><b>Authorization:</b> requires {@code LESSON_VIEW} and {@code QUESTION_ANSWER}.
 * Does NOT require {@code QUESTION_VIEW} (authoring permission).
 *
 * <p><b>Security:</b> Only PUBLISHED questions are returned. Correct answers are never exposed.
 */
@RestController
@RequestMapping("/api/v1/topics/{topicId}/lessons/{lessonId}/activities")
@RequiredArgsConstructor
@Tag(name = "Student legacy activities",
        description = "Student-facing questions for legacy Activities without ExerciseReference")
public class StudentLegacyActivityController {

    private final LessonAccessGuard lessonAccessGuard;
    private final StudentLegacyExerciseService studentLegacyExerciseService;

    @GetMapping("/{activityId}/legacy-questions")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW) " +
            "and hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Operation(summary = "Get published questions for legacy Activity",
            description = "Returns published questions for an Activity without ExerciseReference. "
                    + "Only PUBLISHED questions from the live Exercise are served. "
                    + "Correct answers are never exposed. "
                    + "Each question includes its questionVersionId for the Legacy Submit API "
                    + "(POST /api/v1/questions/{questionVersionId}/answer).")
    public StudentLegacyActivityQuestionsResponse getLegacyQuestions(
            @Parameter(description = "Topic ID") @PathVariable Long topicId,
            @Parameter(description = "Lesson ID") @PathVariable Long lessonId,
            @Parameter(description = "Activity ID (must not have ExerciseReference)") @PathVariable Long activityId,
            CurrentUser currentUser) {

        Lesson lesson = lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUser.userId());

        if (!lesson.isPublished()) {
            throw new BusinessException(
                    "Lesson " + lessonId + " is not published and is not available to students");
        }

        return studentLegacyExerciseService.getLegacyActivityQuestions(activityId, topicId, lessonId);
    }
}
