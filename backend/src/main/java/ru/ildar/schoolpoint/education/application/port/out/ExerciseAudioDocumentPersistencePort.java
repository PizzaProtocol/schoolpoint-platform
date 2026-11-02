package ru.ildar.schoolpoint.education.application.port.out;

import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExerciseAudioDocumentPersistencePort {

    List<String> findActiveReferencedStorageKeys();

    boolean existsActiveReference(String storageKey);

    /**
     * Возвращает активные аудиодокументы по ключу хранилища (для проверки доступа к стримингу).
     */
    List<ExerciseAudioDocumentEntity> findActiveByStorageKey(String storageKey);

    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(UUID audioId, Long exerciseId);

    List<ExerciseAudioDocumentEntity> findByExerciseIdAndIsDeletedFalseOrderBySortOrder(Long exerciseId);

    Optional<ExerciseAudioDocumentEntity> findByIdWithLock(UUID audioId);

    int deleteSoftDeletedAudioDocument(UUID audioId, Long adminUserId);

    List<ExerciseAudioDocumentEntity> findByMediaAssetId(Long mediaAssetId);

    ExerciseAudioDocumentEntity save(ExerciseAudioDocumentEntity entity);

    java.util.List<ru.ildar.schoolpoint.media.domain.model.MediaAsset> findActiveAssetsByExerciseIds(java.util.List<Long> ids, ru.ildar.schoolpoint.media.domain.model.AssetType type, String keyword);

    @org.springframework.data.jpa.repository.Query("SELECT DISTINCT d.exercise.id FROM ExerciseAudioDocumentEntity d WHERE d.isDeleted = false")
    java.util.List<Long> findDistinctExerciseIdsWithActiveAudio();
}
