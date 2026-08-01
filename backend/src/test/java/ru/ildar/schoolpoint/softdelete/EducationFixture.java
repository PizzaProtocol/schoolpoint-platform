package ru.ildar.schoolpoint.softdelete;

public record EducationFixture(
        Long programGradeSubjectId,
        Integer curriculumSortOrder,
        Long curriculumId,
        Long topicId,
        Long lessonId,
        Long activityId
) {
}
