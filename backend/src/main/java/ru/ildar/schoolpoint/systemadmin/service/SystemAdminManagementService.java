package ru.ildar.schoolpoint.systemadmin.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxService;
import ru.ildar.schoolpoint.common.mail.MailProperties;
import ru.ildar.schoolpoint.systemadmin.dto.CreateSystemAdminRequest;
import ru.ildar.schoolpoint.systemadmin.dto.CreateSystemAdminResponse;
import ru.ildar.schoolpoint.systemadmin.dto.SystemAdminResponse;
import ru.ildar.schoolpoint.systemadmin.event.SystemAdminInvitationPayload;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.UserCreator;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

@Service
@Slf4j
public class SystemAdminManagementService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijklmnopqrstuvwxyz";
    private static final String DIGITS = "0123456789";
    private static final String CHARS = UPPER + LOWER + DIGITS;
    private static final int PASSWORD_LENGTH = 20;
    private static final int TOKEN_EXPIRATION_HOURS = 48;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final Audit audit;
    private final OutboxService outboxService;
    private final MailProperties mailProperties;
    private final Clock clock;
    private final UserCreator userCreator;

    public SystemAdminManagementService(UserRepository userRepository,
                                        PasswordEncoder passwordEncoder,
                                        Audit audit,
                                        OutboxService outboxService,
                                        MailProperties mailProperties,
                                        Clock clock,
                                        UserCreator userCreator) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.audit = audit;
        this.outboxService = outboxService;
        this.mailProperties = mailProperties;
        this.clock = clock;
        this.userCreator = userCreator;
    }

    @Transactional
    public CreateSystemAdminResponse createSystemAdmin(CreateSystemAdminRequest request, Long actorId) {
        if (userRepository.existsByUsernameIgnoreCase(request.username())) {
            throw new DuplicateException("Username already exists: " + request.username());
        }
        if (userRepository.existsByEmailIgnoreCase(request.email())) {
            throw new DuplicateException("Email already exists: " + request.email());
        }

        String actorUsername = userRepository.findById(actorId)
            .map(UserEntity::getUsername)
            .orElse(null);

        String tempPassword = generateTemporaryPassword();
        String hashedPassword = passwordEncoder.encode(tempPassword);

        // @TODO REMOVE BEFORE PRODUCTION
        log.warn("TEMP_SYSTEM_ADMIN_PASSWORD username={} password={} length={}",
            request.username(), tempPassword, tempPassword.length());

        log.info("SYSTEM_ADMIN_PASSWORD_HASH_CREATED username={} hashLength={}",
            request.username(), hashedPassword.length());

        UserCreationSpec spec = new UserCreationSpec(
            request.username(),
            request.email(),
            hashedPassword,
            request.displayName(),
            null,
            null
        );
        UserCreationPolicy policy = UserCreationPolicy.systemAdmin();

        // userCreator.create() returns a managed entity within the current transaction.
        // Mutations to the entity (activation token) are flushed automatically at commit.
        UserEntity saved = userCreator.create(spec, policy, RoleCode.SYSTEM_ADMIN);

        String activationToken = UUID.randomUUID().toString();
        saved.setPasswordResetToken(activationToken);
        saved.setPasswordResetTokenExpiresAt(clock.instant().plusSeconds(TOKEN_EXPIRATION_HOURS * 3600L));

        // Password self-test
        boolean passwordSelfTest = passwordEncoder.matches(tempPassword, saved.getPasswordHash());
        log.warn("PASSWORD_SELF_TEST username={} result={}", saved.getUsername(), passwordSelfTest);
        if (!passwordSelfTest) {
            throw new IllegalStateException("Generated password does not match stored hash for user: " + saved.getUsername());
        }
        // @TODO END REMOVE BEFORE PRODUCTION

        if (saved.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("SYSTEM_ADMIN must have ACTIVE status, but got: " + saved.getStatus());
        }
        if (!saved.isMustChangePassword()) {
            throw new IllegalStateException("SYSTEM_ADMIN must have mustChangePassword=true");
        }
        if (saved.getRole() == null || !"SYSTEM_ADMIN".equals(saved.getRole().getCode().name())) {
            throw new IllegalStateException("SYSTEM_ADMIN must have SYSTEM_ADMIN role assigned");
        }
        if (saved.getPasswordHash() == null) {
            throw new IllegalStateException("SYSTEM_ADMIN password hash must not be null");
        }
        if (saved.getEmail() == null) {
            throw new IllegalStateException("SYSTEM_ADMIN email must not be null");
        }

        audit.record()
            .custom(AuditEventType.SYSTEM_ADMIN_CREATED, "User", saved.getId().toString(), saved.getUsername(),
                    SecurityDetails.systemAdminCreated(saved.getUsername(), saved.getEmail()))
            .commit();

        outboxService.append("User", saved.getId().toString(), List.of(
            SystemAdminInvitationPayload.create(
                saved.getId(), saved.getUsername(), saved.getEmail(),
                saved.getDisplayName(), tempPassword, activationToken,
                mailProperties.frontendUrl(), clock)
        ));

        log.info("SYSTEM_ADMIN_CREATED username={} mustChangePassword={} status={}",
            saved.getUsername(), saved.isMustChangePassword(), saved.getStatus());

        SystemAdminResponse response = toResponse(saved);
        if (request.showTemporaryPassword()) {
            return CreateSystemAdminResponse.withPassword(response, tempPassword);
        }
        return CreateSystemAdminResponse.withoutPassword(response);
    }

    @Transactional
    public void resendInvitation(Long userId, Long actorId) {
        UserEntity user = userRepository.findById(userId)
            .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        if (user.getRole() == null || !"SYSTEM_ADMIN".equals(user.getRole().getCode().name())) {
            throw new IllegalArgumentException("User is not a SYSTEM_ADMIN: " + userId);
        }

        String newTempPassword = generateTemporaryPassword();
        log.warn("TEMP_RESEND_PASSWORD username={} password={} length={}",
            user.getUsername(), newTempPassword, newTempPassword.length());
        String newHashedPassword = passwordEncoder.encode(newTempPassword);
        user.updatePassword(newHashedPassword, clock.instant());
        user.requirePasswordChange();

        String newActivationToken = UUID.randomUUID().toString();
        user.setPasswordResetToken(newActivationToken);
        user.setPasswordResetTokenExpiresAt(clock.instant().plusSeconds(TOKEN_EXPIRATION_HOURS * 3600L));

        userRepository.save(user);

        outboxService.append("User", user.getId().toString(), List.of(
            SystemAdminInvitationPayload.create(
                user.getId(), user.getUsername(), user.getEmail(),
                user.getDisplayName(), newTempPassword, newActivationToken,
                mailProperties.frontendUrl(), clock)
        ));

        log.info("SYSTEM_ADMIN_INVITATION_RESENT: id={}, username={}, by={}", user.getId(), user.getUsername(), actorId);
    }

    private static String generateTemporaryPassword() {
        char[] password = new char[PASSWORD_LENGTH];
        password[0] = UPPER.charAt(RANDOM.nextInt(UPPER.length()));
        password[1] = LOWER.charAt(RANDOM.nextInt(LOWER.length()));
        password[2] = DIGITS.charAt(RANDOM.nextInt(DIGITS.length()));
        for (int i = 3; i < PASSWORD_LENGTH; i++) {
            password[i] = CHARS.charAt(RANDOM.nextInt(CHARS.length()));
        }
        return new String(password);
    }

    private static SystemAdminResponse toResponse(UserEntity user) {
        return new SystemAdminResponse(
            user.getId(),
            user.getUsername(),
            user.getEmail(),
            user.getDisplayName(),
            user.getStatus() == UserStatus.ACTIVE,
            user.getCreatedAt().atZone(ZoneId.systemDefault()).toInstant()
        );
    }
}
