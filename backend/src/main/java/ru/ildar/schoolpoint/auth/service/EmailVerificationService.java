package ru.ildar.schoolpoint.auth.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.event.outbox.EmailVerificationRequestedPayload;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class EmailVerificationService {

    private static final long TOKEN_TTL_HOURS = 24;

    private final UserRepository userRepository;
    private final OutboxService outboxService;
    private final Clock clock;
    private final Audit audit;

    public String generateToken(UserEntity user) {
        String token = UUID.randomUUID().toString();
        user.setEmailVerificationToken(token);
        user.setEmailVerificationExpiresAt(Instant.now(clock).plus(TOKEN_TTL_HOURS, ChronoUnit.HOURS));
        userRepository.save(user);
        log.info("EMAIL_VERIFICATION_TOKEN_GENERATED: userId={}, email={}", user.getId(), user.getEmail());
        return token;
    }

    @Transactional
    public void verifyEmail(String token) {
        if (token == null || token.isBlank()) {
            throw new VerificationException("INVALID_VERIFICATION_TOKEN", "Verification token is invalid.");
        }

        UserEntity user = userRepository.findByEmailVerificationToken(token)
                .orElse(null);

        if (user == null) {
            throw new VerificationException("INVALID_VERIFICATION_TOKEN", "Verification token is invalid.");
        }

        if (user.isEmailVerified()) {
            throw new VerificationException("EMAIL_ALREADY_VERIFIED", "Email address has already been verified.");
        }

        if (user.getEmailVerificationExpiresAt() == null
                || Instant.now(clock).isAfter(user.getEmailVerificationExpiresAt())) {
            throw new VerificationException("VERIFICATION_TOKEN_EXPIRED", "Verification token has expired.");
        }

        user.setEmailVerified(true);
        user.setEmailVerifiedAt(Instant.now(clock));
        userRepository.save(user);

        audit.record()
            .custom(AuditEventType.EMAIL_VERIFIED, "USER", user.getId().toString(), user.getEmail(),
                    ContentDetails.updated("USER", user.getId().toString(), user.getEmail()))
            .by(user.getId(), user.getUsername(), user.getDisplayName(), null)
            .commit();

        log.info("EMAIL_VERIFIED: userId={}, email={}", user.getId(), user.getEmail());
    }

    @Transactional
    public void resendVerification(Long userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        if (user.isEmailVerified()) {
            throw new DuplicateException("Email already verified");
        }

        String token = generateToken(user);

        outboxService.append("User", userId.toString(),
                List.of(EmailVerificationRequestedPayload.create(
                        userId, user.getEmail(), token, clock)));

        audit.record()
            .custom(AuditEventType.EMAIL_VERIFICATION_RESENT, "USER", user.getId().toString(), user.getEmail(),
                    ContentDetails.updated("USER", user.getId().toString(), user.getEmail()))
            .by(user.getId(), user.getUsername(), user.getDisplayName(), null)
            .commit();

        log.info("EMAIL_VERIFICATION_SENT: userId={}, email={}", userId, user.getEmail());
    }

    @Transactional
    public void verifyByAdmin(Long userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        if (user.isEmailVerified()) {
            throw new DuplicateException("Email already verified");
        }

        user.setEmailVerified(true);
        user.setEmailVerifiedAt(Instant.now(clock));
        user.setEmailVerificationToken(null);
        user.setEmailVerificationExpiresAt(null);
        userRepository.save(user);

        audit.record()
            .custom(AuditEventType.EMAIL_VERIFIED, "USER", user.getId().toString(), user.getEmail(),
                    ContentDetails.updated("USER", user.getId().toString(), user.getEmail()))
            .commit();

        log.info("EMAIL_VERIFIED_BY_ADMIN: targetUserId={}, email={}", userId, user.getEmail());
    }

    public static class VerificationException extends BusinessException {
        private final String code;

        public VerificationException(String code, String message) {
            super(message);
            this.code = code;
        }

        @Override
        public String getCode() {
            return code;
        }
    }
}
