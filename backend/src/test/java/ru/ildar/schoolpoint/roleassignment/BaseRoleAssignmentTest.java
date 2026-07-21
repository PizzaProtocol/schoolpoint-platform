package ru.ildar.schoolpoint.roleassignment;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.authorization.security.service.RoleAssignmentService;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.roleassignment.mapper.RoleResponseMapper;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
abstract class BaseRoleAssignmentTest {

    @Mock protected UserRepository userRepository;
    @Mock protected RoleRepository roleRepository;
    @Mock protected RolePermissionRepository rolePermissionRepository;
    @Mock protected ApplicationEventPublisher eventPublisher;
    @Mock protected Audit audit;
    @Mock protected AdministratorIntegrityService administratorIntegrityService;
    @Mock protected PermissionResolver permissionResolver;
    @Mock protected TranslationService translationService;

    @Captor protected ArgumentCaptor<AuditDomainEvent> auditCaptor;

    protected RoleAssignmentService service;
    protected RoleResponseMapper roleResponseMapper;

    protected RoleEntity adminRole;
    protected RoleEntity teacherRole;
    protected RoleEntity studentRole;
    protected RoleEntity sysAdminRole;

    @BeforeEach
    void setUp() {
        roleResponseMapper = new RoleResponseMapper(translationService);
        service = new RoleAssignmentService(
            userRepository, roleRepository, rolePermissionRepository,
            audit, administratorIntegrityService, permissionResolver, translationService, roleResponseMapper);

        adminRole = RoleEntity.builder().id(7L).code(RoleCode.ADMINISTRATOR).nameKey("role.administrator.name").build();
        teacherRole = RoleEntity.builder().id(4L).code(RoleCode.TEACHER).nameKey("role.teacher.name").build();
        studentRole = RoleEntity.builder().id(6L).code(RoleCode.STUDENT).nameKey("role.student.name").build();
        sysAdminRole = RoleEntity.builder().id(9L).code(RoleCode.SYSTEM_ADMIN).nameKey("role.system_admin.name").build();

        lenient().when(translationService.translate(anySet())).thenAnswer(invocation -> {
            Set<String> keys = invocation.getArgument(0);
            return keys.stream().collect(java.util.stream.Collectors.toMap(
                    k -> k, k -> k.replace("role.", "").replace(".name", "").toUpperCase()));
        });
        lenient().when(translationService.translate(anyString())).thenAnswer(invocation -> {
            String key = invocation.getArgument(0);
            return key.replace("role.", "").replace(".name", "").toUpperCase();
        });
        lenient().when(userRepository.incrementTokenVersion(anyLong())).thenReturn(1);
    }

    protected void assertAuditCommand(AuditDomainEvent cmd, AuditEventType expectedType,
                                       Long expectedActorId, String expectedActorUsername,
                                       String expectedTargetId, String expectedTargetName,
                                       String expectedTargetType, String expectedDetailsSubstring) {
        assertEquals(expectedType, cmd.eventType());
        if (expectedTargetId != null) {
            assertEquals(expectedTargetId, cmd.resourceId());
        }
        if (expectedTargetName != null) {
            assertEquals(expectedTargetName, cmd.resourceName());
        }
        if (expectedTargetType != null) {
            assertEquals(expectedTargetType, cmd.resourceType());
        }
        if (expectedDetailsSubstring != null) {
            assertNotNull(cmd.details(), "audit details must not be null");
        }
    }

    protected UserEntity mockUser(Long id, String email, UserStatus status, RoleEntity role) {
        UserEntity u = mock(UserEntity.class, withSettings().lenient());
        lenient().when(u.getId()).thenReturn(id);
        lenient().when(u.getEmail()).thenReturn(email);
        lenient().when(u.getDisplayName()).thenReturn("User" + id);
        lenient().when(u.getUsername()).thenReturn("user" + id);
        lenient().when(u.getStatus()).thenReturn(status);
        lenient().when(u.getRole()).thenReturn(role);
        return u;
    }

    protected UserEntity mockUserWithRole(RoleEntity role) {
        UserEntity u = mock(UserEntity.class, withSettings().lenient());
        lenient().when(u.getId()).thenReturn(99L);
        lenient().when(u.getEmail()).thenReturn("actor@test.com");
        lenient().when(u.getDisplayName()).thenReturn("Actor");
        lenient().when(u.getUsername()).thenReturn("actor");
        lenient().when(u.getRole()).thenReturn(role);
        return u;
    }

    protected UserEntity mockUserWithMutableRole(Long id, AtomicReference<RoleEntity> roleRef) {
        UserEntity u = mock(UserEntity.class, withSettings().lenient());
        lenient().when(u.getId()).thenReturn(id);
        lenient().when(u.getEmail()).thenReturn(id + "@test.com");
        lenient().when(u.getDisplayName()).thenReturn("User" + id);
        lenient().when(u.getUsername()).thenReturn("user" + id);
        lenient().when(u.getStatus()).thenReturn(UserStatus.ACTIVE);
        lenient().when(u.getRole()).thenAnswer(i -> roleRef.get());
        doAnswer(i -> {
            roleRef.set(i.getArgument(0));
            return null;
        }).when(u).setRole(any());
        return u;
    }
}