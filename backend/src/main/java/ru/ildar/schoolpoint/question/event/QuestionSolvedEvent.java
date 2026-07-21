package ru.ildar.schoolpoint.question.event;

import ru.ildar.schoolpoint.event.DomainEvent;

import java.time.Instant;
import java.util.UUID;
import java.util.Objects;

public record QuestionSolvedEvent(
        UUID eventId,
        UUID interactionId,
        Instant occurredAt,
        Long studentProfileId,
        Long questionId,
        boolean correct,
        int earnedPoints
) implements DomainEvent {

    public QuestionSolvedEvent {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(interactionId, "interactionId must not be null");
        Objects.requireNonNull(occurredAt, "occurredAt must not be null");
        Objects.requireNonNull(studentProfileId, "studentProfileId must not be null");
        Objects.requireNonNull(questionId, "questionId must not be null");
    }

    @Override
    public String eventType() {
        return "QuestionSolved";
    }

    public static QuestionSolvedEvent create(
            UUID eventId,
            Long studentProfileId,
            Long questionId,
            boolean correct,
            int earnedPoints,
            Instant timestamp,
            UUID interactionId
    ) {
        return new QuestionSolvedEvent(
                Objects.requireNonNull(eventId, "eventId must not be null"),
                Objects.requireNonNull(interactionId, "interactionId must not be null"),
                Objects.requireNonNull(timestamp, "timestamp must not be null"),
                Objects.requireNonNull(studentProfileId, "studentProfileId must not be null"),
                Objects.requireNonNull(questionId, "questionId must not be null"),
                correct,
                earnedPoints
        );
    }
}
