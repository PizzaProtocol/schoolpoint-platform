package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record QuestionVersionResponse(
        UUID id,
        int versionNumber,
        String title,
        String questionText,
        String explanation,
        String questionType,
        int difficultyLevel,
        int points,
        Integer xpReward,
        String status,
        String contentScope,
        Long subjectId,
        Long topicId,
        Long chapterId,
        long version,
        List<TagResponse> tags,
        List<QuestionOptionResponse> options,
        Instant createdAt
) {
}
