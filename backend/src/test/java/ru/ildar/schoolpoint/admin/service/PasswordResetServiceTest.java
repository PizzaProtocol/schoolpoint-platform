package ru.ildar.schoolpoint.admin.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.admin.event.StaffPasswordResetEvent;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.dto.PasswordResetResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.PasswordResetService;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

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
    @Mock private PasswordService passwordService;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private Clock clock;

    @Captor private ArgumentCaptor<UserEntity> userCaptor;

    private PasswordResetService passwordResetService;
    private UserEntity targetUser;
    private UserEntity userWithoutEmail;

    @BeforeEach
    void setUp() {
        when(clock.instant()).thenReturn(Instant.now());
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);

        passwordResetService = new PasswordResetService(
                userRepository, passwordService, eventPublisher, clock);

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

    private void stubPasswordReset() {
        doAnswer(invocation -> {
            UserEntity user = invocation.getArgument(0);
            String rawPassword = invocation.getArgument(1);
            user.adminResetPassword(HASHED_PASSWORD, Instant.now());
            return null;
        }).when(passwordService)
            .adminResetPassword(any(UserEntity.class), anyString(),
                    any(PasswordChangeReason.class), anyBoolean(),
                    any(PasswordChangeActor.class));
    }

    @Test
    void resetPassword_withEmail_publishesEvent() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        stubPasswordReset();

        PasswordResetResponse response = passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        assertNotNull(response);
        assertEquals(TARGET_ID, response.userId());
        assertEquals(USERNAME, response.username());
        assertTrue(response.passwordChangeRequired());
        assertNull(response.temporaryPassword());

        verify(passwordService).adminResetPassword(eq(targetUser), eq(NEW_PASSWORD),
                eq(PasswordChangeReason.ADMIN_RESET), eq(true), any(PasswordChangeActor.class));
        verify(eventPublisher).publishEvent(any(StaffPasswordResetEvent.class));

        verify(userRepository).save(userCaptor.capture());
        assertEquals(HASHED_PASSWORD, userCaptor.getValue().getPasswordHash());
    }

    @Test
    void resetPassword_withoutEmail_returnsTemporaryPassword() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(userWithoutEmail));
        stubPasswordReset();

        PasswordResetResponse response = passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        assertNotNull(response);
        assertEquals(TARGET_ID, response.userId());
        assertEquals(USERNAME, response.username());
        assertTrue(response.passwordChangeRequired());
        assertEquals(NEW_PASSWORD, response.temporaryPassword());

        verify(eventPublisher, never()).publishEvent(any());
        verify(userRepository).save(userCaptor.capture());
        assertEquals(HASHED_PASSWORD, userCaptor.getValue().getPasswordHash());
    }

    @Test
    void resetPassword_userNotFound_throws404() {
        when(userRepository.findByIdWithRole(999L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, 999L, NEW_PASSWORD));
        verifyNoInteractions(passwordService, eventPublisher);
    }

    @Test
    void resetPassword_selfReset_throws400() {
        when(userRepository.findByIdWithRole(ACTOR_ID)).thenReturn(Optional.of(targetUser));

        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, ACTOR_ID, NEW_PASSWORD));
        verifyNoInteractions(passwordService, eventPublisher);
    }

    @Test
    void resetPassword_invalidatesTokens() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        stubPasswordReset();

        passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        verify(userRepository).save(userCaptor.capture());
        assertEquals(1L, userCaptor.getValue().getTokenVersion());
        assertNotNull(userCaptor.getValue().getPasswordChangedAt());
    }

    @Test
    void resetPassword_setsMustChangePassword() {
        when(userRepository.findByIdWithRole(TARGET_ID)).thenReturn(Optional.of(targetUser));
        stubPasswordReset();

        passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, NEW_PASSWORD);

        verify(userRepository).save(userCaptor.capture());
        assertTrue(userCaptor.getValue().isMustChangePassword());
        assertNotNull(userCaptor.getValue().getPasswordChangedAt());
    }

    @Test
    void resetPassword_nullActorId_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(null, TARGET_ID, NEW_PASSWORD));
        verifyNoInteractions(userRepository, passwordService, eventPublisher);
    }

    @Test
    void resetPassword_nullTargetId_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, null, NEW_PASSWORD));
        verifyNoInteractions(userRepository, passwordService, eventPublisher);
    }

    @Test
    void resetPassword_nullPassword_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, null));
        verifyNoInteractions(userRepository, passwordService, eventPublisher);
    }

    @Test
    void resetPassword_blankPassword_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> passwordResetService.resetPassword(ACTOR_ID, TARGET_ID, ""));
        verifyNoInteractions(userRepository, passwordService, eventPublisher);
    }
}
