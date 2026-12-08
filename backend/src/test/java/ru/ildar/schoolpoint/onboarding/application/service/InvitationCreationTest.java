package ru.ildar.schoolpoint.onboarding.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.onboarding.application.dto.command.CreateInvitationCommand;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationResponse;
import ru.ildar.schoolpoint.onboarding.domain.InvitationTokenGenerator;
import ru.ildar.schoolpoint.onboarding.domain.security.InvitationTokenHasher;
import ru.ildar.schoolpoint.onboarding.domain.OrganizationNameResolver;
import ru.ildar.schoolpoint.onboarding.domain.event.InvitationCreatedEvent;
import ru.ildar.schoolpoint.onboarding.domain.model.Invitation;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationStatus;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;
import ru.ildar.schoolpoint.onboarding.domain.repository.InvitationRepository;
import ru.ildar.schoolpoint.organization.application.service.MembershipService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Tests for invitation creation and activation flow.
 * 
 * <p>All dependencies are explicitly mocked including Clock and ApplicationEventPublisher
 * to ensure proper dependency injection into InvitationService.
 */
@ExtendWith(MockitoExtension.class)
class InvitationCreationTest {

    @Mock
    private InvitationRepository invitationRepository;
    
    @Mock
    private IdentityService identityService;
    
    @Mock
    private MembershipService membershipService;
    
    @Mock
    private UserRepository userRepository;
    
    @Mock
    private InvitationTokenGenerator tokenGenerator;
    
    @Mock
    private InvitationTokenHasher tokenHasher;
    
    @Mock
    private OrganizationNameResolver organizationNameResolver;
    
    @Mock
    private Audit audit;
    
    @Mock
    private ru.ildar.schoolpoint.audit.dsl.AuditDsl auditDsl;
    
    @Mock
    private ApplicationEventPublisher eventPublisher;
    
    @Mock
    private Clock clock;

    @InjectMocks
    private InvitationService invitationService;

    @BeforeEach
    void setUp() {
        when(tokenHasher.hash(anyString())).thenReturn("hashed-token");
    }

    private static final Instant FIXED_INSTANT = Instant.parse("2025-01-01T12:00:00Z");

    @Test
    void create_personalInvitation_statusBecomesActive() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        CurrentUser currentUser = new CurrentUser(1L, "admin", false);
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        when(invitationRepository.save(any(Invitation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(audit.record()).thenReturn(auditDsl);
        
        // Act
        InvitationResponse response = invitationService.createInvitation(command, 1L);
        
        // Assert
        assertNotNull(response);
        assertEquals(InvitationStatus.ACTIVE, response.status());
        assertEquals("test@example.com", response.email());
        assertEquals(InvitationMode.PERSONAL, response.mode());
        assertEquals(InvitationTargetRole.TEACHER, response.targetRole());
        
        // Verify activate() was called (status went CREATED -> ACTIVE)
        verify(invitationRepository, times(2)).save(any(Invitation.class));
    }

    @Test
    void create_groupWithoutEmail_statusBecomesActive() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        CurrentUser currentUser = new CurrentUser(1L, "admin", false);
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        when(invitationRepository.save(any(Invitation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(audit.record()).thenReturn(auditDsl);
        
        // Act
        InvitationResponse response = invitationService.createInvitation(command, 1L);
        
        // Assert
        assertNotNull(response);
        assertEquals(InvitationStatus.ACTIVE, response.status());
        assertNull(response.email());
        assertEquals(InvitationMode.GROUP, response.mode());
        assertEquals(InvitationTargetRole.STUDENT, response.targetRole());
        assertEquals(5, response.maxUsages());
        assertEquals(0, response.currentUsages());
    }

    @Test
    void create_groupWithEmail_statusBecomesActive() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            "group@example.com",
            InvitationType.TRIAL,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            30,
            10
        );
        
        CurrentUser currentUser = new CurrentUser(1L, "admin", false);
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        when(invitationRepository.save(any(Invitation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(audit.record()).thenReturn(auditDsl);
        
        // Act
        InvitationResponse response = invitationService.createInvitation(command, 1L);
        
        // Assert
        assertNotNull(response);
        assertEquals(InvitationStatus.ACTIVE, response.status());
        assertEquals("group@example.com", response.email());
        assertEquals(InvitationMode.GROUP, response.mode());
        assertEquals(30, response.trialDurationDays());
        assertEquals(10, response.maxUsages());
    }

    @Test
    void create_personalWithoutEmail_throwsException() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        // Act & Assert
        assertThrows(BusinessException.class, () ->
            invitationService.createInvitation(command, 1L)
        );
    }

    @Test
    void create_groupWithoutMaxUsages_throwsException() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            null
        );
        
        // Act & Assert
        assertThrows(BusinessException.class, () ->
            invitationService.createInvitation(command, 1L)
        );
    }

    @Test
    void create_invitationStoresCreatorIdAndUsername() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );

        UserEntity creator = mock(UserEntity.class);
        when(creator.getUsername()).thenReturn("admin_user");
        when(userRepository.findById(1L)).thenReturn(Optional.of(creator));

        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        when(invitationRepository.save(any(Invitation.class))).thenAnswer(inv -> {
            Invitation saved = inv.getArgument(0);
            saved.setId(100L);
            return saved;
        });
        when(audit.record()).thenReturn(auditDsl);
        when(auditDsl.custom(any(), anyString(), anyString(), anyString(), any())).thenReturn(auditDsl);

        // Act
        invitationService.createInvitation(command, 1L);

        // Assert: createdByUserId and createdByUsername are persisted on the saved invitation
        verify(invitationRepository, times(2)).save(argThat((Invitation inv) ->
            inv.getCreatedByUserId().equals(1L) && "admin_user".equals(inv.getCreatedByUsername())
        ));
    }
}
