package ru.ildar.schoolpoint.education.application.port.out;

public interface DocumentAttemptCountProjection {
    java.util.UUID getDocumentId();
    Long getCount();
}
