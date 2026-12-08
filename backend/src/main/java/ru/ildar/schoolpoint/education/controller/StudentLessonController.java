package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLessonActivitiesResponse;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.application.service.StudentExerciseSnapshotService;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

/**
 * Read-only student endpoint for rendering a published lesson's activities.
 *
 * <p><b>Data route:</b>
 * {@code Lesson → Activity → ExerciseReference → immutable Snapshot → sanitized DTO}.
 * The live Exercise/Question tables are never read for snapshot-backed activities, so the
 * student always sees exactly the content frozen at attach time.
 *
 * <p><b>Authorization:</b> requires {@code LESSON_VIEW} (class-level {@code @PreAuthorize})
 * and object-level readability of the lesson within its topic and the current school
 * ({@link LessonAccessGuard#requireLessonReadable}). Only PUBLISHED lessons are served:
 * DRAFT and ARCHIVED lessons are not part of the student flow.
 *
 * <p><b>Answers</b> are submitted through the existing student question endpoints; this
 * controller does not introduce a parallel answer flow.
 */
@RestController
@RequestMapping("/api/v1/topics/{topicId}/lessons/{lessonId}/activities")
@RequiredArgsConstructor
@Tag(name = "Student lesson activities",
        description = "Student-facing lesson activities built from immutable ExerciseReference snapshots")
public class StudentLessonController {

    private final LessonAccessGuard lessonAccessGuard;
    private final StudentExerciseSnapshotService studentExerciseSnapshotService;

    @GetMapping("/student")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    @Operation(summary = "Get lesson activities for student",
            description = "Returns the published lesson's activities. Activities backed by an "
                    + "ExerciseReference are rendered exclusively from the immutable snapshot "
                    + "(schema version 1 or 2); correct answers are never exposed.")
    public StudentLessonActivitiesResponse getStudentActivities(
            @PathVariable Long topicId,
            @PathVariable Long lessonId,
            CurrentUser currentUser
    ) {
        Lesson lesson = lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUser.userId());

        if (!lesson.isPublished()) {
            throw new BusinessException(
                    "Lesson " + lessonId + " is not published and is not available to students");
        }

        return studentExerciseSnapshotService.getStudentActivities(lessonId, topicId);
    }
}
