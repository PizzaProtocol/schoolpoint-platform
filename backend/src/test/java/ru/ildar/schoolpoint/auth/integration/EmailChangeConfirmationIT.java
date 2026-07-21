package ru.ildar.schoolpoint.auth.integration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.dto.EmailChangeRequestDto;
import ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.event.EmailChangeRequestedEvent;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;
import ru.ildar.schoolpoint.auth.service.EmailChangeService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@RecordApplicationEvents
@Transactional
class EmailChangeConfirmationIT {

    @Autowired
    private EmailChangeService emailChangeService;

    @Autowired
    private EmailChangeRequestRepository emailChangeRequestRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ApplicationEvents applicationEvents;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private static final String CURRENT_PASSWORD = "correctPassword";

    @Test
    void fullEmailChangeFlow_success() {
        UserEntity user = UserTestBuilder.aUser()
                .withEmail("old@example.com")
                .withPasswordHash(passwordEncoder.encode(CURRENT_PASSWORD))
                .build();
        user = userRepository.save(user);

        String newEmail = "new@schoolpoint.local";
        String ipAddress = "127.0.0.1";

        emailChangeService.createRequest(user.getId(), new EmailChangeRequestDto(newEmail, CURRENT_PASSWORD), ipAddress);

        Optional<EmailChangeRequestEntity> pendingRequestOpt = emailChangeRequestRepository
                .findActivePendingRequestByUserId(user.getId(), EmailChangeStatus.PENDING);
        assertTrue(pendingRequestOpt.isPresent(), "PENDING request should exist in database");

        EmailChangeRequestEntity request = pendingRequestOpt.get();
        assertEquals(EmailChangeStatus.PENDING, request.getStatus(), "Request should be PENDING");
        assertEquals(newEmail, request.getNewEmail(), "New email should match");
        assertEquals("old@example.com", request.getCurrentEmail(), "Current email should match");

        EmailChangeRequestedEvent event = applicationEvents.stream(EmailChangeRequestedEvent.class)
                .findFirst()
                .orElseThrow(() -> new AssertionError("EmailChangeRequestedEvent not published"));
        String realRawToken = event.getVerificationToken();

        assertDoesNotThrow(() -> emailChangeService.confirmEmailChange(realRawToken),
                "Confirmation with real token should not throw exception");

        UserEntity updatedUser = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(newEmail, updatedUser.getEmail(), "User email should be updated");

        EmailChangeRequestEntity confirmedRequest = emailChangeRequestRepository.findById(request.getId()).orElseThrow();
        assertEquals(EmailChangeStatus.CONFIRMED, confirmedRequest.getStatus(), "Request should be CONFIRMED");

        assertThrows(BusinessException.class, () -> {
            emailChangeService.confirmEmailChange(realRawToken);
        }, "Second confirmation with same token should throw BusinessException");

        UserEntity finalUser = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(newEmail, finalUser.getEmail(), "Email should remain unchanged after second attempt");
    }

    @Test
    void replayAttackPrevention() {
        UserEntity user = UserTestBuilder.aUser()
                .withEmail("old@example.com")
                .withPasswordHash(passwordEncoder.encode(CURRENT_PASSWORD))
                .build();
        user = userRepository.save(user);

        String newEmail = "new@schoolpoint.local";
        String ipAddress = "127.0.0.1";

        emailChangeService.createRequest(user.getId(), new EmailChangeRequestDto(newEmail, CURRENT_PASSWORD), ipAddress);

        EmailChangeRequestedEvent event = applicationEvents.stream(EmailChangeRequestedEvent.class)
                .findFirst()
                .orElseThrow(() -> new AssertionError("EmailChangeRequestedEvent not published"));
        String realRawToken = event.getVerificationToken();

        assertDoesNotThrow(() -> emailChangeService.confirmEmailChange(realRawToken),
                "First confirmation should succeed");

        UserEntity updatedUser = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(newEmail, updatedUser.getEmail());

        assertThrows(BusinessException.class, () -> {
            emailChangeService.confirmEmailChange(realRawToken);
        }, "Replay attack should be prevented");

        UserEntity finalUser = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(newEmail, finalUser.getEmail());
    }

    @Test
    void wrongPasswordRejected() {
        UserEntity user = UserTestBuilder.aUser()
                .withEmail("old@example.com")
                .withPasswordHash(passwordEncoder.encode(CURRENT_PASSWORD))
                .build();
        final Long userId = userRepository.save(user).getId();
        final String newEmail = "new@schoolpoint.local";

        assertThrows(ru.ildar.schoolpoint.common.exception.UnauthorizedException.class,
                () -> emailChangeService.createRequest(
                        userId, new EmailChangeRequestDto(newEmail, "wrongPassword"), "127.0.0.1"));
    }

    @Test
    void bootstrapAccount_canChangeEmail() {
        UserEntity user = UserTestBuilder.aUser()
                .withEmail("old-bootstrap@example.com")
                .withPasswordHash(passwordEncoder.encode(CURRENT_PASSWORD))
                .withBootstrapAccount(true)
                .build();
        final Long userId = userRepository.save(user).getId();
        final String newEmail = "new-bootstrap@schoolpoint.local";

        assertDoesNotThrow(() -> emailChangeService.createRequest(
                userId, new EmailChangeRequestDto(newEmail, CURRENT_PASSWORD), "127.0.0.1"));

        var pending = emailChangeRequestRepository.findActivePendingRequestByUserId(
                userId, EmailChangeStatus.PENDING);
        assertThat(pending).isPresent();
        assertThat(pending.get().getNewEmail()).isEqualTo(newEmail.toLowerCase());
    }
}
