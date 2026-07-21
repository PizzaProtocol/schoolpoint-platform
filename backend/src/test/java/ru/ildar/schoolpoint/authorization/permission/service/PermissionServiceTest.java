package ru.ildar.schoolpoint.authorization.permission.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.permission.repository.UserPermissionAssignmentRepository;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.delegation.repository.PermissionGrantRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PermissionServiceTest {

    @Mock private PermissionCatalogService permissionCatalogService;
    @Mock private RolePermissionRepository rolePermissionRepository;
    @Mock private UserPermissionAssignmentRepository userPermissionAssignmentRepository;
    @Mock private PermissionGrantRepository permissionGrantRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private WorkspacePermissionResolver workspacePermissionResolver;

    private PermissionService service;

    private final Clock fixedClock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);

    private UserEntity userWithRole(RoleCode roleCode) {
        RoleEntity role = RoleEntity.builder().id(1L).code(roleCode).build();
        return UserTestBuilder.aUser().withId(7L).withRole(role).build();
    }

    private void mockBasePermissions(Set<String> rolePerms, Set<String> directPerms, List<String> tempPerms) {
        when(rolePermissionRepository.findPermissionCodesByRoleId(1L)).thenReturn(rolePerms);
        when(userPermissionAssignmentRepository.findPermissionCodesByUserId(7L)).thenReturn(directPerms);
        when(permissionGrantRepository.findActiveGrantPermissionCodes(7L, fixedClock.instant())).thenReturn(tempPerms);
    }

    @BeforeEach
    void setUp() {
        service = new PermissionService(
            permissionCatalogService,
            rolePermissionRepository,
            userPermissionAssignmentRepository,
            permissionGrantRepository,
            roleRepository,
            workspacePermissionResolver,
            fixedClock
        );
    }

    // ------------------------------------------------------------------
    // SYSTEM_ADMIN
    // ------------------------------------------------------------------

    @Test
    void systemAdmin_resolvesToAllActivePermissionCodes() {
        when(permissionCatalogService.getActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW", "USER_EDIT", "AUDIT_VIEW"));

        Set<String> codes = service.resolveEffectivePermissions(userWithRole(RoleCode.SYSTEM_ADMIN));

        assertEquals(Set.of("USER_VIEW", "USER_EDIT", "AUDIT_VIEW"), codes);
    }

    @Test
    void systemAdmin_doesNotConsultRolePermissions() {
        when(permissionCatalogService.getActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW"));

        service.resolveEffectivePermissions(userWithRole(RoleCode.SYSTEM_ADMIN));

        verifyNoInteractions(rolePermissionRepository);
        verifyNoInteractions(userPermissionAssignmentRepository);
        verifyNoInteractions(permissionGrantRepository);
    }

    @Test
    void systemAdmin_doesNotCallWorkspaceResolver() {
        when(permissionCatalogService.getActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW"));

        service.resolveEffectivePermissions(userWithRole(RoleCode.SYSTEM_ADMIN));

        verifyNoInteractions(workspacePermissionResolver);
    }

    // ------------------------------------------------------------------
    // Non-SYSTEM_ADMIN roles
    // ------------------------------------------------------------------

    @Test
    void teacher_resolvesToRolePermissionsPlusWorkspace() {
        mockBasePermissions(Set.of("STUDENT_GRADE_VIEW", "STUDENT_GRADE_CREATE"), Set.of(), List.of());
        when(workspacePermissionResolver.resolve(any(UserEntity.class)))
            .thenReturn(Optional.of("TEACHER_WORKSPACE_ACCESS"));

        Set<String> codes = service.resolveEffectivePermissions(userWithRole(RoleCode.TEACHER));

        assertEquals(Set.of("STUDENT_GRADE_VIEW", "STUDENT_GRADE_CREATE", "TEACHER_WORKSPACE_ACCESS"), codes);
    }

    @Test
    void teacher_combinesRoleDirectAndGrantsPlusWorkspace() {
        mockBasePermissions(Set.of("USER_VIEW"), Set.of("USER_EDIT"), List.of("AUDIT_VIEW"));
        when(workspacePermissionResolver.resolve(any(UserEntity.class)))
            .thenReturn(Optional.of("ADMIN_WORKSPACE_ACCESS"));

        Set<String> codes = service.resolveEffectivePermissions(userWithRole(RoleCode.ADMINISTRATOR));

        assertEquals(Set.of("USER_VIEW", "USER_EDIT", "AUDIT_VIEW", "ADMIN_WORKSPACE_ACCESS"), codes);
    }

    @Test
    void workspaceResolverReturnsEmpty_stillReturnsBasePermissions() {
        mockBasePermissions(Set.of("STUDENT_GRADE_VIEW"), Set.of(), List.of());
        when(workspacePermissionResolver.resolve(any(UserEntity.class)))
            .thenReturn(Optional.empty());

        Set<String> codes = service.resolveEffectivePermissions(userWithRole(RoleCode.TEACHER));

        assertEquals(Set.of("STUDENT_GRADE_VIEW"), codes);
    }

    @Test
    void workspacePermissionNotDuplicatedWhenAlreadyPresent() {
        mockBasePermissions(Set.of("ADMIN_WORKSPACE_ACCESS"), Set.of(), List.of());
        when(workspacePermissionResolver.resolve(any(UserEntity.class)))
            .thenReturn(Optional.of("ADMIN_WORKSPACE_ACCESS"));

        Set<String> codes = service.resolveEffectivePermissions(userWithRole(RoleCode.ADMINISTRATOR));

        assertEquals(1, codes.size());
        assertTrue(codes.contains("ADMIN_WORKSPACE_ACCESS"));
    }

    @Test
    void allSourcesEmpty_returnsEmptySet() {
        mockBasePermissions(Set.of(), Set.of(), List.of());
        when(workspacePermissionResolver.resolve(any(UserEntity.class)))
            .thenReturn(Optional.empty());

        Set<String> codes = service.resolveEffectivePermissions(userWithRole(RoleCode.TEACHER));

        assertTrue(codes.isEmpty());
    }

    // ------------------------------------------------------------------
    // Edge cases
    // ------------------------------------------------------------------

    @Test
    void nullUser_returnsEmpty() {
        assertTrue(service.resolveEffectivePermissions(null).isEmpty());
    }

    @Test
    void userWithoutRole_returnsEmpty() {
        UserEntity u = UserTestBuilder.aUser().withId(7L).build();
        assertTrue(service.resolveEffectivePermissions(u).isEmpty());
    }

    // ------------------------------------------------------------------
    // loadAllActivePermissionCodes
    // ------------------------------------------------------------------

    @Test
    void loadAllActivePermissionCodes_delegatesToCatalog() {
        when(permissionCatalogService.getActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW"));

        Set<String> codes = service.loadAllActivePermissionCodes();

        assertEquals(Set.of("USER_VIEW"), codes);
    }

    // ------------------------------------------------------------------
    // getRolePermissionCodes — SYSTEM_ADMIN
    // ------------------------------------------------------------------

    @Test
    void getRolePermissionCodes_systemAdmin_returnsAllActiveFromCatalog() {
        when(permissionCatalogService.getActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW", "USER_EDIT", "AUDIT_VIEW"));

        Set<String> codes = service.getRolePermissionCodes(RoleCode.SYSTEM_ADMIN);

        assertEquals(Set.of("USER_VIEW", "USER_EDIT", "AUDIT_VIEW"), codes);
    }

    @Test
    void getRolePermissionCodes_systemAdmin_doesNotConsultRolePermissions() {
        when(permissionCatalogService.getActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW"));

        service.getRolePermissionCodes(RoleCode.SYSTEM_ADMIN);

        verifyNoInteractions(rolePermissionRepository);
    }

    @Test
    void getRolePermissionCodes_nonSystemAdmin_returnsFromRolePermissions() {
        when(rolePermissionRepository.findPermissionCodesByRoleCode(RoleCode.TEACHER))
            .thenReturn(Set.of("STUDENT_GRADE_VIEW", "STUDENT_GRADE_CREATE"));

        Set<String> codes = service.getRolePermissionCodes(RoleCode.TEACHER);

        assertEquals(Set.of("STUDENT_GRADE_VIEW", "STUDENT_GRADE_CREATE"), codes);
    }

    // ------------------------------------------------------------------
    // getRolePermissionIds — SYSTEM_ADMIN
    // ------------------------------------------------------------------

    @Test
    void getRolePermissionIds_systemAdmin_returnsAllActiveIdsFromCatalog() {
        RoleEntity systemAdmin = RoleEntity.builder().id(1L).code(RoleCode.SYSTEM_ADMIN).build();
        when(roleRepository.findById(1L)).thenReturn(java.util.Optional.of(systemAdmin));
        when(permissionCatalogService.findAllActive()).thenReturn(List.of(
                PermissionEntity.builder().id(10L).build(),
                PermissionEntity.builder().id(20L).build()));

        Set<Long> ids = service.getRolePermissionIds(1L);

        assertEquals(Set.of(10L, 20L), ids);
    }

    @Test
    void getRolePermissionIds_systemAdmin_doesNotConsultRolePermissions() {
        RoleEntity systemAdmin = RoleEntity.builder().id(1L).code(RoleCode.SYSTEM_ADMIN).build();
        when(roleRepository.findById(1L)).thenReturn(java.util.Optional.of(systemAdmin));
        when(permissionCatalogService.findAllActive()).thenReturn(List.of());

        service.getRolePermissionIds(1L);

        verifyNoInteractions(rolePermissionRepository);
    }

    @Test
    void getRolePermissionIds_nonSystemAdmin_returnsFromRolePermissions() {
        RoleEntity teacher = RoleEntity.builder().id(2L).code(RoleCode.TEACHER).build();
        when(roleRepository.findById(2L)).thenReturn(java.util.Optional.of(teacher));
        when(rolePermissionRepository.findPermissionIdsByRoleId(2L)).thenReturn(Set.of(30L, 40L));

        Set<Long> ids = service.getRolePermissionIds(2L);

        assertEquals(Set.of(30L, 40L), ids);
    }
}
