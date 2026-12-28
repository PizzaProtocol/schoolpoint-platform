package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;

import java.util.List;
import java.util.UUID;

/**
 * Package-private JPA repository for {@link PdfExerciseFieldEntity}.
 * <p>
 * Accessed exclusively through {@link PdfExerciseFieldPersistencePort}.
 */
@Repository
interface PdfExerciseFieldRepository extends JpaRepository<PdfExerciseFieldEntity, UUID>,
        PdfExerciseFieldPersistencePort {

    @Override
    @Query("SELECT f FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :pdfDocumentId ORDER BY f.pageIndex ASC, f.sortOrder ASC")
    List<PdfExerciseFieldEntity> findByPdfDocumentId(@Param("pdfDocumentId") UUID pdfDocumentId);

    @Override
    @Modifying
    @Query("DELETE FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :pdfDocumentId")
    void deleteByPdfDocumentId(@Param("pdfDocumentId") UUID pdfDocumentId);

    @Override
    @Modifying
    @Query("DELETE FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :pdfDocumentId AND f.pageIndex IN :pageIndices")
    void deleteByPdfDocumentIdAndPageIndexIn(
            @Param("pdfDocumentId") UUID pdfDocumentId,
            @Param("pageIndices") List<Integer> pageIndices);

    @Override
    @Modifying
    @Query("DELETE FROM PdfExerciseFieldEntity f WHERE f.id IN :ids")
    void deleteByIds(@Param("ids") Iterable<UUID> ids);
}