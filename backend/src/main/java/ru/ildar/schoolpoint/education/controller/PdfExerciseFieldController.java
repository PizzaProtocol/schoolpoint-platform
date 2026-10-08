package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnswerResult;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.StudentPdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.SubmitPdfExerciseAnswersRequest;
import ru.ildar.schoolpoint.education.application.dto.pdf.UpdatePdfDocumentTitleRequest;
import ru.ildar.schoolpoint.education.application.service.PdfExerciseAnswerService;
import ru.ildar.schoolpoint.education.application.service.PdfFieldService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.UUID;

/**
 * Nested PDF exercise document field and page endpoints.
 * <p>
 * {@code @PreAuthorize} enforces the coarse permission; object-level authorization
 * (school scoping, DRAFT ownership, system-exercise gating) is enforced in
 * {@link PdfFieldService}, mirroring {@code ExerciseCommandService}.
 */
@RestController
@RequestMapping("/api/v1/exercises/{exerciseId}/pdf-documents")
@RequiredArgsConstructor
@Tag(name = "PDF Exercise Documents", description = "Authoring model for PDF-based exercises")
public class PdfExerciseFieldController {

    private final PdfFieldService pdfFieldService;
    private final PdfExerciseAnswerService pdfExerciseAnswerService;
    private final MediaUploadService mediaUploadService;

    @PostMapping
    @Operation(summary = "Create a PDF exercise document",
            description = "Uploads a PDF and creates the document with fields and source page mapping. "
                    + "Phase 9 M1: sourceType=IMAGE uploads a PNG/JPEG/WebP image instead "
                    + "(dimensions are derived server-side, pageCount is normalized to 1).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public PdfExerciseDocumentDto createDocument(
            @PathVariable Long exerciseId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "pageCount") int pageCount,
            @RequestParam(value = "sourcePageIndices", required = false) String sourcePageIndicesStr,
            @RequestParam(value = "questionId", required = false) UUID questionId,
            @RequestParam(value = "sourceType", required = false, defaultValue = "PDF") String sourceType,
            CurrentUser currentUser
    ) {
        if ("IMAGE".equalsIgnoreCase(sourceType)) {
            MediaUploadService.ExerciseImageUpload upload =
                    mediaUploadService.uploadExerciseImage(file, currentUser.id());
            return pdfFieldService.createImageDocument(exerciseId, upload.asset().getId(),
                    upload.width(), upload.height(), questionId, currentUser.id());
        }
        List<Integer> sourcePageIndices = null;
        if (sourcePageIndicesStr != null && !sourcePageIndicesStr.isBlank()) {
            sourcePageIndices = java.util.Arrays.stream(sourcePageIndicesStr.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(Integer::parseInt)
                    .toList();
        }
        MediaAsset mediaAsset = mediaUploadService.uploadExercisePdf(file, currentUser.id());
        return pdfFieldService.createDocument(exerciseId, mediaAsset.getId(), pageCount, sourcePageIndices, questionId, currentUser.id());
    }

    @GetMapping
    @Operation(summary = "List PDF exercise documents for an exercise",
            description = "Returns all persisted PDF documents (with fields) for the exercise.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<PdfExerciseDocumentDto> listDocuments(
            @PathVariable Long exerciseId,
            CurrentUser currentUser
    ) {
        return pdfFieldService.listDocuments(exerciseId, currentUser.id());
    }

    @GetMapping("/{documentId}/document")
    @Operation(summary = "Get PDF exercise document with source page indices",
            description = "Returns the document metadata including which source pages are included.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public PdfExerciseDocumentDto getDocument(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            CurrentUser currentUser
    ) {
        return pdfFieldService.getDocument(exerciseId, documentId, currentUser.id());
    }

    @GetMapping("/{documentId}/fields")
    @Operation(summary = "Get fields of a PDF exercise document",
            description = "Returns the persisted authoring rectangles of the document. "
                    + "Exercise must be visible to the current user (school scope + visibility).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<PdfExerciseFieldDto> getFields(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            CurrentUser currentUser
    ) {
        return pdfFieldService.getFields(exerciseId, documentId, currentUser.id());
    }

    @PutMapping("/{documentId}/source-page-indices")
    @Operation(summary = "Update source page indices of a PDF exercise document",
            description = "Replaces the source page mapping. Fields on removed pages are deleted.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public PdfExerciseDocumentDto updateSourcePageIndices(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @RequestBody List<Integer> sourcePageIndices,
            CurrentUser currentUser
    ) {
        return pdfFieldService.updateSourcePageIndices(exerciseId, documentId, sourcePageIndices, currentUser.id());
    }

    @PutMapping("/{documentId}/fields")
    @Operation(summary = "Bulk replace fields of a PDF exercise document",
            description = "Deletes all existing fields of the document and inserts the provided "
                    + "list in a single transaction. An empty payload [] clears all fields. "
                    + "Exercise must be editable by the current user (owner or system editor).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public List<PdfExerciseFieldDto> replaceFields(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @RequestBody(required = false) List<PdfExerciseFieldDto> fields,
            CurrentUser currentUser
    ) {
        return pdfFieldService.bulkReplaceFields(
                exerciseId, documentId, fields == null ? List.of() : fields, currentUser.id());
    }

    @GetMapping("/{documentId}/annotations")
    @Operation(summary = "Get annotations of a PDF exercise document")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<PdfExerciseAnnotationDto> getAnnotations(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            CurrentUser currentUser
    ) {
        return pdfFieldService.getAnnotations(exerciseId, documentId, currentUser.id());
    }

    @PutMapping("/{documentId}/annotations")
    @Operation(summary = "Bulk replace annotations of a PDF exercise document",
            description = "Deletes all existing annotations and inserts provided list. Empty [] clears. Shared model for fullscreen and embedded PDF.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public List<PdfExerciseAnnotationDto> replaceAnnotations(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @RequestBody(required = false) List<PdfExerciseAnnotationDto> annotations,
            CurrentUser currentUser
    ) {
        return pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId, annotations == null ? List.of() : annotations, currentUser.id());
    }

    @DeleteMapping("/{documentId}/pages/{sourcePageIndex}")
    @Operation(summary = "Delete a page from the exercise",
            description = "Removes a source PDF page from the exercise's working representation. "
                    + "Fields on the deleted page are also removed. "
                    + "The original uploaded PDF is NOT modified. "
                    + "Cannot delete the last remaining page.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public PdfExerciseDocumentDto deletePage(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @PathVariable int sourcePageIndex,
            CurrentUser currentUser
    ) {
        return pdfFieldService.deletePage(exerciseId, documentId, sourcePageIndex, currentUser.id());
    }

    @PutMapping("/{documentId}/file")
    @Operation(summary = "Update PDF file for a PDF exercise document",
            description = "Replaces PDF binary (for add-pages merge). Updates pageCount and optionally sourcePageIndices. Client-side merge via pdf-lib. "
                    + "Phase 9 M1: sourceType=IMAGE replaces the image binary instead "
                    + "(dimensions are derived server-side).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public PdfExerciseDocumentDto updateDocumentFile(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "pageCount") int pageCount,
            @RequestParam(value = "sourcePageIndices", required = false) String sourcePageIndicesStr,
            @RequestParam(value = "sourceType", required = false, defaultValue = "PDF") String sourceType,
            CurrentUser currentUser
    ) {
        if ("IMAGE".equalsIgnoreCase(sourceType)) {
            MediaUploadService.ExerciseImageUpload upload =
                    mediaUploadService.uploadExerciseImage(file, currentUser.id());
            return pdfFieldService.updateImageDocumentFile(exerciseId, documentId, upload.asset().getId(),
                    upload.width(), upload.height(), currentUser.id());
        }
        List<Integer> sourcePageIndices = null;
        if (sourcePageIndicesStr != null && !sourcePageIndicesStr.isBlank()) {
            sourcePageIndices = java.util.Arrays.stream(sourcePageIndicesStr.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(Integer::parseInt)
                    .toList();
        }
        MediaAsset mediaAsset = mediaUploadService.uploadExercisePdf(file, currentUser.id());
        return pdfFieldService.updateDocumentFile(exerciseId, documentId, mediaAsset.getId(), pageCount, sourcePageIndices, currentUser.id());
    }

    @PatchMapping("/{documentId}")
    @Operation(summary = "Update display title of a PDF exercise document",
            description = "Updates only the display title metadata. Does not rename physical MediaAsset, "
                    + "does not touch fields, pages or question linkage. Title is trimmed, must not be blank, max 255.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public PdfExerciseDocumentDto updateDocumentTitle(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @RequestBody @Valid UpdatePdfDocumentTitleRequest request,
            CurrentUser currentUser
    ) {
        return pdfFieldService.updateDocumentTitle(exerciseId, documentId, request.title(), currentUser.id());
    }

    @GetMapping("/student-documents")
    @Operation(summary = "List student-safe exercise documents for solving",
            description = "Returns all persisted PDF/IMAGE documents with student-safe fields "
                    + "(no correctAnswers, no authoring value prefill, no annotations). "
                    + "Exercise must be visible to the current user (school scope + visibility).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public List<StudentPdfExerciseDocumentDto> listStudentDocuments(
            @PathVariable Long exerciseId,
            CurrentUser currentUser
    ) {
        return pdfExerciseAnswerService.listStudentDocuments(exerciseId, currentUser.id());
    }

    @PostMapping("/{documentId}/submit")
    @Operation(summary = "Submit answers for an interactive exercise document",
            description = "Checks answers against the authored reference answers. "
                    + "Keys of answers must exactly match the ids of the gradable (non-readOnly) fields. "
                    + "TEXT fields expect strings, CHECKBOX fields expect booleans. "
                    + "The attempt is persisted with a grading snapshot; attemptId is server-generated. "
                    + "Only PUBLISHED exercises can be answered.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public PdfExerciseAnswerResult submitAnswers(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            @RequestBody @Valid SubmitPdfExerciseAnswersRequest request,
            CurrentUser currentUser
    ) {
        return pdfExerciseAnswerService.submitAnswers(exerciseId, documentId, request, currentUser.id());
    }

    @GetMapping("/{documentId}/file")
    @Operation(summary = "Download file for an exercise document",
            description = "Streams the original PDF or image bytes for the document. Exercise must be visible to current user.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)"
            + " or hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public ResponseEntity<Resource> downloadFile(
            @PathVariable Long exerciseId,
            @PathVariable UUID documentId,
            CurrentUser currentUser
    ) {
        PdfFieldService.DocumentDownload download =
                pdfFieldService.getDocumentDownload(exerciseId, documentId, currentUser.id());
        byte[] bytes = download.bytes();
        ByteArrayResource resource = new ByteArrayResource(bytes);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + download.filename() + "\"")
                .contentType(MediaType.parseMediaType(download.contentType()))
                .contentLength(bytes.length)
                .body(resource);
    }
}