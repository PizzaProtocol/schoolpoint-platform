package ru.ildar.schoolpoint.roleassignment;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.roleassignment.dto.RoleAssignmentResponse;
import ru.ildar.schoolpoint.roleassignment.dto.RoleDetailsResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RoleAssignmentReadTest extends BaseRoleAssignmentTest {

    // =========================================================================
    // getRoleAssignment
    // =========================================================================

    @Test
    void getRoleAssignment_returnsUserWithRoles() {
        UserEntity user = mockUser(1L, "user@test.com", UserStatus.ACTIVE, adminRole);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCodeIn(anySet())).thenReturn(List.of(adminRole, teacherRole, studentRole));

        RoleAssignmentResponse response = service.getRoleAssignment(1L);

        assertEquals(1L, response.user().id());
        assertNotNull(response.currentRole());
        assertEquals("ADMINISTRATOR", response.currentRole().code());
        assertEquals(2, response.availableRoles().size());
        assertTrue(response.availableRoles().stream().anyMatch(r -> r.code().equals("TEACHER")));
        assertTrue(response.availableRoles().stream().anyMatch(r -> r.code().equals("STUDENT")));
    }

    @Test
    void getRoleAssignment_throwsWhenUserNotFound() {
        when(userRepository.findByIdWithRole(99L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.getRoleAssignment(99L));
    }

    @Test
    void getRoleAssignment_returnsCurrentRole() {
        UserEntity user = mockUser(1L, "user@test.com", UserStatus.ACTIVE, teacherRole);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCodeIn(anySet())).thenReturn(List.of(teacherRole, studentRole));

        RoleAssignmentResponse response = service.getRoleAssignment(1L);

        assertNotNull(response.currentRole(),
            "Every user must have exactly one assigned role");
        assertEquals("TEACHER", response.currentRole().code());
    }

    @Test
    void getRoleAssignment_availableRolesExcludesCurrentRole() {
        UserEntity user = mockUser(1L, "user@test.com", UserStatus.ACTIVE, adminRole);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));
        when(roleRepository.findByCodeIn(anySet())).thenReturn(List.of(adminRole, teacherRole, studentRole));

        RoleAssignmentResponse response = service.getRoleAssignment(1L);

        assertEquals(2, response.availableRoles().size());
        assertTrue(response.availableRoles().stream().noneMatch(r -> r.code().equals("ADMINISTRATOR")));
        assertTrue(response.availableRoles().stream().anyMatch(r -> r.code().equals("TEACHER")));
        assertTrue(response.availableRoles().stream().anyMatch(r -> r.code().equals("STUDENT")));
    }

    // =========================================================================
    // getRoleDetails
    // =========================================================================

    @Test
    void getRoleDetails_returnsRoleWithPermissions() {
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.of(teacherRole));
        when(rolePermissionRepository.findNonDeprecatedPermissionCodesByRoleCode(RoleCode.TEACHER))
            .thenReturn(Set.of("STUDENT_GRADE_CREATE", "COURSE_VIEW", "QUESTION_READ"));

        RoleDetailsResponse response = service.getRoleDetails(RoleCode.TEACHER);

        assertEquals("TEACHER", response.code());
        assertEquals(3, response.permissions().size());
        assertTrue(response.permissions().contains("COURSE_VIEW"));
    }

    @Test
    void getRoleDetails_throwsWhenRoleNotFound() {
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.getRoleDetails(RoleCode.TEACHER));
    }
}