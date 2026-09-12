package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentService;

@RestController
@RequestMapping("/api/v1/topics/{topicId}/lessons/{lessonId}/document")
@RequiredArgsConstructor
@Tag(name = "Lesson Document", description = "Versioned lesson document API (RFC: LESSON_DOCUMENT_RFC)")
public class LessonDocumentController {

    private final LessonDocumentService lessonDocumentService;
    private final LessonAccessGuard lessonAccessGuard;

    @GetMapping
    @Operation(summary = "Get lesson document",
            description = "Returns the active draft (nullable) and the published document version. "
                    + "Read access matches the canonical GET /topics/{topicId}/lessons/{id} policy: "
                    + "any user with LESSON_VIEW can read any non-deleted lesson.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public LessonDocumentResponse getDocument(
            @PathVariable Long topicId,
            @PathVariable Long lessonId,
            CurrentUser currentUser
    ) {
        lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUser.userId());
        return lessonDocumentService.getDocument(lessonId);
    }

    @PutMapping
    @Operation(summary = "Save lesson document draft",
            description = "Creates draft v1 (expectedDocumentVersion = null) or updates the current draft "
                    + "(expectedDocumentVersion = current draft version). Version mismatch → 409 CONFLICT.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public LessonDocumentResponse saveDraft(
            @PathVariable Long topicId,
            @PathVariable Long lessonId,
            @Valid @RequestBody LessonDocumentUpdateRequest request,
            CurrentUser currentUser
    ) {
        lessonAccessGuard.requireOwnership(lessonId, topicId, currentUser.userId());
        return lessonDocumentService.saveDraft(lessonId, request, currentUser.userId());
    }
}
