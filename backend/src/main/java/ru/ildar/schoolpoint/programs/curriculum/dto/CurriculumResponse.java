package ru.ildar.schoolpoint.programs.curriculum.dto;

import java.time.Instant;

public record CurriculumResponse(
        Long id,
        Long programId,
        String programName,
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
