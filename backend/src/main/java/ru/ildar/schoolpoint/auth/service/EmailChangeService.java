package ru.ildar.schoolpoint.auth.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.dto.EmailChangeRequestDto;
import ru.ildar.schoolpoint.auth.dto.EmailChangeResponseDto;
import ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeCompletedPayload;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeConfirmedPayload;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload;
import ru.ildar.schoolpoint.auth.event.outbox.EmailVerificationRequestedPayload;
import ru.ildar.schoolpoint.auth.ratelimit.EmailChangeRateLimiter;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.RateLimitExceededException;
import ru.ildar.schoolpoint.common.exception.UnauthorizedException;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.identity.UserIdentityNormalizer;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

enum AuditEvent {
    EMAIL_CHANGE_REQUESTED,
    EMAIL_CHANGE_RESENT,
    EMAIL_CHANGE_CONFIRMED,
    EMAIL_CHANGE_CANCELLED,
    EMAIL_CHANGE_EXPIRED
}

@Slf4j
@Service
public class EmailChangeService {

    private static final int EMAIL_CHANGE_TOKEN_TTL_HOURS = 24;
    private static final int TOKEN_BYTES = 32;

    private static final String METRIC_PREFIX = "email.change";

    private final EmailChangeRequestRepository emailChangeRequestRepository;
    private final UserRepository userRepository;
    private final OutboxService outboxService;
    private final SecureRandom secureRandom;
    private final Clock clock;
    private final EmailChangeRateLimiter rateLimiter;
    private final PasswordEncoder passwordEncoder;
    private final MeterRegistry meterRegistry;
    private final EmailVerificationService emailVerificationService;
    private final Audit audit;

    private final Counter requestedCounter;
    private final Counter confirmedCounter;
    private final Counter completedCounter;
    private final Counter failedCounter;
    private final Counter retryCounter;

    public EmailChangeService(EmailChangeRequestRepository emailChangeRequestRepository,
                              UserRepository userRepository,
                              OutboxService outboxService,
                              SecureRandom secureRandom,
                              Clock clock,
                              EmailChangeRateLimiter rateLimiter,
                              PasswordEncoder passwordEncoder,
                              MeterRegistry meterRegistry,
                              EmailVerificationService emailVerificationService,
                               Audit audit) {
        this.emailChangeRequestRepository = emailChangeRequestRepository;
        this.userRepository = userRepository;
        this.outboxService = outboxService;
        this.secureRandom = secureRandom;
        this.clock = clock;
        this.rateLimiter = rateLimiter;
        this.passwordEncoder = passwordEncoder;
        this.meterRegistry = meterRegistry;
        this.emailVerificationService = emailVerificationService;
        this.audit = audit;
        this.requestedCounter = meterRegistry.counter(METRIC_PREFIX + ".requested");
        this.confirmedCounter = meterRegistry.counter(METRIC_PREFIX + ".confirmed");
        this.completedCounter = meterRegistry.counter(METRIC_PREFIX + ".completed");
        this.failedCounter = meterRegistry.counter(METRIC_PREFIX + ".failed");
        this.retryCounter = meterRegistry.counter(METRIC_PREFIX + ".retry");
    }

    private static String sha256Hash(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }

    private String generateSecureToken() {
        byte[] tokenBytes = new byte[TOKEN_BYTES];
        secureRandom.nextBytes(tokenBytes);
        return HexFormat.of().formatHex(tokenBytes);
    }

    private static String maskEmail(String email) {
        if (email == null || email.isEmpty()) {
            return "***";
        }
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) {
            return "***";
        }
        String localPart = email.substring(0, atIndex);
        String domain = email.substring(atIndex);
        if (localPart.length() <= 2) {
            return "***" + domain;
        }
        return localPart.charAt(0) + "***" + localPart.charAt(localPart.length() - 1) + domain;
    }

    private static String maskIp(String ip) {
        if (ip == null || ip.isBlank()) {
            return "***.***.***.***";
        }
        if (ip.contains(".")) {
            // IPv4: mask last two octets
            String[] parts = ip.split("\\.");
            if (parts.length == 4) {
                return parts[0] + "." + parts[1] + ".xxx.xxx";
            }
        }
        // For IPv6 or unknown format, return masked
        return "***.***.***.***";
    }

    @Transactional
    public void createRequest(Long userId, EmailChangeRequestDto dto, String ipAddress) {
        if (!rateLimiter.tryAcquire(userId)) {
            throw new RateLimitExceededException("Too many email change requests. Please try again later.");
        }

        UserEntity user = userRepository.findByIdWithRole(userId)
                .orElseThrow(() -> new NotFoundException("User not found"));

        if (dto.currentPassword() == null || dto.currentPassword().isBlank()) {
            throw new BusinessException("Требуется текущий пароль");
        }
        if (!passwordEncoder.matches(dto.currentPassword(), user.getPasswordHash())) {
            throw new UnauthorizedException("Текущий пароль указан неверно");
        }

        String newEmail = UserIdentityNormalizer.normalizeEmail(dto.newEmail());
        String currentEmail = user.getEmail() != null 
                ? UserIdentityNormalizer.normalizeEmail(user.getEmail()) 
                : null;

        if (currentEmail != null && currentEmail.equals(newEmail)) {
            throw new BusinessException("New email cannot be the same as current email");
        }

        if (userRepository.existsByEmailIgnoreCase(newEmail)) {
            throw new DuplicateException("Email is already in use");
        }

        if (emailChangeRequestRepository.existsByNewEmailIgnoreCaseAndStatus(newEmail, EmailChangeStatus.PENDING)) {
            throw new DuplicateException("This email is pending verification");
        }

        emailChangeRequestRepository.findActivePendingRequestByUserId(userId, EmailChangeStatus.PENDING)
                .ifPresent(EmailChangeRequestEntity::cancel);

        String rawToken = generateSecureToken();
        String tokenHash = sha256Hash(rawToken);
        Instant now = clock.instant();
        Instant expiresAt = now.plus(EMAIL_CHANGE_TOKEN_TTL_HOURS, ChronoUnit.HOURS);

        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                userId,
                currentEmail,
                newEmail,
                tokenHash,
                expiresAt,
                now
        );

        try {
            emailChangeRequestRepository.save(request);
        } catch (DataIntegrityViolationException e) {
            throw new DuplicateException("This email is already pending verification by another user");
        }

        audit.record()
            .custom(AuditEventType.EMAIL_CHANGED, "USER", String.valueOf(userId), user.getEmail(),
                    ContentDetails.of("USER", String.valueOf(userId), user.getEmail(), "EMAIL_CHANGE_REQUESTED"))
            .by(userId, null, null, null)
            .commit();
        requestedCounter.increment();

        outboxService.append(
                "User",
                userId.toString(),
                List.of(EmailChangeRequestedPayload.create(userId, currentEmail, newEmail, rawToken, clock))
        );
        
    }

    @Transactional
    public void cancelRequest(Long userId) {
        EmailChangeRequestEntity request = emailChangeRequestRepository.findActivePendingRequestByUserId(userId, EmailChangeStatus.PENDING)
                .orElseThrow(() -> new NotFoundException("No active request found"));

        request.cancel();

        audit.record()
            .custom(AuditEventType.EMAIL_CHANGED, "USER", String.valueOf(userId), null,
                    ContentDetails.of("USER", String.valueOf(userId), null, "EMAIL_CHANGE_CANCELLED"))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional(readOnly = true)
    public Optional<EmailChangeResponseDto> getActiveRequestStatus(Long userId) {
        Optional<EmailChangeRequestEntity> requestOpt = emailChangeRequestRepository.findActivePendingRequestByUserId(userId, EmailChangeStatus.PENDING);

        if (requestOpt.isEmpty()) {
            return Optional.empty();
        }

        EmailChangeRequestEntity request = requestOpt.get();

        if (request.isExpired(clock.instant())) {
            return Optional.empty();
        }

        return Optional.of(new EmailChangeResponseDto(
                request.getId(),
                request.getNewEmail(),
                request.getStatus().name(),
                request.getExpiresAt()
        ));
    }

    @Transactional
    public void resendConfirmationEmail(Long userId) {
        if (!rateLimiter.tryAcquire(userId)) {
            throw new RateLimitExceededException("Too many email change requests. Please try again later.");
        }

        EmailChangeRequestEntity request = emailChangeRequestRepository.findActivePendingRequestByUserId(userId, EmailChangeStatus.PENDING)
                .orElseThrow(() -> new NotFoundException("No active email change request found"));

        if (request.isExpired(clock.instant())) {
            throw new BusinessException("Email change request has expired. Please create a new request.");
        }

        String rawToken = generateSecureToken();
        String tokenHash = sha256Hash(rawToken);

        request.rotateToken(tokenHash);
        emailChangeRequestRepository.save(request);

        audit.record()
            .custom(AuditEventType.EMAIL_CHANGED, "USER", String.valueOf(userId), request.getNewEmail(),
                    ContentDetails.of("USER", String.valueOf(userId), request.getNewEmail(), "EMAIL_CHANGE_RESENT"))
            .by(userId, null, null, null)
            .commit();
        retryCounter.increment();

        outboxService.append(
                "User",
                userId.toString(),
                List.of(EmailChangeRequestedPayload.create(userId, request.getCurrentEmail(), request.getNewEmail(), rawToken, clock))
        );
    }

    @Transactional
    public String confirmEmailChange(String token) {
        String tokenHash = sha256Hash(token);
        EmailChangeRequestEntity request = emailChangeRequestRepository.findByTokenHashForUpdate(tokenHash)
                .orElseThrow(() -> new NotFoundException("Verification token not found"));

        Instant now = clock.instant();

        if (request.isExpired(now)) {
            // Защита от race condition: переводим в EXPIRED только если статус всё еще PENDING
            if (request.isPending()) {
                request.expire();
                emailChangeRequestRepository.save(request);
                audit.record()
                    .custom(AuditEventType.EMAIL_CHANGED, "USER", String.valueOf(request.getUserId()), request.getNewEmail(),
                            ContentDetails.of("USER", String.valueOf(request.getUserId()), request.getNewEmail(), "EMAIL_CHANGE_EXPIRED"))
                    .commit();
            }
            // В любом случае выбрасываем бизнес-исключение, а не 500 ошибку
            throw new BusinessException("Verification token has expired");
        }

        if (request.getStatus() == EmailChangeStatus.CONFIRMED) {
            log.info("EMAIL_CHANGE_CONFIRM_SKIP: Token already confirmed. userId={}, newEmail={}",
                    request.getUserId(), request.getNewEmail());
            return "ALREADY_CONFIRMED";
        }

        if (request.getStatus() == EmailChangeStatus.CANCELLED) {
            throw new BusinessException("Email change request has been cancelled");
        }

        if (request.getStatus() == EmailChangeStatus.EXPIRED) {
            throw new BusinessException("Email change request has expired");
        }

        if (userRepository.existsByEmailIgnoreCase(request.getNewEmail())) {
            throw new DuplicateException("Email is already in use by another user");
        }

        // Update user email first (domain method handles tokenVersion++ internally)
        UserEntity user = userRepository.findByIdWithRole(request.getUserId())
                .orElseThrow(() -> new NotFoundException("User not found"));

        String oldEmail = user.getEmail();
        
        try {
            user.updateEmail(request.getNewEmail());
            userRepository.save(user);
        } catch (DataIntegrityViolationException e) {
            log.error("EMAIL_CHANGE_CONFIRM_FAILED: userId={}, email={}", user.getId(), request.getNewEmail(), e);
            failedCounter.increment();
            throw new DuplicateException("Email is already in use by another user");
        }

        log.info("EMAIL_CHANGED: userId={}, oldEmail={}, newEmail={}, emailVerified=false",
                user.getId(), oldEmail, user.getEmail());

        // Generate new verification token for the new email
        String newToken = emailVerificationService.generateToken(user);

        log.info("EMAIL_VERIFICATION_SENT: userId={}, newEmail={}", user.getId(), user.getEmail());

        // Emit outbox event to send verification email
        outboxService.append("User", user.getId().toString(),
                List.of(EmailVerificationRequestedPayload.create(
                        user.getId(), user.getEmail(), newToken, clock)));

        // Then confirm request after successful user update
        request.confirm(now);
        emailChangeRequestRepository.save(request);

        audit.record()
            .custom(AuditEventType.EMAIL_CHANGED, "USER", String.valueOf(user.getId()), request.getNewEmail(),
                    ContentDetails.updated("USER", String.valueOf(user.getId()), request.getNewEmail()))
            .by(user.getId(), null, null, null)
            .commit();
        confirmedCounter.increment();
        completedCounter.increment();

        outboxService.append(
                "User",
                user.getId().toString(),
                List.of(EmailChangeConfirmedPayload.create(user.getId(), oldEmail, user.getEmail(), clock))
        );

        return "CONFIRMED";
    }

    private void auditLog(AuditEvent event, Long userId, String ipAddress, String email) {
        String masked = maskEmail(email);
        String maskedIp = maskIp(ipAddress);
        log.info("AUDIT: event={}, userId={}, email={}, ip={}", event, userId, masked, maskedIp);
    }
}
