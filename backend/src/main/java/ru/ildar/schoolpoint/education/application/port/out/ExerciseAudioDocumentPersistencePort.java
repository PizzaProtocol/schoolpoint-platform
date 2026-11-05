package ru.ildar.schoolpoint.education.application.port.out;

import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExerciseAudioDocumentPersistencePort {

    List<String> findActiveReferencedStorageKeys();

    boolean existsActiveReference(String storageKey);

    /**
     * Returns active audio documents by storage key (for streaming access check).
     */
    List<ExerciseAudioDocumentEntity> findActiveByStorageKey(String storageKey);

    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(UUID audioId, Long exerciseId);

    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseId(UUID audioId, Long exerciseId);

    List<ExerciseAudioDocumentEntity> findByExerciseIdAndIsDeletedFalseOrderBySortOrder(Long exerciseId);

    /**
     * Returns all audio documents for authoring view (editing exercise).
     * Includes both active documents and tombstone documents (where binary file was deleted by admin).
     * Uses LEFT JOIN FETCH to include mediaAsset when available, but doesn't filter out NULL mediaAsset.
     */
    List<ExerciseAudioDocumentEntity> findForAuthoringByExerciseId(Long exerciseId);

    Optional<ExerciseAudioDocumentEntity> findByIdWithLock(UUID audioId);

    int deleteAudioDocument(UUID audioId, Long mediaAssetId);

    int deleteSoftDeletedAudioDocument(UUID audioId, Long mediaAssetId);

    List<ExerciseAudioDocumentEntity> findByMediaAssetId(Long mediaAssetId);

    ExerciseAudioDocumentEntity save(ExerciseAudioDocumentEntity entity);

    void delete(ExerciseAudioDocumentEntity entity);

    List<MediaAsset> findActiveAssetsByExerciseIds(List<Long> ids, AssetType type, String keyword);

    List<Long> findDistinctExerciseIdsWithActiveAudio();
}