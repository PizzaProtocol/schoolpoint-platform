package ru.ildar.schoolpoint.education.application.port.out;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Outbound port for {@link PdfExerciseDocumentEntity} persistence.
 * <p>
 * All lookups are scoped by the owning {@code exerciseId} — a document may only
 * be reached through its exercise, mirroring the object-level authorization
 * boundary enforced by the application service layer.
 */
public interface PdfExerciseDocumentPersistencePort {

    Optional<PdfExerciseDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(UUID documentId, Long exerciseId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND (d.question IS NULL OR d.question.isDeleted = false)")
    List<PdfExerciseDocumentEntity> findByExerciseIdIncludingDeleted(@Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.isDeleted = false AND (d.question IS NULL OR d.question.isDeleted = false)")
    List<PdfExerciseDocumentEntity> findByExercise_IdAndIsDeletedFalse(@Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.question.id = :questionId AND d.isDeleted = false")
    Optional<PdfExerciseDocumentEntity> findByQuestionIdAndIsDeletedFalse(@Param("questionId") UUID questionId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.question IS NOT NULL AND d.isDeleted = false")
    List<PdfExerciseDocumentEntity> findByExerciseIdAndQuestionIdIsNotNullAndIsDeletedFalse(@Param("exerciseId") Long exerciseId);

    /**
     * GC reference scan (Phase 5.4): storage keys of all documents that hold a
     * reference. Soft-deleted documents are excluded; parent exercise state is
     * intentionally ignored (deleted/archived exercises are restorable). Mirrors
     * the question-deleted exclusion of {@code findByExercise_IdAndIsDeletedFalse}.
     */
    @Query("SELECT d.mediaAsset.storageKey FROM PdfExerciseDocumentEntity d "
            + "WHERE d.isDeleted = false AND (d.question IS NULL OR d.question.isDeleted = false)")
    List<String> findActiveReferencedStorageKeys();

    /**
     * GC final reference re-check (Phase 5.4): whether any reference to the
     * storage key exists. Used only for deletion candidates.
     */
    @Query("SELECT CASE WHEN COUNT(d) > 0 THEN true ELSE false END FROM PdfExerciseDocumentEntity d "
            + "WHERE d.mediaAsset.storageKey = :storageKey AND d.isDeleted = false "
            + "AND (d.question IS NULL OR d.question.isDeleted = false)")
    boolean existsActiveReference(@Param("storageKey") String storageKey);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.mediaAsset.storageKey = :storageKey AND d.isDeleted = false AND (d.question IS NULL OR d.question.isDeleted = false)")
    List<PdfExerciseDocumentEntity> findActiveByStorageKey(@Param("storageKey") String storageKey);

    <S extends PdfExerciseDocumentEntity> S save(S entity);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.mediaAsset.id = :mediaAssetId")
    List<PdfExerciseDocumentEntity> findByMediaAssetId(@Param("mediaAssetId") Long mediaAssetId);

    @org.springframework.data.jpa.repository.Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.id = :docId")
    Optional<PdfExerciseDocumentEntity> findByIdWithLock(@Param("docId") UUID docId);

    @Query("SELECT CASE WHEN COUNT(a) > 0 THEN true ELSE false END FROM PdfExerciseAttemptEntity a WHERE a.pdfDocumentId = :docId")
    boolean existsAttemptsByPdfDocumentId(@Param("docId") UUID docId);

    @org.springframework.data.jpa.repository.Modifying
    @Query("DELETE FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId")
    int deleteFieldsByPdfDocumentId(@Param("docId") UUID docId);

    @org.springframework.data.jpa.repository.Modifying
    @Query("DELETE FROM PdfExerciseDocumentEntity d WHERE d.id = :docId AND d.isDeleted = true AND d.mediaAsset.id = :mediaAssetId")
    int deleteSoftDeletedDocument(@Param("docId") UUID docId, @Param("mediaAssetId") Long mediaAssetId);

    /**
     * Optimistic locking (E1.5): atomically increment the document version only if it still
     * equals {@code expectedVersion}. Returns the number of updated rows (1 on success, 0 on
     * stale version → concurrent modification). Executed as a single SQL statement so parallel
     * bulk-replace transactions cannot both succeed on the same version.
     *
     * @param docId          document primary key
     * @param expectedVersion version the caller believes is current
     * @return 1 if the version was incremented, 0 if the document version no longer matches
     */
    int incrementDocumentVersionIfMatches(@Param("docId") UUID docId, @Param("expectedVersion") Long expectedVersion);

}