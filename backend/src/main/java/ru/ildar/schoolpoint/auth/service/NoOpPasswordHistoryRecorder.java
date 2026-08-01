package ru.ildar.schoolpoint.auth.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;

/**
 * Disabled password-history recorder.
 *
 * <p>Active by default (when {@code app.password.history.enabled} is missing or
 * {@code false}). Does nothing, so the password workflow contains no
 * feature-flag branches.
 */
@Component
@ConditionalOnProperty(name = "app.password.history.enabled", havingValue = "false", matchIfMissing = true)
public class NoOpPasswordHistoryRecorder implements PasswordHistoryRecorder {

    @Override
    public void record(UserEntity user, String previousPasswordHash, PasswordChangeReason reason,
                       PasswordChangeActor actor, Instant changedAt) {
        // intentionally no-op
    }
}
