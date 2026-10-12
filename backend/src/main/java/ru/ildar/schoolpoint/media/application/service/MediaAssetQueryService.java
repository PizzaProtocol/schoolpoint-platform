package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.List;

/**
 * Единственное место построения {@link MediaAssetResponse} (read side).
 */
@Service
@RequiredArgsConstructor
public class MediaAssetQueryService {

    private final MediaAssetRepository mediaAssetRepository;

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
     * Resolves an asset by its server-generated storage key (the UUID the
     * lesson document persists as the block's {@code assetId}).
     *
     * @throws NotFoundException no non-deleted asset owns this storage key
     */
    public MediaAsset requireAssetByStorageKey(String storageKey) {
        return mediaAssetRepository.findByStorageKeyAndIsDeletedFalse(storageKey)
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
}