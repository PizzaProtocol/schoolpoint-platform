package ru.ildar.schoolpoint.onboarding.application.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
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
 * Tests for duplicate invitation protection in InvitationService.
 * 
 * <p>Verifies that:
 * - Sequential duplicate creation is prevented by checkDuplicateEmail()
 * - Concurrent duplicate creation is prevented by database unique index (V225)
 * - GROUP invitations without email are allowed to have duplicates
 * - The unique partial index uq_invitations_email_org_active covers CREATED, ACTIVE, PENDING
 */
@ExtendWith(MockitoExtension.class)
class InvitationDuplicateProtectionTest {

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
    private AuditDsl auditDsl;
    
    @Mock
    private ApplicationEventPublisher eventPublisher;
    
    @Mock
    private Clock clock;

    @InjectMocks
    private InvitationService invitationService;

    private static final Instant FIXED_INSTANT = Instant.parse("2025-01-01T12:00:00Z");

    @Test
    void createInvitation_sequentialDuplicatePersonal_throwsDuplicateException() {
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
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(tokenHasher.hash(anyString())).thenReturn("hashed-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        
        // First check: no existing invitation
        when(invitationRepository.findPendingByEmailAndOrganizationId("test@example.com", 1L))
            .thenReturn(Optional.empty());
        when(invitationRepository.findByEmailAndOrganizationIdAndStatus(
            eq("test@example.com"), eq(1L), eq(InvitationStatus.CREATED)))
            .thenReturn(Optional.empty());
        when(invitationRepository.findActiveByEmailAndOrganizationId("test@example.com", 1L))
            .thenReturn(Optional.of(mock(Invitation.class))); // Found active!
        
        when(audit.record()).thenReturn(auditDsl);
        
        // Act & Assert
        assertThrows(DuplicateException.class, () ->
            invitationService.createInvitation(command, 1L)
        );
        
        // Should not have saved
        verify(invitationRepository, never()).save(any(Invitation.class));
    }

    @Test
    void createInvitation_sequentialDuplicateGroupWithEmail_throwsDuplicateException() {
        // Arrange
        CreateInvitationCommand command = new CreateInvitationCommand(
            "group@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(tokenHasher.hash(anyString())).thenReturn("hashed-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        
        // First check: no pending
        when(invitationRepository.findPendingByEmailAndOrganizationId("group@example.com", 1L))
            .thenReturn(Optional.empty());
        // Second check: found CREATED
        when(invitationRepository.findByEmailAndOrganizationIdAndStatus(
            eq("group@example.com"), eq(1L), eq(InvitationStatus.CREATED)))
            .thenReturn(Optional.of(mock(Invitation.class)));
        
        when(audit.record()).thenReturn(auditDsl);
        
        // Act & Assert
        assertThrows(DuplicateException.class, () ->
            invitationService.createInvitation(command, 1L)
        );
    }

    @Test
    void createInvitation_groupWithoutEmail_allowsMultiple() {
        // Arrange
        CreateInvitationCommand command1 = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        CreateInvitationCommand command2 = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("token-1", "token-2");
        when(tokenHasher.hash(anyString())).thenReturn("hashed-token-1", "hashed-token-2");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        when(invitationRepository.save(any(Invitation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(audit.record()).thenReturn(auditDsl);
        
        // Act
        InvitationResponse response1 = invitationService.createInvitation(command1, 1L);
        InvitationResponse response2 = invitationService.createInvitation(command2, 1L);
        
        // Assert
        assertNotNull(response1);
        assertNotNull(response2);
        assertNotEquals(response1.id(), response2.id());
        
        // Both should be saved
        verify(invitationRepository, times(4)).save(any(Invitation.class)); // 2 saves each (create + activate)
    }

    @Test
    void createInvitation_concurrentDuplicate_persistsButThrowsDuplicateException() {
        // This test simulates the scenario where checkDuplicateEmail() passes
        // but a concurrent transaction creates the same invitation before we save.
        // The DataIntegrityViolationException from the unique index (V225) should
        // be caught and converted to DuplicateException.
        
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
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(tokenHasher.hash(anyString())).thenReturn("hashed-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        
        // All duplicate checks pass (no existing invitation found)
        when(invitationRepository.findPendingByEmailAndOrganizationId("test@example.com", 1L))
            .thenReturn(Optional.empty());
        when(invitationRepository.findByEmailAndOrganizationIdAndStatus(
            eq("test@example.com"), eq(1L), eq(InvitationStatus.CREATED)))
            .thenReturn(Optional.empty());
        when(invitationRepository.findActiveByEmailAndOrganizationId("test@example.com", 1L))
            .thenReturn(Optional.empty());
        
        // But save throws DataIntegrityViolationException (unique index violation)
        DataIntegrityViolationException uniqueViolation = new DataIntegrityViolationException(
            "Unique constraint violation",
            new java.sql.SQLException("duplicate key value violates unique constraint \"uq_invitations_email_org_active\"", "23505")
        );
        when(invitationRepository.save(any(Invitation.class)))
            .thenThrow(uniqueViolation);
        
        when(audit.record()).thenReturn(auditDsl);
        
        // Act & Assert
        assertThrows(DuplicateException.class, () ->
            invitationService.createInvitation(command, 1L)
        );
    }

    @Test
    void checkDuplicateEmail_checksAllActiveStatuses() {
        // This test verifies that checkDuplicateEmail checks PENDING, CREATED, and ACTIVE
        // We can't directly test the private method, but we can verify the repository calls
        // by checking the behavior through createInvitation
        
        // Test PENDING
        testDuplicateCheckForStatus(InvitationStatus.PENDING, "PENDING");
        
        // Test CREATED
        testDuplicateCheckForStatus(InvitationStatus.CREATED, "CREATED");
        
        // Test ACTIVE
        testDuplicateCheckForStatus(InvitationStatus.ACTIVE, "ACTIVE");
    }

    private void testDuplicateCheckForStatus(InvitationStatus status, String statusName) {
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
        
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));
        when(tokenGenerator.generate()).thenReturn("generated-token");
        when(tokenHasher.hash(anyString())).thenReturn("hashed-token");
        when(organizationNameResolver.resolveName(1L)).thenReturn("Test Org");
        when(audit.record()).thenReturn(auditDsl);
        
        // Reset all mocks
        reset(invitationRepository);
        
        // Set up: only the specific status returns an invitation
        when(invitationRepository.findPendingByEmailAndOrganizationId("test@example.com", 1L))
            .thenReturn(status == InvitationStatus.PENDING ? Optional.of(mock(Invitation.class)) : Optional.empty());
        when(invitationRepository.findByEmailAndOrganizationIdAndStatus(
            eq("test@example.com"), eq(1L), eq(InvitationStatus.CREATED)))
            .thenReturn(status == InvitationStatus.CREATED ? Optional.of(mock(Invitation.class)) : Optional.empty());
        when(invitationRepository.findActiveByEmailAndOrganizationId("test@example.com", 1L))
            .thenReturn(status == InvitationStatus.ACTIVE ? Optional.of(mock(Invitation.class)) : Optional.empty());
        
        // Act & Assert
        assertThrows(DuplicateException.class, () ->
            invitationService.createInvitation(command, 1L),
            "Should throw for " + statusName + " status"
        );
    }
}
