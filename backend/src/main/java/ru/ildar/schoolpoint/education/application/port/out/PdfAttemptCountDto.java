package ru.ildar.schoolpoint.education.application.port.out;

import java.util.UUID;

public record PdfAttemptCountDto(UUID documentId, long count) {}
