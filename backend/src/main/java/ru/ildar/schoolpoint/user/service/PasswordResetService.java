package ru.ildar.schoolpoint.user.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.admin.event.StaffPasswordResetEvent;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.dto.PasswordResetResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;

@Slf4j
@Service
public class PasswordResetService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher eventPublisher;
    private final Audit audit;
    private final Clock clock;

    @PersistenceContext
    private EntityManager entityManager;

    public PasswordResetService(UserRepository userRepository,
                                 PasswordEncoder passwordEncoder,
                                 ApplicationEventPublisher eventPublisher,
                                 Audit audit,
                                 Clock clock) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.eventPublisher = eventPublisher;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional
    public PasswordResetResponse resetPassword(Long actorId, Long targetUserId, String rawPassword) {
        return resetPassword(actorId, null, targetUserId, rawPassword);
    }

    @Transactional
    public PasswordResetResponse resetPassword(Long actorId, String actorUsername, Long targetUserId, String rawPassword) {
        if (actorId == null) {
            throw new BusinessException("actorId must not be null");
        }
        if (targetUserId == null) {
            throw new BusinessException("targetUserId must not be null");
        }
        if (rawPassword == null || rawPassword.isBlank()) {
            throw new BusinessException("rawPassword must not be null or blank");
        }

        UserEntity user = userRepository.findByIdWithRole(targetUserId)
                .orElseThrow(() -> new NotFoundException("User not found: " + targetUserId));

        if (actorId.equals(targetUserId)) {
            throw new BusinessException("Cannot reset own password");
        }

        log.info("PASSWORD_RESET_GENERATED userId={} username={} passwordLength={}",
                targetUserId, user.getUsername(), rawPassword.length());

        String hashedPassword = passwordEncoder.encode(rawPassword);
        user.adminResetPassword(hashedPassword, clock.instant());

        userRepository.saveAndFlush(user);
        entityManager.clear();

        UserEntity reloaded = userRepository.findByIdWithRole(targetUserId).orElseThrow();
        boolean verify = passwordEncoder.matches(rawPassword, reloaded.getPasswordHash());
        log.info("PASSWORD_RESET_SAVED userId={} username={} matches={}",
                reloaded.getId(), reloaded.getUsername(), verify);

        if (!verify) {
            log.error("PASSWORD_RESET_FAILURE userId={} — stored password hash verification failed",
                    targetUserId);
            throw new IllegalStateException("Stored password hash verification failed");
        }

        boolean hasEmail = user.getEmail() != null && !user.getEmail().isBlank();

        if (hasEmail) {
            String displayName = user.getDisplayName() != null ? user.getDisplayName() : user.getUsername();
            StaffPasswordResetEvent event = StaffPasswordResetEvent.create(
                    user.getId(), user.getUsername(), user.getEmail(),
                    displayName, rawPassword, clock
            );
            log.info("STAFF_PASSWORD_RESET_EVENT_PUBLISHED userId={} eventId={} timestamp={}",
                    user.getId(), event.eventId(), event.occurredAt());
            eventPublisher.publishEvent(event);
        }

        audit.record()
            .custom(AuditEventType.STAFF_PASSWORD_RESET, "USER", targetUserId.toString(), user.getUsername(),
                    SecurityDetails.passwordReset(user.getUsername()))
            .commit();

        log.info("STAFF_PASSWORD_RESET_SUCCESS userId={} actorId={} hasEmail={}", targetUserId, actorId, hasEmail);

        String temporaryPassword = hasEmail ? null : rawPassword;
        return new PasswordResetResponse(user.getId(), user.getUsername(), true, temporaryPassword);
    }
}
