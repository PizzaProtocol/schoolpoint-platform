package ru.ildar.schoolpoint.gamification.event;

import ru.ildar.schoolpoint.event.DomainEvent;

import java.time.Instant;
import java.util.UUID;
import java.util.Objects;

public record XPChangedEvent(
        UUID eventId,
        UUID interactionId,
        Instant occurredAt,
        Long studentProfileId,
        long previousXP,
        long newXP,
        int deltaXP
) implements DomainEvent {

    public XPChangedEvent {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(interactionId, "interactionId must not be null");
        Objects.requireNonNull(occurredAt, "occurredAt must not be null");
        Objects.requireNonNull(studentProfileId, "studentProfileId must not be null");
    }

    @Override
    public String eventType() {
        return "XPChanged";
    }

    public static XPChangedEvent create(
            UUID eventId,
            Long studentProfileId,
            long previousXP,
            long newXP,
            int deltaXP,
            Instant timestamp,
            UUID interactionId
    ) {
        return new XPChangedEvent(
                Objects.requireNonNull(eventId, "eventId must not be null"),
                Objects.requireNonNull(interactionId, "interactionId must not be null"),
                Objects.requireNonNull(timestamp, "timestamp must not be null"),
                Objects.requireNonNull(studentProfileId, "studentProfileId must not be null"),
                previousXP,
                newXP,
                deltaXP
        );
    }
}
