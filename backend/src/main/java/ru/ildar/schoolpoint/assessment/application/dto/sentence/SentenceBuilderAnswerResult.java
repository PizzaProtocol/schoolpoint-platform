package ru.ildar.schoolpoint.assessment.application.dto.sentence;

import java.util.UUID;

public record SentenceBuilderAnswerResult(
        UUID questionVersionId,
        boolean correct,
        int earnedPoints,
        int maxPoints
) {
}
