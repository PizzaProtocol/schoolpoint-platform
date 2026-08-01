package ru.ildar.schoolpoint.auth.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.PasswordHistoryEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.PasswordHistoryRepository;

import java.time.Instant;

/**
 * Persists password history snapshots via JPA.
 *
 * <p>Active only when {@code app.password.history.enabled=true}. Runs inside the
 * caller's transaction, so the history record and the password mutation commit
 * atomically.
 */
@Component
@ConditionalOnProperty(name = "app.password.history.enabled", havingValue = "true")
public class JpaPasswordHistoryRecorder implements PasswordHistoryRecorder {

    private final PasswordHistoryRepository repository;

    public JpaPasswordHistoryRecorder(PasswordHistoryRepository repository) {
        this.repository = repository;
    }

    @Override
    public void record(UserEntity user, String previousPasswordHash, PasswordChangeReason reason,
                       PasswordChangeActor actor, Instant changedAt) {
        if (previousPasswordHash == null) {
            return;
        }
        repository.save(new PasswordHistoryEntity(
                user.getId(),
                previousPasswordHash,
                changedAt,
                actor != null ? actor.userId() : null,
                actor != null ? actor.username() : null,
                reason
        ));
    }
}
