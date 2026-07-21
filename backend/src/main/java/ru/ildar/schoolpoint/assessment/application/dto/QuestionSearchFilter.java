package ru.ildar.schoolpoint.assessment.application.dto;

import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

import java.time.Instant;
import java.util.UUID;

public record QuestionSearchFilter(
        Long activityId,
        Long lessonId,
        Long gradeId,
        Long subjectId,
        Long topicId,
        Long chapterId,
        Long createdBy,
        UUID tagId,
        String contentScope,
        Instant createdAfter,
        Instant createdBefore,
        QuestionType type,
        QuestionStatus status,
        Integer difficultyMin,
        Integer difficultyMax,
        String search
) {
}
