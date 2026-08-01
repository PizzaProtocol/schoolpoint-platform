package ru.ildar.schoolpoint.auth.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Architectural boundary around {@link PasswordEncoder}.
 *
 * <p>This is the <b>only</b> place in the production codebase that invokes
 * {@link PasswordEncoder#encode(String)} or {@link PasswordEncoder#matches(String, String)}.
 *
 * <p>The layer is intentionally thin today — its purpose is to hide the concrete
 * hashing implementation behind a subsystem boundary so that future changes
 * (migration to Argon2/PBKDF2, hash re-verification, multi-algorithm support,
 * metrics) remain a local task and never touch calling code.
 */
@Slf4j
@Component
public class PasswordEncoderFacade {

    private final PasswordEncoder passwordEncoder;

    public PasswordEncoderFacade(PasswordEncoder passwordEncoder) {
        this.passwordEncoder = passwordEncoder;
    }

    /**
     * Hashes a raw password.
     *
     * @param rawPassword the raw password
     * @return the hashed value
     */
    public String encode(String rawPassword) {
        return passwordEncoder.encode(rawPassword);
    }

    /**
     * Verifies a raw password against a stored hash.
     *
     * @param rawPassword  the raw password
     * @param passwordHash the stored hash
     * @return {@code true} if the raw password matches the hash
     */
    public boolean matches(String rawPassword, String passwordHash) {
        return passwordEncoder.matches(rawPassword, passwordHash);
    }
}
