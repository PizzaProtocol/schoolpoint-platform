package ru.ildar.schoolpoint.subject.dto;

public record PatchSubjectRequest(
    String name,
    Long typeId,
    Integer sortOrder,
    Boolean isActive
) {}
