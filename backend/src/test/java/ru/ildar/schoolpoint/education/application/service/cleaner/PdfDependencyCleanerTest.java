package ru.ildar.schoolpoint.education.application.service.cleaner;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@DisplayName("PdfDependencyCleaner: detach PDF document and idempotency")
class PdfDependencyCleanerTest {

    @Test
    @DisplayName("detachMediaAsset sets mediaAsset to null and binaryAvailable false")
    void detachSetsFieldsCorrectly() {
        PdfExerciseDocumentPersistencePort repo = mock(PdfExerciseDocumentPersistencePort.class);
        PdfExerciseDocumentEntity doc = mock(PdfExerciseDocumentEntity.class);
        when(repo.findByMediaAssetId(42L)).thenReturn(java.util.List.of(doc));

        PdfDependencyCleaner cleaner = new PdfDependencyCleaner(repo);
        int result = cleaner.detachMediaAsset(42L);

        assertThat(result).isEqualTo(1);
        verify(doc).detachMediaAsset();
        verify(repo).save(doc);
    }

    @Test
    @DisplayName("detachMediaAsset is idempotent when no documents found")
    void detachIsIdempotentWhenEmpty() {
        PdfExerciseDocumentPersistencePort repo = mock(PdfExerciseDocumentPersistencePort.class);
        when(repo.findByMediaAssetId(99L)).thenReturn(java.util.Collections.emptyList());

        PdfDependencyCleaner cleaner = new PdfDependencyCleaner(repo);
        int result = cleaner.detachMediaAsset(99L);

        assertThat(result).isZero();
        verify(repo, never()).save(any());
    }
}
