package ru.ildar.schoolpoint.grade.dto;

/**
 * Base authorization data returned by repository.
 * Contains only student and teacher IDs. Parent IDs are loaded separately.
 */
public record GradeAccessBaseData(
    Long studentUserId,
    Long courseTeacherId
) {
    public GradeAccessBaseData {
        if (studentUserId == null) {
            throw new IllegalArgumentException("studentUserId cannot be null");
        }
        if (courseTeacherId == null) {
            throw new IllegalArgumentException("courseTeacherId cannot be null");
        }
    }
}
