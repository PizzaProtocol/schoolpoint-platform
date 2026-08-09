package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetResponse;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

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
}