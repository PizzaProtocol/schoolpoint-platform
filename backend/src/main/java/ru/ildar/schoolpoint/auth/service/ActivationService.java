package ru.ildar.schoolpoint.auth.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;

@Service
@RequiredArgsConstructor
@Slf4j
public class ActivationService {

    private final UserRepository userRepository;
    private final PasswordService passwordService;
    private final Clock clock;

    @Transactional
    public void activateWithToken(String token, String newPassword) {
        UserEntity user = userRepository.findByPasswordResetToken(token)
            .orElseThrow(() -> new NotFoundException("Invalid or expired activation token"));

        if (user.getPasswordResetTokenExpiresAt() != null
            && user.getPasswordResetTokenExpiresAt().isBefore(clock.instant())) {
            throw new BusinessException("Activation token has expired");
        }

        passwordService.activatePassword(user, newPassword,
                new PasswordChangeActor(user.getId(), user.getUsername()));
        user.setPasswordResetToken(null);
        user.setPasswordResetTokenExpiresAt(null);

        userRepository.saveAndFlush(user);

        log.info("USER_ACTIVATED: id={}, username={}", user.getId(), user.getUsername());
    }
}
