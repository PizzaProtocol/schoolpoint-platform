package ru.ildar.schoolpoint.user.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.admin.event.StaffPasswordResetEvent;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.service.PasswordService;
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
    private final PasswordService passwordService;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    public PasswordResetService(UserRepository userRepository,
                                 PasswordService passwordService,
                                 ApplicationEventPublisher eventPublisher,
                                 Clock clock) {
        this.userRepository = userRepository;
        this.passwordService = passwordService;
        this.eventPublisher = eventPublisher;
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

        passwordService.adminResetPassword(user, rawPassword,
                PasswordChangeReason.ADMIN_RESET, true,
                new PasswordChangeActor(actorId, actorUsername));

        userRepository.save(user);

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

        log.info("STAFF_PASSWORD_RESET_SUCCESS userId={} actorId={} hasEmail={}", targetUserId, actorId, hasEmail);

        String temporaryPassword = hasEmail ? null : rawPassword;
        return new PasswordResetResponse(user.getId(), user.getUsername(), true, temporaryPassword);
    }
}
