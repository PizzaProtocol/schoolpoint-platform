package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class EmailVerificationServiceTest {

    private UserRepository userRepository;
    private OutboxService outboxService;
    private EmailVerificationService service;
    private UserEntity user;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        outboxService = mock(OutboxService.class);
        service = new EmailVerificationService(userRepository, outboxService, Clock.fixed(Instant.now(), ZoneOffset.UTC), mock(Audit.class));
        user = UserTestBuilder.aUser().withId(1L).build();
    }

    @Test
    void generateToken_savesTokenAndReturns() {
        when(userRepository.save(any())).thenReturn(user);

        String token = service.generateToken(user);

        assertNotNull(token);
        assertNotNull(user.getEmailVerificationToken());
        assertNotNull(user.getEmailVerificationExpiresAt());
        verify(userRepository).save(user);
    }

    @Test
    void verifyEmail_success() {
        String token = "test-token";
        user.setEmailVerificationToken(token);
        user.setEmailVerificationExpiresAt(Instant.now().plusSeconds(3600));
        user.setEmailVerified(false);

        when(userRepository.findByEmailVerificationToken(token)).thenReturn(Optional.of(user));
        when(userRepository.save(any())).thenReturn(user);

        service.verifyEmail(token);

        assertTrue(user.isEmailVerified());
        assertNotNull(user.getEmailVerifiedAt());
        // Token is preserved so that reusing the same link returns EMAIL_ALREADY_VERIFIED
        assertNotNull(user.getEmailVerificationToken());
        assertNotNull(user.getEmailVerificationExpiresAt());
    }

    @Test
    void verifyEmail_alreadyVerified_returns409() {
        String token = "test-token";
        user.setEmailVerificationToken(token);
        user.setEmailVerified(true);

        when(userRepository.findByEmailVerificationToken(token)).thenReturn(Optional.of(user));

        var ex = assertThrows(EmailVerificationService.VerificationException.class,
            () -> service.verifyEmail(token));
        assertEquals("EMAIL_ALREADY_VERIFIED", ex.getCode());
    }

    @Test
    void verifyEmail_expiredToken_returns400() {
        String token = "expired-token";
        user.setEmailVerificationToken(token);
        user.setEmailVerificationExpiresAt(Instant.now().minusSeconds(1));
        user.setEmailVerified(false);

        when(userRepository.findByEmailVerificationToken(token)).thenReturn(Optional.of(user));

        var ex = assertThrows(EmailVerificationService.VerificationException.class,
            () -> service.verifyEmail(token));
        assertEquals("VERIFICATION_TOKEN_EXPIRED", ex.getCode());
    }

    @Test
    void verifyEmail_invalidToken_returns400() {
        when(userRepository.findByEmailVerificationToken("invalid")).thenReturn(Optional.empty());

        var ex = assertThrows(EmailVerificationService.VerificationException.class,
            () -> service.verifyEmail("invalid"));
        assertEquals("INVALID_VERIFICATION_TOKEN", ex.getCode());
    }

    @Test
    void verifyEmail_nullToken_returns400() {
        var ex = assertThrows(EmailVerificationService.VerificationException.class,
            () -> service.verifyEmail(null));
        assertEquals("INVALID_VERIFICATION_TOKEN", ex.getCode());
    }

    @Test
    void verifyEmail_blankToken_returns400() {
        var ex = assertThrows(EmailVerificationService.VerificationException.class,
            () -> service.verifyEmail("  "));
        assertEquals("INVALID_VERIFICATION_TOKEN", ex.getCode());
    }

    @Test
    void resendVerification_generatesTokenAndEmitsOutboxEvent() {
        user.setEmailVerified(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(userRepository.save(any())).thenReturn(user);

        service.resendVerification(1L);

        assertNotNull(user.getEmailVerificationToken());
        verify(userRepository).save(user);
        verify(outboxService).append(eq("User"), eq("1"), anyList());
    }

    @Test
    void resendVerification_alreadyVerified_throwsConflict() {
        user.setEmailVerified(true);
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThrows(DuplicateException.class, () -> service.resendVerification(1L));

        verify(outboxService, never()).append(any(), any(), anyList());
    }

    @Test
    void resendVerification_userNotFound_throws() {
        when(userRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> service.resendVerification(999L));

        verify(outboxService, never()).append(any(), any(), anyList());
    }

    @Test
    void verifyByAdmin_success() {
        user.setEmailVerified(false);
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(userRepository.save(any())).thenReturn(user);

        service.verifyByAdmin(1L);

        assertTrue(user.isEmailVerified());
        assertNotNull(user.getEmailVerifiedAt());
    }

    @Test
    void verifyByAdmin_alreadyVerified_throwsConflict() {
        user.setEmailVerified(true);
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThrows(DuplicateException.class, () -> service.verifyByAdmin(1L));
    }
}
