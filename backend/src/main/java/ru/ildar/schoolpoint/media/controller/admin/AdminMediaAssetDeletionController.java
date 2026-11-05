package ru.ildar.schoolpoint.media.controller.admin;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.media.application.dto.ForceDeleteMediaAssetRequest;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetDeletionJobResponse;
import ru.ildar.schoolpoint.media.application.service.AdminMediaAssetDeletionRecoveryService;
import ru.ildar.schoolpoint.media.application.service.AdminMediaAssetDeletionService;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;

@RestController
@RequestMapping("/api/v1/admin/media-assets")
@RequiredArgsConstructor
public class AdminMediaAssetDeletionController {

    private final AdminMediaAssetDeletionService adminService;
    private final AdminMediaAssetDeletionRecoveryService adminRecoveryService;

    @PostMapping("/{id}/force-delete")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<MediaAssetDeletionJobResponse> forceDelete(
            @PathVariable Long id,
            @Valid @RequestBody ForceDeleteMediaAssetRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        MediaAssetDeletionJobEntity job = adminService.requestDeletion(
                id,
                request.reason(),
                request.comment(),
                currentUser != null ? currentUser.id() : null,
                null
        );
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(MediaAssetDeletionJobResponse.fromEntity(job));
    }

    @GetMapping("/deletion-jobs/{jobId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<MediaAssetDeletionJobResponse> getStatus(
            @PathVariable java.util.UUID jobId) {
        MediaAssetDeletionJobEntity job = adminService.getDeletionStatus(jobId);
        return ResponseEntity.ok(MediaAssetDeletionJobResponse.fromEntity(job));
    }

    @PostMapping("/deletion-jobs/{jobId}/retry")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<MediaAssetDeletionJobResponse> retry(
            @PathVariable java.util.UUID jobId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        MediaAssetDeletionJobEntity job = adminRecoveryService.retryFailedJob(
                jobId,
                currentUser != null ? String.valueOf(currentUser.id()) : "system"
        );
        return ResponseEntity.ok(MediaAssetDeletionJobResponse.fromEntity(job));
    }

    @PostMapping("/deletion-jobs/{jobId}/resume")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<MediaAssetDeletionJobResponse> resume(
            @PathVariable java.util.UUID jobId,
            @AuthenticationPrincipal CurrentUser currentUser) {
        MediaAssetDeletionJobEntity job = adminRecoveryService.resumeBlockedJob(
                jobId,
                currentUser != null ? String.valueOf(currentUser.id()) : "system"
        );
        return ResponseEntity.ok(MediaAssetDeletionJobResponse.fromEntity(job));
    }
}
