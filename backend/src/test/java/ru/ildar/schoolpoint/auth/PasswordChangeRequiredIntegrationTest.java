package ru.ildar.schoolpoint.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.identity.application.dto.command.ChangePasswordRequiredCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.ChangePasswordCommand;
import ru.ildar.schoolpoint.auth.security.JwtAuthenticationException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import ru.ildar.schoolpoint.user.dto.ChangePasswordRequest;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for mandatory password change functionality.
 *
 * <p>Tests the complete flow:
 * <ul>
 *   <li>Bootstrap admin created with mustChangePassword = true</li>
 *   <li>Authentication succeeds but access is blocked for non-password-change operations</li>
 *   <li>Password change operation is allowed</li>
 *   <li>Password change resets mustChangePassword to false</li>
 *   <li>After password change, full access is restored</li>
 * </ul>
 */
public class PasswordChangeRequiredIntegrationTest extends BaseIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserFactory userFactory;

    @Autowired
    private ObjectMapper objectMapper;

    private UserEntity testUser;
    private String jwtToken;

    @BeforeEach
    void setUp() {
        // Create a user with mustChangePassword = true
        CreateUserCommand command = new CreateUserCommand(
                "testuser",
                "testuser@schoolpoint.local",
                passwordEncoder.encode("OldPassword123!"),
                "Test User",
                null,
                null
        );
        UserCreationPolicy policy = UserCreationPolicy.bootstrapAdmin();
        UserCreationSpec spec = new UserCreationSpec(
                command.username(),
                command.email(),
                command.passwordHash(),
                command.displayName(),
                command.gender(),
                command.avatarUrl()
        );
        testUser = userFactory.create(spec, policy);
        testUser = userRepository.save(testUser);

        jwtToken = jwtService.generateAccessToken(testUser);
    }

    @AfterEach
    void cleanup() {
        userRepository.deleteAll();
    }

    @Test
    void userWithMustChangePassword_cannotAccessProtectedEndpoints() throws Exception {
        // Act & Assert - try to access /api/v1/courses
        mockMvc.perform(get("/api/v1/courses")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void userWithMustChangePassword_canChangePassword() throws Exception {
        // Arrange
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPassword123!",
                "NewPassword456!"
        );

        // Act & Assert - password change should succeed
        mockMvc.perform(post("/api/v1/auth/password/change")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Verify mustChangePassword was reset to false
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.isMustChangePassword()).isFalse();
    }

    @Test
    void userWithMustChangePassword_canChangePasswordViaRequiredEndpoint() throws Exception {
        // Arrange - use ChangePasswordRequiredCommand (no currentPassword required)
        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                "NewPassword456!"
        );

        // Act & Assert - password change via /api/v1/auth/change-password-required should succeed
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Verify mustChangePassword was reset to false
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.isMustChangePassword()).isFalse();
    }

    @Test
    void requiredPasswordChange_emptyPassword_returns400() throws Exception {
        // Arrange - empty password
        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                ""
        );

        // Act & Assert - should return 400 Bad Request
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());

        // Verify mustChangePassword is still true
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.isMustChangePassword()).isTrue();
    }

    @Test
    void requiredPasswordChange_weakPassword_returns400() throws Exception {
        // Arrange - weak password (doesn't meet policy: needs uppercase, lowercase, digit, special char)
        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                "weak"
        );

        // Act & Assert - should return 400 Bad Request
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());

        // Verify mustChangePassword is still true
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.isMustChangePassword()).isTrue();
    }

    @Test
    void requiredPasswordChange_success_setsMustChangePasswordFalse() throws Exception {
        // Arrange
        Long originalTokenVersion = testUser.getTokenVersion();
        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                "NewPassword456!"
        );

        // Act
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Assert - mustChangePassword is false
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.isMustChangePassword()).isFalse();
    }

    @Test
    void requiredPasswordChange_success_incrementsTokenVersion() throws Exception {
        // Arrange
        Long originalTokenVersion = testUser.getTokenVersion();
        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                "NewPassword456!"
        );

        // Act
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Assert - tokenVersion incremented
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.getTokenVersion()).isEqualTo(originalTokenVersion + 1);
    }

    @Test
    void requiredPasswordChange_oldJwtIsRejected() throws Exception {
        // Arrange
        String oldToken = jwtToken;
        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                "NewPassword456!"
        );

        // Act - change password via required endpoint
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + oldToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Assert - old JWT is rejected
        // Password change increments tokenVersion.
        // The old JWT contains a stale tokenVersion claim.
        // Authentication must fail because the persisted tokenVersion
        // no longer matches the JWT tokenVersion.
        assertThatThrownBy(() ->
                mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + oldToken))
        ).isInstanceOf(JwtAuthenticationException.class);
    }

    @Test
    void userWithMustChangePassword_cannotAccessCourses() throws Exception {
        // Act & Assert - try to access /api/v1/courses
        mockMvc.perform(get("/api/v1/courses")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void userWithMustChangePassword_cannotAccessAdminEndpoints() throws Exception {
        // Act & Assert - try to access /api/v1/admin/staff/stats
        mockMvc.perform(get("/api/v1/admin/staff/stats")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void afterPasswordChange_userHasFullAccess() throws Exception {
        // Arrange - change password
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPassword123!",
                "NewPassword456!"
        );

        mockMvc.perform(post("/api/v1/auth/password/change")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Generate new token with updated user state
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        String newJwtToken = jwtService.generateAccessToken(updatedUser);

        // Act & Assert - now can access protected endpoints
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + newJwtToken))
                .andExpect(status().isOk());
    }

    @Test
    void userWithoutMustChangePassword_hasFullAccess() throws Exception {
        // Arrange - create user with mustChangePassword = false
        CreateUserCommand normalCommand = new CreateUserCommand(
                "normaluser",
                "normaluser@schoolpoint.local",
                passwordEncoder.encode("Password123!"),
                "Normal User",
                null,
                null
        );
        UserCreationPolicy normalPolicy = UserCreationPolicy.activeUser();
        UserCreationSpec normalSpec = new UserCreationSpec(
                normalCommand.username(),
                normalCommand.email(),
                normalCommand.passwordHash(),
                normalCommand.displayName(),
                normalCommand.gender(),
                normalCommand.avatarUrl()
        );
        UserEntity normalUser = userFactory.create(normalSpec, normalPolicy);
        normalUser = userRepository.save(normalUser);

        String token = jwtService.generateAccessToken(normalUser);

        // Act & Assert - can access protected endpoints
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void passwordChange_incrementsTokenVersion() throws Exception {
        // Arrange
        Long originalTokenVersion = testUser.getTokenVersion();

        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPassword123!",
                "NewPassword456!"
        );

        // Act
        mockMvc.perform(post("/api/v1/auth/password/change")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Assert
        UserEntity updatedUser = userRepository.findById(testUser.getId()).orElseThrow();
        assertThat(updatedUser.getTokenVersion()).isEqualTo(originalTokenVersion + 1);
    }

    @Test
    void passwordChange_withIncorrectCurrentPassword_fails() throws Exception {
        // Arrange - make sure user is not in mustChangePassword state, and issue matching token
        testUser.updatePassword(passwordEncoder.encode("OldPassword123!"), java.time.Instant.now());
        testUser = userRepository.save(testUser);
        String freshToken = jwtService.generateAccessToken(testUser);

        ChangePasswordCommand request = new ChangePasswordCommand(
                "WrongPassword123!",
                "NewPassword456!"
        );

        // Act & Assert
        mockMvc.perform(post("/api/v1/auth/password/change")
                        .header("Authorization", "Bearer " + freshToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void bootstrapAdmin_hasMustChangePasswordTrue() {
        // Arrange - create bootstrap admin via factory
        CreateUserCommand bootstrapCommand = new CreateUserCommand(
                "bootstrapadmin",
                "bootstrap@schoolpoint.local",
                passwordEncoder.encode("BootstrapPassword123!"),
                "Bootstrap Admin",
                null,
                null
        );
        UserCreationPolicy bootstrapPolicy = UserCreationPolicy.bootstrapAdmin();
        UserCreationSpec bootstrapSpec = new UserCreationSpec(
                bootstrapCommand.username(),
                bootstrapCommand.email(),
                bootstrapCommand.passwordHash(),
                bootstrapCommand.displayName(),
                bootstrapCommand.gender(),
                bootstrapCommand.avatarUrl()
        );
        UserEntity bootstrapAdmin = userFactory.create(bootstrapSpec, bootstrapPolicy);

        // Assert
        assertThat(bootstrapAdmin.isMustChangePassword()).isTrue();
        assertThat(bootstrapAdmin.isBootstrapAccount()).isTrue();
    }

    @Test
    void regularUserFactoryCreate_hasMustChangePasswordFalse() {
        // Arrange - create regular user via factory
        CreateUserCommand regularCommand = new CreateUserCommand(
                "regularuser",
                "regular@schoolpoint.local",
                passwordEncoder.encode("Password123!"),
                "Regular User",
                null,
                null
        );
        UserCreationPolicy regularPolicy = UserCreationPolicy.activeUser();
        UserCreationSpec regularSpec = new UserCreationSpec(
                regularCommand.username(),
                regularCommand.email(),
                regularCommand.passwordHash(),
                regularCommand.displayName(),
                regularCommand.gender(),
                regularCommand.avatarUrl()
        );
        UserEntity regularUser = userFactory.create(regularSpec, regularPolicy);

        // Assert
        assertThat(regularUser.isMustChangePassword()).isFalse();
        assertThat(regularUser.isBootstrapAccount()).isFalse();
    }

    @Test
    void oldJwtIsRejectedAfterPasswordChange() throws Exception {
        // Arrange
        String oldToken = jwtToken;

        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPassword123!",
                "NewPassword456!"
        );

        // Act - change password
        mockMvc.perform(post("/api/v1/auth/password/change")
                        .header("Authorization", "Bearer " + oldToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        // Assert - old JWT is rejected
        // Password change increments tokenVersion.
        // The old JWT contains a stale tokenVersion claim.
        // Authentication must fail because the persisted tokenVersion
        // no longer matches the JWT tokenVersion.
        //
        // This verifies immediate session invalidation after password change.
        assertThatThrownBy(() ->
                mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + oldToken))
        ).isInstanceOf(JwtAuthenticationException.class);
    }

    @Test
    void userWithoutMustChangePassword_cannotUseRequiredEndpoint() throws Exception {
        // Arrange - create user with mustChangePassword = false
        CreateUserCommand normalCommand = new CreateUserCommand(
                "normaluser2",
                "normaluser2@schoolpoint.local",
                passwordEncoder.encode("Password123!"),
                "Normal User 2",
                null,
                null
        );
        UserCreationPolicy normalPolicy = UserCreationPolicy.activeUser();
        UserCreationSpec normalSpec = new UserCreationSpec(
                normalCommand.username(),
                normalCommand.email(),
                normalCommand.passwordHash(),
                normalCommand.displayName(),
                normalCommand.gender(),
                normalCommand.avatarUrl()
        );
        UserEntity normalUser = userFactory.create(normalSpec, normalPolicy);
        normalUser = userRepository.save(normalUser);

        String token = jwtService.generateAccessToken(normalUser);

        ChangePasswordRequiredCommand request = new ChangePasswordRequiredCommand(
                "NewPassword456!"
        );

        // Act & Assert - mandatory endpoint should reject user without mustChangePassword
        mockMvc.perform(post("/api/v1/auth/change-password-required")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }
}
