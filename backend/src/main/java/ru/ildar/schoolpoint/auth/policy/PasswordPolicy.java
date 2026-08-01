package ru.ildar.schoolpoint.auth.policy;

/**
 * Password complexity policy.
 *
 * <p>Strategy abstraction so that the password subsystem can support multiple
 * independent business policies (standard users, privileged accounts, etc.)
 * without the calling code knowing which concrete policy applies.
 *
 * <p>Implementations are selected via {@link PasswordPolicyResolver} — the only
 * place that knows about concrete policy classes.
 */
public interface PasswordPolicy {

    /**
     * Validates that the password satisfies the policy.
     *
     * @param password the raw password to validate
     * @throws RuntimeException if the password does not satisfy the policy
     */
    void validate(String password);
}
