package ru.ildar.schoolpoint.media.infrastructure.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface MediaAssetDeletionJobRepository extends JpaRepository<MediaAssetDeletionJobEntity, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT j FROM MediaAssetDeletionJobEntity j WHERE j.id = :id")
    Optional<MediaAssetDeletionJobEntity> findByIdWithLock(@Param("id") UUID id);

    @Query(value = "SELECT * FROM media_asset_deletion_jobs "
            + "WHERE media_asset_id = :mediaAssetId "
            + "AND status IN ('PENDING', 'DEPENDENCIES_CLEANED', 'FILE_DELETED', 'BLOCKED', 'FAILED') "
            + "ORDER BY created_at DESC LIMIT 1",
            nativeQuery = true)
    List<MediaAssetDeletionJobEntity> findActiveByMediaAssetId(@Param("mediaAssetId") Long mediaAssetId);

    @Query(value = "SELECT * FROM media_asset_deletion_jobs j "
            + "WHERE j.status IN ('PENDING', 'DEPENDENCIES_CLEANED', 'FILE_DELETED') "
            + "AND (j.lease_expires_at IS NULL OR j.lease_expires_at < :now) "
            + "AND (j.next_retry_at IS NULL OR j.next_retry_at <= :now) "
            + "ORDER BY j.created_at ASC LIMIT :limit "
            + "FOR UPDATE SKIP LOCKED",
            nativeQuery = true)
    List<MediaAssetDeletionJobEntity> findJobsAvailableForProcessing(
            @Param("now") Instant now,
            @Param("limit") int limit);

    @Query("""
        SELECT j FROM MediaAssetDeletionJobEntity j
        WHERE (j.storageKey = :key OR CAST(j.mediaAssetId AS string) = :key)
          AND j.status = 'COMPLETED'
        """)
    Optional<MediaAssetDeletionJobEntity> findCompletedTombstone(@Param("key") String key);
}
