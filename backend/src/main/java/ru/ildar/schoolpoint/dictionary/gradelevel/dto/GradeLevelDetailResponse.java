package ru.ildar.schoolpoint.dictionary.gradelevel.dto;

public record GradeLevelDetailResponse(
    GradeLevelResponse gradeLevel,
    int programCount,
    int subjectCount,
    boolean canDelete,
    Long createdBy,
    Long updatedBy
) {}
