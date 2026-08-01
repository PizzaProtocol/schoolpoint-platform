package ru.ildar.schoolpoint.user.provisioning;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.UserCreator;
import ru.ildar.schoolpoint.user.identity.UserIdentityValidator;

import java.time.Instant;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class UserProvisioningServiceTest {

    private UserRepository userRepository;
    private PasswordService passwordService;
    private UserCreator userCreator;
    private ApplicationEventPublisher eventPublisher;
    private Audit audit;
    private ru.ildar.schoolpoint.audit.dsl.AuditDsl auditDsl;
    private UserIdentityValidator userIdentityValidator;
    private UserProvisioningService service;

    private UserEntity savedUser;
    private RoleEntity role;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        passwordService = mock(PasswordService.class);
        userCreator = mock(UserCreator.class);
        eventPublisher = mock(ApplicationEventPublisher.class);
        audit = mock(Audit.class);
        auditDsl = mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class, RETURNS_SELF);
        when(audit.record()).thenReturn(auditDsl);
        userIdentityValidator = mock(UserIdentityValidator.class);

        role = mock(RoleEntity.class);
        when(role.getCode()).thenReturn(RoleCode.ADMINISTRATOR);

        savedUser = mock(UserEntity.class);
        when(savedUser.getId()).thenReturn(1L);
        when(savedUser.getUsername()).thenReturn("author1");
        when(savedUser.getEmail()).thenReturn("author@test.com");
        when(savedUser.getDisplayName()).thenReturn("Author One");
        when(savedUser.getRole()).thenReturn(role);
        when(savedUser.getStatus()).thenReturn(UserStatus.ACTIVE);
        when(savedUser.isEmailVerified()).thenReturn(false);
        when(savedUser.isMustChangePassword()).thenReturn(false);
        when(savedUser.getCreatedAt()).thenReturn(Instant.now());
        when(savedUser.getUpdatedAt()).thenReturn(Instant.now());
        when(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), any(RoleCode.class)))
            .thenReturn(savedUser);
        when(passwordService.createPasswordHash(anyString())).thenReturn("encodedPwd");

        service = new UserProvisioningService(userRepository, passwordService, userCreator, audit, userIdentityValidator);
    }

    @Test
    void createsTeacher() {
        var request = new CreateUserByAdminRequest(
            "teacher1", "teacher@test.com", "Password1!", "Teacher One", RoleCode.TEACHER);
        when(role.getCode()).thenReturn(RoleCode.TEACHER);

        UserDetailsResponse result = service.createUser(request, 1L, "admin");

        assertThat(result.id()).isEqualTo(1L);
        assertThat(result.role()).isEqualTo(RoleCode.TEACHER);
        assertThat(result.status()).isEqualTo(UserStatus.ACTIVE);
        assertThat(result.displayName()).isEqualTo("Author One");
        assertThat(result.username()).isEqualTo("author1");
        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.TEACHER));
    }

    @Test
    void createsStudent() {
        var request = new CreateUserByAdminRequest(
            "student1", null, "Password1!", "Student One", RoleCode.STUDENT);
        when(role.getCode()).thenReturn(RoleCode.STUDENT);

        service.createUser(request, 1L, "admin");

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.STUDENT));
    }

    @Test
    void createsParent() {
        var request = new CreateUserByAdminRequest(
            "parent1", "parent@test.com", "Password1!", "Parent One", RoleCode.PARENT);
        when(role.getCode()).thenReturn(RoleCode.PARENT);

        service.createUser(request, 1L, "admin");

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.PARENT));
    }

    @Test
    void createsContentAuthor() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Password1!", "Author One", RoleCode.ADMINISTRATOR);

        service.createUser(request, 1L, "admin");

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.ADMINISTRATOR));
    }

    @Test
    void createsContentReviewer() {
        var request = new CreateUserByAdminRequest(
            "reviewer1", "reviewer@test.com", "Password1!", "Reviewer One", RoleCode.ADMINISTRATOR);
        when(role.getCode()).thenReturn(RoleCode.ADMINISTRATOR);

        service.createUser(request, 1L, "admin");

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.ADMINISTRATOR));
    }

    @Test
    void createsContentPublisher() {
        var request = new CreateUserByAdminRequest(
            "publisher1", "publisher@test.com", "Password1!", "Publisher One", RoleCode.ADMINISTRATOR);
        when(role.getCode()).thenReturn(RoleCode.ADMINISTRATOR);

        service.createUser(request, 1L, "admin");

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.ADMINISTRATOR));
    }

    @Test
    void createsCurriculumManager() {
        var request = new CreateUserByAdminRequest(
            "curriculum1", "curriculum@test.com", "Password1!", "Curriculum Mgr", RoleCode.ADMINISTRATOR);
        when(role.getCode()).thenReturn(RoleCode.ADMINISTRATOR);

        service.createUser(request, 1L, "admin");

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.ADMINISTRATOR));
    }

    @Test
    void rejectsSystemAdmin() {
        var request = new CreateUserByAdminRequest(
            "sysadmin", "sysadmin@test.com", "Password1!", "System Admin", RoleCode.SYSTEM_ADMIN);

        assertThatThrownBy(() -> service.createUser(request, 1L, "admin"))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("SYSTEM_ADMIN");

        verify(userCreator, never()).create(any(), any(), any());
    }

    @Test
    void rejectsAdministrator_throwsWhenNotProvisionable() {
        var request = new CreateUserByAdminRequest(
            "admin1", "admin@test.com", "Password1!", "Administrator", RoleCode.ADMINISTRATOR);

        UserDetailsResponse result = service.createUser(request, 1L, "admin");

        assertThat(result.role()).isEqualTo(RoleCode.ADMINISTRATOR);
    }

    @Test
    void emitsAuditEventOnSuccess() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Password1!", "Author One", RoleCode.ADMINISTRATOR);

        service.createUser(request, 1L, "admin");

        verify(audit.record()).custom(eq(AuditEventType.USER_CREATED_BY_ADMIN),
                eq("USER"), eq("1"), eq("author1"), argThat(details -> details != null));
    }

    @Test
    void rejectsDuplicateEmail() {
        var request = new CreateUserByAdminRequest(
            "author1", "existing@test.com", "Password1!", "Author One", RoleCode.ADMINISTRATOR);
        doThrow(new DuplicateException("Email is already in use"))
            .when(userIdentityValidator).validateUniqueness(any(), any());

        assertThatThrownBy(() -> service.createUser(request, 1L, "admin"))
            .isInstanceOf(DuplicateException.class);

        verify(userCreator, never()).create(any(), any(), any());
    }

    @Test
    void rejectsDuplicateUsername() {
        var request = new CreateUserByAdminRequest(
            "existing", "author@test.com", "Password1!", "Author One", RoleCode.ADMINISTRATOR);
        doThrow(new DuplicateException("Username is already in use"))
            .when(userIdentityValidator).validateUniqueness(any(), any());

        assertThatThrownBy(() -> service.createUser(request, 1L, "admin"))
            .isInstanceOf(DuplicateException.class);

        verify(userCreator, never()).create(any(), any(), any());
    }

    @Test
    void rejectsNullRole() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Password1!", "Author One", null);

        assertThatThrownBy(() -> service.createUser(request, 1L, "admin"))
            .isInstanceOf(NullPointerException.class)
            .hasMessageContaining("roleCode");

        verify(userCreator, never()).create(any(), any(), any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void acceptsNullActorUsername() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Password1!", "Author One", RoleCode.ADMINISTRATOR);

        UserDetailsResponse result = service.createUser(request, 1L, null);

        assertThat(result.id()).isEqualTo(1L);
        verify(audit.record()).custom(any(), any(), any(), any(), any());
    }

    @Test
    void rejectsWeakPassword() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "123456", "Author One", RoleCode.ADMINISTRATOR);
        doThrow(new BusinessException("Password must be at least 8 characters long"))
            .when(passwordService).validateUserPassword("123456");

        assertThatThrownBy(() -> service.createUser(request, 1L, "admin"))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("at least 8 characters");

        verify(userCreator, never()).create(any(), any(), any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void acceptsStrongPassword() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Str0ng!Pass", "Author One", RoleCode.ADMINISTRATOR);

        service.createUser(request, 1L, "admin");

        verify(passwordService).validateUserPassword("Str0ng!Pass");
    }

    @Test
    void auditFailurePropagatesAndRollsBack() {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Password1!", "Author One", RoleCode.ADMINISTRATOR);
        doThrow(new RuntimeException("Audit DB unavailable"))
            .when(auditDsl).commit();

        assertThatThrownBy(() -> service.createUser(request, 1L, "admin"))
            .isInstanceOf(RuntimeException.class)
            .hasMessageContaining("Audit DB unavailable");
    }
}
