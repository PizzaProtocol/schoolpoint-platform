package ru.ildar.schoolpoint.cmf.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.cmf.application.dto.DraftResponse;
import ru.ildar.schoolpoint.cmf.application.dto.SnapshotResponse;
import ru.ildar.schoolpoint.cmf.application.service.PublishingService;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Publishing", description = "Content publishing API")
public class PublishingController {

    private final PublishingService publishingService;

    @PostMapping("/drafts/{id}/publish")
    @Operation(summary = "Publish draft", description = "Publish draft and create snapshot")
    @PreAuthorize("hasAuthority('DRAFT_PUBLISH')")
    public DraftResponse publish(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return publishingService.publish(id, currentUser.userId());
    }

    @GetMapping("/content-snapshots")
    @Operation(summary = "Get snapshot history", description = "Get all snapshots for content")
    @PreAuthorize("hasAuthority('SNAPSHOT_VIEW')")
    public List<SnapshotResponse> getHistory(
            @RequestParam ContentType contentType,
            @RequestParam Long contentId
    ) {
        return publishingService.getHistory(contentType, contentId);
    }

    @GetMapping("/content-snapshots/{snapshotId}")
    @Operation(summary = "Get snapshot by ID", description = "Get snapshot details")
    @PreAuthorize("hasAuthority('SNAPSHOT_VIEW')")
    public SnapshotResponse getSnapshot(@PathVariable UUID snapshotId) {
        return publishingService.getSnapshot(snapshotId);
    }

    @GetMapping("/content-snapshots/by-version")
    @Operation(summary = "Get snapshot by version", description = "Get snapshot by content type, ID and version")
    @PreAuthorize("hasAuthority('SNAPSHOT_VIEW')")
    public SnapshotResponse getSnapshotByVersion(
            @RequestParam ContentType contentType,
            @RequestParam Long contentId,
            @RequestParam Integer versionNumber
    ) {
        return publishingService.getSnapshotByVersion(contentType, contentId, versionNumber);
    }
}
