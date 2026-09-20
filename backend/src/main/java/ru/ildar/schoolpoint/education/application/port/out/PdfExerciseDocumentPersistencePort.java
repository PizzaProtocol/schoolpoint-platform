package ru.ildar.schoolpoint.education.application.port.out;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;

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

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.isDeleted = false AND (d.question IS NULL OR d.question.isDeleted = false)")
    List<PdfExerciseDocumentEntity> findByExercise_IdAndIsDeletedFalse(@Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.question.id = :questionId AND d.isDeleted = false")
    Optional<PdfExerciseDocumentEntity> findByQuestionIdAndIsDeletedFalse(@Param("questionId") UUID questionId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.question IS NOT NULL AND d.isDeleted = false")
    List<PdfExerciseDocumentEntity> findByExerciseIdAndQuestionIdIsNotNullAndIsDeletedFalse(@Param("exerciseId") Long exerciseId);

    <S extends PdfExerciseDocumentEntity> S save(S entity);
}