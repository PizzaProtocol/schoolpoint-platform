package ru.ildar.schoolpoint.subjects.dto;

public record CreateCourseRequest(
    String name,
    Long typeId,
    Long teacherId
) {}
