package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.DocumentAttemptCountProjection;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAttemptPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;

import java.util.UUID;

/**
 * Package-private JPA repository for {@link PdfExerciseAttemptEntity}.
 * <p>
 * Accessed exclusively through {@link PdfExerciseAttemptPersistencePort}.
 */
@Repository
interface PdfExerciseAttemptRepository extends JpaRepository<PdfExerciseAttemptEntity, UUID>,
        PdfExerciseAttemptPersistencePort {
    long countByPdfDocumentId(UUID pdfDocumentId);

    @org.springframework.data.jpa.repository.Query("SELECT a.pdfDocumentId AS documentId, COUNT(a) AS count FROM ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity a WHERE a.pdfDocumentId IN :docIds GROUP BY a.pdfDocumentId")
    java.util.List<DocumentAttemptCountProjection> countByPdfDocumentIds(@org.springframework.data.repository.query.Param("docIds") java.util.List<java.util.UUID> docIds);
}
