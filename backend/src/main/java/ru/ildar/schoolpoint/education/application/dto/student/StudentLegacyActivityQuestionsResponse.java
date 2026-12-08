package ru.ildar.schoolpoint.education.application.dto.student;

import java.util.List;

/**
 * Response containing published questions for a legacy Activity (without ExerciseReference).
 *
 * @param activityId      The activity ID
 * @param exerciseId      The exercise ID this activity references
 * @param exerciseTitle   The exercise title
 * @param questions       List of published questions safe for student viewing
 */
public record StudentLegacyActivityQuestionsResponse(
        Long activityId,
        Long exerciseId,
        String exerciseTitle,
        List<StudentLegacyQuestionResponse> questions
) {
}
