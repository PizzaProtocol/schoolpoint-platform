package ru.ildar.schoolpoint.dictionary.gradevalue.dto;

public record GradeValueResponse(
        Long id,
        Integer value,
        String label,
        String shortLabel,
        Integer sortOrder,
        boolean active,
        Long scaleId
) {}