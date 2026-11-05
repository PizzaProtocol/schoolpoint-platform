package ru.ildar.schoolpoint.education.application.service.cleaner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;

import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class AudioDependencyCleaner {

    private final ExerciseAudioDocumentPersistencePort audioDocumentPort;

    public int detachMediaAsset(Long mediaAssetId) {
        List<ExerciseAudioDocumentEntity> documents = audioDocumentPort.findByMediaAssetId(mediaAssetId);
        int detached = 0;
        for (ExerciseAudioDocumentEntity doc : documents) {
            doc.detachMediaAsset();
            audioDocumentPort.save(doc);
            detached++;
        }
        if (detached > 0) {
            log.info("AudioDependencyCleaner: detached {} audio document(s) from media asset {}", detached, mediaAssetId);
        }
        return detached;
    }
}
