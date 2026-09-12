package ru.ildar.schoolpoint.media.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.application.service.MediaDownloadService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Media Assets", description = "Lesson media assets (RFC: LESSON_DOCUMENT_RFC R2)")
public class MediaAssetController {

    private final MediaUploadService mediaUploadService;
    private final MediaDownloadService mediaDownloadService;

    @PostMapping("/lessons/{lessonId}/assets")
    @Operation(summary = "Upload lesson asset",
            description = "Multipart upload: image/file/video. Server validates size, extension "
                    + "and magic bytes; returns media asset metadata (READY).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public MediaAssetResponse upload(
            @PathVariable Long lessonId,
            @RequestParam("file") MultipartFile file,
            CurrentUser currentUser
    ) {
        return mediaUploadService.upload(lessonId, file, currentUser.userId());
    }

    @GetMapping("/topics/{topicId}/lessons/{lessonId}/assets/{assetId}/download")
    @Operation(summary = "Download lesson asset (private)",
            description = "Streams the stored file with its detected MIME type. Authorization is "
                    + "enforced via LessonAccessGuard: user must have read access to the parent lesson.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public ResponseEntity<Resource> download(
            @PathVariable Long topicId,
            @PathVariable Long lessonId,
            @PathVariable Long assetId,
            CurrentUser currentUser
    ) {
        MediaAsset asset = mediaDownloadService.requireAccessibleAsset(
                assetId, lessonId, topicId, currentUser.userId());
        InputStream content = mediaDownloadService.open(asset.getStorageKey());
        Resource resource = new InputStreamResource(content);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(asset.getMimeType()));
        headers.setContentLength(asset.getSizeBytes());
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(asset.getOriginalName(), StandardCharsets.UTF_8)
                .build());
        return ResponseEntity.ok().headers(headers).body(resource);
    }
}