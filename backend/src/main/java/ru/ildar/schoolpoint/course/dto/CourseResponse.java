package ru.ildar.schoolpoint.course.dto;

public record CourseResponse(
    Long id,
    String subjectName,
    Long teacherId
) {
}
