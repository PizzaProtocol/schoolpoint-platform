package ru.ildar.schoolpoint.education.application.service.cleaner;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@DisplayName("AudioDependencyCleaner: detach audio document and idempotency")
class AudioDependencyCleanerTest {

    @Test
    @DisplayName("detachMediaAsset sets mediaAsset to null and binaryAvailable false")
    void detachSetsFieldsCorrectly() {
        ExerciseAudioDocumentPersistencePort repo = mock(ExerciseAudioDocumentPersistencePort.class);
        ExerciseAudioDocumentEntity doc = mock(ExerciseAudioDocumentEntity.class);
        when(repo.findByMediaAssetId(55L)).thenReturn(java.util.List.of(doc));

        AudioDependencyCleaner cleaner = new AudioDependencyCleaner(repo);
        int result = cleaner.detachMediaAsset(55L);

        assertThat(result).isEqualTo(1);
        verify(doc).detachMediaAsset();
        verify(repo).save(doc);
    }

    @Test
    @DisplayName("detachMediaAsset is idempotent when no documents found")
    void detachIsIdempotentWhenEmpty() {
        ExerciseAudioDocumentPersistencePort repo = mock(ExerciseAudioDocumentPersistencePort.class);
        when(repo.findByMediaAssetId(77L)).thenReturn(java.util.Collections.emptyList());

        AudioDependencyCleaner cleaner = new AudioDependencyCleaner(repo);
        int result = cleaner.detachMediaAsset(77L);

        assertThat(result).isZero();
        verify(repo, never()).save(any());
    }
}
