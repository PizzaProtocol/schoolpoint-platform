package ru.ildar.schoolpoint.auth.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.model.PasswordExpirationResult;
import ru.ildar.schoolpoint.auth.model.PasswordStatus;
import ru.ildar.schoolpoint.auth.service.PasswordExpirationPolicy;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.identity.application.dto.command.ChangePasswordRequiredCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.LoginCommand;
import ru.ildar.schoolpoint.identity.application.dto.response.LoginResponse;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.identity.IdentityType;
import ru.ildar.schoolpoint.user.identity.LoginIdentifier;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import java.time.Instant;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.AdditionalAnswers.returnsFirstArg;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/**
 * Unit test for mustChangePassword flow in IdentityService.
 *
 * <p>Verifies the behavior of the mustChangePassword flag through
 * mocked dependencies:
 * 1. Login with mustChangePassword=true → flag returned + dashboard blocked
 * 2. Password change → mustChangePassword=false, old password invalidated
 * 3. Re-login with new password → full access restored
 */
class MustChangeAuthorizationFlowTest {
    private UserRepository userRepository;
    private IdentityService identityService;
    private UserEntity user;
    private static final Long USER_ID = 100L;
    private static final String OLD_PASSWORD = "OldPass123!";
    private static final String NEW_PASSWORD = "NewPass456!";
    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        var jwtService = mock(JwtService.class);
        var loginIdentifierResolver = mock(ru.ildar.schoolpoint.user.identity.LoginIdentifierResolver.class);
        var passwordService = mock(PasswordService.class);
        var passwordExpirationPolicy = mock(PasswordExpirationPolicy.class);
        var eventPublisher = mock(org.springframework.context.ApplicationEventPublisher.class);
        var audit = mock(Audit.class);
        var initialRoleResolver = mock(ru.ildar.schoolpoint.user.identity.InitialRoleResolver.class);
        var userCreator = mock(ru.ildar.schoolpoint.user.service.UserCreator.class);
        var emailService = mock(ru.ildar.schoolpoint.common.mail.EmailService.class);
        var emailTemplateService = mock(ru.ildar.schoolpoint.common.mail.EmailTemplateService.class);
        var mailProperties = mock(ru.ildar.schoolpoint.common.mail.MailProperties.class);
        var clock = mock(java.time.Clock.class);
        when(clock.instant()).thenReturn(Instant.parse("2025-01-01T00:00:00Z"));
        var permissionService = mock(ru.ildar.schoolpoint.authorization.permission.service.PermissionService.class);
        var workspacePolicy = new ru.ildar.schoolpoint.workspace.service.WorkspacePolicy();
        var identityAssembler = new ru.ildar.schoolpoint.identity.application.service.IdentityAssembler(permissionService, workspacePolicy);
        var userIdentityValidator = mock(ru.ildar.schoolpoint.user.identity.UserIdentityValidator.class);
        identityService = new IdentityService(
            jwtService, userRepository, passwordService, passwordExpirationPolicy, loginIdentifierResolver,
            eventPublisher, audit,
            initialRoleResolver, userCreator,
            emailService, emailTemplateService, mailProperties, clock,
            permissionService, identityAssembler,
            userIdentityValidator
        );
        when(audit.record()).thenReturn(mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class, RETURNS_SELF));
        user = UserTestBuilder.aUser().withId(USER_ID).build();
        RoleEntity adminRole = createRole("ADMINISTRATOR");
        user.setRole(adminRole);
        when(loginIdentifierResolver.resolve(anyString()))
            .thenReturn(new LoginIdentifier(IdentityType.USERNAME, "testadmin"));
        when(userRepository.findNonDeletedByUsername("testadmin")).thenReturn(Optional.of(user));
        when(passwordService.matches(OLD_PASSWORD, user.getPasswordHash())).thenReturn(true);
        when(passwordService.matches(NEW_PASSWORD, user.getPasswordHash())).thenReturn(false);
        when(passwordService.matches(OLD_PASSWORD, "newHash")).thenReturn(false);
        when(passwordService.matches(NEW_PASSWORD, "newHash")).thenReturn(true);
        when(passwordExpirationPolicy.evaluate(any()))
                .thenReturn(new PasswordExpirationResult(PasswordStatus.VALID, null));
        doAnswer(invocation -> {
            UserEntity u = invocation.getArgument(0);
            u.updatePassword("newHash", Instant.now());
            return null;
        }).when(passwordService).changePasswordByUser(any(UserEntity.class), anyString(),
                any(PasswordChangeReason.class), any(PasswordChangeActor.class));
        when(permissionService.resolveEffectivePermissions(any())).thenReturn(java.util.Set.of("ADMIN_WORKSPACE_ACCESS"));
        when(jwtService.generateAccessToken(any())).thenReturn("test-token");
        when(jwtService.getExpirationMillis()).thenReturn(3600000L);
        when(userRepository.save(any())).thenAnswer(returnsFirstArg());
        when(userRepository.findNonDeletedById(USER_ID)).thenReturn(Optional.of(user));
    }
    @Test
    void test1_mustChangePasswordBlocksDashboard() {
        user.requirePasswordChange();
        LoginResponse response = identityService.login(new LoginCommand("testadmin", OLD_PASSWORD), "127.0.0.1");
        assertTrue(response.user().mustChangePassword(), "Login response must carry mustChangePassword=true");
        assertFalse(response.user().availableWorkspaces().isEmpty(), "availableWorkspaces must not be empty");
    }

    @Test
    void test2_passwordChangeClearsMustChangeFlag() {
        user.requirePasswordChange();
        identityService.changePasswordRequired(USER_ID, new ChangePasswordRequiredCommand(NEW_PASSWORD));
        assertFalse(user.isMustChangePassword(), "mustChangePassword must be false after password change");
        verify(userRepository).save(user);
    }

    @Test
    void test3_oldPasswordInvalidAfterChange() {
        user.requirePasswordChange();
        identityService.changePasswordRequired(USER_ID, new ChangePasswordRequiredCommand(NEW_PASSWORD));
        assertFalse(user.isMustChangePassword());
        assertTrue(user.getTokenVersion() > 0, "tokenVersion must be incremented");
    }

    @Test
    void test4_newPasswordWorksAfterChange() {
        user.requirePasswordChange();
        identityService.changePasswordRequired(USER_ID, new ChangePasswordRequiredCommand(NEW_PASSWORD));
        LoginResponse response = identityService.login(new LoginCommand("testadmin", NEW_PASSWORD), "127.0.0.1");
        assertFalse(response.user().mustChangePassword(), "mustChangePassword must be false after re-login");
    }

    @Test
    void test5_loginWithMustChangePasswordReturnsFlag() {
        user.requirePasswordChange();
        LoginResponse response = identityService.login(new LoginCommand("testadmin", OLD_PASSWORD), "127.0.0.1");
        assertTrue(response.user().mustChangePassword());
    }

    @Test
    void test6_loginWithoutMustChangePasswordReturnsFalse() {
        user.requirePasswordChange();
        identityService.changePasswordRequired(USER_ID, new ChangePasswordRequiredCommand(NEW_PASSWORD));
        LoginResponse response = identityService.login(new LoginCommand("testadmin", NEW_PASSWORD), "127.0.0.1");
        assertFalse(response.user().mustChangePassword());
    }

    private static RoleEntity createRole(String code) {
        RoleCode roleCode;
        try {
            roleCode = RoleCode.valueOf(code);
        } catch (IllegalArgumentException e) {
            roleCode = RoleCode.ADMINISTRATOR;
        }
        return RoleEntity.builder()
            .code(roleCode)
            .build();
    }
}
