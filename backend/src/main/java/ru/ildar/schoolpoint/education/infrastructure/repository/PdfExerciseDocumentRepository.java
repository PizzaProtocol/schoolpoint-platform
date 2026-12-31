package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Package-private JPA repository for {@link PdfExerciseDocumentEntity}.
 */
@Repository
interface PdfExerciseDocumentRepository extends JpaRepository<PdfExerciseDocumentEntity, UUID>,
        PdfExerciseDocumentPersistencePort {

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.mediaAsset.id = :mediaAssetId AND d.isDeleted = false")
    List<PdfExerciseDocumentEntity> findAllByMediaAssetId(@Param("mediaAssetId") Long mediaAssetId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.id = :documentId AND d.exercise.id = :exerciseId AND d.isDeleted = false")
    @Override
    Optional<PdfExerciseDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(
            @Param("documentId") UUID documentId,
            @Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.isDeleted = false ORDER BY d.createdAt ASC")
    @Override
    List<PdfExerciseDocumentEntity> findByExercise_IdAndIsDeletedFalse(@Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM PdfExerciseDocumentEntity d WHERE d.exercise.id = :exerciseId AND (d.question IS NULL OR d.question.isDeleted = false)")
    List<PdfExerciseDocumentEntity> findByExerciseIdIncludingDeleted(@Param("exerciseId") Long exerciseId);
    @Override
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "UPDATE pdf_exercise_documents SET version = version + 1 WHERE id = :docId AND version = :expectedVersion", nativeQuery = true)
    int incrementDocumentVersionIfMatches(@Param("docId") UUID docId, @Param("expectedVersion") Long expectedVersion);

}
