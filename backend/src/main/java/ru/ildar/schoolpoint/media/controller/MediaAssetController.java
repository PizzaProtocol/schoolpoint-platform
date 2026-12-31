package ru.ildar.schoolpoint.media.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRange;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.media.application.dto.ImportLessonAudioRequest;
import ru.ildar.schoolpoint.media.application.dto.ImportedLessonAudioDto;
import ru.ildar.schoolpoint.media.application.dto.LessonAudioAssetDto;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.application.service.AudioStreamAccessPolicy;
import ru.ildar.schoolpoint.media.application.service.MediaAssetQueryService;
import ru.ildar.schoolpoint.media.application.service.MediaDownloadService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
// ── TEMP DIAGNOSTIC (PDF runtime data flow) — read-only logging, no behavior change.
// TODO: REMOVE after runtime verification.
@Slf4j
@Tag(name = "Media Assets", description = "Lesson media assets (RFC: LESSON_DOCUMENT_RFC R2)")
public class MediaAssetController {

    private final MediaUploadService mediaUploadService;
    private final MediaDownloadService mediaDownloadService;
    private final AudioStreamAccessPolicy audioStreamAccessPolicy;
    private final MediaAssetQueryService mediaAssetQueryService;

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
        return streamAsset(asset);
    }

    @GetMapping("/assets/available-audio")
    @Operation(summary = "List available audio assets for lesson picker",
            description = "Audio-only picker candidates for the lesson editor: the caller's own lesson-less "
                    + "uploads plus (when lessonId is given) the AUDIO assets already owned by that lesson. "
                    + "Returns metadata (no file bytes, no internal paths); lessonOwned tells the client "
                    + "which candidates can be committed into a document block without a server-side import.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public List<ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto> availableAudioAssets(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long lessonId,
            CurrentUser currentUser
    ) {
        List<MediaAsset> assets = mediaAssetQueryService
                .findAvailableAudioForLessonPicker(currentUser.userId(), lessonId, search);
        return assets.stream().map(a -> {
            boolean lessonOwned = lessonId != null
                    && a.getLesson() != null
                    && lessonId.equals(a.getLesson().getId());
            return new ru.ildar.schoolpoint.education.application.dto.audio.AvailableAudioAssetDto(
                    a.getStorageKey().toString(), a.getEffectiveTitle(), a.getSizeBytes(), a.getMimeType(),
                    lessonOwned, lessonOwned);
        }).toList();
    }

    @PostMapping("/lessons/{lessonId}/assets/import-audio")
    @Operation(summary = "Import existing audio into the lesson",
            description = "Copies an existing AUDIO asset available to the caller (own lesson-less upload, audio "
                    + "from a visible exercise, or audio already owned by this lesson) into the lesson as a "
                    + "lesson-owned media asset. Accepts JSON {assetStorageKey, title}; legacy query parameters "
                    + "remain supported. The copy runs server-side — no bytes are sent from the client — and the "
                    + "response contains assetUuid/assetStorageKey for the lesson document AUDIO block. "
                    + "Lesson-owned assets of OTHER lessons are never importable.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public ImportedLessonAudioDto importAudio(
            @PathVariable Long lessonId,
            @RequestBody(required = false) @Valid ImportLessonAudioRequest request,
            @RequestParam(value = "assetStorageKey", required = false) String assetStorageKey,
            @RequestParam(value = "title", required = false) String title,
            CurrentUser currentUser
    ) {
        String resolvedKey = request != null ? request.assetStorageKey() : assetStorageKey;
        String resolvedTitle = request != null ? request.title() : title;
        return mediaUploadService.importAudioAsset(
                lessonId, resolvedKey, resolvedTitle, currentUser.userId());
    }

    @GetMapping("/lessons/{lessonId}/audio-assets")
    @Operation(summary = "List audio assets owned by a lesson",
            description = "Returns AUDIO media assets owned by the lesson for the lesson-side "
                    + "'Аудио урока' section. Read access follows the canonical lesson visibility "
                    + "policy; playback uses the existing /assets/{assetUuid}/stream endpoint.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public List<LessonAudioAssetDto> listLessonAudioAssets(
            @PathVariable Long lessonId,
            CurrentUser currentUser
    ) {
        return mediaAssetQueryService.listLessonAudioAssets(lessonId, currentUser.userId());
    }

    @GetMapping("/assets/{assetUuid}/download")
    @Operation(summary = "Download lesson asset by storage key (private)",
            description = "Same private download as the lesson-scoped route, addressed by the "
                    + "server-generated storage key that the lesson document persists as the "
                    + "block's assetId. The owning lesson/topic are resolved from the asset "
                    + "itself, so the request cannot widen its authorization scope.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public ResponseEntity<Resource> downloadByUuid(
            @PathVariable String assetUuid,
            CurrentUser currentUser
    ) {
        MediaAsset asset = mediaDownloadService.requireAccessibleAssetByStorageKey(
                assetUuid, currentUser.userId());
        // ── TEMP DIAGNOSTIC (PDF runtime data flow) — read-only logging, never logs bytes.
        // TODO: REMOVE after runtime verification.
        log.info("[PDF-ASSET-DOWNLOAD] assetUuid={} resolvedAssetId={} contentType={} contentDisposition=attachment;filename=\"{}\" size={}",
                assetUuid, asset.getId(), asset.getMimeType(), asset.getOriginalName(), asset.getSizeBytes());
        return streamAsset(asset);
    }

    /** Streams an already-authorized asset with its stored MIME type. */
    private ResponseEntity<Resource> streamAsset(MediaAsset asset) {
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

    @GetMapping("/assets/{assetUuid}/stream")
    @Operation(summary = "Stream audio asset with HTTP Range support (private)",
            description = "Playback endpoint for AUDIO assets (distinct from the download "
                    + "endpoint, whose attachment semantics are preserved). Authorization is "
                    + "enforced by AudioStreamAccessPolicy BEFORE the stream is exposed: "
                    + "the asset must be a non-deleted AUDIO owned by a lesson readable "
                    + "to the user. UUID knowledge alone grants nothing. "
                    + "No Range header → 200 with the complete file. "
                    + "A single valid bytes=start-end Range → 206 Partial Content. "
                    + "Invalid, unsatisfiable or multiple ranges → 416. "
                    + "Only the requested byte window is read; the whole file is never "
                    + "loaded into memory.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public ResponseEntity<StreamingResponseBody> streamAudioByUuid(
            @PathVariable String assetUuid,
            @RequestHeader(value = "Range", required = false) String rangeHeader,
            CurrentUser currentUser
    ) {
        MediaAsset asset = audioStreamAccessPolicy.requireStreamableAudio(assetUuid, currentUser.userId());
        long size = asset.getSizeBytes();
        MediaType contentType = MediaType.parseMediaType(asset.getMimeType());
        ContentDisposition inline = ContentDisposition.inline()
                .filename(asset.getOriginalName(), StandardCharsets.UTF_8)
                .build();

        if (rangeHeader == null) {
            InputStream full = mediaDownloadService.open(asset.getStorageKey());
            StreamingResponseBody body = out -> {
                try (InputStream in = full) {
                    in.transferTo(out);
                }
            };
            return ResponseEntity.ok()
                    .contentType(contentType)
                    .contentLength(size)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_DISPOSITION, inline.toString())
                    .body(body);
        }

        long[] window = parseSingleByteRange(rangeHeader, size);
        if (window == null) {
            return rangeNotSatisfiable(size);
        }
        long start = window[0];
        long length = window[1] - window[0] + 1;

        InputStream bounded = mediaDownloadService.openBounded(asset.getStorageKey(), start, length);
        StreamingResponseBody body = out -> {
            try (InputStream in = bounded) {
                in.transferTo(out);
            }
        };
        return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                .contentType(contentType)
                .contentLength(length)
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_DISPOSITION, inline.toString())
                .header(HttpHeaders.CONTENT_RANGE, "bytes " + window[0] + "-" + window[1] + "/" + size)
                .body(body);
    }

    /**
     * Parses a single {@code bytes=start-end} Range. Returns
     * {@code [firstBytePos, lastBytePos]} (inclusive, clamped to the file size),
     * or {@code null} for malformed, multi-range or unsatisfiable requests
     * (caller answers 416).
     */
    private long[] parseSingleByteRange(String rangeHeader, long size) {
        final List<HttpRange> ranges;
        try {
            ranges = HttpRange.parseRanges(rangeHeader);
        } catch (IllegalArgumentException e) {
            return null;
        }
        if (ranges.size() != 1) {
            return null;
        }
        HttpRange range = ranges.get(0);
        long start = range.getRangeStart(size);
        long end = range.getRangeEnd(size);
        if (start < 0 || end < start || start >= size) {
            return null;
        }
        return new long[]{start, Math.min(end, size - 1)};
    }

    private ResponseEntity<StreamingResponseBody> rangeNotSatisfiable(long size) {
        return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                .header(HttpHeaders.CONTENT_RANGE, "bytes */" + size)
                .build();
    }
}