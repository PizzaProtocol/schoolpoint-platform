package ru.ildar.schoolpoint.dictionary.gradelevel.dto;

import java.time.Instant;

public record GradeLevelResponse(
    Long id,
    String code,
    String name,
    String description,
    Integer level,
    GradeLevelEducationSystemRef educationSystem,
    Integer sortOrder,
    Boolean isActive,
    Instant createdAt,
    Instant updatedAt
) {}
