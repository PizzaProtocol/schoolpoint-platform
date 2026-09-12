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

    public MediaAsset requireAsset(Long assetId) {
        return mediaAssetQueryService.requireAsset(assetId);
    }
}