package ru.ildar.schoolpoint.authorization.permission.service;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class WorkspacePermissionResolverTest {

    private final WorkspacePermissionResolver resolver = new WorkspacePermissionResolver();

    @Test
    void systemAdmin_returnsSystemWorkspace() {
        assertEquals(Optional.of("SYSTEM_WORKSPACE_ACCESS"), resolver.resolve(RoleCode.SYSTEM_ADMIN));
    }

    @Test
    void administrator_returnsAdminWorkspace() {
        assertEquals(Optional.of("ADMIN_WORKSPACE_ACCESS"), resolver.resolve(RoleCode.ADMINISTRATOR));
    }

    @Test
    void contentManager_returnsContentWorkspace() {
        assertEquals(Optional.of("CONTENT_WORKSPACE_ACCESS"), resolver.resolve(RoleCode.CONTENT_MANAGER));
    }

    @Test
    void teacher_returnsTeacherWorkspace() {
        assertEquals(Optional.of("TEACHER_WORKSPACE_ACCESS"), resolver.resolve(RoleCode.TEACHER));
    }

    @Test
    void student_returnsStudentWorkspace() {
        assertEquals(Optional.of("STUDENT_WORKSPACE_ACCESS"), resolver.resolve(RoleCode.STUDENT));
    }

    @Test
    void parent_returnsParentWorkspace() {
        assertEquals(Optional.of("PARENT_WORKSPACE_ACCESS"), resolver.resolve(RoleCode.PARENT));
    }

    @Test
    void nullRoleCode_returnsEmpty() {
        assertTrue(resolver.resolve((RoleCode) null).isEmpty());
    }

    @Test
    void nullUser_returnsEmpty() {
        assertTrue(resolver.resolve((UserEntity) null).isEmpty());
    }

    @Test
    void userWithoutRole_returnsEmpty() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        assertTrue(resolver.resolve(user).isEmpty());
    }

    @Test
    void userWithRole_returnsWorkspacePermission() {
        RoleEntity role = RoleEntity.builder().id(1L).code(RoleCode.ADMINISTRATOR).build();
        UserEntity user = UserTestBuilder.aUser().withId(1L).withRole(role).build();
        assertEquals(Optional.of("ADMIN_WORKSPACE_ACCESS"), resolver.resolve(user));
    }
}
