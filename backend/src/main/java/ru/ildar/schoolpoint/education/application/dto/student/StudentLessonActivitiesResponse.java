package ru.ildar.schoolpoint.education.application.dto.student;

import java.util.List;

/**
 * Student-facing content of a published lesson: activity metadata plus snapshot-derived
 * assignment questions.
 *
 * @param lessonId  lesson identifier
 * @param topicId   owning topic identifier
 * @param title     lesson title
 * @param description lesson description
 * @param activities ordered activities (sortOrder ASC)
 */
public record StudentLessonActivitiesResponse(
        Long lessonId,
        Long topicId,
        String title,
        String description,
        Integer publishedVersion,
        String status,
        List<StudentSnapshotActivityResponse> activities
) {
}
