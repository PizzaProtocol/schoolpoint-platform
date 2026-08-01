package ru.ildar.schoolpoint.user.identity;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Validates user identity uniqueness after normalization.
 *
 * <p>Centralizes email/username normalization and uniqueness checks
 * to eliminate duplication across services.
 */
@Component
public class UserIdentityValidator {

    private final UserRepository userRepository;

    public UserIdentityValidator(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * Normalizes and validates uniqueness of email and username.
     *
     * @param email    raw email (may be null/blank)
     * @param username raw username (may be null/blank)
     * @throws DuplicateException if email or username is already in use
     */
    public void validateUniqueness(String email, String username) {
        String normalizedEmail = normalizeEmail(email);
        String normalizedUsername = normalizeUsername(username);

        if (normalizedEmail != null && userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateException("Email is already in use");
        }
        if (normalizedUsername != null && userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new DuplicateException("Username is already in use");
        }
    }

    /**
     * Normalizes email for storage and comparison.
     *
     * @return normalized email or null if input is null/blank
     */
    public String normalizeEmail(String email) {
        return UserIdentityNormalizer.normalizeEmail(email);
    }

    /**
     * Normalizes username for storage and comparison.
     *
     * @return normalized username or null if input is null/blank
     */
    public String normalizeUsername(String username) {
        return UserIdentityNormalizer.normalizeUsername(username);
    }
}
