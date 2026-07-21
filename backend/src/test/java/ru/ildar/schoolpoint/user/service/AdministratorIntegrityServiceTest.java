package ru.ildar.schoolpoint.user.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.exception.AdministratorMissingException;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdministratorIntegrityServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    private AdministratorIntegrityService service;

    private static final RoleEntity SYSTEM_ADMIN_ROLE = RoleEntity.builder()
        .code(RoleCode.SYSTEM_ADMIN)
        .build();

    @BeforeEach
    void setUp() {
        service = new AdministratorIntegrityService(userRepository, roleRepository);
    }

    private void allowSystemAdminLock() {
        when(roleRepository.findByCodeForUpdate(RoleCode.SYSTEM_ADMIN))
            .thenReturn(Optional.of(SYSTEM_ADMIN_ROLE));
    }

    // ========== systemAdminExists() ==========

    @Test
    void systemAdminExists_withSystemAdmin_returnsTrue() {
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(1L);

        assertTrue(service.systemAdminExists());
    }

    @Test
    void systemAdminExists_withNoSystemAdmin_returnsFalse() {
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(0L);

        assertFalse(service.systemAdminExists());
    }

    // ========== countSystemAdmins() ==========

    @Test
    void countSystemAdmins_returnsCorrectCount() {
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(3L);

        assertEquals(3L, service.countSystemAdmins());
    }

    // ========== ensureSystemAdminExists() ==========

    @Test
    void ensureSystemAdminExists_withSystemAdmin_succeeds() {
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(2L);

        assertDoesNotThrow(() -> service.ensureSystemAdminExists());
    }

    @Test
    void ensureSystemAdminExists_withNoSystemAdmin_throwsException() {
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(0L);

        AdministratorMissingException ex = assertThrows(
                AdministratorMissingException.class,
                () -> service.ensureSystemAdminExists()
        );

        assertEquals("ADMINISTRATOR_MISSING", ex.getCode());
    }

    // ========== ensureSystemAdminCanBeDeleted() — SYSTEM_ADMIN ==========

    @Test
    void ensureSystemAdminCanBeDeleted_systemAdminWithMultiple_allowed() {
        allowSystemAdminLock();
        UserEntity admin = createTestUser(RoleCode.SYSTEM_ADMIN);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(2L);

        assertDoesNotThrow(() -> service.ensureSystemAdminCanBeDeleted(admin));
    }

    @Test
    void ensureSystemAdminCanBeDeleted_lastSystemAdmin_throwsException() {
        allowSystemAdminLock();
        UserEntity lastAdmin = createTestUser(RoleCode.SYSTEM_ADMIN);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(1L);

        CannotDeleteLastSystemAdminException ex = assertThrows(
                CannotDeleteLastSystemAdminException.class,
                () -> service.ensureSystemAdminCanBeDeleted(lastAdmin)
        );

        assertEquals("CANNOT_DELETE_LAST_SYSTEM_ADMIN", ex.getCode());
    }

    // ========== ensureSystemAdminCanBeDeleted() — ADMINISTRATOR (always allowed) ==========

    @Test
    void ensureSystemAdminCanBeDeleted_administrator_allowed() {
        UserEntity admin = createTestUser(RoleCode.ADMINISTRATOR);

        assertDoesNotThrow(() -> service.ensureSystemAdminCanBeDeleted(admin));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    // ========== ensureSystemAdminCanBeDeleted() — non-admin ==========

    @Test
    void ensureSystemAdminCanBeDeleted_regularUser_allowed() {
        UserEntity user = createTestUser(RoleCode.STUDENT);

        assertDoesNotThrow(() -> service.ensureSystemAdminCanBeDeleted(user));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    @Test
    void ensureSystemAdminCanBeDeleted_nullRole_allowed() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();

        assertDoesNotThrow(() -> service.ensureSystemAdminCanBeDeleted(user));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    // ========== ensureSystemAdminRoleChangeAllowed() — SYSTEM_ADMIN ==========

    @Test
    void ensureSystemAdminRoleChangeAllowed_systemAdminToSystemAdmin_allowed() {
        UserEntity admin = createTestUser(RoleCode.SYSTEM_ADMIN);

        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.SYSTEM_ADMIN));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    @Test
    void ensureSystemAdminRoleChangeAllowed_systemAdminToAdminWithAnotherSystemAdmin_allowed() {
        allowSystemAdminLock();
        UserEntity admin = createTestUser(RoleCode.SYSTEM_ADMIN);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(2L);

        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.ADMINISTRATOR));
    }

    @Test
    void ensureSystemAdminRoleChangeAllowed_systemAdminToTeacherWithAnotherSystemAdmin_allowed() {
        allowSystemAdminLock();
        UserEntity admin = createTestUser(RoleCode.SYSTEM_ADMIN);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(2L);

        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.TEACHER));
    }

    @Test
    void ensureSystemAdminRoleChangeAllowed_lastSystemAdminToAdmin_throwsException() {
        allowSystemAdminLock();
        UserEntity lastAdmin = createTestUser(RoleCode.SYSTEM_ADMIN);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(1L);

        AdministratorMissingException ex = assertThrows(
                AdministratorMissingException.class,
                () -> service.ensureSystemAdminRoleChangeAllowed(lastAdmin, RoleCode.ADMINISTRATOR)
        );

        assertEquals("ADMINISTRATOR_MISSING", ex.getCode());
    }

    @Test
    void ensureSystemAdminRoleChangeAllowed_lastSystemAdminToStudent_throwsException() {
        allowSystemAdminLock();
        UserEntity lastAdmin = createTestUser(RoleCode.SYSTEM_ADMIN);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(1L);

        AdministratorMissingException ex = assertThrows(
                AdministratorMissingException.class,
                () -> service.ensureSystemAdminRoleChangeAllowed(lastAdmin, RoleCode.STUDENT)
        );

        assertEquals("ADMINISTRATOR_MISSING", ex.getCode());
    }

    // ========== ensureSystemAdminRoleChangeAllowed() — ADMINISTRATOR (always allowed) ==========

    @Test
    void ensureSystemAdminRoleChangeAllowed_administratorToAnyRole_allowed() {
        UserEntity admin = createTestUser(RoleCode.ADMINISTRATOR);

        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.STUDENT));
        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.TEACHER));
        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.ADMINISTRATOR));
        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(admin, RoleCode.SYSTEM_ADMIN));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    // ========== ensureSystemAdminRoleChangeAllowed() — non-admin ==========

    @Test
    void ensureSystemAdminRoleChangeAllowed_nonAdmin_succeeds() {
        UserEntity user = createTestUser(RoleCode.STUDENT);

        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(user, RoleCode.TEACHER));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    @Test
    void ensureSystemAdminRoleChangeAllowed_nullRole_succeeds() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();

        assertDoesNotThrow(() -> service.ensureSystemAdminRoleChangeAllowed(user, RoleCode.TEACHER));

        verify(userRepository, never()).countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
    }

    // ========== helper ==========

    private UserEntity createTestUser(RoleCode roleCode) {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        if (roleCode != null) {
            RoleEntity role = RoleEntity.builder()
                .code(roleCode)
                .build();
            user.setRole(role);
        }
        return user;
    }
}