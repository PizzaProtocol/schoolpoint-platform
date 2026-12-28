package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAnnotationPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAnnotationEntity;

import java.util.List;
import java.util.UUID;

@Repository
interface PdfExerciseAnnotationRepository extends JpaRepository<PdfExerciseAnnotationEntity, UUID>,
        PdfExerciseAnnotationPersistencePort {

    @Override
    @Query("SELECT a FROM PdfExerciseAnnotationEntity a WHERE a.pdfDocument.id = :pdfDocumentId ORDER BY a.pageIndex ASC, a.sortOrder ASC")
    List<PdfExerciseAnnotationEntity> findByPdfDocumentId(@Param("pdfDocumentId") UUID pdfDocumentId);

    @Override
    @Modifying
    @Query("DELETE FROM PdfExerciseAnnotationEntity a WHERE a.pdfDocument.id = :pdfDocumentId")
    void deleteByPdfDocumentId(@Param("pdfDocumentId") UUID pdfDocumentId);

    @Override
    @Modifying
    @Query("DELETE FROM PdfExerciseAnnotationEntity a WHERE a.pdfDocument.id = :pdfDocumentId AND a.pageIndex IN :pageIndices")
    void deleteByPdfDocumentIdAndPageIndexIn(
            @Param("pdfDocumentId") UUID pdfDocumentId,
            @Param("pageIndices") List<Integer> pageIndices);

    @Override
    @Modifying
    @Query("DELETE FROM PdfExerciseAnnotationEntity a WHERE a.id IN :ids")
    void deleteByIds(@Param("ids") Iterable<UUID> ids);
}
