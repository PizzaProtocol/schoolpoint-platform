package ru.ildar.schoolpoint.developer.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import ru.ildar.schoolpoint.developer.model.DeveloperSession;

import java.time.Instant;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record DeveloperSessionStatus(
    boolean enabled,
    Instant activatedAt,
    Instant expiresAt,
    long remainingSeconds
) {
    public static DeveloperSessionStatus from(DeveloperSession session) {
        return new DeveloperSessionStatus(
            session.isActive(),
            session.activatedAt(),
            session.expiresAt(),
            session.remainingTime().getSeconds()
        );
    }
}
