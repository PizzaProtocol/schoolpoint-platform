package ru.ildar.schoolpoint.education.application.service.cleaner;

import java.util.List;

public record ReferenceVerificationResult(
    boolean isClean,
    List<String> activeReferencesDescription
) {
    public static ReferenceVerificationResult clean() {
        return new ReferenceVerificationResult(true, List.of());
    }
    public static ReferenceVerificationResult failed(List<String> errors) {
        return new ReferenceVerificationResult(false, errors);
    }
}
