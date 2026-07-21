package ru.ildar.schoolpoint.subject.dto;

public record UpdateSubjectTypeRequest(
    String name,
    Integer sortOrder,
    Boolean isActive
) {}
