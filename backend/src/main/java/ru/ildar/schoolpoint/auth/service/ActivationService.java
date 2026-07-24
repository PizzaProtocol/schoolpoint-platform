package ru.ildar.schoolpoint.auth.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;

@Service
@RequiredArgsConstructor
@Slf4j
public class ActivationService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final Audit audit;

    @PersistenceContext
    private EntityManager entityManager;

    @Transactional
    public void activateWithToken(String token, String newPassword) {
        UserEntity user = userRepository.findByPasswordResetToken(token)
            .orElseThrow(() -> new NotFoundException("Invalid or expired activation token"));

        if (user.getPasswordResetTokenExpiresAt() != null
            && user.getPasswordResetTokenExpiresAt().isBefore(clock.instant())) {
            throw new BusinessException("Activation token has expired");
        }

        String hashedPassword = passwordEncoder.encode(newPassword);
        user.updatePassword(hashedPassword, clock.instant());
        user.setPasswordResetToken(null);
        user.setPasswordResetTokenExpiresAt(null);

        userRepository.saveAndFlush(user);
        entityManager.clear();
        UserEntity reloaded = userRepository.findById(user.getId()).orElseThrow();
        boolean verify = passwordEncoder.matches(newPassword, reloaded.getPasswordHash());
        log.info("PASSWORD_RESET_VERIFY userId={} matches={} tokenVersion={} mustChangePassword={}",
                reloaded.getId(), verify, reloaded.getTokenVersion(), reloaded.isMustChangePassword());

        audit.record()
            .custom(AuditEventType.ACCOUNT_ACTIVATED, "USER", user.getId().toString(), user.getUsername(),
                    ContentDetails.updated("USER", user.getId().toString(), user.getUsername()))
            .by(user.getId(), user.getUsername(), user.getDisplayName(), null)
            .commit();

        log.info("USER_ACTIVATED: id={}, username={}", user.getId(), user.getUsername());
    }
}
