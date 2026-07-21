package ru.ildar.schoolpoint.roleassignment;

import org.junit.jupiter.api.Test;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ResourceType;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.exception.AdministratorMissingException;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@MockitoSettings(strictness = Strictness.LENIENT)
class RoleAssignmentWriteTest extends BaseRoleAssignmentTest {

    // =========================================================================
    // assignSystemAdmin (bootstrap path)
    // =========================================================================

    @Test
    void assignSystemAdmin_assignsSystemAdminRole() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.of(sysAdminRole));

        service.assignSystemAdmin(user);

        assertEquals(RoleCode.SYSTEM_ADMIN, roleRef.get().getCode());
    }

    // =========================================================================
    // assignRole
    // =========================================================================

    @Test
    void assignRole_assignsNewRole() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.of(teacherRole));

        service.assignRole(1L, RoleCode.TEACHER, 99L, "admin");

        assertEquals(RoleCode.TEACHER, roleRef.get().getCode());
        verify(eventPublisher).publishEvent(auditCaptor.capture());
        assertAuditCommand(auditCaptor.getValue(), AuditEventType.ROLE_ASSIGNED, 99L, "admin",
            "1", "user1", ResourceType.USER.name(), "oldRole=STUDENT,newRole=TEACHER");
    }

    @Test
    void assignRole_changesExistingRole() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.of(teacherRole));

        service.assignRole(1L, RoleCode.TEACHER, 99L, "admin");

        assertEquals(RoleCode.TEACHER, roleRef.get().getCode());
    }

    @Test
    void assignRole_throwsWhenUserNotActive() {
        UserEntity user = mockUser(1L, "blocked@test.com", UserStatus.BLOCKED, studentRole);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.assignRole(1L, RoleCode.TEACHER, 99L, "admin"));
        assertTrue(ex.getMessage().contains("non-active"));
    }

    @Test
    void assignRole_generatesUniqueCorrelationIds() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.of(teacherRole));
        when(roleRepository.findByCode(RoleCode.ADMINISTRATOR)).thenReturn(Optional.of(adminRole));

        service.assignRole(1L, RoleCode.TEACHER, 99L, "admin");
        service.assignRole(1L, RoleCode.ADMINISTRATOR, 99L, "admin");

        verify(eventPublisher, times(2)).publishEvent(auditCaptor.capture());
        assertEquals(AuditEventType.ROLE_ASSIGNED, auditCaptor.getAllValues().get(0).eventType());
        assertEquals(AuditEventType.ROLE_ASSIGNED, auditCaptor.getAllValues().get(1).eventType());
    }

    @Test
    void assignRole_throwsWhenUserNotFound() {
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.assignRole(99L, RoleCode.TEACHER, 10L, null));
    }

    @Test
    void assignRole_throwsWhenRoleNotFound() {
        UserEntity user = mockUser(99L, "a@b.com", UserStatus.ACTIVE, null);
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.of(user));

        assertThrows(NotFoundException.class, () -> service.assignRole(99L, RoleCode.STUDENT, 10L, null));
    }

    @Test
    void assignRole_throwsWhenDuplicate() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(adminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.ADMINISTRATOR)).thenReturn(Optional.of(adminRole));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.assignRole(1L, RoleCode.ADMINISTRATOR, 99L, null));
        assertTrue(ex.getMessage().contains("already assigned"));
    }

    @Test
    void assignRole_throwsWhenSystemAdminRoleMissing() {
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.empty());

        UserEntity user = mockUserWithMutableRole(1L, new AtomicReference<>(studentRole));

        IllegalStateException ex = assertThrows(IllegalStateException.class,
            () -> service.assignSystemAdmin(user));
        assertTrue(ex.getMessage().contains("SYSTEM_ADMIN role is missing"));
    }

    @Test
    void assignRole_throwsWhenChangingOwnRole() {
        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.assignRole(1L, RoleCode.TEACHER, 1L, "admin"));
        assertTrue(ex.getMessage().contains("own role"));
    }

    @Test
    void assignRole_systemAdminCanAssignSystemAdmin() {
        AtomicReference<RoleEntity> userRoleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, userRoleRef);
        UserEntity actor = mockUserWithRole(sysAdminRole);

        when(permissionResolver.hasPermission("ROLE_ASSIGN")).thenReturn(true);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.of(sysAdminRole));
        lenient().when(userRepository.findByIdWithRole(10L)).thenReturn(Optional.of(actor));

        service.assignRole(1L, RoleCode.SYSTEM_ADMIN, 10L, "admin");

        assertEquals(RoleCode.SYSTEM_ADMIN, userRoleRef.get().getCode());
    }

    @Test
    void assignRole_nullActor_cannotAssignSystemAdmin() {
        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.assignRole(1L, RoleCode.SYSTEM_ADMIN, null, "admin"));
        assertTrue(ex.getMessage().contains("Actor must be authenticated"));
    }

    @Test
    void assignRole_actorNotFound_throwsException() {
        UserEntity user = mockUserWithMutableRole(1L, new AtomicReference<>(studentRole));
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.of(sysAdminRole));
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.assignRole(1L, RoleCode.SYSTEM_ADMIN, 99L, "admin"));
        assertTrue(ex.getMessage().contains("ROLE_ASSIGN permission"));
    }

    @Test
    void assignRole_nonSystemAdminCannotAssignSystemAdmin() {
        AtomicReference<RoleEntity> userRoleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, userRoleRef);
        UserEntity actor = mockUserWithRole(adminRole);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.of(sysAdminRole));
        when(userRepository.findByIdWithRole(10L)).thenReturn(Optional.of(actor));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.assignRole(1L, RoleCode.SYSTEM_ADMIN, 10L, "admin"));
        assertTrue(ex.getMessage().contains("ROLE_ASSIGN permission"));
    }

    @Test
    void assignRole_protectsLastSystemAdmin() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(sysAdminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.of(teacherRole));
        doThrow(new AdministratorMissingException("Cannot downgrade the last SYSTEM_ADMIN"))
            .when(administratorIntegrityService)
            .ensureSystemAdminRoleChangeAllowed(user, teacherRole.getCode());

        assertThrows(AdministratorMissingException.class,
            () -> service.assignRole(1L, RoleCode.TEACHER, 99L, null));
    }

    // =========================================================================
    // removeRole
    // =========================================================================

    @Test
    void removeRole_throwsWhenUserNotActive() {
        UserEntity user = mockUser(1L, "blocked@test.com", UserStatus.BLOCKED, teacherRole);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.TEACHER, 99L, "admin"));
        assertTrue(ex.getMessage().contains("non-active"));
    }

    @Test
    void removeRole_replacesWithStudentRole() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(teacherRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.STUDENT)).thenReturn(Optional.of(studentRole));

        service.removeRole(1L, RoleCode.TEACHER, 99L, "admin");

        assertEquals(RoleCode.STUDENT, roleRef.get().getCode());
        verify(eventPublisher).publishEvent(auditCaptor.capture());
        assertAuditCommand(auditCaptor.getValue(), AuditEventType.ROLE_REMOVED, 99L, "admin",
            "1", "user1", ResourceType.USER.name(), "oldRole=TEACHER,newRole=" + studentRole.getCode().name());
    }

    @Test
    void removeRole_throwsWhenUserNotFound() {
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.removeRole(99L, RoleCode.TEACHER, 10L, null));
    }

    @Test
    void removeRole_throwsWhenRoleNotAssigned() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(adminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.TEACHER, 99L, null));
        assertTrue(ex.getMessage().contains("not assigned"));
    }

    @Test
    void removeRole_replacesRoleWithStudent() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(adminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.STUDENT)).thenReturn(Optional.of(studentRole));

        service.removeRole(1L, RoleCode.ADMINISTRATOR, 99L, "admin");

        assertEquals(RoleCode.STUDENT, roleRef.get().getCode());
    }

    @Test
    void removeRole_systemAdminCanRemoveSystemAdmin() {
        when(permissionResolver.hasPermission("ROLE_ASSIGN")).thenReturn(true);
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(sysAdminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);
        UserEntity actor = mockUserWithRole(sysAdminRole);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.of(actor));
        when(roleRepository.findByCode(RoleCode.STUDENT)).thenReturn(Optional.of(studentRole));

        service.removeRole(1L, RoleCode.SYSTEM_ADMIN, 99L, "admin");

        assertEquals(RoleCode.STUDENT, roleRef.get().getCode());
    }

    @Test
    void removeRole_nullActor_cannotRemoveSystemAdmin() {
        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.SYSTEM_ADMIN, null, "admin"));
        assertTrue(ex.getMessage().contains("Actor must be authenticated"));
    }

    @Test
    void removeRole_actorNotFound_throwsException() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(sysAdminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.SYSTEM_ADMIN, 99L, "admin"));
        assertTrue(ex.getMessage().contains("ROLE_ASSIGN permission"));
    }

    @Test
    void removeRole_nonSystemAdminCannotRemoveSystemAdmin() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(sysAdminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);
        UserEntity actor = mockUserWithRole(adminRole);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByIdWithRole(10L)).thenReturn(Optional.of(actor));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.SYSTEM_ADMIN, 10L, "admin"));
        assertTrue(ex.getMessage().contains("ROLE_ASSIGN permission"));
    }

    @Test
    void removeRole_protectsLastSystemAdmin() {
        when(permissionResolver.hasPermission("ROLE_ASSIGN")).thenReturn(true);
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(sysAdminRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);
        UserEntity actor = mockUserWithRole(sysAdminRole);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.of(actor));
        doThrow(new CannotDeleteLastSystemAdminException())
            .when(administratorIntegrityService)
            .ensureSystemAdminCanBeDeleted(user);

        assertThrows(CannotDeleteLastSystemAdminException.class,
            () -> service.removeRole(1L, RoleCode.SYSTEM_ADMIN, 99L, null));
    }

    @Test
    void removeRole_throwsWhenRemovingStudentRole() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(studentRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));

        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.STUDENT, 99L, null));
        assertTrue(ex.getMessage().contains("STUDENT"));
    }

    @Test
    void removeRole_throwsWhenStudentRoleMissing() {
        AtomicReference<RoleEntity> roleRef = new AtomicReference<>(teacherRole);
        UserEntity user = mockUserWithMutableRole(1L, roleRef);

        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCode(RoleCode.STUDENT)).thenReturn(Optional.empty());

        assertThrows(IllegalStateException.class,
            () -> service.removeRole(1L, RoleCode.TEACHER, 99L, "admin"));
    }

    @Test
    void removeRole_throwsWhenChangingOwnRole() {
        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.removeRole(1L, RoleCode.TEACHER, 1L, "admin"));
        assertTrue(ex.getMessage().contains("own role"));
    }
}