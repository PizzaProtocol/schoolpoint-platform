package ru.ildar.schoolpoint.media.domain.model;

public enum MediaAssetDeletionJobStatus {
    PENDING,
    DEPENDENCIES_CLEANED,
    FILE_DELETED,
    COMPLETED,
    FAILED,
    BLOCKED
}
