package ru.ildar.schoolpoint.developer.model;

import java.time.Duration;
import java.time.Instant;

/**
 * Сессия разработчика.
 * <p>
 * Сессия активна когда все три поля ({@code principalName}, {@code activatedAt}, {@code expiresAt})
 * не равны {@code null} и срок действия не истёк ({@link #isExpired()}).
 * <p>
 * Отсутствие активной сессии представляется через {@link #INACTIVE} — константу,
 * у которой все три поля равны {@code null}. Такой подход исключает возможность
 * создать неконсистентное состояние (напр. enabled=true при expiresAt=null).
 * <p>
 * После истечения срока или ручного отключения сессия переходит в {@link #INACTIVE}.
 * Метод {@code expire()} отсутствует намеренно: срок действия и ручное отключение
 * неразличимы на уровне модели — оба означают "сессии нет".
 */
public record DeveloperSession(
    String principalName,
    Instant activatedAt,
    Instant expiresAt
) {

    public static final DeveloperSession INACTIVE = new DeveloperSession(null, null, null);

    public static DeveloperSession inactive() {
        return INACTIVE;
    }

    public boolean isActive() {
        return principalName != null && activatedAt != null && expiresAt != null && !isExpired();
    }

    public boolean isExpired() {
        return expiresAt != null && Instant.now().isAfter(expiresAt);
    }

    public Duration remainingTime() {
        if (!isActive()) return Duration.ZERO;
        Duration remaining = Duration.between(Instant.now(), expiresAt);
        return remaining.isNegative() ? Duration.ZERO : remaining;
    }
}
