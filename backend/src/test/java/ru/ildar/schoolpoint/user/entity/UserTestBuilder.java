package ru.ildar.schoolpoint.user.entity;

import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import java.time.Clock;
import java.time.Instant;

/**
 * Test builder for creating UserEntity instances in various states for testing.
 *
 * <p><strong>WARNING: This class is intended for TEST USE ONLY.</strong>
 * It must NOT be used in production code. This builder provides fluent API for
 * constructing users with any required status for unit/integration tests,
 * encapsulating test fixture creation and protecting the production UserFactory
 * contract from test-specific needs.
 *
 * <p>Located in src/test/java to enforce test-only usage.
 *
 * <p><b>RBAC Migration:</b> This builder now uses the new RBAC model with
 * {@link UserRoleEntity} and {@link RoleEntity} instead of the legacy {@code Role} enum.
 * Roles are assigned through domain methods on the UserEntity.
 *
 * <p><b>Note:</b> RoleEntity constructor is package-private. This builder uses
 * reflection to create mock roles for unit tests. For integration tests, use
 * {@link ru.ildar.schoolpoint.support.TestUserFactory} which fetches roles from the repository.
 */
public class UserTestBuilder {

    private Long id;
    private String username = "testuser";
    private String email = "test@example.com";
    private String passwordHash = "encodedHash";
    private String displayName = "Test User";
    private Gender gender;
    private String avatarUrl;
    private UserStatus status = UserStatus.ACTIVE;
    private boolean mustChangePassword = false;
    private boolean bootstrapAccount = false;
    private Clock clock = Clock.systemUTC();
    private RoleEntity role;

    private UserTestBuilder() {
    }

    public static UserTestBuilder aUser() {
        return new UserTestBuilder();
    }

    public UserTestBuilder withId(Long id) {
        this.id = id;
        return this;
    }

    public UserTestBuilder withUsername(String username) {
        this.username = username;
        return this;
    }

    public UserTestBuilder withEmail(String email) {
        this.email = email;
        return this;
    }

    public UserTestBuilder withPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
        return this;
    }

    public UserTestBuilder withDisplayName(String displayName) {
        this.displayName = displayName;
        return this;
    }

    /**
     * Adds a role to the user using the new RBAC model.
     * This creates a mock RoleEntity for testing purposes using reflection.
     *
     * <p><b>Warning:</b> This is a workaround for unit tests. For integration tests,
     * use {@link ru.ildar.schoolpoint.support.TestUserFactory} which properly fetches
     * roles from the repository.
     *
     * @param roleCode the role code (e.g., "ADMINISTRATOR", "TEACHER", "STUDENT")
     * @return this builder
     */
    public UserTestBuilder withRole(String roleCode) {
        this.role = createMockRoleViaReflection(roleCode);
        return this;
    }

    /**
     * Sets a RoleEntity on the user.
     *
     * @param role the role entity
     * @return this builder
     */
    public UserTestBuilder withRole(RoleEntity role) {
        this.role = role;
        return this;
    }

    public UserTestBuilder withGender(Gender gender) {
        this.gender = gender;
        return this;
    }

    public UserTestBuilder withAvatarUrl(String avatarUrl) {
        this.avatarUrl = avatarUrl;
        return this;
    }

    public UserTestBuilder withStatus(UserStatus status) {
        this.status = status;
        return this;
    }

    public UserTestBuilder withMustChangePassword(boolean mustChangePassword) {
        this.mustChangePassword = mustChangePassword;
        return this;
    }

    public UserTestBuilder withBootstrapAccount(boolean bootstrapAccount) {
        this.bootstrapAccount = bootstrapAccount;
        return this;
    }

    public UserTestBuilder withClock(Clock clock) {
        this.clock = clock;
        return this;
    }

    public UserEntity build() {
        // Use UserFactory for normal creation
        UserFactory factory = new UserFactory(clock);
        UserCreationSpec spec = new UserCreationSpec(
            username,
            email,
            passwordHash,
            displayName,
            gender,
            avatarUrl
        );

        // Create user with ACTIVE status (default)
        UserEntity user = factory.create(spec, new ActiveUserCreationPolicy());

        // Override status and security flags for test fixture
        if (status != UserStatus.ACTIVE || mustChangePassword || bootstrapAccount) {
            Instant now = clock.instant();
            CreationAttributes attributes = new CreationAttributes(
                status,
                mustChangePassword,
                bootstrapAccount,
                now
            );
            user = new UserEntity(
                username,
                email,
                passwordHash,
                displayName,
                gender,
                avatarUrl,
                attributes
            );
        }

        // Assign role using new RBAC model
        if (role != null) {
            user.setRole(role);
        }

        if (id != null) {
            user.setId(id);
        }

        return user;
    }

    /**
     * Creates a mock RoleEntity for testing purposes.
     *
     * @param roleCode the role code (e.g., "ADMINISTRATOR", "TEACHER", "STUDENT")
     * @return a mock RoleEntity
     */
    private RoleEntity createMockRoleViaReflection(String roleCode) {
        RoleCode code;
        try {
            code = RoleCode.valueOf(roleCode);
        } catch (IllegalArgumentException e) {
            code = RoleCode.ADMINISTRATOR;
        }
        return RoleEntity.builder()
            .code(code)
            .build();
    }

    /**
     * Convenience method for creating a blocked user.
     */
    public static UserEntity aBlockedUser() {
        return aUser().withStatus(UserStatus.BLOCKED).build();
    }

    /**
     * Convenience method for creating a user pending email verification.
     */
    public static UserEntity aUserPendingEmailVerification() {
        return aUser().withStatus(UserStatus.PENDING_EMAIL_VERIFICATION).build();
    }

    /**
     * Convenience method for creating a deleted user.
     */
    public static UserEntity aDeletedUser() {
        return aUser().withStatus(UserStatus.DELETED).build();
    }

    /**
     * Convenience method for creating an admin user.
     */
    public static UserEntity anAdmin() {
        return aUser().withRole("ADMINISTRATOR").build();
    }

    /**
     * Convenience method for creating a bootstrap admin.
     */
    public static UserEntity aBootstrapAdmin() {
        return aUser()
            .withRole("ADMINISTRATOR")
            .withStatus(UserStatus.ACTIVE)
            .withMustChangePassword(true)
            .withBootstrapAccount(true)
            .build();
    }

    /**
     * Convenience method for creating a student user.
     */
    public static UserEntity aStudent() {
        return aUser().withRole("STUDENT").build();
    }

    /**
     * Convenience method for creating a teacher user.
     */
    public static UserEntity aTeacher() {
        return aUser().withRole("TEACHER").build();
    }
}
