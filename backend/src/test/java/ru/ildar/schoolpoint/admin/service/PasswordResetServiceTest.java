package ru.ildar.schoolpoint.admin.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.ildar.schoolpoint.admin.event.StaffPasswordResetEvent;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.dto.PasswordResetResponse;
import ru.ildar.schoolpoint.user.service.PasswordResetService;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PasswordResetServiceTest {

    private static final Long ACTOR_ID = 1L;
    private static final Long TARGET_ID = 2L;
    private static final String USERNAME = "ivanovi";
    private static final String EMAIL = "ivanovi@school.com";
    private static final String HASHED_PASSWORD = "$2a$10$hashed";
    private static final String NEW_PASSWORD = "AdminChosenPass1!";

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private Audit audit;
    @Mock private Clock clock;
    @Mock private jakarta.persistence.EntityManager entityManager;

    @Captor private ArgumentCaptor<AuditDomainEvent> auditCaptor;
    @Captor private ArgumentCaptor<UserEntity> userCaptor;

    private PasswordResetService passwordResetService;
    private UserEntity targetUser;
    private UserEntity userWithoutEmail;

    @BeforeEach
    void setUp() {
        when(clock.instant()).thenReturn(Instant.now());
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);

        passwordResetService = new PasswordResetService(
                userRepository, passwordEncoder, eventPublisher, audit, clock);
        setField(passwordResetService, "entityManager", entityManager);

        targetUser = UserTestBuilder.aUser()
                .withId(TARGET_ID)
                .withUsername(USERNAME)
                .withEmail(EMAIL)
                .withDisplayName("Ivan O.")
                .withRole("ADMINISTRATOR")
                .build();

        userWithoutEmail = UserTestBuilder.aUser()
                .withId(TARGET_ID)
                .withUsername(USERNAME)
                .withEmail(null)
                .withDisplayName("Ivan O.")
                .withRole("ADMINISTRATOR")
                .build();
    }

    @Test
    void resetPassword_withEmail_publishesEvent() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        when(passwordEncoder.encode(NEW_PASSWORD)).thenReturn(HASHED_PASSWORD);
        when(passwordEncoder.matches(NEW_PASSWORD, HASHED_PASSWORD)).thenReturn(true);
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));

        PasswordResetResponse response = passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        assertNotNull(response);
        assertEquals(TARGET_ID, response.userId());
        assertEquals(USERNAME, response.username());
        assertTrue(response.passwordChangeRequired());
        assertNull(response.temporaryPassword());

        verify(passwordEncoder).encode(NEW_PASSWORD);
        verify(eventPublisher).publishEvent(any(StaffPasswordResetEvent.class));

        verify(userRepository).saveAndFlush(userCaptor.capture());
        assertEquals(HASHED_PASSWORD, userCaptor.getValue().getPasswordHash());

        verify(eventPublisher).publishEvent(auditCaptor.capture());
        assertEquals(AuditEventType.STAFF_PASSWORD_RESET, auditCaptor.getValue().eventType());
    }

    @Test
    void resetPassword_withoutEmail_returnsTemporaryPassword() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(userWithoutEmail));
        when(passwordEncoder.encode(NEW_PASSWORD)).thenReturn(HASHED_PASSWORD);
        when(passwordEncoder.matches(NEW_PASSWORD, HASHED_PASSWORD)).thenReturn(true);
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(userWithoutEmail));

        PasswordResetResponse response = passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        assertNotNull(response);
        assertEquals(TARGET_ID, response.userId());
        assertEquals(USERNAME, response.username());
        assertTrue(response.passwordChangeRequired());
        assertEquals(NEW_PASSWORD, response.temporaryPassword());

        verify(eventPublisher, never()).publishEvent(any());
        verify(userRepository).saveAndFlush(userCaptor.capture());
        assertEquals(HASHED_PASSWORD, userCaptor.getValue().getPasswordHash());
    }

    @Test
    void resetPassword_userNotFound_throws404() {
        when(userRepository.findByIdWithRole(999L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, 999L, NEW_PASSWORD));
        verifyNoInteractions(passwordEncoder, eventPublisher);
    }

    @Test
    void resetPassword_selfReset_throws400() {
        when(userRepository.findByIdWithRole(ACTOR_ID)).thenReturn(Optional.of(targetUser));

        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, ACTOR_ID, NEW_PASSWORD));
        verifyNoInteractions(passwordEncoder, eventPublisher);
    }

    @Test
    void resetPassword_invalidatesTokens() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        when(passwordEncoder.encode(NEW_PASSWORD)).thenReturn(HASHED_PASSWORD);
        when(passwordEncoder.matches(NEW_PASSWORD, HASHED_PASSWORD)).thenReturn(true);
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));

        passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        verify(userRepository).saveAndFlush(userCaptor.capture());
        assertEquals(1L, userCaptor.getValue().getTokenVersion());
        assertNull(userCaptor.getValue().getPasswordChangedAt());
    }

    @Test
    void resetPassword_setsMustChangePassword() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        when(passwordEncoder.encode(NEW_PASSWORD)).thenReturn(HASHED_PASSWORD);
        when(passwordEncoder.matches(NEW_PASSWORD, HASHED_PASSWORD)).thenReturn(true);
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));

        passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        verify(userRepository).saveAndFlush(userCaptor.capture());
        assertTrue(userCaptor.getValue().isMustChangePassword());
        assertNull(userCaptor.getValue().getPasswordChangedAt());
    }

    @Test
    void resetPassword_verifyFalse_throwsIllegalState() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        when(passwordEncoder.encode(NEW_PASSWORD)).thenReturn(HASHED_PASSWORD);
        when(passwordEncoder.matches(NEW_PASSWORD, HASHED_PASSWORD)).thenReturn(false);
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));

        assertThrows(IllegalStateException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD));
    }

    @Test
    void resetPassword_nullActorId_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(null, TARGET_ID, NEW_PASSWORD));
        verifyNoInteractions(userRepository, passwordEncoder, eventPublisher);
    }

    @Test
    void resetPassword_nullTargetId_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, null, NEW_PASSWORD));
        verifyNoInteractions(userRepository, passwordEncoder, eventPublisher);
    }

    @Test
    void resetPassword_nullPassword_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, null));
        verifyNoInteractions(userRepository, passwordEncoder, eventPublisher);
    }

    @Test
    void resetPassword_blankPassword_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, ""));
        verifyNoInteractions(userRepository, passwordEncoder, eventPublisher);
    }

    @Test
    void resetPassword_passwordNotInAudit() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        when(passwordEncoder.encode(NEW_PASSWORD)).thenReturn(HASHED_PASSWORD);
        when(passwordEncoder.matches(NEW_PASSWORD, HASHED_PASSWORD)).thenReturn(true);
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));

        passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        verify(eventPublisher).publishEvent(auditCaptor.capture());
        var details = auditCaptor.getValue().details();
        assertNotNull(details, "audit details must not be null");
    }
}
