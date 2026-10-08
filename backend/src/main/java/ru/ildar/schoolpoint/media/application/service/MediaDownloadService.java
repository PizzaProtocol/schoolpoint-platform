package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.IOException;
import java.io.InputStream;

/**
 * Скачивание медиа-актива (private download, RFC 2).
 * <p>
 * Авторизация: permission {@code LESSON_VIEW} (controller) + доступ к
 * {@code lesson_id} актива через {@link LessonAccessGuard}.
 */
@Service
@RequiredArgsConstructor
public class MediaDownloadService {

    private final MediaAssetQueryService mediaAssetQueryService;
    private final MediaStorage mediaStorage;
    private final LessonAccessGuard lessonAccessGuard;

    /**
     * Validates asset exists and user has read access to the parent lesson.
     *
     * @throws NotFoundException      asset not found
     * @throws AccessDeniedException  user lacks access to the parent lesson
     */
    @Transactional(readOnly = true)
    public MediaAsset requireAccessibleAsset(Long assetId, Long lessonId,
                                              Long topicId, Long currentUserId) {
        MediaAsset asset = mediaAssetQueryService.requireAsset(assetId);

        Long assetLessonId = asset.getLesson().getId();
        if (!assetLessonId.equals(lessonId)) {
            throw new AccessDeniedException(
                    "Asset " + assetId + " does not belong to lesson " + lessonId);
        }

        Lesson lesson = lessonAccessGuard.requireLessonReadable(lessonId, topicId, currentUserId);

        if (lesson.isArchived()) {
            throw new AccessDeniedException("Cannot download asset from archived lesson");
        }

        return asset;
    }

    /**
     * Validates the asset identified by its storage key and that the user has
     * read access to the lesson that OWNS the asset.
     * <p>
     * The lesson/topic scope is derived SERVER-SIDE from {@code asset.getLesson()}
     * instead of being taken from the request, so a client cannot widen the
     * scope it is checked against.
     *
     * @throws NotFoundException      no non-deleted asset owns this storage key
     * @throws AccessDeniedException  user lacks access to the owning lesson
     */
    @Transactional(readOnly = true)
    public MediaAsset requireAccessibleAssetByStorageKey(String storageKey, Long currentUserId) {
        MediaAsset asset = mediaAssetQueryService.requireAssetByStorageKey(storageKey);

        Lesson lesson = asset.getLesson();
        if (lesson == null) {
            throw new AccessDeniedException("Asset " + storageKey + " has no owning lesson");
        }

        Lesson readable = lessonAccessGuard.requireLessonReadable(
                lesson.getId(), lesson.getTopic().getId(), currentUserId);

        if (readable.isArchived()) {
            throw new AccessDeniedException("Cannot download asset from archived lesson");
        }

        return asset;
    }

    /**
     * Opens the asset content stream. Caller MUST have already authorized via
     * {@link #requireAccessibleAsset}.
     *
     * @throws NotFoundException asset not found or file missing in storage
     */
    @Transactional(readOnly = true)
    public InputStream open(String storageKey) {
        try {
            return mediaStorage.open(storageKey);
        } catch (IOException e) {
            throw new NotFoundException("Stored file not found for storage key: " + storageKey);
        }
    }

    /**
     * Opens a bounded byte window {@code [offset, offset + length)} of the stored
     * object (Phase 2: HTTP Range streaming for AUDIO).
     * <p>
     * The stream is positioned via {@code skip} (seek on the filesystem
     * implementation) and capped to {@code length} bytes, so a Range request
     * never loads the whole file into application memory. Caller MUST have
     * already authorized (e.g. via {@link AudioStreamAccessPolicy}) and MUST
     * close the returned stream; callers are expected to hand it to a
     * streaming response body.
     *
     * @throws NotFoundException storage key unknown, file missing, or stored
     *                           file shorter than the requested offset
     */
    @Transactional(readOnly = true)
    public InputStream openBounded(String storageKey, long offset, long length) {
        final InputStream positioned;
        try {
            positioned = mediaStorage.open(storageKey);
        } catch (IOException e) {
            throw new NotFoundException("Stored file not found for storage key: " + storageKey);
        }
        try {
            positioned.skipNBytes(offset);
        } catch (IOException e) {
            try {
                positioned.close();
            } catch (IOException ignored) {
                // Nothing to do: the window cannot be served anyway.
            }
            throw new NotFoundException("Stored file is shorter than requested offset: " + storageKey);
        }
        return new BoundedInputStream(positioned, length);
    }

    /**
     * Length-capped view over a positioned stream. Never reads past
     * {@code remaining} bytes; closing closes the delegate.
     */
    private static final class BoundedInputStream extends InputStream {
        private final InputStream delegate;
        private long remaining;

        private BoundedInputStream(InputStream delegate, long length) {
            this.delegate = delegate;
            this.remaining = Math.max(0, length);
        }

        @Override
        public int read() throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int b = delegate.read();
            if (b >= 0) {
                remaining--;
            }
            return b;
        }

        @Override
        public int read(byte[] buf, int off, int len) throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int read = delegate.read(buf, off, (int) Math.min(len, remaining));
            if (read > 0) {
                remaining -= read;
            }
            return read;
        }

        @Override
        public void close() throws IOException {
            delegate.close();
        }
    }

    public MediaAsset requireAsset(Long assetId) {
        return mediaAssetQueryService.requireAsset(assetId);
    }
}