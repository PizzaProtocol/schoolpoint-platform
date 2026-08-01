package ru.ildar.schoolpoint.rolepermission;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ResourceType;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RolePermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsResponse;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsSnapshotResponse;
import ru.ildar.schoolpoint.authorization.permission.mapper.PermissionResponseMapper;
import ru.ildar.schoolpoint.rolepermission.service.RolePermissionService;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RolePermissionServiceTest {

    private static final long ROLE_TEACHER_ID = 4L;
    private static final long ROLE_SYSTEM_ADMIN_ID = 9L;
    private static final long PERM_STUDENT_GRADE_CREATE_ID = 14L;
    private static final long PERM_AUDIT_READ_ID = 62L;
    private static final long PERM_GRADE_DELETE_ID = 16L;
    private static final long PERM_INACTIVE_ID = 99L;
    private static final long PERM_DEPRECATED_ID = 200L;
    private static final long ACTOR_ID = 99L;

    private static final String ACTOR_USERNAME = "admin";
    private static final List<String> ACTOR_ROLES = List.of("ADMINISTRATOR");
    private static final List<String> SYSTEM_ADMIN_ACTOR_ROLES = List.of("SYSTEM_ADMIN");
    private static final String CODE_AUDIT_READ = "AUDIT_READ";
    private static final String CODE_STUDENT_GRADE_CREATE = "STUDENT_GRADE_CREATE";
    private static final String CODE_GRADE_DELETE = "GRADE_DELETE";
    private static final String CODE_SETTINGS_MANAGE = "SETTINGS_MANAGE";
    private static final String TARGET_TYPE_ROLE = ResourceType.ROLE.name();

    private static final String ERROR_SYSTEM_ADMIN = "SYSTEM_ADMIN";
    private static final String ERROR_INACTIVE = "Inactive";
    private static final String ERROR_NON_ASSIGNABLE = "Non-assignable";
    private static final String ERROR_DEPRECATED = "Deprecated";

    @Mock private RoleRepository roleRepository;
    @Mock private PermissionRepository permissionRepository;
    @Mock private RolePermissionRepository rolePermissionRepository;
    @Mock private Audit audit;
    @Mock private TranslationService translationService;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private ru.ildar.schoolpoint.user.repository.UserRepository userRepository;
    @Mock private ru.ildar.schoolpoint.config.SecurityProperties securityProperties;
    @Mock private jakarta.persistence.EntityManager entityManager;

    @Captor private ArgumentCaptor<AuditDomainEvent> auditCaptor;
    @Captor private ArgumentCaptor<RolePermissionEntity> entityCaptor;

    private RolePermissionService service;
    private PermissionResponseMapper permissionResponseMapper;
    private RoleEntity teacherRole;
    private RoleEntity sysAdminRole;
    private PermissionEntity gradeCreate;
    private PermissionEntity auditRead;
    private PermissionEntity gradeDelete;
    private PermissionEntity inactivePermission;
    private PermissionEntity deprecatedPermission;

    @BeforeEach
    void setUp() {
        permissionResponseMapper = new PermissionResponseMapper();
        service = new RolePermissionService(
            roleRepository, permissionRepository, rolePermissionRepository, audit, permissionResponseMapper,
            userRepository, securityProperties, translationService);
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        teacherRole = RoleEntity.builder().id(ROLE_TEACHER_ID).code(RoleCode.TEACHER)
                .nameKey("role.teacher.name").build();
        sysAdminRole = RoleEntity.builder().id(ROLE_SYSTEM_ADMIN_ID).code(RoleCode.SYSTEM_ADMIN)
                .nameKey("role.system_admin.name").build();
        gradeCreate = buildPermission(PERM_STUDENT_GRADE_CREATE_ID, CODE_STUDENT_GRADE_CREATE, "Create Student Grades", true);
        auditRead = buildPermission(PERM_AUDIT_READ_ID, CODE_AUDIT_READ, "Read Audit Log", true);
        gradeDelete = buildPermission(PERM_GRADE_DELETE_ID, CODE_GRADE_DELETE, "Delete Grades", true);
        inactivePermission = buildPermission(PERM_INACTIVE_ID, "INACTIVE_PERM", "Inactive", false);
        deprecatedPermission = PermissionEntity.builder()
                .id(PERM_DEPRECATED_ID).code(CODE_SETTINGS_MANAGE).name("Manage Settings")
                .shortDescription("short-" + CODE_SETTINGS_MANAGE)
                .longDescription("long-" + CODE_SETTINGS_MANAGE)
                .category(PermissionCategory.SETTINGS)
                .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.SETTINGS)
                .active(true).assignable(true).deprecated(true)
                .replacementPermissionCode("SETTINGS_VIEW")
                .build();

        lenient().when(translationService.translate(anySet())).thenAnswer(invocation -> {
            Set<String> keys = invocation.getArgument(0);
            return keys.stream().collect(Collectors.toMap(k -> k, k -> "translated-" + k));
        });
        lenient().when(translationService.translate(anyString())).thenAnswer(invocation -> "translated-" + invocation.getArgument(0));
    }

    private static PermissionEntity buildPermission(long id, String code, String name, boolean active) {
        return PermissionEntity.builder().id(id).code(code).name(name)
            .shortDescription("short-" + code)
            .longDescription("long-" + code)
            .category(PermissionCategory.ASSESSMENT)
            .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.ASSESSMENT)
            .active(active).assignable(true).build();
    }

    private void mockTeacherRole() {
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.of(teacherRole));
    }

    private void mockTeacherById() {
        when(roleRepository.findById(ROLE_TEACHER_ID)).thenReturn(Optional.of(teacherRole));
    }

    private void mockExistingPermissionIds(Set<Long> ids) {
        when(rolePermissionRepository.findPermissionIdsByRoleId(ROLE_TEACHER_ID)).thenReturn(ids);
    }

    private void mockResolvedPermissions(Set<Long> requestedIds, List<PermissionEntity> resolved) {
        when(permissionRepository.findAllById(requestedIds)).thenReturn(resolved);
    }

    private void mockAssignedPermissions(List<PermissionEntity> assigned) {
        when(rolePermissionRepository.findPermissionsByRoleId(ROLE_TEACHER_ID)).thenReturn(assigned);
    }

    private void mockReplaceScenario(Set<Long> existingIds, Set<Long> requestedIds,
                                     List<PermissionEntity> resolved, List<PermissionEntity> assigned) {
        mockTeacherById();
        mockExistingPermissionIds(existingIds);
        mockResolvedPermissions(requestedIds, resolved);
        mockAssignedPermissions(assigned);
        when(rolePermissionRepository.save(any(RolePermissionEntity.class)))
                .thenAnswer(i -> i.getArgument(0));
    }

    // =========================================================================
    // getRolePermissions (existing endpoint)
    // =========================================================================

    @Test
    void getRolePermissions_returnsAssignedAndAvailable() {
        mockTeacherRole();
        when(rolePermissionRepository.findPermissionIdsByRoleId(ROLE_TEACHER_ID))
            .thenReturn(Set.of(PERM_STUDENT_GRADE_CREATE_ID));
        when(permissionRepository.findByActiveTrue()).thenReturn(
                List.of(gradeCreate, auditRead, gradeDelete, deprecatedPermission));

        RolePermissionsResponse response = service.getRolePermissions(RoleCode.TEACHER);

        assertEquals(RoleCode.TEACHER.name(), response.roleCode());
        assertEquals(1, response.assignedPermissions().size());
        assertEquals(CODE_STUDENT_GRADE_CREATE, response.assignedPermissions().getFirst().code());
        assertEquals(2, response.availablePermissions().size());
        assertTrue(response.assignedPermissions().stream().noneMatch(p -> p.deprecated()));
        assertTrue(response.availablePermissions().stream().noneMatch(p -> p.deprecated()));
    }

    @Test
    void getRolePermissions_systemAdmin_returnsAllAsAssigned() {
        when(roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)).thenReturn(Optional.of(sysAdminRole));
        when(permissionRepository.findByActiveTrue()).thenReturn(
                List.of(gradeCreate, auditRead, deprecatedPermission));

        RolePermissionsResponse response = service.getRolePermissions(RoleCode.SYSTEM_ADMIN);

        assertEquals(2, response.assignedPermissions().size());
        assertTrue(response.availablePermissions().isEmpty());
        assertTrue(response.assignedPermissions().stream().noneMatch(p -> p.deprecated()));
    }

    @Test
    void getRolePermissions_throwsWhenRoleNotFound() {
        when(roleRepository.findByCode(RoleCode.TEACHER)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.getRolePermissions(RoleCode.TEACHER));
    }

    // =========================================================================
    // getRolePermissionsSnapshot
    // =========================================================================

    @Test
    void getRolePermissionsSnapshot_returnsAssigned() {
        mockTeacherById();
        when(rolePermissionRepository.findPermissionsByRoleId(ROLE_TEACHER_ID))
            .thenReturn(List.of(gradeCreate, deprecatedPermission));

        RolePermissionsSnapshotResponse response = service.getRolePermissionsSnapshot(ROLE_TEACHER_ID);

        assertEquals(ROLE_TEACHER_ID, response.roleId());
        assertEquals("TEACHER", response.roleCode());
        assertEquals(1, response.permissions().size());
        assertTrue(response.permissions().stream().noneMatch(p -> p.deprecated()));
    }

    @Test
    void getRolePermissionsSnapshot_systemAdmin_returnsAllActive() {
        when(roleRepository.findById(ROLE_SYSTEM_ADMIN_ID)).thenReturn(Optional.of(sysAdminRole));
        when(permissionRepository.findByActiveTrue()).thenReturn(
                List.of(gradeCreate, auditRead, deprecatedPermission));

        RolePermissionsSnapshotResponse response = service.getRolePermissionsSnapshot(ROLE_SYSTEM_ADMIN_ID);

        assertEquals(2, response.permissions().size());
        assertTrue(response.permissions().stream().noneMatch(p -> p.deprecated()));
    }

    // =========================================================================
    // replaceRolePermissions — success paths
    // =========================================================================

    @Test
    void replaceRolePermissions_appliesDiff() {
        Set<Long> existing = Set.of(PERM_STUDENT_GRADE_CREATE_ID, PERM_AUDIT_READ_ID);
        Set<Long> requested = Set.of(PERM_AUDIT_READ_ID, PERM_GRADE_DELETE_ID);
        List<PermissionEntity> resolved = List.of(auditRead, gradeDelete);
        List<PermissionEntity> assigned = List.of(auditRead, gradeDelete);

        mockReplaceScenario(existing, requested, resolved, assigned);

        RolePermissionsSnapshotResponse response = service.replaceRolePermissions(
            ROLE_TEACHER_ID, requested, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES);

        InOrder inOrder = inOrder(rolePermissionRepository, eventPublisher);
        inOrder.verify(rolePermissionRepository).deleteByRoleIdAndPermissionId(ROLE_TEACHER_ID, PERM_STUDENT_GRADE_CREATE_ID);
        inOrder.verify(rolePermissionRepository).save(entityCaptor.capture());
        inOrder.verify(eventPublisher).publishEvent(auditCaptor.capture());

        RolePermissionEntity saved = entityCaptor.getValue();
        assertEquals(PERM_GRADE_DELETE_ID, saved.getId().getPermissionId());
        assertSame(teacherRole, saved.getRole());

        AuditDomainEvent cmd = auditCaptor.getValue();
        assertEquals(AuditEventType.ROLE_PERMISSIONS_REPLACED, cmd.eventType());
        assertEquals(TARGET_TYPE_ROLE, cmd.resourceType());
        assertEquals(String.valueOf(ROLE_TEACHER_ID), cmd.resourceId());
        assertEquals("TEACHER", cmd.resourceName());
        assertNotNull(cmd.details(), "audit details must not be null");

        assertNotNull(response);
        assertEquals(ROLE_TEACHER_ID, response.roleId());
        assertTrue(response.permissions().stream().noneMatch(p -> p.deprecated()));
    }

    @Test
    void replaceRolePermissions_appliesOptimisticForceIncrementLock() {
        mockReplaceScenario(Set.of(), Set.of(PERM_AUDIT_READ_ID), List.of(auditRead), List.of(auditRead));

        service.replaceRolePermissions(ROLE_TEACHER_ID, Set.of(PERM_AUDIT_READ_ID), ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES);

        verify(entityManager).lock(teacherRole, jakarta.persistence.LockModeType.OPTIMISTIC_FORCE_INCREMENT);
    }

    @Test
    void replaceRolePermissions_emptySet_removesAll() {
        mockTeacherById();
        mockExistingPermissionIds(Set.of(PERM_STUDENT_GRADE_CREATE_ID, PERM_AUDIT_READ_ID));
        mockAssignedPermissions(List.of());

        service.replaceRolePermissions(ROLE_TEACHER_ID, Set.of(), ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES);

        verify(rolePermissionRepository).deleteByRoleIdAndPermissionId(ROLE_TEACHER_ID, PERM_STUDENT_GRADE_CREATE_ID);
        verify(rolePermissionRepository).deleteByRoleIdAndPermissionId(ROLE_TEACHER_ID, PERM_AUDIT_READ_ID);
        verify(rolePermissionRepository, never()).save(any(RolePermissionEntity.class));
    }

    @Test
    void replaceRolePermissions_nullSet_removesAll() {
        mockTeacherById();
        mockExistingPermissionIds(Set.of(PERM_STUDENT_GRADE_CREATE_ID));
        mockAssignedPermissions(List.of());

        service.replaceRolePermissions(ROLE_TEACHER_ID, null, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES);

        verify(rolePermissionRepository).deleteByRoleIdAndPermissionId(ROLE_TEACHER_ID, PERM_STUDENT_GRADE_CREATE_ID);
        verify(rolePermissionRepository, never()).save(any(RolePermissionEntity.class));
    }

    @Test
    void replaceRolePermissions_sameSet_doesNothingExceptAudit() {
        mockTeacherById();
        Set<Long> same = Set.of(PERM_STUDENT_GRADE_CREATE_ID, PERM_AUDIT_READ_ID);
        mockExistingPermissionIds(same);
        mockResolvedPermissions(same, List.of(gradeCreate, auditRead));
        mockAssignedPermissions(List.of(gradeCreate, auditRead));

        service.replaceRolePermissions(ROLE_TEACHER_ID, same, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES);

        verify(rolePermissionRepository, never()).deleteByRoleIdAndPermissionId(anyLong(), anyLong());
        verify(rolePermissionRepository, never()).save(any(RolePermissionEntity.class));
        verify(eventPublisher).publishEvent(any(AuditDomainEvent.class));
    }

    // =========================================================================
    // replaceRolePermissions — failure paths
    // =========================================================================

    @Test
    void replaceRolePermissions_throwsWhenActorIsNull() {
        assertThrows(BusinessException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, Set.of(), null, ACTOR_USERNAME, ACTOR_ROLES));
        verifyNoInteractions(roleRepository, permissionRepository, rolePermissionRepository, eventPublisher);
    }

    @Test
    void replaceRolePermissions_throwsWhenRoleNotFound() {
        when(roleRepository.findById(ROLE_TEACHER_ID)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, Set.of(), ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        verify(rolePermissionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_throwsWhenNonSystemAdminModifiesSystemAdmin() {
        when(roleRepository.findById(ROLE_SYSTEM_ADMIN_ID)).thenReturn(Optional.of(sysAdminRole));
        BusinessException ex = assertThrows(BusinessException.class, () -> service.replaceRolePermissions(
            ROLE_SYSTEM_ADMIN_ID, Set.of(PERM_STUDENT_GRADE_CREATE_ID), ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        assertTrue(ex.getMessage().contains(ERROR_SYSTEM_ADMIN));
        verify(rolePermissionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_systemAdminActor_canModifySystemAdminRole() {
        when(roleRepository.findById(ROLE_SYSTEM_ADMIN_ID)).thenReturn(Optional.of(sysAdminRole));
        when(rolePermissionRepository.findPermissionIdsByRoleId(ROLE_SYSTEM_ADMIN_ID)).thenReturn(Set.of());
        when(permissionRepository.findAllById(Set.of(PERM_AUDIT_READ_ID))).thenReturn(List.of(auditRead));
        when(rolePermissionRepository.findPermissionsByRoleId(ROLE_SYSTEM_ADMIN_ID)).thenReturn(List.of(auditRead));
        when(rolePermissionRepository.save(any(RolePermissionEntity.class)))
                .thenAnswer(i -> i.getArgument(0));

        assertDoesNotThrow(() -> service.replaceRolePermissions(
            ROLE_SYSTEM_ADMIN_ID, Set.of(PERM_AUDIT_READ_ID), ACTOR_ID, ACTOR_USERNAME, SYSTEM_ADMIN_ACTOR_ROLES));
    }

    @Test
    void replaceRolePermissions_throwsWhenPermissionIdNotFound() {
        mockTeacherById();
        Set<Long> requested = Set.of(PERM_STUDENT_GRADE_CREATE_ID, 9999L);
        when(permissionRepository.findAllById(requested))
            .thenReturn(List.of(gradeCreate));

        assertThrows(NotFoundException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, requested, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        verify(rolePermissionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_throwsWhenPermissionInactive() {
        mockTeacherById();
        Set<Long> requested = Set.of(PERM_INACTIVE_ID);
        when(permissionRepository.findAllById(requested)).thenReturn(List.of(inactivePermission));

        BusinessException ex = assertThrows(BusinessException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, requested, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        assertTrue(ex.getMessage().contains(ERROR_INACTIVE));
        verify(rolePermissionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_throwsWhenPermissionDeprecated() {
        mockTeacherById();
        Set<Long> requested = Set.of(PERM_DEPRECATED_ID);
        when(permissionRepository.findAllById(requested)).thenReturn(List.of(deprecatedPermission));

        BusinessException ex = assertThrows(BusinessException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, requested, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        assertTrue(ex.getMessage().contains(ERROR_DEPRECATED));
        verify(rolePermissionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_throwsWhenPermissionNotAssignable() {
        mockTeacherById();
        PermissionEntity workspace = PermissionEntity.builder()
            .id(PERM_STUDENT_GRADE_CREATE_ID).code(CODE_STUDENT_GRADE_CREATE).name("Create")
            .category(PermissionCategory.ASSESSMENT).active(true).assignable(false).build();
        Set<Long> requested = Set.of(PERM_STUDENT_GRADE_CREATE_ID);
        when(permissionRepository.findAllById(requested)).thenReturn(List.of(workspace));

        BusinessException ex = assertThrows(BusinessException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, requested, ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        assertTrue(ex.getMessage().contains(ERROR_NON_ASSIGNABLE));
        verify(rolePermissionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_systemAdminActor_canAssignNonAssignable() {
        mockTeacherById();
        PermissionEntity workspace = PermissionEntity.builder()
            .id(PERM_STUDENT_GRADE_CREATE_ID).code(CODE_STUDENT_GRADE_CREATE).name("Create")
            .category(PermissionCategory.ASSESSMENT).active(true).assignable(false).build();
        Set<Long> requested = Set.of(PERM_STUDENT_GRADE_CREATE_ID);
        when(permissionRepository.findAllById(requested)).thenReturn(List.of(workspace));
        when(rolePermissionRepository.findPermissionIdsByRoleId(ROLE_TEACHER_ID)).thenReturn(Set.of());
        when(rolePermissionRepository.findPermissionsByRoleId(ROLE_TEACHER_ID)).thenReturn(List.of(workspace));
        when(rolePermissionRepository.save(any(RolePermissionEntity.class)))
                .thenAnswer(i -> i.getArgument(0));

        assertDoesNotThrow(() -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, requested, ACTOR_ID, ACTOR_USERNAME, SYSTEM_ADMIN_ACTOR_ROLES));
    }

    @Test
    void replaceRolePermissions_doesNotAuditWhenDeleteThrows() {
        mockTeacherById();
        mockExistingPermissionIds(Set.of(PERM_STUDENT_GRADE_CREATE_ID));
        doThrow(new RuntimeException("DB failure on delete"))
                .when(rolePermissionRepository)
                .deleteByRoleIdAndPermissionId(ROLE_TEACHER_ID, PERM_STUDENT_GRADE_CREATE_ID);

        assertThrows(RuntimeException.class, () -> service.replaceRolePermissions(
                ROLE_TEACHER_ID, Set.of(), ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void replaceRolePermissions_doesNotAuditWhenSaveThrows() {
        mockTeacherById();
        when(rolePermissionRepository.findPermissionIdsByRoleId(ROLE_TEACHER_ID)).thenReturn(Set.of());
        when(permissionRepository.findAllById(Set.of(PERM_STUDENT_GRADE_CREATE_ID)))
            .thenReturn(List.of(gradeCreate));
        when(rolePermissionRepository.save(any())).thenThrow(new RuntimeException("DB failure"));

        assertThrows(RuntimeException.class, () -> service.replaceRolePermissions(
            ROLE_TEACHER_ID, Set.of(PERM_STUDENT_GRADE_CREATE_ID), ACTOR_ID, ACTOR_USERNAME, ACTOR_ROLES));
        verify(eventPublisher, never()).publishEvent(any());
    }
}
