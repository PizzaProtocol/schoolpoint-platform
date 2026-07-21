package ru.ildar.schoolpoint.user.entity;

import java.time.Clock;

/**
 * Behavioral policy for UserEntity creation.
 *
 * <p>Encapsulates context-specific creation rules to prevent UserFactory
 * from becoming an infinite catalog of business scenarios.
 * Policies are Open/Closed: new scenarios are added by implementing this interface,
 * not by modifying UserFactory.
 *
 * <p>Policies are IMMUTABLE and do not store user-specific data.
 * All context is passed via the UserCreationSpec parameter.
 */
public interface UserCreationPolicy {

    /**
     * Resolves creation attributes for this policy context.
     *
     * @param spec the domain user creation specification
     * @param clock the clock for deterministic timestamp generation
     * @return immutable creation attributes with explicit initial status
     */
    CreationAttributes resolve(UserCreationSpec spec, Clock clock);

    /**
     * Static factory methods for common policies.
     */
    static UserCreationPolicy bootstrapAdmin() {
        return new BootstrapAdminCreationPolicy();
    }

    static UserCreationPolicy identityRegistration() {
        return new IdentityRegistrationPolicy();
    }

    static UserCreationPolicy activeUser() {
        return new ActiveUserCreationPolicy();
    }

    static UserCreationPolicy systemAdmin() {
        return new SystemAdminCreationPolicy();
    }

    static UserCreationPolicy provisioning() {
        return new ProvisioningCreationPolicy();
    }
}
