package ru.ildar.schoolpoint.support;

import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Locale;
import java.util.Objects;

/**
 * Test helper for creating {@link UserEntity} fixtures.
 *
 * <p>Centralizes the boilerplate of building / persisting users so individual
 * integration tests can focus on what they actually verify.
 *
 * <p>This factory uses the production UserFactory for creation, ensuring that
 * test fixtures respect all aggregate invariants. Lifecycle transitions use
 * UserLifecycleService to maintain audit trails.
 *
 * <p>NOTE: this class is intentionally NOT annotated with {@code @Component};
 * it is wired up via {@code TestSupportConfig} so it is only loaded by tests
 * that {@code @Import} it (typically by extending {@code BaseIntegrationTest}).
 *
 * <p>All methods accept {@link RoleCode} directly. Unknown role codes fail
 * immediately with {@link IllegalArgumentException}. No silent fallback exists.
 */
@RequiredArgsConstructor
public class TestUserFactory {

    private static final UserCreationPolicy ACTIVE_POLICY = UserCreationPolicy.activeUser();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserLifecycleService userLifecycleService;
    private final UserFactory userFactory;
    private final RoleRepository roleRepository;

    public UserEntity createUserWithUsername(String username, String rawPassword,
                                             String displayName, RoleCode roleCode) {
        Objects.requireNonNull(roleCode, "roleCode must not be null");
        if (roleCode.requiresEmail()) {
            throw new IllegalArgumentException(
                roleCode + " requires email, use createUserWithEmailAndUsername() instead");
        }
        return userRepository.saveAndFlush(buildUser(null, username, rawPassword, displayName, roleCode));
    }

    public UserEntity createUserWithEmailAndUsername(String email, String username,
                                                     String rawPassword, String displayName,
                                                     RoleCode roleCode) {
        Objects.requireNonNull(roleCode, "roleCode must not be null");
        return userRepository.saveAndFlush(buildUser(email, username, rawPassword, displayName, roleCode));
    }

    private UserEntity buildUser(String email, String username, String rawPassword,
                                 String displayName, RoleCode roleCode) {
        String passwordHash = passwordEncoder.encode(rawPassword);
        UserCreationSpec spec = new UserCreationSpec(username, email, passwordHash, displayName, null, null);
        UserEntity user = userFactory.create(spec, ACTIVE_POLICY);

        RoleEntity role = roleRepository.findByCode(roleCode)
                .orElseThrow(() -> new IllegalArgumentException(
                    "Role fixture not found in test database: " + roleCode));
        user.setRole(role);

        return user;
    }

    public UserEntity createStudent(String email, String rawPassword) {
        String username = usernameFromEmail(email);
        return createUserWithEmailAndUsername(email, username, rawPassword, "Student User", RoleCode.STUDENT);
    }

    public UserEntity createTeacher(String email, String rawPassword) {
        String username = usernameFromEmail(email);
        return createUserWithEmailAndUsername(email, username, rawPassword, "Teacher User", RoleCode.TEACHER);
    }

    public UserEntity createAdministrator(String email, String rawPassword) {
        String username = usernameFromEmail(email);
        return createUserWithEmailAndUsername(email, username, rawPassword, "Administrator User", RoleCode.ADMINISTRATOR);
    }

    public UserEntity createSystemAdmin(String email, String rawPassword) {
        String username = usernameFromEmail(email);
        return createUserWithEmailAndUsername(email, username, rawPassword, "System Admin User", RoleCode.SYSTEM_ADMIN);
    }

    /**
     * Marks a user as BLOCKED using UserLifecycleService.
     *
     * <p>For lifecycle transitions in tests, always use UserLifecycleService
     * to ensure proper validation and audit. The service persists the
     * aggregate internally.
     */
    public UserEntity markBlocked(UserEntity user) {
        userLifecycleService.block(user, "Test fixture: marked as blocked", null);
        return user;
    }

    /**
     * Creates a user and transitions them to DELETED status.
     *
     * <p>The user is persisted before the lifecycle transition to ensure
     * that {@link UserLifecycleService#softDelete} operates on a managed entity.
     */
    public UserEntity createDeletedUser(String email, String rawPassword, String displayName, RoleCode roleCode) {
        Objects.requireNonNull(roleCode, "roleCode must not be null");
        String username = usernameFromEmail(email);
        UserEntity user = userRepository.saveAndFlush(buildUser(email, username, rawPassword, displayName, roleCode));
        userLifecycleService.softDelete(user, "Test fixture: created as deleted", null);
        return user;
    }

    private static String usernameFromEmail(String email) {
        Objects.requireNonNull(email, "email must not be null");
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) {
            throw new IllegalArgumentException("Invalid email: " + email);
        }
        return email.substring(0, atIndex).toLowerCase(Locale.ROOT);
    }
}