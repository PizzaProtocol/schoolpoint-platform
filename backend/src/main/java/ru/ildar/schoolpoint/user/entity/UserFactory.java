package ru.ildar.schoolpoint.user.entity;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.user.identity.UserIdentityNormalizer;

import java.time.Clock;

/**
 * Factory responsible for constructing valid {@link UserEntity} aggregates.
 *
 * <p>Normalizes external identifiers and delegates lifecycle-specific
 * initialization to {@link UserCreationPolicy} before creating the aggregate.
 *
 * <p>Bean Validation has already enforced format constraints by the time this
 * factory runs.
 */
@Service
public class UserFactory {

    private final Clock clock;

    public UserFactory(Clock clock) {
        this.clock = clock;
    }

    /**
     * Creates a new UserEntity using the provided specification and policy.
     *
     * <p>This is the SINGLE universal creation method. All creation scenarios
     * are expressed through different {@link UserCreationPolicy} implementations.
     *
     * @param spec the domain user creation specification
     * @param policy the creation policy defining lifecycle invariants
     * @return the user entity in valid state
     */
    public UserEntity create(UserCreationSpec spec, UserCreationPolicy policy) {
        CreationAttributes attributes = policy.resolve(spec, clock);
        String normalizedUsername = UserIdentityNormalizer.normalizeUsername(spec.username());
        String normalizedEmail = UserIdentityNormalizer.normalizeEmail(spec.email());
        String normalizedDisplayName = UserIdentityNormalizer.normalizeDisplayName(spec.displayName());

        return new UserEntity(
            normalizedUsername,
            normalizedEmail,
            spec.passwordHash(),
            normalizedDisplayName,
            spec.gender(),
            spec.avatarUrl(),
            attributes
        );
    }
}
