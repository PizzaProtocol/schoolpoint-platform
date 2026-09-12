package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the ASSESSMENTS module.
 *
 * <p>Includes: Quizzes, Questions.
 */
public final class AssessmentPermissions {

    private AssessmentPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // Quiz
        "QUIZ_VIEW",
        "QUIZ_CREATE",
        "QUIZ_EDIT",
        "QUIZ_DELETE",
        "QUIZ_PUBLISH",
        "QUIZ_ARCHIVE",
        "QUIZ_REVIEW",
        "QUIZ_ASSIGN",
        "QUIZ_ATTEMPT",
        "QUIZ_RESTORE",

        // Question
        "QUESTION_VIEW",
        "QUESTION_CREATE",
        "QUESTION_EDIT",
        "QUESTION_DELETE",
        "QUESTION_PUBLISH",
        "QUESTION_ARCHIVE",
        "QUESTION_REVIEW",
        "QUESTION_ANSWER",
        "QUESTION_RESTORE",
        "QUESTION_ATTEMPT_VIEW"
    );
}
