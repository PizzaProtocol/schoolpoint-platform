package ru.ildar.schoolpoint.grade.dto;

public record GradeFilter(
    Long studentId,
    Long courseId,
    ru.ildar.schoolpoint.grade.entity.GradeStatus status
) {}
