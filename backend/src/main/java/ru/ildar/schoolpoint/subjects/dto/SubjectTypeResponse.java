package ru.ildar.schoolpoint.subjects.dto;

public record SubjectTypeResponse(
        Long id,
        String code,
        String name,
        Integer sortOrder,
        Boolean active
) {}
