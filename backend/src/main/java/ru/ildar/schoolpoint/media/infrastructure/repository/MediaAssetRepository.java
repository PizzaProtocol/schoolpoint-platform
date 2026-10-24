package ru.ildar.schoolpoint.media.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface MediaAssetRepository extends JpaRepository<MediaAsset, Long> {

    Optional<MediaAsset> findByIdAndIsDeletedFalse(Long id);

    List<MediaAsset> findByLessonIdAndIsDeletedFalse(Long lessonId);

    boolean existsByLessonIdAndAssetTypeAndIsDeletedFalse(Long lessonId, AssetType assetType);

    Optional<MediaAsset> findByStorageKeyAndIsDeletedFalse(String storageKey);

    /**
     * Batch-загрузка активов по storage keys (Phase 5.2: O(1) запросов
     * относительно числа media-ссылок документа вместо N+1).
     */
    List<MediaAsset> findByStorageKeyInAndIsDeletedFalse(Collection<String> storageKeys);

    boolean existsByStorageKeyAndLessonIdAndIsDeletedFalse(String storageKey, Long lessonId);

    /**
     * GC candidate scan (Phase 5.4): active assets ordered by id for stable pagination.
     */
    Page<MediaAsset> findByIsDeletedFalseOrderByIdAsc(boolean isDeleted, Pageable pageable);

    /**
     * GC grace-expired scan (Phase 5.4): active assets marked before the threshold.
     */
    Page<MediaAsset> findByIsDeletedFalseAndOrphanedAtBefore(boolean isDeleted, Instant threshold, Pageable pageable);

    /**
     * Picker for exercise-audio attach: lesson-less uploads of the user of the
     * given type (AUDIO). Only own uploads — referenced assets are resolved in
     * the education module through visible exercises.
     */
    @Query("SELECT m FROM MediaAsset m WHERE m.isDeleted = false AND m.lesson IS NULL "
            + "AND m.assetType = :assetType AND m.createdBy = :userId "
            + "AND (:search IS NULL OR LOWER(m.originalName) LIKE :search) "
            + "ORDER BY LOWER(m.originalName) ASC, m.id ASC")
    List<MediaAsset> findAvailableUploads(@Param("userId") Long userId,
                                         @Param("assetType") AssetType assetType,
                                         @Param("search") String search);

    /**
     * Picker support (lesson editor): assets already owned by the given lesson
     * of the given type — a re-pick of a file uploaded into this same lesson
     * earlier. Such references are already valid for the document save pipeline
     * ({@code LessonDocumentAssetValidationService} checks lesson ownership),
     * so the picker marks them and the client commits them without an import.
     * Same search semantics as {@link #findAvailableUploads}.
     */
    @Query("SELECT m FROM MediaAsset m WHERE m.isDeleted = false AND m.lesson.id = :lessonId "
            + "AND m.assetType = :assetType "
            + "AND (:search IS NULL OR LOWER(m.originalName) LIKE :search) "
            + "ORDER BY LOWER(m.originalName) ASC, m.id ASC")
    List<MediaAsset> findLessonAssets(@Param("lessonId") Long lessonId,
                                      @Param("assetType") AssetType assetType,
                                      @Param("search") String search);
}