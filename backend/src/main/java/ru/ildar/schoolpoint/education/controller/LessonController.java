package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.service.LessonService;

@RestController
@RequestMapping("/api/v1/topics/{topicId}/lessons")
@RequiredArgsConstructor
@Tag(name = "Lessons", description = "Lesson management API (context: topic)")
public class LessonController {

    private final LessonService lessonService;

    @GetMapping
    @Operation(summary = "List lessons by topic", description = "Get paginated lessons for a topic with search")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public Page<LessonResponse> findByTopic(
            @PathVariable Long topicId,
            @Parameter(description = "Search by title or code") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable
    ) {
        return lessonService.findByTopic(topicId, search, pageable);
    }

    @PostMapping("/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reorder lessons", description = "Reorder lessons within a topic (full list of ids with new sortOrder)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public void reorder(
            @PathVariable Long topicId,
            @Valid @RequestBody ReorderRequest request,
            CurrentUser currentUser
    ) {
        lessonService.reorder(topicId, request, currentUser.userId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get lesson by ID", description = "Get lesson details within topic context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public LessonResponse findById(
            @PathVariable Long topicId,
            @PathVariable Long id
    ) {
        return lessonService.findById(topicId, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create lesson (draft-first)",
            description = "Creates a minimal DRAFT lesson within a topic: backend generates "
                    + "code and sortOrder, title/description/duration are null. "
                    + "Request body is not accepted.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_CREATE)")
    public LessonResponse create(
            @PathVariable Long topicId,
            CurrentUser currentUser
    ) {
        return lessonService.create(topicId, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update lesson metadata",
            description = "Full replacement of editable metadata (title, description, estimatedMinutes). "
                    + "code/sortOrder/status are immutable and not editable via this endpoint.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public LessonResponse update(
            @PathVariable Long topicId,
            @PathVariable Long id,
            @Valid @RequestBody LessonUpdateRequest request,
            CurrentUser currentUser
    ) {
        return lessonService.update(topicId, id, request, currentUser.userId());
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Partially update lesson metadata (PATCH)",
            description = "Presence-based partial save of the DRAFT: present fields are set "
                    + "(explicit null clears), absent fields are untouched. "
                    + "Unknown fields are rejected with 400.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public LessonResponse patch(
            @PathVariable Long topicId,
            @PathVariable Long id,
            @RequestBody LessonPatchRequest request,
            CurrentUser currentUser
    ) {
        return lessonService.patch(topicId, id, request, currentUser.userId());
    }

    @PostMapping("/{id}/move")
    @Operation(summary = "Move lesson to another topic", description = "Move lesson to a different topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public LessonResponse moveToTopic(
            @PathVariable Long topicId,
            @PathVariable Long id,
            @RequestParam Long newTopicId,
            CurrentUser currentUser
    ) {
        return lessonService.moveToTopic(topicId, id, newTopicId, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete lesson", description = "Soft delete a lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_DELETE)")
    public void delete(
            @PathVariable Long topicId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        lessonService.delete(topicId, id, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish lesson document",
            description = "Publishes the active draft: creates an immutable PUBLISHED snapshot "
                    + "and sets lesson.published_version. Requires ≥1 meaningful block; no-op "
                    + "republish → 400.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_PUBLISH)")
    public LessonResponse publish(
            @PathVariable Long topicId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return lessonService.publish(topicId, id, currentUser.userId());
    }

    @PostMapping("/{id}/unpublish")
    @Operation(summary = "Unpublish lesson",
            description = "Clears lesson.published_version; the PUBLISHED snapshot row is retained "
                    + "as history. Lesson returns to DRAFT.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_PUBLISH)")
    public LessonResponse unpublish(
            @PathVariable Long topicId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return lessonService.unpublish(topicId, id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive lesson",
            description = "Archives a PUBLISHED lesson. published_version is retained "
                    + "(archive invariant); ARCHIVED blocks rendering and edit/publish.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_ARCHIVE)")
    public LessonResponse archive(
            @PathVariable Long topicId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return lessonService.archive(topicId, id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Restore lesson",
            description = "Restores an ARCHIVED lesson: PUBLISHED if a published snapshot "
                    + "exists, otherwise DRAFT.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_RESTORE)")
    public LessonResponse restore(
            @PathVariable Long topicId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return lessonService.restore(topicId, id, currentUser.userId());
    }
}
