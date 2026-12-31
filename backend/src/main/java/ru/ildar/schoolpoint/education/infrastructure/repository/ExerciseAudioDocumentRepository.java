package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Package-private JPA repository for {@link ExerciseAudioDocumentEntity}.
 */
@Repository
interface ExerciseAudioDocumentRepository extends JpaRepository<ExerciseAudioDocumentEntity, UUID>,
        ExerciseAudioDocumentPersistencePort {

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.id = :audioId AND d.exercise.id = :exerciseId")
    @Override
    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseId(
            @Param("audioId") UUID audioId,
            @Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.id = :audioId AND d.exercise.id = :exerciseId AND d.isDeleted = false")
    @Override
    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(
            @Param("audioId") UUID audioId,
            @Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.isDeleted = false ORDER BY d.sortOrder ASC, d.createdAt ASC")
    @Override
    List<ExerciseAudioDocumentEntity> findByExerciseIdAndIsDeletedFalseOrderBySortOrder(
            @Param("exerciseId") Long exerciseId);

    /**
     * Returns all audio documents for authoring view (editing exercise).
     * Includes both active documents and tombstone documents (where binary file was deleted by admin).
     * Uses LEFT JOIN FETCH to include mediaAsset when available, but doesn't filter out NULL mediaAsset.
     */
    @Query("SELECT d FROM ExerciseAudioDocumentEntity d "
            + "LEFT JOIN FETCH d.mediaAsset m "
            + "WHERE d.exercise.id = :exerciseId "
            + "  AND ("
            + "    (d.isDeleted = false AND d.binaryAvailable = true) "
            + "    OR "
            + "    (d.isDeleted = true AND d.binaryAvailable = false) "
            + ") "
            + "ORDER BY d.sortOrder ASC, d.createdAt ASC")
    List<ExerciseAudioDocumentEntity> findForAuthoringByExerciseId(@Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d JOIN FETCH d.exercise e JOIN FETCH d.mediaAsset m "
            + "WHERE m.storageKey = :storageKey AND d.isDeleted = false")
    @Override
    List<ExerciseAudioDocumentEntity> findActiveByStorageKey(@Param("storageKey") String storageKey);

    @Query("SELECT d.mediaAsset.storageKey FROM ExerciseAudioDocumentEntity d WHERE d.isDeleted = false")
    @Override
    List<String> findActiveReferencedStorageKeys();

    @Query("SELECT CASE WHEN COUNT(d) > 0 THEN true ELSE false END FROM ExerciseAudioDocumentEntity d "
            + "WHERE d.mediaAsset.storageKey = :storageKey AND d.isDeleted = false")
    @Override
    boolean existsActiveReference(@Param("storageKey") String storageKey);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.id = :audioId")
    @Override
    Optional<ExerciseAudioDocumentEntity> findByIdWithLock(@Param("audioId") UUID audioId);

    @Modifying
    @Query("DELETE FROM ExerciseAudioDocumentEntity e WHERE e.id = :audioId AND e.mediaAsset.id = :mediaAssetId")
    @Override
    int deleteAudioDocument(@Param("audioId") UUID audioId, @Param("mediaAssetId") Long mediaAssetId);

    @Modifying
    @Query("DELETE FROM ExerciseAudioDocumentEntity e WHERE e.id = :audioId AND e.mediaAsset.id = :mediaAssetId AND e.isDeleted = true")
    @Override
    int deleteSoftDeletedAudioDocument(@Param("audioId") UUID audioId, @Param("mediaAssetId") Long mediaAssetId);

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.mediaAsset.id = :mediaAssetId")
    List<ExerciseAudioDocumentEntity> findByMediaAssetId(@Param("mediaAssetId") Long mediaAssetId);

    @Query("SELECT d.mediaAsset FROM ExerciseAudioDocumentEntity d WHERE d.exercise.id IN :ids AND d.isDeleted = false AND d.mediaAsset.assetType = :type AND (:keyword IS NULL OR LOWER(d.mediaAsset.originalName) LIKE :keyword)")
    List<ru.ildar.schoolpoint.media.domain.model.MediaAsset> findActiveAssetsByExerciseIds(@Param("ids") List<Long> ids, @Param("type") ru.ildar.schoolpoint.media.domain.model.AssetType type, @Param("keyword") String keyword);

    @Query("SELECT DISTINCT d.exercise.id FROM ExerciseAudioDocumentEntity d WHERE d.isDeleted = false")
    List<Long> findDistinctExerciseIdsWithActiveAudio();
}
