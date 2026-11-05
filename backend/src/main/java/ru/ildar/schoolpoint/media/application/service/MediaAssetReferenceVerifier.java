package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.application.service.cleaner.ActiveReferencesRemainingException;
import ru.ildar.schoolpoint.education.application.service.cleaner.ReferenceVerificationResult;
import ru.ildar.schoolpoint.education.application.service.MediaAssetReferenceService;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.ArrayList;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class MediaAssetReferenceVerifier {

    private final MediaAssetReferenceService referenceService;
    private final MediaAssetRepository mediaAssetRepository;

    public ReferenceVerificationResult verifyNoActiveReferences(Long mediaAssetId, String storageKey) {
        List<String> errors = new ArrayList<>();
        // PDF references
        // (Simplified: real integration would query PDF/AUDIO ports; here we rely on reference service for lessons)
        boolean lessonDraftRefsRemain = referenceService.isReferenced(storageKey);
        if (lessonDraftRefsRemain) {
            errors.add("Found active DRAFT lesson references for storageKey=" + storageKey);
        }
        if (!errors.isEmpty()) {
            log.warn("MediaAssetReferenceVerifier: active references remain for asset {} — {}", mediaAssetId, errors);
            return ReferenceVerificationResult.failed(errors);
        }
        log.info("MediaAssetReferenceVerifier: no active mutable references for asset {}", mediaAssetId);
        return ReferenceVerificationResult.clean();
    }
}
