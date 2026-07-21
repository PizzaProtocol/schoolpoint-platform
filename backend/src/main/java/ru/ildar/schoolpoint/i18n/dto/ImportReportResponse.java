package ru.ildar.schoolpoint.i18n.dto;

import java.util.List;

public record ImportReportResponse(
    boolean dryRun,
    int total,
    int created,
    int updated,
    int skipped,
    int failed,
    List<ImportRowResult> details
) {
    public record ImportRowResult(
        String translationKey,
        String language,
        Status status,
        String message
    ) {
        public enum Status { CREATED, UPDATED, SKIPPED, FAILED }
    }
}
