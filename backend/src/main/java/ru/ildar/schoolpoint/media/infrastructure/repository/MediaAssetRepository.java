package ru.ildar.schoolpoint.media.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.Optional;

@Repository
public interface MediaAssetRepository extends JpaRepository<MediaAsset, Long> {

    Optional<MediaAsset> findByIdAndIsDeletedFalse(Long id);

    List<MediaAsset> findByLessonIdAndIsDeletedFalse(Long lessonId);

    boolean existsByLessonIdAndAssetTypeAndIsDeletedFalse(Long lessonId, AssetType assetType);

    Optional<MediaAsset> findByStorageKeyAndIsDeletedFalse(String storageKey);

    boolean existsByStorageKeyAndLessonIdAndIsDeletedFalse(String storageKey, Long lessonId);
}