package ru.ildar.schoolpoint.subject.dto;

public record PatchSubjectTypeRequest(
    String name,
    Integer sortOrder,
    Boolean isActive
) {}
