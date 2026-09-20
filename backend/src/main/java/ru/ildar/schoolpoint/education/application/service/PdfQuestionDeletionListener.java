package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.domain.event.QuestionDeletedEvent;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;

/**
 * Ensures Interactive PDF lifecycle: Question soft-delete → linked PdfExerciseDocument soft-delete.
 * Prevents orphan documents appearing in {@code orphanPdfDocuments} and hides fields via active-query filtering.
 * MediaAsset is NOT deleted (existing media lifecycle).
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PdfQuestionDeletionListener {

    private final PdfExerciseDocumentPersistencePort pdfDocumentPort;

    @EventListener
    @Transactional
    public void onQuestionDeleted(QuestionDeletedEvent event) {
        pdfDocumentPort.findByQuestionIdAndIsDeletedFalse(event.questionId())
                .ifPresent(doc -> {
                    log.info("Soft-deleting PdfExerciseDocument {} linked to deleted Question {}", doc.getId(), event.questionId());
                    doc.markDeleted(event.deletedBy());
                    pdfDocumentPort.save(doc);
                });
    }
}
