package ru.ildar.schoolpoint.assessment.domain.event;

import ru.ildar.schoolpoint.assessment.domain.AttemptMode;
import ru.ildar.schoolpoint.event.DomainEvent;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record QuizCompletedEvent(
        UUID eventId,
        UUID interactionId,
        Instant occurredAt,
        UUID attemptId,
        Long studentId,
        UUID quizVersionId,
        UUID quizAssignmentId,
        AttemptMode attemptMode,
        int score,
        int maxScore,
        double percentage,
        boolean passed
) implements DomainEvent {

    public QuizCompletedEvent {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(interactionId, "interactionId must not be null");
        Objects.requireNonNull(occurredAt, "occurredAt must not be null");
        Objects.requireNonNull(attemptId, "attemptId must not be null");
        Objects.requireNonNull(studentId, "studentId must not be null");
        Objects.requireNonNull(quizVersionId, "quizVersionId must not be null");
        Objects.requireNonNull(attemptMode, "attemptMode must not be null");
    }

    @Override
    public String eventType() {
        return "QuizCompleted";
    }

    public boolean isNormalAttempt() {
        return attemptMode == AttemptMode.NORMAL;
    }

    public static QuizCompletedEvent create(
            UUID eventId,
            UUID interactionId,
            Instant occurredAt,
            UUID attemptId,
            Long studentId,
            UUID quizVersionId,
            UUID quizAssignmentId,
            AttemptMode attemptMode,
            int score,
            int maxScore,
            double percentage,
            boolean passed
    ) {
        return new QuizCompletedEvent(
                Objects.requireNonNull(eventId, "eventId must not be null"),
                Objects.requireNonNull(interactionId, "interactionId must not be null"),
                Objects.requireNonNull(occurredAt, "occurredAt must not be null"),
                Objects.requireNonNull(attemptId, "attemptId must not be null"),
                Objects.requireNonNull(studentId, "studentId must not be null"),
                Objects.requireNonNull(quizVersionId, "quizVersionId must not be null"),
                quizAssignmentId,
                Objects.requireNonNull(attemptMode, "attemptMode must not be null"),
                score,
                maxScore,
                percentage,
                passed
        );
    }
}
