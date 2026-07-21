package ru.ildar.schoolpoint.subject.dto;

public record CreateSubjectTypeRequest(
    String code,
    String name,
    Integer sortOrder
) {}
