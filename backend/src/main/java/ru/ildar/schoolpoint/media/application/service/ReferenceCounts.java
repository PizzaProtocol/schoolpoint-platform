package ru.ildar.schoolpoint.media.application.service;

public record ReferenceCounts(
    int pdfReferences,
    int audioReferences,
    int lessonReferences
) {
    public int totalReferences() {
        return pdfReferences + audioReferences + lessonReferences;
    }
}
