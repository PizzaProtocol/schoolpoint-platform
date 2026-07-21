package ru.ildar.schoolpoint.subject.dto;

public record CreateSubjectRequest(
    String name,
    Long typeId
) {}
