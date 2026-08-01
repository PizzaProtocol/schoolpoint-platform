package ru.ildar.schoolpoint.auth.policy;

import org.springframework.stereotype.Component;

/**
 * Resolves the concrete {@link PasswordPolicy} for a given
 * {@link PasswordPolicyType}.
 *
 * <p>This is the only place in the codebase aware of concrete policy
 * implementations. Callers (including {@code PasswordService} and its
 * collaborators) depend only on the interface, so adding a new policy family
 * (student, service account, etc.) never touches the subsystem core.
 */
@Component
public class PasswordPolicyResolver {

    private final StandardPasswordPolicy standardPolicy;
    private final AdminPasswordPolicy adminPolicy;

    public PasswordPolicyResolver(StandardPasswordPolicy standardPolicy,
                                  AdminPasswordPolicy adminPolicy) {
        this.standardPolicy = standardPolicy;
        this.adminPolicy = adminPolicy;
    }

    /**
     * Resolves the policy for the given type.
     *
     * @param type the policy family
     * @return the concrete policy implementation
     * @throws IllegalArgumentException if the type is unknown
     */
    public PasswordPolicy resolve(PasswordPolicyType type) {
        return switch (type) {
            case USER -> standardPolicy;
            case ADMIN -> adminPolicy;
        };
    }
}
