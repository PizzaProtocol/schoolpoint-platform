package ru.ildar.schoolpoint.education.application.service.cleaner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;

import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class PdfDependencyCleaner {

    private final PdfExerciseDocumentPersistencePort pdfDocumentPort;

    public int detachMediaAsset(Long mediaAssetId) {
        List<PdfExerciseDocumentEntity> documents = pdfDocumentPort.findByMediaAssetId(mediaAssetId);
        int detached = 0;
        for (PdfExerciseDocumentEntity doc : documents) {
            // Idempotent: safe to call even if already detached
            doc.detachMediaAsset();
            pdfDocumentPort.save(doc);
            detached++;
        }
        if (detached > 0) {
            log.info("PdfDependencyCleaner: detached {} PDF document(s) from media asset {}", detached, mediaAssetId);
        }
        return detached;
    }
}
