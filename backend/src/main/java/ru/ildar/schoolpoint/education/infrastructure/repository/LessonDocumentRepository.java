package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;

import jakarta.persistence.LockModeType;
import java.util.Optional;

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
}