package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.service.DocumentExportService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Document Export", description = "Universal document export for preview and PDF generation")
public class DocumentExportController {

    private final DocumentExportService documentExportService;

    @GetMapping("/exercises/{exerciseId}/export-document")
    @Operation(summary = "Export exercise as document",
            description = "Returns the exercise in the canonical ExportDocument format for preview and PDF generation. "
                    + "STUDENT audience excludes correct answers; TEACHER audience includes them. "
                    + "Optional questionIds filter limits export to specific questions.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public ResponseEntity<ExportDocumentResponse> exportExercise(
            @PathVariable Long exerciseId,
            @Parameter(description = "Export audience: STUDENT (no answers) or TEACHER (with answers)")
            @RequestParam(defaultValue = "STUDENT") ExportAudience audience,
            @Parameter(description = "Optional question IDs to export. If empty or omitted, all questions are exported.")
            @RequestParam(required = false) List<UUID> questionIds,
            CurrentUser currentUser) {

        ExportDocumentResponse document = documentExportService.getExerciseExportDocument(
                exerciseId, audience, currentUser.userId(), questionIds);
        return ResponseEntity.ok(document);
    }

    @GetMapping("/lessons/{lessonId}/export-document")
    @Operation(summary = "Export lesson as document",
            description = "Returns the lesson document in the canonical ExportDocument format for preview and PDF generation. "
                    + "Published version is always accessible. Draft requires LESSON_EDIT or ownership. "
                    + "STUDENT audience excludes teacher-only CALLOUT blocks.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public ResponseEntity<ExportDocumentResponse> exportLesson(
            @PathVariable Long lessonId,
            @Parameter(description = "Topic ID — structural scope boundary (required)")
            @RequestParam Long topicId,
            @Parameter(description = "Export audience: STUDENT (excludes teacher notes) or TEACHER (full content)")
            @RequestParam(defaultValue = "STUDENT") ExportAudience audience,
            CurrentUser currentUser) {

        ExportDocumentResponse document = documentExportService.getLessonExportDocument(
                lessonId, topicId, audience, currentUser.userId());
        return ResponseEntity.ok(document);
    }
}
