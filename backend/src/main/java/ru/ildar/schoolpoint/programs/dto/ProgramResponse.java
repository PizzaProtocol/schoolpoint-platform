package ru.ildar.schoolpoint.programs.dto;

import java.time.Instant;

public record ProgramResponse(
        Long id,
        String name,
        String code,
        String description,
        int sortOrder,
        boolean active,
        String createdBy,
        String updatedBy,
        Instant createdAt,
        Instant updatedAt
) {}
