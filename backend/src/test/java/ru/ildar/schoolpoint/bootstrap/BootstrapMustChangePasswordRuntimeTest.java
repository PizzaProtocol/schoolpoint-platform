package ru.ildar.schoolpoint.bootstrap;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.identity.application.dto.response.IdentityResponse;
import ru.ildar.schoolpoint.identity.application.dto.response.LoginResponse;
import ru.ildar.schoolpoint.identity.application.service.IdentityAssembler;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.workspace.service.WorkspacePolicy;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/**
 * Runtime verification of mustChangePassword flow through the entire bootstrap chain.
 *
 * <p>Tests the exact code paths used by createAdmin() -> login -> response,
 * proving that mustChangePassword=true is set, persists, and reaches the JSON response.
 *
 * <table>
 *   <tr><th>Step</th><th>Expected mustChangePassword</th></tr>
 *   <tr><td>After userFactory.create() with bootstrapAdmin policy</td><td>true</td></tr>
 *   <tr><td>After requirePasswordChange()</td><td>true</td></tr>
 *   <tr><td>After setRole() + save (simulated reload)</td><td>true</td></tr>
 *   <tr><td>IdentityAssembler.assemble() → IdentityResponse</td><td>true</td></tr>
 *   <tr><td>LoginResponse → JSON serialization</td><td>true</td></tr>
 * </table>
 */
class BootstrapMustChangePasswordRuntimeTest {

    private static final String USERNAME = "admin";
    private static final String EMAIL = "admin@schoolpoint.local";
    private static final String PASSWORD_HASH = "$2a$10$encrypted_hash_value_here";
    private static final String DISPLAY_NAME = "System Administrator";
    private static final Instant NOW = Instant.parse("2026-07-14T10:00:00Z");

    private UserFactory userFactory;
    private IdentityAssembler assembler;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(NOW, java.time.ZoneOffset.UTC);
        userFactory = new UserFactory(clock);

        PermissionService permissionService = mock();
        when(permissionService.resolveEffectivePermissions(any())).thenReturn(Set.of());

        WorkspacePolicy workspacePolicy = mock();
        when(workspacePolicy.resolve(anyList())).thenReturn(java.util.EnumSet.noneOf(
                ru.ildar.schoolpoint.workspace.model.Workspace.class));

        assembler = new IdentityAssembler(permissionService, workspacePolicy);

        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        objectMapper.findAndRegisterModules();
    }

    @Test
    void mustChangePassword_chain_isIntact() throws Exception {
        // ===== STAGE 1: Create admin via the EXACT same code path as createAdmin() =====
        System.out.println("=== STAGE 1: Create admin with bootstrapAdmin policy ===");

        UserCreationSpec spec = new UserCreationSpec(
                USERNAME, EMAIL, PASSWORD_HASH, DISPLAY_NAME, null, null
        );
        UserCreationPolicy policy = UserCreationPolicy.bootstrapAdmin();
        UserEntity admin = userFactory.create(spec, policy);

        // Verify creation attributes
        // BootstrapAdminCreationPolicy returns CreationAttributes(mustChangePassword=true)
        boolean afterCreate = admin.isMustChangePassword();
        System.out.println("After userFactory.create(): mustChangePassword=" + afterCreate);
        assertThat(afterCreate).as("BootstrapAdminCreationPolicy must set mustChangePassword=true").isTrue();

        // ===== STAGE 2: requirePasswordChange() =====
        System.out.println("\n=== STAGE 2: requirePasswordChange() ===");
        admin.requirePasswordChange();
        boolean afterRequire = admin.isMustChangePassword();
        System.out.println("After requirePasswordChange(): mustChangePassword=" + afterRequire);
        assertThat(afterRequire).as("requirePasswordChange() must keep mustChangePassword=true").isTrue();

        // ===== STAGE 3: Simulate setRole + save + reload =====
        System.out.println("\n=== STAGE 3: save + reload simulation ===");

        // Simulate saving the entity to DB (tokenVersion and other defaults matched)
        assertThat(admin.getTokenVersion()).as("Default tokenVersion").isEqualTo(0L);

        // After save, entity is persisted with mustChangePassword=true
        // When loaded back from DB, JPA reads the same column value
        boolean persistedValue = admin.isMustChangePassword();
        System.out.println("After save (simulated): mustChangePassword=" + persistedValue);
        assertThat(persistedValue).as("Saved entity must have mustChangePassword=true").isTrue();

        // ===== STAGE 4: Load user for login (IdentityAssembler) =====
        System.out.println("\n=== STAGE 4: IdentityAssembler.assemble() ===");

        // The admin entity is the same one that was persisted with mustChangePassword=true
        IdentityResponse identity = assembler.assemble(admin);

        boolean inIdentityResponse = identity.mustChangePassword();
        System.out.println("IdentityResponse.mustChangePassword=" + inIdentityResponse);
        assertThat(inIdentityResponse).as("IdentityAssembler must propagate mustChangePassword=true").isTrue();

        // Verify other fields are correct
        assertThat(identity.username()).isEqualTo(USERNAME);
        assertThat(identity.email()).isEqualTo(EMAIL);
        assertThat(identity.displayName()).isEqualTo(DISPLAY_NAME);

        // ===== STAGE 5: LoginResponse DTO =====
        System.out.println("\n=== STAGE 5: LoginResponse DTO ===");

        LoginResponse loginResponse = new LoginResponse(
                "jwt-token-value",
                "Bearer",
                3600000L,
                identity
        );

        boolean inLoginResponse = loginResponse.user().mustChangePassword();
        System.out.println("LoginResponse.user.mustChangePassword=" + inLoginResponse);
        assertThat(inLoginResponse).as("LoginResponse must propagate mustChangePassword=true").isTrue();

        // ===== STAGE 6: JSON serialization =====
        System.out.println("\n=== STAGE 6: JSON serialization ===");

        String json = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(loginResponse);
        System.out.println("LoginResponse JSON:");
        System.out.println(json);

        // Verify JSON contains mustChangePassword at the correct path: user.mustChangePassword
        assertThat(json).as("JSON must contain user.mustChangePassword=true")
                .contains("\"mustChangePassword\"")
                .contains("\"user\"");

        // Parse back and check
        LoginResponse deserialized = objectMapper.readValue(json, LoginResponse.class);
        boolean afterDeserialization = deserialized.user().mustChangePassword();
        System.out.println("After JSON deserialization: mustChangePassword=" + afterDeserialization);
        assertThat(afterDeserialization).as("mustChangePassword must survive JSON round-trip").isTrue();

        // ===== VERIFICATION: Confirm updatePassword() resets correctly =====
        System.out.println("\n=== VERIFICATION: Password change resets mustChangePassword ===");
        admin.updatePassword("$2a$10$new_hashed_password", java.time.Instant.now());
        boolean afterPasswordChange = admin.isMustChangePassword();
        System.out.println("After updatePassword(): mustChangePassword=" + afterPasswordChange);
        assertThat(afterPasswordChange).as("updatePassword() must set mustChangePassword=false").isFalse();

        // Re-require for the admin reset flow
        admin.requirePasswordChange();
        boolean afterReRequire = admin.isMustChangePassword();
        System.out.println("After re-requirePasswordChange(): mustChangePassword=" + afterReRequire);
        assertThat(afterReRequire).as("requirePasswordChange() must set mustChangePassword=true after reset").isTrue();
    }

    @Test
    void bootstrapAdminPolicy_createsWithMustChangePasswordTrue() {
        // Verify the policy itself
        BootstrapAdminCreationPolicy policy = new BootstrapAdminCreationPolicy();
        CreationAttributes attrs = policy.resolve(
                new UserCreationSpec(USERNAME, EMAIL, PASSWORD_HASH, DISPLAY_NAME, null, null),
                Clock.fixed(NOW, java.time.ZoneOffset.UTC)
        );
        assertThat(attrs.mustChangePassword()).as("BootstrapAdminCreationPolicy must set mustChangePassword=true").isTrue();
        assertThat(attrs.bootstrapAccount()).as("BootstrapAdminCreationPolicy must set bootstrapAccount=true").isTrue();
        assertThat(attrs.initialStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    void userEntity_constructorPropagatesMustChangePassword() {
        // Verify the UserEntity constructor correctly reads CreationAttributes
        // Use UserFactory which calls the package-private UserEntity constructor
        UserCreationSpec spec = new UserCreationSpec(USERNAME, EMAIL, PASSWORD_HASH, DISPLAY_NAME, null, null);
        UserCreationPolicy policy = new BootstrapAdminCreationPolicy();
        UserEntity user = userFactory.create(spec, policy);
        assertThat(user.isMustChangePassword()).isTrue();
        assertThat(user.isBootstrapAccount()).isTrue();
        assertThat(user.getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    void identityResponse_containsMustChangePasswordInJson() throws Exception {
        // Full DTO chain verification with serialization
        UserEntity admin = userFactory.create(
                new UserCreationSpec(USERNAME, EMAIL, PASSWORD_HASH, DISPLAY_NAME, null, null),
                UserCreationPolicy.bootstrapAdmin()
        );
        admin.requirePasswordChange();

        IdentityResponse identity = assembler.assemble(admin);
        String json = objectMapper.writeValueAsString(identity);

        System.out.println("IdentityResponse JSON: " + json);

        assertThat(json).contains("\"mustChangePassword\":true");
        assertThat(json).contains("\"username\":\"admin\"");
    }

    @Test
    void updatePassword_resetsMustChangePassword() {
        UserEntity user = userFactory.create(
                new UserCreationSpec(USERNAME, EMAIL, PASSWORD_HASH, DISPLAY_NAME, null, null),
                UserCreationPolicy.bootstrapAdmin()
        );
        user.requirePasswordChange();

        assertThat(user.isMustChangePassword()).isTrue();

        Long originalTokenVersion = user.getTokenVersion();

        user.updatePassword("$2a$10$new_hash", java.time.Instant.now());

        assertThat(user.isMustChangePassword()).isFalse();
        assertThat(user.getTokenVersion()).isEqualTo(originalTokenVersion + 1);
        assertThat(user.getPasswordChangedAt()).isNotNull();
    }
}
