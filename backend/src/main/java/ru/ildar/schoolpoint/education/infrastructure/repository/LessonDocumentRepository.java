package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

@Repository
public interface LessonDocumentRepository extends JpaRepository<LessonDocument, Long> {

    Optional<LessonDocument> findByLessonIdAndStatusAndIsDeletedFalse(Long lessonId, LessonDocumentStatus status);

    Optional<LessonDocument> findByLessonIdAndDocumentVersionAndStatusAndIsDeletedFalse(
            Long lessonId, Integer documentVersion, LessonDocumentStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT ld FROM LessonDocument ld " +
           "WHERE ld.lesson.id = :lessonId AND ld.status = 'DRAFT' AND ld.isDeleted = false")
    Optional<LessonDocument> findActiveDraftForUpdate(@Param("lessonId") Long lessonId);

    boolean existsByLessonIdAndDocumentVersionAndIsDeletedFalse(Long lessonId, Integer documentVersion);

    /**
     * GC reference scan (Phase 5.4): all active document rows (draft + published
     * snapshots) ordered by id for stable pagination. Parent lesson state is
     * intentionally ignored — archived/deleted lessons are restorable, so their
     * documents keep blocking asset deletion.
     */
    @Query("SELECT ld FROM LessonDocument ld WHERE ld.isDeleted = false ORDER BY ld.id ASC")
    Page<LessonDocument> findActiveOrdered(Pageable pageable);

    /**
     * GC final reference re-check (Phase 5.4): whether any active document
     * references the storage key. Single indexed-query-free existence probe —
     * used only for deletion candidates, never in a per-asset loop over all assets.
     */
    @Query(nativeQuery = true, value = "SELECT * FROM lesson_document WHERE is_deleted = false AND content @> CAST(:fragment AS jsonb)")
    List<LessonDocument> findActiveByStorageKey(@Param("fragment") String fragment);

    @Query(nativeQuery = true, value = "SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END FROM lesson_document WHERE is_deleted = false AND content @> CAST(:fragment AS jsonb)")
    boolean existsActiveReference(@Param("fragment") String assetIdFragment);

    @Query(nativeQuery = true, value = "SELECT COUNT(*) FROM lesson_document WHERE is_deleted = false AND content @> CAST(:fragment AS jsonb)")
    int countActiveReferences(@Param("fragment") String assetIdFragment);

    /**
     * Активные черновики (DRAFT) набора уроков для readiness-подсчёта
     * {@code QUESTION_REFERENCE} (ADR-017). Один активный черновик на урок;
     * отсутствие строки означает {@code actual = 0}.
     */
    @Query("SELECT ld FROM LessonDocument ld WHERE ld.lesson.id IN :lessonIds "
           + "AND ld.status = 'DRAFT' AND ld.isDeleted = false")
    List<LessonDocument> findActiveDraftsByLessonIds(@Param("lessonIds") List<Long> lessonIds);
}
