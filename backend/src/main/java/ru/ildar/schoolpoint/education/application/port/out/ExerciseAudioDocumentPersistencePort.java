package ru.ildar.schoolpoint.education.application.port.out;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Outbound port for {@link ExerciseAudioDocumentEntity} persistence (Phase 6.1).
 * <p>
 * All lookups are scoped by the owning {@code exerciseId} — an audio document may
 * only be reached through its exercise, mirroring the object-level authorization
 * boundary enforced by the application service layer (same convention as
 * {@code PdfExerciseDocumentPersistencePort}).
 */
public interface ExerciseAudioDocumentPersistencePort {

    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(UUID audioId, Long exerciseId);

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.isDeleted = false "
            + "ORDER BY d.sortOrder ASC, d.createdAt ASC")
    List<ExerciseAudioDocumentEntity> findByExerciseIdAndIsDeletedFalseOrderBySortOrder(@Param("exerciseId") Long exerciseId);

    /**
     * GC reference scan (Phase 6.1): storage keys of all audio documents that hold
     * a reference. Soft-deleted documents are excluded; parent exercise state is
     * intentionally ignored (deleted/archived exercises are restorable). Mirrors
     * the PDF port semantics.
     */
    @Query("SELECT d.mediaAsset.storageKey FROM ExerciseAudioDocumentEntity d "
            + "WHERE d.isDeleted = false")
    List<String> findActiveReferencedStorageKeys();

    /**
     * GC final reference re-check (Phase 6.1): whether any active audio reference
     * to the storage key exists. Used only for deletion candidates.
     */
    @Query("SELECT CASE WHEN COUNT(d) > 0 THEN true ELSE false END FROM ExerciseAudioDocumentEntity d "
            + "WHERE d.mediaAsset.storageKey = :storageKey AND d.isDeleted = false")
    boolean existsActiveReference(@Param("storageKey") String storageKey);

    /**
     * Stream authorization lookup (Phase 6.1): active audio documents referencing
     * the given storage key. Used by {@code AudioStreamAccessPolicy} to resolve
     * the owning exercise of a lesson-less AUDIO asset.
     */
    @Query("SELECT d FROM ExerciseAudioDocumentEntity d "
            + "WHERE d.mediaAsset.storageKey = :storageKey AND d.isDeleted = false")
    List<ExerciseAudioDocumentEntity> findActiveByStorageKey(@Param("storageKey") String storageKey);

    /**
     * Picker support: exercises holding at least one active audio reference.
     * Visibility is checked per exercise by the service via the canonical
     * {@code findByIdAndSchoolIdVisible} predicate (no auth duplication here).
     */
    @Query("SELECT DISTINCT d.exercise.id FROM ExerciseAudioDocumentEntity d WHERE d.isDeleted = false")
    List<Long> findDistinctExerciseIdsWithActiveAudio();

    /**
     * Picker support: distinct lesson-less assets of the given type referenced
     * by active audio documents of the given exercises. Soft-deleted documents
     * and assets never qualify.
     */
    @Query("SELECT DISTINCT d.mediaAsset FROM ExerciseAudioDocumentEntity d "
            + "WHERE d.isDeleted = false AND d.exercise.id IN :exerciseIds "
            + "AND d.mediaAsset.lesson IS NULL AND d.mediaAsset.assetType = :assetType "
            + "AND d.mediaAsset.isDeleted = false "
            + "AND (:search IS NULL OR LOWER(d.mediaAsset.originalName) LIKE :search)")
    List<MediaAsset> findActiveAssetsByExerciseIds(@Param("exerciseIds") List<Long> exerciseIds,
                                                  @Param("assetType") AssetType assetType,
                                                  @Param("search") String search);

    <S extends ExerciseAudioDocumentEntity> S save(S entity);
}
