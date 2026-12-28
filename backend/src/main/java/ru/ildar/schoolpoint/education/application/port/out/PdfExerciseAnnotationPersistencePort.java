package ru.ildar.schoolpoint.education.application.port.out;

import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAnnotationEntity;

import java.util.List;
import java.util.UUID;

public interface PdfExerciseAnnotationPersistencePort {

    List<PdfExerciseAnnotationEntity> findByPdfDocumentId(UUID pdfDocumentId);

    void deleteByPdfDocumentId(UUID pdfDocumentId);

    void deleteByPdfDocumentIdAndPageIndexIn(UUID pdfDocumentId, List<Integer> pageIndices);

    void deleteByIds(Iterable<UUID> ids);

    <S extends PdfExerciseAnnotationEntity> List<S> saveAll(Iterable<S> annotations);
}
