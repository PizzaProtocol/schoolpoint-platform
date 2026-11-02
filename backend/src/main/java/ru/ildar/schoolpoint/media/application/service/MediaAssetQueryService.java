package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.util.SearchPatternUtil;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.ArrayList;
import java.util.List;

/**
 * Единственное место построения {@link MediaAssetResponse} (read side).
 */
@Service
@RequiredArgsConstructor
public class MediaAssetQueryService {

    private final MediaAssetRepository mediaAssetRepository;
    private final EducationLessonRepository lessonRepository;

    public MediaAssetResponse toResponse(MediaAsset asset) {
        return new MediaAssetResponse(
                asset.getId(),
                asset.getLesson().getId(),
                asset.getAssetType(),
                asset.getOriginalName(),
                asset.getMimeType(),
                asset.getSizeBytes(),
                asset.getSha256(),
                asset.getCreatedAt(),
                asset.getStorageKey());
    }

    public MediaAsset requireAsset(Long assetId) {
        return mediaAssetRepository.findByIdAndIsDeletedFalse(assetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + assetId));
    }

    /**
     * Resolves an asset by its server-generated storage key with PESSIMISTIC_WRITE lock.
     *
     * @throws NotFoundException no non-deleted asset owns this storage key
     */
    public MediaAsset requireAssetByStorageKey(String storageKey) {
        return mediaAssetRepository.findByStorageKeyAndIsDeletedFalse(storageKey)
                .orElseThrow(() -> new NotFoundException("Media asset not found for storage key: " + storageKey));
    }

    /**
     * Locking variant for concurrent-safe reference creation.
     */
    public MediaAsset requireAssetByStorageKeyWithLock(String storageKey) {
        return mediaAssetRepository.findByStorageKeyWithLock(storageKey)
                .orElseThrow(() -> new NotFoundException("Media asset not found for storage key: " + storageKey));
    }

    /**
     * Lesson-less uploads of the user for the attach picker (e.g. exercise
     * audio). Only own uploads; assets shared via other exercises are resolved
     * by the calling module through its own visibility rules.
     *
     * @param searchPattern nullable {@code LIKE} pattern (see
     *                      {@code SearchPatternUtil}), {@code null} disables filtering
     */
    public List<MediaAsset> findAvailableUploads(Long userId, AssetType assetType, String searchPattern) {
        return mediaAssetRepository.findAvailableUploads(userId, assetType, searchPattern);
    }

    /**
     * Candidates for the lesson-editor existing-audio picker: the caller's own
     * lesson-less {@code AUDIO} uploads plus — when a {@code lessonId} is
     * supplied — the {@code AUDIO} assets already owned by that lesson.
     * <p>
     * The lesson (when given) must exist and be editable (archived lessons are
     * rejected — fail closed, same rule as the upload pipeline). The raw search
     * string is normalized here into a safe {@code LIKE} pattern
     * ({@link SearchPatternUtil}), the single normalization point for this
     * endpoint.
     */
    public List<MediaAsset> findAvailableAudioForLessonPicker(Long userId, Long lessonId, String rawSearch) {
        String pattern = SearchPatternUtil.normalizeSearchPattern(rawSearch);
        List<MediaAsset> candidates = new ArrayList<>(
                mediaAssetRepository.findAvailableUploads(userId, AssetType.AUDIO, pattern));
        if (lessonId != null) {
            Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                    .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
            lesson.ensureEditable();
            candidates.addAll(mediaAssetRepository.findLessonAssets(lessonId, AssetType.AUDIO, pattern));
        }
        return candidates;
    }
}