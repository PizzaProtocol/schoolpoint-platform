package ru.ildar.schoolpoint.setup.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.authorization.security.service.RoleAssignmentService;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;
import ru.ildar.schoolpoint.setup.dto.InitialAdminRequest;
import ru.ildar.schoolpoint.setup.exception.SetupAlreadyCompletedException;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SetupServiceTest {

    @Mock
    private AdministratorIntegrityService administratorIntegrityService;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private UserFactory userFactory;

    @Mock
    private BootstrapPersistenceService bootstrapPersistenceService;

    @Mock
    private RoleAssignmentService roleAssignmentService;

    @Mock
    private UserPreferenceService userPreferenceService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @Mock
    private Audit audit;

    @Captor
    private ArgumentCaptor<Object> auditCaptor;

    private SetupService setupService;

    private static final InitialAdminRequest REQUEST = new InitialAdminRequest(
            "admin", "admin@schoolpoint.local", "Str0ng!Pass", "System Admin"
    );

    @BeforeEach
    void setUp() {
        setupService = new SetupService(
                administratorIntegrityService,
                passwordEncoder,
                userFactory,
                bootstrapPersistenceService,
                roleAssignmentService,
                userPreferenceService,
                audit
        );
    }

    private UserEntity mockSavedUser() {
        when(passwordEncoder.encode(anyString())).thenReturn("encodedHash");
        UserEntity mockUser = mock(UserEntity.class);
        when(mockUser.getId()).thenReturn(1L);
        when(mockUser.getUsername()).thenReturn("admin");
        when(userFactory.create(any(UserCreationSpec.class), any(UserCreationPolicy.class)))
                .thenReturn(mockUser);
        when(bootstrapPersistenceService.saveInitialAdmin(mockUser)).thenReturn(mockUser);
        return mockUser;
    }

    // ========== getSetupStatus() ==========

    @Test
    void getSetupStatus_whenNoSystemAdmin_returnsNotInitialized() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);

        var status = setupService.getSetupStatus();

        assertFalse(status.initialized());
    }

    @Test
    void getSetupStatus_whenSystemAdminExists_returnsInitialized() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(true);

        var status = setupService.getSetupStatus();

        assertTrue(status.initialized());
    }

    // ========== createInitialSystemAdmin() — success ==========

    @Test
    void createInitialSystemAdmin_whenNoSystemAdmin_succeeds() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);
        UserEntity mockUser = mockSavedUser();

        setupService.createInitialSystemAdmin(REQUEST);

        verify(roleAssignmentService).assignSystemAdmin(mockUser);
        verify(mockUser).requirePasswordChange();
        verify(bootstrapPersistenceService).saveInitialAdmin(mockUser);
        verify(userPreferenceService).createDefaultPreferences(mockUser);
        verify(eventPublisher).publishEvent(any());
    }

    @Test
    void createInitialSystemAdmin_auditEventTypeIsBootstrap() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);
        mockSavedUser();

        setupService.createInitialSystemAdmin(REQUEST);

        verify(eventPublisher).publishEvent(argThat((Object cmd) ->
                ((ru.ildar.schoolpoint.audit.event.AuditDomainEvent) cmd).eventType() == AuditEventType.SYSTEM_BOOTSTRAP_COMPLETED
        ));
    }

    @Test
    void createInitialSystemAdmin_auditPayloadContainsMetadata() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);
        mockSavedUser();

        setupService.createInitialSystemAdmin(REQUEST);

        verify(eventPublisher).publishEvent(auditCaptor.capture());
        var cmd = (ru.ildar.schoolpoint.audit.event.AuditDomainEvent) auditCaptor.getValue();
        assertNotNull(cmd.details());
    }

    // ========== createInitialSystemAdmin() — preconditions ==========

    @Test
    void createInitialSystemAdmin_whenSystemAdminAlreadyExists_throwsException() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(true);

        assertThrows(SetupAlreadyCompletedException.class,
                () -> setupService.createInitialSystemAdmin(REQUEST));

        verify(passwordEncoder, never()).encode(any());
        verify(userFactory, never()).create(any(), any());
        verify(bootstrapPersistenceService, never()).saveInitialAdmin(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void createInitialSystemAdmin_whenRoleMissing_throwsException() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("encodedHash");
        UserEntity mockUser = mock(UserEntity.class);
        when(userFactory.create(any(UserCreationSpec.class), any(UserCreationPolicy.class)))
                .thenReturn(mockUser);
        doThrow(new IllegalStateException("SYSTEM_ADMIN role is missing"))
                .when(roleAssignmentService).assignSystemAdmin(mockUser);

        assertThrows(IllegalStateException.class,
                () -> setupService.createInitialSystemAdmin(REQUEST));

        verify(bootstrapPersistenceService, never()).saveInitialAdmin(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    // ========== createInitialSystemAdmin() — persistence exceptions ==========

    @Test
    void createInitialSystemAdmin_whenConstraintViolation_throwsSetupAlreadyCompleted() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("encodedHash");
        UserEntity mockUser = mock(UserEntity.class);
        when(userFactory.create(any(UserCreationSpec.class), any(UserCreationPolicy.class)))
                .thenReturn(mockUser);
        when(bootstrapPersistenceService.saveInitialAdmin(mockUser))
                .thenThrow(new SetupAlreadyCompletedException("Initial admin already exists"));

        assertThrows(SetupAlreadyCompletedException.class,
                () -> setupService.createInitialSystemAdmin(REQUEST));

        verify(eventPublisher, never()).publishEvent(any());
    }

    // ========== createInitialSystemAdmin() — transaction rollback ==========

    @Test
    void createInitialSystemAdmin_whenPreferenceCreationFails_doesNotAudit() {
        when(administratorIntegrityService.systemAdminExists()).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("encodedHash");
        UserEntity mockUser = mock(UserEntity.class);
        when(userFactory.create(any(UserCreationSpec.class), any(UserCreationPolicy.class)))
                .thenReturn(mockUser);
        when(bootstrapPersistenceService.saveInitialAdmin(mockUser)).thenReturn(mockUser);
        doThrow(new RuntimeException("Preference creation failed"))
                .when(userPreferenceService).createDefaultPreferences(mockUser);

        assertThrows(RuntimeException.class,
                () -> setupService.createInitialSystemAdmin(REQUEST));

        verify(eventPublisher, never()).publishEvent(any());
    }
}