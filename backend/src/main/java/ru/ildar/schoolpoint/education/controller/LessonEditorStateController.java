package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.LessonEditorStateResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonEditorStateUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.application.service.LessonEditorStateService;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

@RestController
@RequestMapping("/api/v1/topics/{topicId}/lessons/{lessonId}/editor-state")
@RequiredArgsConstructor
@Tag(name = "Lesson Editor State",
        description = "Per-user UI state of the Lesson Editor (which document panel "
                + "(PDF | EPUB, V195) the current user has open, plus personal EPUB "
                + "reading progress). "
                + "Owned by (user, lesson): users can only ever read/write their own state. "
                + "Read/write access matches the document GET policy (LESSON_VIEW + readable lesson); "
                + "no LESSON_EDIT required — expanding a panel is navigation, not content editing.")
public class LessonEditorStateController {

    private final LessonEditorStateService lessonEditorStateService;
    private final LessonAccessGuard lessonAccessGuard;

    @GetMapping
    @Operation(summary = "Get current user's editor state",
            description = "Returns the caller's personal editor state for the lesson. "
                    + "Missing row reads as expandedPdfBlockId = null (nothing expanded).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public LessonEditorStateResponse getState(
            @PathVariable Long topicId,
            @PathVariable Long lessonId,
            CurrentUser currentUser
    ) {
        Lesson lesson = lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUser.userId());
        return lessonEditorStateService.getState(lesson, currentUser.userId());
    }

    @PutMapping
    @Operation(summary = "Save current user's editor state",
            description = "Stores the caller's expanded document block (null collapses the panel). "
                    + "Requests with only expandedPdfBlockId take the legacy path (behavior unchanged); "
                    + "requests with expandedBlockKind / expandedEpubBlockId / epubLocation take the "
                    + "generalized document-panel path (one active document, PDF | EPUB). "
                    + "Last-wins within the user; no document version is bumped.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public LessonEditorStateResponse saveState(
            @PathVariable Long topicId,
            @PathVariable Long lessonId,
            @Valid @RequestBody LessonEditorStateUpdateRequest request,
            CurrentUser currentUser
    ) {
        Lesson lesson = lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUser.userId());
        if (request.hasDocumentFields()) {
            return lessonEditorStateService.setExpandedDocument(
                    lesson, request.getExpandedBlockKind(), request.getExpandedPdfBlockId(),
                    request.getExpandedEpubBlockId(), request.getEpubLocation(),
                    currentUser.userId());
        }
        return lessonEditorStateService.setExpandedPdfBlockId(
                lesson, request.getExpandedPdfBlockId(), currentUser.userId());
    }
}
