package ru.ildar.schoolpoint.dictionary.gradevalue.dto;

public record CreateGradeValueRequest(
        Integer value,
        String label,
        String shortLabel,
        Integer sortOrder,
        Boolean active
) {}
