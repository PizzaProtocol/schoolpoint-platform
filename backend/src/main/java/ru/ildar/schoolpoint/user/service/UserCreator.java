package ru.ildar.schoolpoint.user.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserFactory;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.sql.SQLException;

/**
 * Internal component for the user creation pipeline.
 *
 * <p>Coordinates {@link UserFactory}, role assignment, persistence, and
 * default preference initialisation in a single call.
 *
 * <p>This component does NOT declare its own {@code @Transactional}
 * boundary. All callers (orchestration services) must already have one,
 * ensuring that the entire create + assign-role + save + preferences
 * sequence runs atomically within the caller's transaction.
 */
@Component
@Slf4j
public class UserCreator {

    private final UserFactory userFactory;
    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final UserPreferenceService userPreferenceService;

    public UserCreator(UserFactory userFactory,
                       RoleRepository roleRepository,
                       UserRepository userRepository,
                       UserPreferenceService userPreferenceService) {
        this.userFactory = userFactory;
        this.roleRepository = roleRepository;
        this.userRepository = userRepository;
        this.userPreferenceService = userPreferenceService;
    }

    public UserEntity create(UserCreationSpec spec, UserCreationPolicy policy, RoleCode roleCode) {
        UserEntity user = userFactory.create(spec, policy);

        RoleEntity role = roleRepository.findByCode(roleCode)
            .orElseThrow(() -> new BusinessException(
                "Required role " + roleCode + " is missing from the database"
            ));
        user.setRole(role);

        log.info("BEFORE SAVE: username={}, mustChangePassword={}, passwordChangedAt={}",
                user.getUsername(), user.isMustChangePassword(), user.getPasswordChangedAt());
        UserEntity savedUser;
        try {
            savedUser = userRepository.save(user);
        } catch (DataIntegrityViolationException e) {
            if (isUniqueConstraintViolation(e)) {
                throw new DuplicateException("Identifier is already in use");
            }
            throw e;
        }

        log.info("AFTER SAVE: id={}, username={}, mustChangePassword={}, passwordChangedAt={}",
                savedUser.getId(), savedUser.getUsername(), savedUser.isMustChangePassword(), savedUser.getPasswordChangedAt());

        userPreferenceService.createDefaultPreferences(savedUser);

        return savedUser;
    }

    /*
     * Detects PostgreSQL unique-constraint violations using the SQLState
     * code "23505" (unique_violation) from the root SQLException.
     *
     * The approach traverses the Hibernate/Spring exception chain looking
     * for the first SQLException whose SQLState is "23505". This is more
     * reliable than parsing driver-specific error messages or constraint
     * names, which can change between database versions or migrations.
     *
     * The traversal does not stop at the first SQLException with a null
     * or non-matching SQLState; it continues up the chain to handle
     * wrapping patterns such as BatchUpdateException -> PSQLException.
     */
    private static boolean isUniqueConstraintViolation(DataIntegrityViolationException e) {
        Throwable cause = e;
        while (cause != null) {
            if (cause instanceof SQLException sqlException) {
                String sqlState = sqlException.getSQLState();
                if ("23505".equals(sqlState)) {
                    return true;
                }
            }
            cause = cause.getCause();
        }
        return false;
    }
}
