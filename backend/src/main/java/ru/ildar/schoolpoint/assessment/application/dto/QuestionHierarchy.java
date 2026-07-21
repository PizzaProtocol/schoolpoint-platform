package ru.ildar.schoolpoint.assessment.application.dto;

/**
 * Full content hierarchy for a question, computed at query time.
 * path is a human-readable string like "5 класс / Математика / Дроби / ..."
 */
public record QuestionHierarchy(
        GradeInfo grade,
        SubjectInfo subject,
        TopicInfo topic,
        ChapterInfo chapter,
        LessonInfo lesson,
        ActivityInfo activity,
        String path
) {
}
