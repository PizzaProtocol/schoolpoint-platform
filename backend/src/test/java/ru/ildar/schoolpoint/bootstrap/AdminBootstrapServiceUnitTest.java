package ru.ildar.schoolpoint.bootstrap;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.env.Environment;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminBootstrapServiceUnitTest {

    private static final String USERNAME = "testadmin";
    private static final String PASSWORD = "TestPassword123!";

    @Mock private UserRepository userRepository;
    @Mock private PasswordService passwordService;
    @Mock private UserFactory userFactory;
    @Mock private RoleRepository roleRepository;
    @Mock private UserPreferenceService userPreferenceService;
    @Mock private RolePermissionAssignmentService rolePermissionAssignmentService;
    @Mock private Environment environment;

    private AdminBootstrapService adminBootstrapService;

    @BeforeEach
    void setUp() {
        AdminProperties enabledProps = new AdminProperties(
            USERNAME, "testadmin@schoolpoint.local", PASSWORD,
            "Test Administrator", true, true, true
        );
        adminBootstrapService = new AdminBootstrapService(
            userRepository, passwordService, enabledProps,
            userFactory, roleRepository,
            userPreferenceService, rolePermissionAssignmentService,
            environment
        );
        // Default: no active profiles (simulates non-profile-specific runtime)
        when(environment.getActiveProfiles()).thenReturn(new String[0]);
    }

    private void mockSystemAdminCount(long count) {
        lenient().when(userRepository.countByRoleCodeAndStatusNot(
                eq(RoleCode.SYSTEM_ADMIN), eq(UserStatus.DELETED)))
                .thenReturn(count);
    }

    private UserEntity mockCreateAdmin() {
        lenient().when(passwordService.createPasswordHash(PASSWORD)).thenReturn("encoded");
        lenient().when(passwordService.matches(any(), any())).thenReturn(true);
        UserEntity mockAdmin = mock(UserEntity.class);
        lenient().when(userFactory.create(any(UserCreationSpec.class), any(UserCreationPolicy.class)))
                .thenReturn(mockAdmin);
        lenient().when(userRepository.save(any(UserEntity.class))).thenReturn(mockAdmin);
        return mockAdmin;
    }

    @Test
    void synchronize_whenAdminExists_skips() {
        mockSystemAdminCount(1);
        UserEntity existingAdmin = mock(UserEntity.class);
        RoleEntity adminRole = mock(RoleEntity.class);
        when(adminRole.getCode()).thenReturn(RoleCode.SYSTEM_ADMIN);
        when(existingAdmin.getRole()).thenReturn(adminRole);
        when(existingAdmin.isMustChangePassword()).thenReturn(true);
        when(userRepository.findNonDeletedByUsername(USERNAME))
                .thenReturn(Optional.of(existingAdmin));

        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);
        verify(userRepository, never()).save(any());
        verify(rolePermissionAssignmentService, never()).assignAllPermissions(any());
    }

    @Test
    void synchronize_whenMultipleAdminsExist_throwsException() {
        mockSystemAdminCount(3);

        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Multiple SYSTEM_ADMIN accounts detected");

        verify(userRepository, never()).save(any());
        verify(rolePermissionAssignmentService, never()).assignAllPermissions(any());
    }

    @Test
    void synchronize_whenEnabledAndNoAdmin_createsAdmin() {
        mockSystemAdminCount(0);
        UserEntity mockAdmin = mockCreateAdmin();
        RoleEntity mockRole = mock(RoleEntity.class);
        lenient().when(mockAdmin.getRole()).thenReturn(mockRole);
        lenient().when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN))
                .thenReturn(Optional.of(mockRole));

        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.CREATED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_CREATED);
        verify(userFactory).create(any(UserCreationSpec.class), any(UserCreationPolicy.class));
        verify(userRepository).save(any(UserEntity.class));
        verify(rolePermissionAssignmentService).assignAllPermissions(mockRole);
    }

    @Test
    void synchronize_whenAdminExists_callsUpdateExistingAdmin() {
        // Версия 1 — админ найден по username, updateExistingAdmin() выполняется
        // и находит, что mustChangePassword уже true, ничего не меняет
        mockSystemAdminCount(1);

        UserEntity existingAdmin = mock(UserEntity.class);
        RoleEntity adminRole = mock(RoleEntity.class);
        lenient().when(adminRole.getCode()).thenReturn(RoleCode.SYSTEM_ADMIN);
        lenient().when(existingAdmin.getRole()).thenReturn(adminRole);
        when(existingAdmin.isMustChangePassword()).thenReturn(true);

        when(userRepository.findNonDeletedByUsername(USERNAME))
                .thenReturn(Optional.of(existingAdmin));

        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);
        verify(userRepository, atLeastOnce()).findNonDeletedByUsername(USERNAME);
        verify(userRepository, never()).save(any());
    }

    @Test
    void synchronize_whenAdminExistsWithBootstrapPassword_preservesPasswordState() {
        // SECURITY CONTRACT: bootstrap must never call requirePasswordChange()
        // (or any password mutation) on an existing admin — not even when the
        // configured password matches the current hash. Credential state is
        // owned exclusively by PasswordWorkflowService.
        mockSystemAdminCount(1);

        UserEntity existingAdmin = mock(UserEntity.class);
        RoleEntity adminRole = mock(RoleEntity.class);
        when(adminRole.getCode()).thenReturn(RoleCode.SYSTEM_ADMIN);
        when(existingAdmin.getRole()).thenReturn(adminRole);
        when(existingAdmin.isMustChangePassword()).thenReturn(false);
        when(userRepository.findNonDeletedByUsername(USERNAME))
                .thenReturn(Optional.of(existingAdmin));

        AdminSynchronizationResult result = adminBootstrapService.synchronize();

        assertThat(result.status()).isEqualTo(AdminSynchronizationStatus.SKIPPED);
        assertThat(result.code()).isEqualTo(AdminSynchronizationCode.ADMIN_SYNC_SKIPPED);
        verify(passwordService, never()).requirePasswordChange(any(), any(), any());
        verify(passwordService, never()).changePasswordByUser(any(), any(), any(), any());
        verify(passwordService, never()).adminResetPassword(any(), any(), any(), anyBoolean(), any());
        verify(passwordService, never()).activatePassword(any(), any(), any());
        verify(passwordService, never()).markPasswordExpired(any(), any());
        verify(userRepository, never()).save(any());
    }

    @Test
    void synchronize_whenAdminRoleMissing_throwsIllegalState() {
        mockSystemAdminCount(0);
        mockCreateAdmin();
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> adminBootstrapService.synchronize())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("SYSTEM_ADMIN role missing");
    }

}
