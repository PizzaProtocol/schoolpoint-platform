package ru.ildar.schoolpoint.common.infrastructure.outbox;

import java.util.UUID;

public final class OutboxMessageContext {
    private static final ThreadLocal<UUID> CURRENT_EVENT_ID = new ThreadLocal<>();

    public static void setMetadata(UUID eventId) {
        CURRENT_EVENT_ID.set(eventId);
    }

    public static UUID getCurrentEventId() {
        return CURRENT_EVENT_ID.get();
    }

    public static void clear() {
        CURRENT_EVENT_ID.remove();
    }
}
