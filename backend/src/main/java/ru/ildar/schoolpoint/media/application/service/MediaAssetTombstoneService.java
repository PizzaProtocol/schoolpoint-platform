package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;

import java.util.Optional;

/**
 * Tombstone registry read-through over {@link MediaAssetDeletionJobEntity}.
 * Returns completed deletion jobs so content resolvers / download endpoints can
 * return HTTP 410 Gone instead of a 500 when an asset is physically deleted but
 * not yet garbage collected from the DB record.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MediaAssetTombstoneService {

    private final MediaAssetDeletionJobRepository jobRepository;

    public boolean isTombstoned(String storageKeyOrAssetId) {
        if (storageKeyOrAssetId == null || storageKeyOrAssetId.isBlank()) {
            return false;
        }
        return jobRepository.findCompletedTombstone(storageKeyOrAssetId).isPresent();
    }

    public Optional<TombstoneInfo> getTombstoneInfo(String storageKeyOrAssetId) {
        if (storageKeyOrAssetId == null || storageKeyOrAssetId.isBlank()) {
            return Optional.empty();
        }
        return jobRepository.findCompletedTombstone(storageKeyOrAssetId)
                .map(this::toInfo);
    }

    private TombstoneInfo toInfo(MediaAssetDeletionJobEntity j) {
        return new TombstoneInfo(
                j.getId(),
                j.getMediaAssetId(),
                j.getStorageKey(),
                j.getReason(),
                j.getComment(),
                j.getInitiatedBy(),
                j.getCompletedAt()
        );
    }
}
