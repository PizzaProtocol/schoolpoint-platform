package ru.ildar.schoolpoint.onboarding.application.service;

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
import ru.ildar.schoolpoint.onboarding.domain.InvitationTokenGenerator;
import ru.ildar.schoolpoint.onboarding.domain.security.InvitationTokenHasher;
import ru.ildar.schoolpoint.onboarding.domain.OrganizationNameResolver;
import ru.ildar.schoolpoint.onboarding.domain.model.Invitation;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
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
 * Tests for invitation expiration policy.
 * 
 * <p>Calls production InvitationService.calculateExpiresAt() via reflection
 * to verify the actual implementation formula: now + 7 days.
 */
@ExtendWith(MockitoExtension.class)
class InvitationExpirationPolicyTest {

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

    private static final Instant FIXED_INSTANT = Instant.parse("2025-01-01T12:00:00Z");
    private static final int DEFAULT_LINK_EXPIRY_DAYS = 7;

    @Test
    void trial_linkExpiryIndependentOfTrialDuration_usesProductionCode() throws Exception {
        // Setup Clock mock to return fixed instant
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));

        // TRIAL invitation with 30 days trial duration
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            30,
            null
        );
        
        // Call production calculateExpiresAt via reflection
        LocalDateTime actualExpiresAt = invokeCalculateExpiresAt(command);
        
        LocalDateTime expectedExpiresAt = LocalDateTime.ofInstant(FIXED_INSTANT, ZoneId.of("UTC")).plusDays(DEFAULT_LINK_EXPIRY_DAYS);
        
        assertEquals(expectedExpiresAt, actualExpiresAt);
        assertNotEquals(LocalDateTime.ofInstant(FIXED_INSTANT, ZoneId.of("UTC")).plusDays(30), actualExpiresAt);
    }

    @Test
    void registration_linkExpiryIndependentOfTrialDuration_usesProductionCode() throws Exception {
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));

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
        
        LocalDateTime actualExpiresAt = invokeCalculateExpiresAt(command);
        LocalDateTime expectedExpiresAt = LocalDateTime.ofInstant(FIXED_INSTANT, ZoneId.of("UTC")).plusDays(DEFAULT_LINK_EXPIRY_DAYS);
        
        assertEquals(expectedExpiresAt, actualExpiresAt);
    }

    @Test
    void group_linkExpirySameAsPersonal_usesProductionCode() throws Exception {
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));

        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.TRIAL,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            14,
            10
        );
        
        LocalDateTime actualExpiresAt = invokeCalculateExpiresAt(command);
        LocalDateTime expectedExpiresAt = LocalDateTime.ofInstant(FIXED_INSTANT, ZoneId.of("UTC")).plusDays(DEFAULT_LINK_EXPIRY_DAYS);
        
        assertEquals(expectedExpiresAt, actualExpiresAt);
    }

    @Test
    void group_withoutEmail_linkExpirySame_usesProductionCode() throws Exception {
        when(clock.instant()).thenReturn(FIXED_INSTANT);
        when(clock.getZone()).thenReturn(ZoneId.of("UTC"));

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
        
        LocalDateTime actualExpiresAt = invokeCalculateExpiresAt(command);
        LocalDateTime expectedExpiresAt = LocalDateTime.ofInstant(FIXED_INSTANT, ZoneId.of("UTC")).plusDays(DEFAULT_LINK_EXPIRY_DAYS);
        
        assertEquals(expectedExpiresAt, actualExpiresAt);
    }

    /**
     * Invokes the private calculateExpiresAt method via reflection
     * to test the actual production implementation.
     */
    private LocalDateTime invokeCalculateExpiresAt(CreateInvitationCommand command) throws Exception {
        java.lang.reflect.Method method = InvitationService.class.getDeclaredMethod("calculateExpiresAt", CreateInvitationCommand.class);
        method.setAccessible(true);
        return (LocalDateTime) method.invoke(invitationService, command);
    }
}
