package ru.ildar.schoolpoint.systemadmin;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxService;
import ru.ildar.schoolpoint.common.mail.MailProperties;
import ru.ildar.schoolpoint.systemadmin.dto.CreateSystemAdminRequest;
import ru.ildar.schoolpoint.systemadmin.dto.CreateSystemAdminResponse;
import ru.ildar.schoolpoint.systemadmin.service.SystemAdminManagementService;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.UserCreator;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class SystemAdminManagementServiceTest {

    private UserRepository userRepository;
    private PasswordEncoder passwordEncoder;
    private ApplicationEventPublisher eventPublisher;
    private Audit audit;
    private OutboxService outboxService;
    private MailProperties mailProperties;
    private UserCreator userCreator;
    private SystemAdminManagementService service;

    private UserEntity actorUser;
    private RoleEntity systemAdminRole;
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2025-01-01T00:00:00Z"), ZoneId.of("UTC"));

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        when(passwordEncoder.matches(anyString(), anyString())).thenReturn(true);
        eventPublisher = mock(ApplicationEventPublisher.class);
        audit = mock(Audit.class);
        outboxService = mock(OutboxService.class);
        mailProperties = mock(MailProperties.class);
        userCreator = mock(UserCreator.class);

        actorUser = mock(UserEntity.class);
        when(actorUser.getId()).thenReturn(1L);
        when(actorUser.getUsername()).thenReturn("actor");

        systemAdminRole = mock(RoleEntity.class);
        when(systemAdminRole.getCode()).thenReturn(RoleCode.SYSTEM_ADMIN);

        service = new SystemAdminManagementService(
            userRepository, passwordEncoder, audit, outboxService,
            mailProperties, FIXED_CLOCK, userCreator
        );
    }

    private UserEntity mockSavedUser(Long id, String username, String email, String displayName) {
        UserEntity saved = mock(UserEntity.class);
        when(saved.getId()).thenReturn(id);
        when(saved.getUsername()).thenReturn(username);
        when(saved.getEmail()).thenReturn(email);
        when(saved.getDisplayName()).thenReturn(displayName);
        when(saved.getStatus()).thenReturn(UserStatus.ACTIVE);
        when(saved.isMustChangePassword()).thenReturn(true);
        when(saved.getRole()).thenReturn(systemAdminRole);
        when(saved.getPasswordHash()).thenReturn("hashedPassword");
        when(saved.getCreatedAt()).thenReturn(Instant.now());
        return saved;
    }

    @Test
    void createsSystemAdminSuccessfully_withoutShowingPassword() {
        var request = new CreateSystemAdminRequest("newadmin", "newadmin@test.com", "New Admin", false);
        UserEntity saved = mockSavedUser(100L, "newadmin", "newadmin@test.com", "New Admin");

        when(userRepository.existsByUsernameIgnoreCase("newadmin")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("newadmin@test.com")).thenReturn(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(actorUser));
        when(passwordEncoder.encode(anyString())).thenReturn("hashedPassword");
        when(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN)))
            .thenReturn(saved);
        when(mailProperties.frontendUrl()).thenReturn("http://localhost:3000");
        when(userRepository.save(any(UserEntity.class))).thenReturn(saved);

        CreateSystemAdminResponse response = service.createSystemAdmin(request, 1L);

        assertNotNull(response);
        assertNotNull(response.admin());
        assertEquals(100L, response.admin().id());
        assertEquals("newadmin", response.admin().username());
        assertNull(response.temporaryPassword());

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN));
        verify(eventPublisher).publishEvent(argThat((Object cmd) ->
            ((ru.ildar.schoolpoint.audit.event.AuditDomainEvent) cmd).eventType() == AuditEventType.SYSTEM_ADMIN_CREATED
        ));
        verify(outboxService).append(eq("User"), eq("100"), anyList());
    }

    @Test
    void createsSystemAdminSuccessfully_withShowingPassword() {
        var request = new CreateSystemAdminRequest("newadmin", "newadmin@test.com", "New Admin", true);
        UserEntity saved = mockSavedUser(101L, "newadmin", "newadmin@test.com", "New Admin");

        when(userRepository.existsByUsernameIgnoreCase("newadmin")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("newadmin@test.com")).thenReturn(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(actorUser));
        when(passwordEncoder.encode(anyString())).thenReturn("hashedPassword");
        when(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN)))
            .thenReturn(saved);
        when(mailProperties.frontendUrl()).thenReturn("http://localhost:3000");
        when(userRepository.save(any(UserEntity.class))).thenReturn(saved);

        CreateSystemAdminResponse response = service.createSystemAdmin(request, 1L);

        assertNotNull(response);
        assertNotNull(response.admin());
        assertNotNull(response.temporaryPassword());
        assertEquals(20, response.temporaryPassword().length());
        assertTrue(response.temporaryPassword().matches(".*[A-Z].*"));
        assertTrue(response.temporaryPassword().matches(".*[a-z].*"));
        assertTrue(response.temporaryPassword().matches(".*[0-9].*"));

        verify(outboxService).append(eq("User"), eq("101"), anyList());
    }

    @Test
    void throwsDuplicateException_whenUsernameExists() {
        var request = new CreateSystemAdminRequest("existing", "new@test.com", "Existing User", false);
        when(userRepository.existsByUsernameIgnoreCase("existing")).thenReturn(true);

        assertThrows(DuplicateException.class, () ->
            service.createSystemAdmin(request, 1L));

        verify(userCreator, never()).create(any(), any(), any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void throwsDuplicateException_whenEmailExists() {
        var request = new CreateSystemAdminRequest("newadmin", "existing@test.com", "New Admin", false);
        when(userRepository.existsByUsernameIgnoreCase("newadmin")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("existing@test.com")).thenReturn(true);

        assertThrows(DuplicateException.class, () ->
            service.createSystemAdmin(request, 1L));

        verify(userCreator, never()).create(any(), any(), any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void generatesPasswordWithAllCharacterTypes() {
        var request = new CreateSystemAdminRequest("newadmin", "newadmin@test.com", "New Admin", true);
        UserEntity saved = mockSavedUser(102L, "newadmin", "newadmin@test.com", "New Admin");

        when(userRepository.existsByUsernameIgnoreCase("newadmin")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("newadmin@test.com")).thenReturn(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(actorUser));
        when(passwordEncoder.encode(anyString())).thenReturn("someHash");
        when(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN)))
            .thenReturn(saved);
        when(mailProperties.frontendUrl()).thenReturn("http://localhost:3000");
        when(userRepository.save(any(UserEntity.class))).thenReturn(saved);

        var response = service.createSystemAdmin(request, 1L);

        assertNotNull(response.temporaryPassword());
        assertEquals(20, response.temporaryPassword().length());
        assertTrue(response.temporaryPassword().matches(".*[A-Z].*"));
        assertTrue(response.temporaryPassword().matches(".*[a-z].*"));
        assertTrue(response.temporaryPassword().matches(".*[0-9].*"));
    }

    @Test
    void auditsSystemAdminCreated() {
        var request = new CreateSystemAdminRequest("newadmin", "newadmin@test.com", "New Admin", false);
        UserEntity saved = mockSavedUser(103L, "newadmin", "newadmin@test.com", "New Admin");

        when(userRepository.existsByUsernameIgnoreCase("newadmin")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("newadmin@test.com")).thenReturn(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(actorUser));
        when(passwordEncoder.encode(anyString())).thenReturn("hash");
        when(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN)))
            .thenReturn(saved);
        when(mailProperties.frontendUrl()).thenReturn("http://localhost:3000");
        when(userRepository.save(any(UserEntity.class))).thenReturn(saved);

        service.createSystemAdmin(request, 1L);

        verify(eventPublisher).publishEvent(argThat((Object o) -> {
            var cmd = (ru.ildar.schoolpoint.audit.event.AuditDomainEvent) o;
            assertEquals(AuditEventType.SYSTEM_ADMIN_CREATED, cmd.eventType());
            assertEquals("User", cmd.resourceType());
            assertEquals("103", cmd.resourceId());
            assertEquals("newadmin", cmd.resourceName());
            assertNotNull(cmd.details());
            return true;
        }));
    }

    @Test
    void createsUserWithMustChangePassword() {
        var request = new CreateSystemAdminRequest("newadmin", "newadmin@test.com", "New Admin", false);
        UserEntity saved = mockSavedUser(104L, "newadmin", "newadmin@test.com", "New Admin");

        when(userRepository.existsByUsernameIgnoreCase("newadmin")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("newadmin@test.com")).thenReturn(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(actorUser));
        when(passwordEncoder.encode(anyString())).thenReturn("hash");
        when(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN)))
            .thenReturn(saved);
        when(mailProperties.frontendUrl()).thenReturn("http://localhost:3000");
        when(userRepository.save(any(UserEntity.class))).thenReturn(saved);

        service.createSystemAdmin(request, 1L);

        verify(userCreator).create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.SYSTEM_ADMIN));
    }

    @Test
    void resendsInvitation() {
        UserEntity existingAdmin = mock(UserEntity.class);
        when(existingAdmin.getId()).thenReturn(50L);
        when(existingAdmin.getUsername()).thenReturn("existingadmin");
        when(existingAdmin.getEmail()).thenReturn("existing@test.com");
        when(existingAdmin.getDisplayName()).thenReturn("Existing Admin");
        when(existingAdmin.getRole()).thenReturn(systemAdminRole);
        when(mailProperties.frontendUrl()).thenReturn("http://localhost:3000");
        when(userRepository.findById(50L)).thenReturn(Optional.of(existingAdmin));
        when(passwordEncoder.encode(anyString())).thenReturn("newHashedPassword");

        service.resendInvitation(50L, 1L);

        verify(existingAdmin).setPasswordResetToken(anyString());
        verify(existingAdmin).setPasswordResetTokenExpiresAt(any());
        verify(userRepository).save(existingAdmin);
        verify(outboxService).append(eq("User"), eq("50"), anyList());
    }

    @Test
    void resendInvitation_throwsWhenUserNotFound() {
        when(userRepository.findById(999L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () ->
            service.resendInvitation(999L, 1L));
    }

    @Test
    void resendInvitation_throwsWhenNotSystemAdmin() {
        UserEntity regularUser = mock(UserEntity.class);
        when(regularUser.getRole()).thenReturn(null);
        when(userRepository.findById(50L)).thenReturn(Optional.of(regularUser));
        assertThrows(IllegalArgumentException.class, () ->
            service.resendInvitation(50L, 1L));
    }
}
