package ru.ildar.schoolpoint.education.application.port.out;

import org.springframework.data.repository.Repository;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;

import java.util.List;
import java.util.UUID;

/**
 * Outbound port for {@link PdfExerciseFieldEntity} persistence.
 * <p>
 * Fields are stored as an ordered list under a single PDF document.
 * The bulk-replace strategy (DELETE old by document -> INSERT new) is driven
 * through {@code deleteByPdfDocumentId} + {@code saveAll} in one transaction.
 */
public interface PdfExerciseFieldPersistencePort {

    List<PdfExerciseFieldEntity> findByPdfDocumentId(UUID pdfDocumentId);

    void deleteByPdfDocumentId(UUID pdfDocumentId);

    void deleteByPdfDocumentIdAndPageIndexIn(UUID pdfDocumentId, List<Integer> pageIndices);

    void deleteByIds(Iterable<UUID> ids);

    <S extends PdfExerciseFieldEntity> List<S> saveAll(Iterable<S> fields);
}