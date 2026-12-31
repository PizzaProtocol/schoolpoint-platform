package ru.ildar.schoolpoint.media.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.media.application.dto.AdminMediaAssetRegistryItem;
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

    /** For admin inventory — includes deleted/orphaned records so status (DELETED/PENDING_DELETE) is visible. */
    List<MediaAsset> findByStorageKeyIn(Collection<String> storageKeys);

    /**
     * Batch-загрузка всех storage_key (без full entities) для пакетного
     * сопоставления при инвентаризации (Task 2, no N+1).
     */
    @Query(value = "SELECT (SELECT COUNT(*) FROM pdf_exercise_documents WHERE media_asset_id = :id AND is_deleted = false) + (SELECT COUNT(*) FROM exercise_audio_documents WHERE media_asset_id = :id AND is_deleted = false)", nativeQuery = true)
    int countReferences(@Param("id") Long id);

    @Query(value = "SELECT COUNT(*) FROM pdf_exercise_documents WHERE media_asset_id = :id", nativeQuery = true)
    int countPhysicalPdfReferences(@Param("id") Long id);

    @Query(value = "SELECT COUNT(*) FROM exercise_audio_documents WHERE media_asset_id = :id AND is_deleted = false", nativeQuery = true)
    int countPhysicalAudioReferences(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM MediaAsset m WHERE m.id = :id")
    Optional<MediaAsset> findByIdWithLock(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM MediaAsset m WHERE m.storageKey = :storageKey AND m.isDeleted = false")
    Optional<MediaAsset> findByStorageKeyWithLock(@Param("storageKey") String storageKey);

    @Query("SELECT m.storageKey FROM MediaAsset m WHERE m.isDeleted = false")
    List<String> findAllStorageKeys();

    /** Lesson "Аудио урока" attachments are GC-protected references. */
    @Query("SELECT m.storageKey FROM MediaAsset m WHERE m.isDeleted = false AND m.lessonAudioAttached = true")
    List<String> findLessonAudioAttachedStorageKeys();

    @Query("SELECT CASE WHEN COUNT(m) > 0 THEN true ELSE false END FROM MediaAsset m "
            + "WHERE m.storageKey = :storageKey AND m.isDeleted = false AND m.lessonAudioAttached = true")
    boolean existsLessonAudioAttachedReference(@Param("storageKey") String storageKey);

    boolean existsByStorageKeyAndLessonIdAndIsDeletedFalse(String storageKey, Long lessonId);

    /**
     * GC candidate scan (Phase 5.4): active assets ordered by id for stable pagination.
     */
    Page<MediaAsset> findByIsDeletedFalseOrderByIdAsc(Pageable pageable);

    /**
     * GC grace-expired scan (Phase 5.4): active assets marked before the threshold.
     */
    Page<MediaAsset> findByIsDeletedFalseAndOrphanedAtBefore(Instant threshold, Pageable pageable);

    /**
     * Picker for exercise-audio attach: lesson-less uploads of the user of the
     * given type (AUDIO). Only own uploads — referenced assets are resolved in
     * the education module through visible exercises.
     */
    @Query("SELECT m FROM MediaAsset m WHERE m.isDeleted = false AND m.lesson IS NULL "
            + "AND m.assetType = :assetType AND m.createdBy = :userId "
            + "AND (:search IS NULL OR LOWER(COALESCE(m.displayTitle, m.originalName)) LIKE :search) "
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
            + "AND (:search IS NULL OR LOWER(COALESCE(m.displayTitle, m.originalName)) LIKE :search) "
            + "ORDER BY LOWER(m.originalName) ASC, m.id ASC")
    List<MediaAsset> findLessonAssets(@Param("lessonId") Long lessonId,
                                      @Param("assetType") AssetType assetType,
                                      @Param("search") String search);

    /**
     * Existing lesson-owned AUDIO copies of a source asset (idempotent import):
     * matches either the stored source reference or the content hash (legacy
     * copies created before source columns existed).
     */
    @Query("SELECT m FROM MediaAsset m WHERE m.isDeleted = false AND m.lesson.id = :lessonId "
            + "AND m.assetType = :assetType "
            + "AND (m.sourceStorageKey = :sourceStorageKey OR m.sha256 = :sha256) "
            + "ORDER BY m.id ASC")
    List<MediaAsset> findLessonOwnedAudioCopies(@Param("lessonId") Long lessonId,
                                               @Param("assetType") AssetType assetType,
                                               @Param("sourceStorageKey") String sourceStorageKey,
                                               @Param("sha256") String sha256);

    @Query(value = "SELECT new ru.ildar.schoolpoint.media.application.dto.AdminMediaAssetRegistryItem(" +
            "m.id, m.originalName, m.storageKey, m.createdBy, null, " +
            "m.isDeleted, m.createdAt, m.lesson.id, m.sizeBytes, m.mimeType, " +
            "CASE WHEN m.isDeleted = true THEN 'DELETED' WHEN m.orphanedAt IS NOT NULL THEN 'PENDING_DELETE' ELSE 'ACTIVE' END, " +
            "m.assetType, m.orphanedAt, l.title) " +
            "FROM MediaAsset m LEFT JOIN m.lesson l WHERE m.isDeleted = false AND m.assetType = :assetType " +
            "AND (:pattern = '' OR LOWER(CAST(m.originalName AS text)) LIKE LOWER(CONCAT('%', :pattern, '%'))) " +
            "ORDER BY m.createdAt DESC",
            countQuery = "SELECT COUNT(m) FROM MediaAsset m WHERE m.isDeleted = false AND m.assetType = :assetType AND (:pattern = '' OR LOWER(CAST(m.originalName AS text)) LIKE LOWER(CONCAT('%', :pattern, '%')))")
    Page<AdminMediaAssetRegistryItem> findAdminAudioRegistry(
            @Param("assetType") AssetType assetType,
            @Param("pattern") String pattern,
            Pageable pageable
    );

}
