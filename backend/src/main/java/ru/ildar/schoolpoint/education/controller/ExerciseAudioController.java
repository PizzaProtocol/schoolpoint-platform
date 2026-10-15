package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.audio.AttachExerciseAudioRequest;
import ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto;
import ru.ildar.schoolpoint.education.application.dto.audio.ExerciseAudioDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.audio.ReorderExerciseAudioRequest;
import ru.ildar.schoolpoint.education.application.dto.audio.UpdateExerciseAudioTitleRequest;
import ru.ildar.schoolpoint.education.application.service.ExerciseAudioService;

import java.util.List;
import java.util.UUID;

/**
 * Exercise-level audio resources (Phase 6.1).
 * <p>
 * Exercise has no Canvas: audio documents are sidecar resources of the Exercise
 * (no question linkage), following the {@code PdfExerciseFieldController}
 * conventions. Playback itself goes through the existing audio streaming
 * endpoint ({@code GET /api/v1/assets/{assetUuid}/stream}, addressed by the
 * DTO's {@code assetStorageKey}); no bytes are served here.
 * <p>
 * {@code @PreAuthorize} enforces the coarse permission; object-level authorization
 * (school scoping, DRAFT ownership, system-exercise gating) is enforced in
 * {@link ExerciseAudioService}, mirroring {@code PdfFieldService}.
 */
@RestController
@RequestMapping("/api/v1/exercises/{exerciseId}/audio-documents")
@RequiredArgsConstructor
@Tag(name = "Exercise Audio Documents", description = "Authoring model for Exercise-level audio resources")
public class ExerciseAudioController {

    private final ExerciseAudioService exerciseAudioService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Upload an Exercise audio resource",
            description = "Uploads an audio file (mp3/wav/ogg/m4a/weba, validated by extension "
                    + "and magic bytes, 50 MB limit) and creates the audio document appended "
                    + "at the end of the exercise order. Explicit positioning is done via reorder. "
                    + "Exercise authorization runs before any file or MediaAsset is created.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public ExerciseAudioDocumentDto createDocument(
            @PathVariable Long exerciseId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.createDocument(exerciseId, file, title, currentUser.id());
    }

    @GetMapping
    @Operation(summary = "List Exercise audio resources",
            description = "Returns all active audio documents of the exercise in deterministic "
                    + "order (sort_order ASC, created_at ASC).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<ExerciseAudioDocumentDto> listDocuments(
            @PathVariable Long exerciseId,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.listDocuments(exerciseId, currentUser.id());
    }

    @GetMapping("/student-list")
    @Operation(summary = "List Exercise audio resources for solving",
            description = "Student-safe list of the exercise audio documents in deterministic "
                    + "order (sort_order ASC, created_at ASC) for the solve flow. Exercise must be "
                    + "visible to the current user (school scope + visibility, same predicate as "
                    + "the PDF student-documents endpoint). Playback itself goes through the "
                    + "existing audio streaming endpoint, addressed by the DTO's assetStorageKey.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)"
            + " or hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public List<ExerciseAudioDocumentDto> listStudentDocuments(
            @PathVariable Long exerciseId,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.listStudentDocuments(exerciseId, currentUser.id());
    }

    @GetMapping("/available-audio-assets")
    @Operation(summary = "List audio assets available for attach",
            description = "Picker for the attach flow: lesson-less AUDIO assets the caller may "
                    + "attach to this exercise (own uploads plus assets referenced by visible "
                    + "exercises), with optional case-insensitive name search. Metadata only, "
                    + "no bytes. Exercise edit authorization runs first; the attach endpoint "
                    + "re-validates every asset server-side.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public List<AvailableAudioAssetDto> listAvailableAudioAssets(
            @PathVariable Long exerciseId,
            @RequestParam(value = "search", required = false) String search,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.listAvailableAudioAssets(exerciseId, search, currentUser.id());
    }

    @PostMapping("/attach")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Attach an existing audio asset to the Exercise",
            description = "Creates an audio document referencing an existing lesson-less AUDIO "
                    + "asset by its opaque storage key (no bytes are transferred). Exercise "
                    + "authorization runs first; the asset must exist, be non-deleted, have type "
                    + "AUDIO, be lesson-less, and be available to the caller (own upload or "
                    + "referenced by a visible exercise) — UUID knowledge alone grants nothing. "
                    + "The document is appended at the end of the exercise order; duplicate "
                    + "references to the same asset are allowed.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public ExerciseAudioDocumentDto attachDocument(
            @PathVariable Long exerciseId,
            @RequestBody @Valid AttachExerciseAudioRequest request,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.attachDocument(
                exerciseId, request.assetStorageKey(), request.title(), currentUser.id());
    }

    @GetMapping("/{audioId}")
    @Operation(summary = "Get an Exercise audio resource",
            description = "Returns a single active audio document. The document must belong "
                    + "to the exercise.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public ExerciseAudioDocumentDto getDocument(
            @PathVariable Long exerciseId,
            @PathVariable UUID audioId,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.getDocument(exerciseId, audioId, currentUser.id());
    }

    @PatchMapping("/{audioId}")
    @Operation(summary = "Update display title of an Exercise audio resource",
            description = "Updates only the display title metadata. Does not rename physical MediaAsset, "
                    + "does not touch sort order or exercise linkage. Title is trimmed, must not be blank, max 255.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public ExerciseAudioDocumentDto updateDocumentTitle(
            @PathVariable Long exerciseId,
            @PathVariable UUID audioId,
            @RequestBody @Valid UpdateExerciseAudioTitleRequest request,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.updateDocumentTitle(exerciseId, audioId, request.title(), currentUser.id());
    }

    @PutMapping("/{audioId}/file")
    @Operation(summary = "Replace the audio file of an Exercise audio resource",
            description = "Uploads a new audio file and re-links the document to it. Exercise "
                    + "authorization runs before any file or MediaAsset is created. The previous asset "
                    + "is NOT deleted: it follows the standard media GC lifecycle (orphan grace period).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public ExerciseAudioDocumentDto updateDocumentFile(
            @PathVariable Long exerciseId,
            @PathVariable UUID audioId,
            @RequestParam("file") MultipartFile file,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.updateDocumentFile(exerciseId, audioId, file, currentUser.id());
    }

    @PutMapping("/reorder")
    @Operation(summary = "Reorder Exercise audio resources",
            description = "Persists the desired audio order. The request must contain exactly the set of "
                    + "active audio documents of the exercise; dense positions 0..n-1 are assigned in list order.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public List<ExerciseAudioDocumentDto> reorderDocuments(
            @PathVariable Long exerciseId,
            @RequestBody @Valid ReorderExerciseAudioRequest request,
            CurrentUser currentUser
    ) {
        return exerciseAudioService.reorderDocuments(exerciseId, request.audioIds(), currentUser.id());
    }

    @DeleteMapping("/{audioId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete an Exercise audio resource",
            description = "Soft-deletes the audio document. The MediaAsset is NOT physically deleted: "
                    + "final cleanup stays owned by the media GC lifecycle.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public void deleteDocument(
            @PathVariable Long exerciseId,
            @PathVariable UUID audioId,
            CurrentUser currentUser
    ) {
        exerciseAudioService.deleteDocument(exerciseId, audioId, currentUser.id());
    }
}
