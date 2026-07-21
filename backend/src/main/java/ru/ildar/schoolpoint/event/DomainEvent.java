package ru.ildar.schoolpoint.event;

import java.time.Instant;
import java.util.UUID;

public interface DomainEvent {

    UUID eventId();

    UUID interactionId();

    Instant occurredAt();

    String eventType();
}
