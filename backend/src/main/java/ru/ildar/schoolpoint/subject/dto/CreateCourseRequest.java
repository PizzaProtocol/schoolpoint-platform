package ru.ildar.schoolpoint.subject.dto;

public record CreateCourseRequest(
    String name,
    Long typeId,
    Long teacherId
) {}
