package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.cleaner.ReferenceVerificationResult;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("MediaAssetReferenceVerifier: Fail-Closed verification")
class MediaAssetReferenceVerifierTest {

    @Test
    @DisplayName("Clean result when no active references")
    void cleanWhenNoRefs() {
        ReferenceVerificationResult r = ReferenceVerificationResult.clean();
        assertThat(r.isClean()).isTrue();
        assertThat(r.activeReferencesDescription()).isEmpty();
    }

    @Test
    @DisplayName("Failed result when references remain")
    void failedWhenRefsRemain() {
        ReferenceVerificationResult r = ReferenceVerificationResult.failed(List.of("PDF refs remain"));
        assertThat(r.isClean()).isFalse();
        assertThat(r.activeReferencesDescription()).contains("PDF refs remain");
    }
}
