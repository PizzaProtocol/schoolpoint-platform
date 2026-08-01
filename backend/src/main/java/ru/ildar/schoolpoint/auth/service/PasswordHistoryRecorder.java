package ru.ildar.schoolpoint.auth.service;

import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;

/**
 * Persists a snapshot of the previous password hash when a password changes.
 *
 * <p>Two implementations are provided and selected via Spring configuration:
 * {@link JpaPasswordHistoryRecorder} (active when {@code app.password.history.enabled=true})
 * and {@link NoOpPasswordHistoryRecorder} (default). The workflow always calls
 * {@link #record(...)} — the active implementation decides whether anything is stored.
 */
public interface PasswordHistoryRecorder {

    /**
     * Records the previous password hash of the user.
     *
     * @param user                 the user whose password is about to change
     * @param previousPasswordHash the hash that was in effect before the change
     * @param reason               the reason of the change
     * @param actor                the acting user, or {@code null} for system-driven operations
     * @param changedAt            the timestamp of the change
     */
    void record(UserEntity user, String previousPasswordHash, PasswordChangeReason reason,
                PasswordChangeActor actor, Instant changedAt);
}
