package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.auth.dto.EmailChangeRequestDto;
import ru.ildar.schoolpoint.auth.dto.EmailChangeResponseDto;
import ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.event.EmailChangeConfirmedEvent;
import ru.ildar.schoolpoint.auth.event.EmailChangeRequestedEvent;
import ru.ildar.schoolpoint.auth.ratelimit.EmailChangeRateLimiter;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.RateLimitExceededException;
import ru.ildar.schoolpoint.common.exception.UnauthorizedException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailChangeServiceTest {

    @Mock
    private EmailChangeRequestRepository emailChangeRequestRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private OutboxService outboxService;

    @Mock
    private SecureRandom secureRandom;

    @Mock
    private EmailChangeRateLimiter rateLimiter;

    @Mock
    private PasswordService passwordService;

    @Mock
    private Audit audit;

    @Mock
    private MeterRegistry meterRegistry;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @Mock
    private EmailVerificationService emailVerificationService;

    private Clock clock;
    private EmailChangeService emailChangeService;

    private static final Long USER_ID = 1L;
    private static final String CURRENT_EMAIL = "old@example.com";
    private static final String NEW_EMAIL = "new@example.com";
    private static final String CORRECT_PASSWORD = "correctPassword";
    private static final String IP_ADDRESS = "127.0.0.1";

    @BeforeEach
    void setUp() {
        clock = Clock.fixed(Instant.parse("2024-01-01T00:00:00Z"), ZoneOffset.UTC);
        lenient().when(meterRegistry.counter(any())).thenReturn(mock(Counter.class));
        lenient().when(audit.record()).thenReturn(mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class, RETURNS_SELF));
        emailChangeService = new EmailChangeService(
                emailChangeRequestRepository,
                userRepository,
                outboxService,
                secureRandom,
                clock,
                rateLimiter,
                passwordService,
                meterRegistry,
                emailVerificationService,
                audit
        );
        lenient().when(rateLimiter.tryAcquire(any())).thenReturn(true);
    }

    @Test
    void createRequest_success() {
        when(rateLimiter.tryAcquire(any())).thenReturn(true);
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        mockFindUser(user);
        mockPasswordMatch(CORRECT_PASSWORD, true);
        mockNoEmailConflict(NEW_EMAIL);
        mockNoActiveRequest();

        emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, CORRECT_PASSWORD), IP_ADDRESS);

        ArgumentCaptor<EmailChangeRequestEntity> requestCaptor = ArgumentCaptor.forClass(EmailChangeRequestEntity.class);
        verify(emailChangeRequestRepository).save(requestCaptor.capture());
        EmailChangeRequestEntity savedRequest = requestCaptor.getValue();
        assertEquals(USER_ID, savedRequest.getUserId());
        assertEquals(CURRENT_EMAIL, savedRequest.getCurrentEmail());
        assertEquals(NEW_EMAIL, savedRequest.getNewEmail());
        assertEquals(EmailChangeStatus.PENDING, savedRequest.getStatus());
        verify(eventPublisher).publishEvent(any(EmailChangeRequestedEvent.class));
    }

    @Test
    void createRequest_bootstrapAccount_succeeds() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .withBootstrapAccount(true)
                .build();
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL.toLowerCase())).thenReturn(false);
        when(emailChangeRequestRepository.existsByNewEmailIgnoreCaseAndStatus(any(), any())).thenReturn(false);
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(any(), any())).thenReturn(Optional.empty());
        when(passwordService.matches(eq(CORRECT_PASSWORD), any())).thenReturn(true);

        emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, CORRECT_PASSWORD), IP_ADDRESS);

        verify(emailChangeRequestRepository).save(any(EmailChangeRequestEntity.class));
    }

    @Test
    void createRequest_nullPassword() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));

        assertThrows(BusinessException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, null), IP_ADDRESS));
        verify(emailChangeRequestRepository, never()).save(any());
    }

    @Test
    void createRequest_blankPassword() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));

        assertThrows(BusinessException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, "   "), IP_ADDRESS));
        verify(emailChangeRequestRepository, never()).save(any());
    }

    @Test
    void createRequest_wrongPassword() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        when(passwordService.matches("wrongPassword", user.getPasswordHash())).thenReturn(false);

        assertThrows(UnauthorizedException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, "wrongPassword"), IP_ADDRESS));
        verify(emailChangeRequestRepository, never()).save(any());
    }

    @Test
    void createRequest_emailAlreadyExists() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        when(passwordService.matches(CORRECT_PASSWORD, user.getPasswordHash())).thenReturn(true);
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(true);

        assertThrows(DuplicateException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, CORRECT_PASSWORD), IP_ADDRESS));
        verify(emailChangeRequestRepository, never()).save(any());
    }

    @Test
    void createRequest_sameEmail() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        when(passwordService.matches(CORRECT_PASSWORD, user.getPasswordHash())).thenReturn(true);

        assertThrows(BusinessException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(CURRENT_EMAIL, CORRECT_PASSWORD), IP_ADDRESS));
        verify(emailChangeRequestRepository, never()).save(any());
    }

    @Test
    void createRequest_existingPendingRequest_cancelsOld() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();
        EmailChangeRequestEntity oldRequest = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, "old-new@example.com", "old-hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        when(passwordService.matches(CORRECT_PASSWORD, user.getPasswordHash())).thenReturn(true);
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(false);
        when(emailChangeRequestRepository.existsByNewEmailIgnoreCaseAndStatus(NEW_EMAIL, EmailChangeStatus.PENDING)).thenReturn(false);
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.of(oldRequest));

        emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, CORRECT_PASSWORD), IP_ADDRESS);

        assertEquals(EmailChangeStatus.CANCELLED, oldRequest.getStatus());
        verify(emailChangeRequestRepository).save(any(EmailChangeRequestEntity.class));
    }

    @Test
    void createRequest_dataIntegrityViolation() {
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();

        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        when(passwordService.matches(CORRECT_PASSWORD, user.getPasswordHash())).thenReturn(true);
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(false);
        when(emailChangeRequestRepository.existsByNewEmailIgnoreCaseAndStatus(NEW_EMAIL, EmailChangeStatus.PENDING)).thenReturn(false);
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.empty());
        when(emailChangeRequestRepository.save(any())).thenThrow(new DataIntegrityViolationException("duplicate key"));

        assertThrows(DuplicateException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, CORRECT_PASSWORD), IP_ADDRESS));
    }

    @Test
    void createRequest_rateLimited() {
        when(rateLimiter.tryAcquire(USER_ID)).thenReturn(false);

        assertThrows(RateLimitExceededException.class,
                () -> emailChangeService.createRequest(USER_ID, dto(NEW_EMAIL, CORRECT_PASSWORD), IP_ADDRESS));
        verifyNoInteractions(userRepository, emailChangeRequestRepository);
    }



    @Test
    void confirmEmailChange_success() {
        String token = "test-token";
        String tokenHash = "a1b2c3d4";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, tokenHash,
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(false);
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));

        emailChangeService.confirmEmailChange(token);

        assertEquals(EmailChangeStatus.CONFIRMED, request.getStatus());
        assertEquals(NEW_EMAIL, user.getEmail());
        verify(eventPublisher).publishEvent(any(EmailChangeConfirmedEvent.class));
    }

    @Test
    void confirmEmailChange_invalidToken() {
        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.empty());

        assertThrows(UnauthorizedException.class, () -> emailChangeService.confirmEmailChange("invalid-token"));
    }

    @Test
    void confirmEmailChange_expiredToken() {
        String token = "test-token";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().minus(1, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));

        assertThrows(BusinessException.class, () -> emailChangeService.confirmEmailChange(token));
        assertEquals(EmailChangeStatus.EXPIRED, request.getStatus());
    }

    @Test
    void confirmEmailChange_expiredToken_alreadyExpired() {
        String token = "test-token";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().minus(1, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );
        request.expire();

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));

        assertThrows(BusinessException.class, () -> emailChangeService.confirmEmailChange(token));
    }

    @Test
    void confirmEmailChange_alreadyConfirmed() {
        String token = "test-token";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );
        request.confirm(clock.instant());

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));

        assertThrows(BusinessException.class, () -> emailChangeService.confirmEmailChange(token));
    }

    @Test
    void confirmEmailChange_cancelledRequest() {
        String token = "test-token";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );
        request.cancel();

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));

        assertThrows(BusinessException.class, () -> emailChangeService.confirmEmailChange(token));
    }

    @Test
    void confirmEmailChange_emailOccupiedDuringConfirmation() {
        String token = "test-token";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(true);

        assertThrows(DuplicateException.class, () -> emailChangeService.confirmEmailChange(token));
    }

    @Test
    void cancelRequest_success() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.of(request));

        emailChangeService.cancelRequest(USER_ID);

        assertEquals(EmailChangeStatus.CANCELLED, request.getStatus());
    }

    @Test
    void cancelRequest_noActiveRequest() {
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> emailChangeService.cancelRequest(USER_ID));
    }

    @Test
    void resendConfirmationEmail_success() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "old-hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.of(request));

        emailChangeService.resendConfirmationEmail(USER_ID);

        assertNotEquals("old-hash", request.getTokenHash());
        verify(eventPublisher).publishEvent(any(EmailChangeRequestedEvent.class));
    }

    @Test
    void resendConfirmationEmail_expiredRequest() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().minus(1, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.of(request));

        assertThrows(BusinessException.class, () -> emailChangeService.resendConfirmationEmail(USER_ID));
    }

    @Test
    void resendConfirmationEmail_noRequest() {
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> emailChangeService.resendConfirmationEmail(USER_ID));
    }

    @Test
    void resendConfirmationEmail_rateLimited() {
        when(rateLimiter.tryAcquire(USER_ID)).thenReturn(false);

        assertThrows(RateLimitExceededException.class, () -> emailChangeService.resendConfirmationEmail(USER_ID));
    }

    @Test
    void getActiveRequestStatus_success() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.of(request));

        Optional<EmailChangeResponseDto> result = emailChangeService.getActiveRequestStatus(USER_ID);

        assertTrue(result.isPresent());
        assertEquals(NEW_EMAIL, result.get().newEmail());
        assertEquals(EmailChangeStatus.PENDING.name(), result.get().status());
    }

    @Test
    void getActiveRequestStatus_noRequest() {
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.empty());

        Optional<EmailChangeResponseDto> result = emailChangeService.getActiveRequestStatus(USER_ID);

        assertFalse(result.isPresent());
    }

    @Test
    void getActiveRequestStatus_expiredRequest() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, "hash",
                clock.instant().minus(1, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );

        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.of(request));

        Optional<EmailChangeResponseDto> result = emailChangeService.getActiveRequestStatus(USER_ID);

        assertFalse(result.isPresent());
    }

    @Test
    void confirmEmailChange_replayAttack_protection() {
        String token = "test-token";
        String tokenHash = "a1b2c3d4";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, tokenHash,
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );
        UserEntity user = UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build();

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(false);
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));

        emailChangeService.confirmEmailChange(token);
        assertEquals(EmailChangeStatus.CONFIRMED, request.getStatus());
        assertEquals(NEW_EMAIL, user.getEmail());
        verify(eventPublisher, times(1)).publishEvent(any(EmailChangeConfirmedEvent.class));

        assertThrows(BusinessException.class, () -> emailChangeService.confirmEmailChange(token));
        verify(eventPublisher, times(1)).publishEvent(any(EmailChangeConfirmedEvent.class));
    }

    @Test
    void confirmEmailChange_dataIntegrityViolation() {
        String token = "test-token";
        String tokenHash = "a1b2c3d4";
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                USER_ID, CURRENT_EMAIL, NEW_EMAIL, tokenHash,
                clock.instant().plus(24, java.time.temporal.ChronoUnit.HOURS), clock.instant()
        );
        UserEntity user = spy(UserTestBuilder.aUser()
                .withId(USER_ID)
                .withEmail(CURRENT_EMAIL)
                .build());

        when(emailChangeRequestRepository.findByTokenHashForUpdate(any())).thenReturn(Optional.of(request));
        when(userRepository.existsByEmailIgnoreCase(NEW_EMAIL)).thenReturn(false);
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
        doThrow(new DataIntegrityViolationException("duplicate key"))
                .when(userRepository).save(user);

        assertThrows(DuplicateException.class, () -> emailChangeService.confirmEmailChange(token));
    }

    // -- helpers --

    private static EmailChangeRequestDto dto(String newEmail, String currentPassword) {
        if (currentPassword == null) {
            return new EmailChangeRequestDto(newEmail, null);
        }
        return new EmailChangeRequestDto(newEmail, currentPassword);
    }

    private void mockFindUser(UserEntity user) {
        when(userRepository.findByIdWithRole(USER_ID)).thenReturn(Optional.of(user));
    }

    private void mockPasswordMatch(String password, boolean matches) {
        when(passwordService.matches(eq(password), any())).thenReturn(matches);
    }

    private void mockNoEmailConflict(String email) {
        when(userRepository.existsByEmailIgnoreCase(email)).thenReturn(false);
        when(emailChangeRequestRepository.existsByNewEmailIgnoreCaseAndStatus(email, EmailChangeStatus.PENDING)).thenReturn(false);
    }

    private void mockNoActiveRequest() {
        when(emailChangeRequestRepository.findActivePendingRequestByUserId(USER_ID, EmailChangeStatus.PENDING)).thenReturn(Optional.empty());
    }
}
