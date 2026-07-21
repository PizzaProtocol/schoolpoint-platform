package ru.ildar.schoolpoint.subject.dto;

public record SubjectTypeResponse(
        Long id,
        String code,
        String name,
        Integer sortOrder,
        Boolean active
) {}
