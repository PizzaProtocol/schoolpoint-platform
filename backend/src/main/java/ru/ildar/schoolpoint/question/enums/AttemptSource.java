package ru.ildar.schoolpoint.question.enums;

/**
 * Source of the question attempt.
 * <p>
 * LEGACY — attempt against a live {@link ru.ildar.schoolpoint.question.entity.QuestionEntity}
 * SNAPSHOT — attempt against an immutable {@link ru.ildar.schoolpoint.education.domain.model.ExerciseReference}
 */
public enum AttemptSource {
    LEGACY,
    SNAPSHOT
}
