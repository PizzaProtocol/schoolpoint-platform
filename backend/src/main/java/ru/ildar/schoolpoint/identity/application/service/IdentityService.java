package ru.ildar.schoolpoint.identity.application.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;
import ru.ildar.schoolpoint.common.mail.MailProperties;

import java.time.Clock;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuthenticationDetails;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.UnauthorizedException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.identity.application.dto.command.ChangePasswordCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.ChangePasswordRequiredCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.CreateUserCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.LoginCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.PasswordResetConfirmCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.PasswordResetRequestCommand;
import ru.ildar.schoolpoint.identity.application.dto.command.VerifyEmailCommand;
import ru.ildar.schoolpoint.identity.application.dto.response.LoginResponse;
import ru.ildar.schoolpoint.identity.application.dto.response.IdentityResponse;
import ru.ildar.schoolpoint.identity.application.dto.response.UserResponse;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.identity.domain.event.UserRegisteredEvent;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.identity.InitialRoleResolver;
import ru.ildar.schoolpoint.user.identity.InvalidIdentifierException;
import ru.ildar.schoolpoint.user.identity.LoginIdentifier;
import ru.ildar.schoolpoint.user.identity.LoginIdentifierResolver;
import ru.ildar.schoolpoint.user.identity.UserCreationContext;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.UserCreator;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
public class IdentityService {

    private static final long TOKEN_EXPIRATION_HOURS = 24;

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final LoginIdentifierResolver loginIdentifierResolver;
    private final ApplicationEventPublisher eventPublisher;
    private final Audit audit;
    private final ru.ildar.schoolpoint.auth.service.PasswordPolicyValidator passwordPolicyValidator;
    private final InitialRoleResolver initialRoleResolver;
    private final UserCreator userCreator;
    private final EmailService emailService;
    private final EmailTemplateService emailTemplateService;
    private final MailProperties mailProperties;
    private final Clock clock;
    private final PermissionService permissionService;
    private final IdentityAssembler identityAssembler;

    @PersistenceContext
    private EntityManager entityManager;

    public IdentityService(JwtService jwtService,
                           UserRepository userRepository,
                           PasswordEncoder passwordEncoder,
                           LoginIdentifierResolver loginIdentifierResolver,
                           ApplicationEventPublisher eventPublisher,
                           Audit audit,
                           ru.ildar.schoolpoint.auth.service.PasswordPolicyValidator passwordPolicyValidator,
                           InitialRoleResolver initialRoleResolver,
                           UserCreator userCreator,
                           EmailService emailService,
                           EmailTemplateService emailTemplateService,
                            MailProperties mailProperties,
                             Clock clock,
                             PermissionService permissionService,
                             IdentityAssembler identityAssembler) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.loginIdentifierResolver = loginIdentifierResolver;
        this.eventPublisher = eventPublisher;
        this.audit = audit;
        this.passwordPolicyValidator = passwordPolicyValidator;
        this.initialRoleResolver = initialRoleResolver;
        this.userCreator = userCreator;
        this.emailService = emailService;
        this.emailTemplateService = emailTemplateService;
        this.mailProperties = mailProperties;
        this.clock = clock;
        this.permissionService = permissionService;
        this.identityAssembler = identityAssembler;
    }

    @Transactional
    public LoginResponse login(LoginCommand command, String clientIp) {
        String correlationId = UUID.randomUUID().toString();

        log.atInfo()
            .addKeyValue("identifier", command.identifier())
            .log("LOGIN_REQUEST");

        String normalizedInput = command.identifier().trim().toLowerCase(java.util.Locale.ROOT);

        UserEntity user = userRepository.findNonDeletedByUsername(normalizedInput)
                .or(() -> userRepository.findNonDeletedByEmail(normalizedInput))
                .orElseThrow(() -> {
                    log.atWarn()
                        .addKeyValue("identifier", maskIdentifierForAudit(command.identifier()))
                        .log("LOGIN_FAILED reason=USER_NOT_FOUND");
                    auditAnonymousFailure(maskIdentifierForAudit(command.identifier()), "USER_NOT_FOUND", correlationId);
                    return new UnauthorizedException("Invalid credentials");
                });

        log.atDebug()
            .addKeyValue("userId", user.getId())
            .addKeyValue("username", user.getUsername())
            .addKeyValue("status", user.getStatus())
            .addKeyValue("tokenVersion", user.getTokenVersion())
            .addKeyValue("mustChangePassword", user.isMustChangePassword())
            .log("LOGIN_USER_LOADED");

        boolean passwordMatches = passwordEncoder.matches(command.password(), user.getPasswordHash());

        if (!passwordMatches) {
            log.atWarn()
                .addKeyValue("username", user.getUsername())
                .log("LOGIN_FAILED reason=PASSWORD_MISMATCH");
            auditKnownUserFailure(user, "INVALID_PASSWORD", correlationId);
            throw new UnauthorizedException("Invalid credentials");
        }

        log.atDebug()
            .addKeyValue("username", user.getUsername())
            .addKeyValue("status", user.getStatus())
            .addKeyValue("canLogin", user.canLogin())
            .log("LOGIN_CAN_LOGIN_CHECK");

        if (!user.canLogin()) {
            validateCanLogin(user, correlationId);
        }

        if (user.getRole() == null) {
            log.atWarn()
                .addKeyValue("username", user.getUsername())
                .log("LOGIN_FAILED reason=ROLE_MISSING");
            auditKnownUserFailure(user, "NO_ASSIGNED_ROLES", correlationId);
            throw new BusinessException("User has no assigned roles");
        }

        user.recordSuccessfulLogin(clock.instant(), clientIp);
        userRepository.save(user);

        String roleCode = user.getRole().getCode().name();
        String token = jwtService.generateAccessToken(user);

        log.atInfo()
            .addKeyValue("userId", user.getId())
            .addKeyValue("username", user.getUsername())
            .addKeyValue("role", roleCode)
            .log("LOGIN_SUCCESS");

        var userRoles = user.getRole() != null
                ? List.of(user.getRole().getCode().name())
                : List.<String>of();
        audit.record()
            .custom(AuditEventType.LOGIN_SUCCESS, "User", user.getId().toString(), user.getUsername(),
                    AuthenticationDetails.success(user.getUsername(), clientIp))
            .by(user.getId(), user.getUsername(), user.getDisplayName(), userRoles)
            .commit();

        IdentityResponse identity = identityAssembler.assemble(user);

        log.atDebug()
            .addKeyValue("username", user.getUsername())
            .addKeyValue("permissionCount", identity.permissions().size())
            .log("LOGIN_PERMISSIONS_LOADED");

        return new LoginResponse(token, "Bearer", jwtService.getExpirationMillis(), identity);
    }

    private void validateCanLogin(UserEntity user, String correlationId) {
        if (user.isBlocked()) {
            log.atWarn()
                .addKeyValue("username", user.getUsername())
                .log("LOGIN_FAILED reason=USER_BLOCKED");
            auditKnownUserFailure(user, "ACCOUNT_BLOCKED", correlationId);
            throw new UnauthorizedException("Account is blocked");
        }
        if (user.isDeleted()) {
            log.atWarn()
                .addKeyValue("username", user.getUsername())
                .log("LOGIN_FAILED reason=USER_DELETED");
            auditKnownUserFailure(user, "ACCOUNT_DELETED", correlationId);
            throw new UnauthorizedException("Account is deleted");
        }
        if (user.getStatus() == UserStatus.PENDING_EMAIL_VERIFICATION) {
            log.atWarn()
                .addKeyValue("username", user.getUsername())
                .log("LOGIN_FAILED reason=EMAIL_VERIFICATION_REQUIRED");
            auditKnownUserFailure(user, "EMAIL_VERIFICATION_REQUIRED", correlationId);
            throw new UnauthorizedException("Email verification required");
        }
        log.atWarn()
            .addKeyValue("username", user.getUsername())
            .log("LOGIN_FAILED reason=USER_INACTIVE");
        auditKnownUserFailure(user, "ACCOUNT_NOT_ACTIVE", correlationId);
        throw new UnauthorizedException("Account is not active");
    }

    private void auditKnownUserFailure(UserEntity user, String reason, String correlationId) {
        var userRoles = user.getRole() != null
                ? List.of(user.getRole().getCode().name())
                : List.<String>of();
        audit.record()
            .custom(AuditEventType.LOGIN_FAILED, "User", user.getId().toString(), user.getUsername(),
                    AuthenticationDetails.failure(user.getUsername(), null, reason))
            .by(user.getId(), user.getUsername(), user.getDisplayName(), userRoles)
            .commit();
    }

    private void auditAnonymousFailure(String safeIdentifier, String reason, String correlationId) {
        audit.record()
            .custom(AuditEventType.LOGIN_FAILED, "LOGIN_IDENTIFIER", null, safeIdentifier,
                    AuthenticationDetails.failure(safeIdentifier, null, reason))
            .commit();
    }

    private static String maskIdentifierForAudit(String identifier) {
        if (identifier == null || identifier.length() <= 2) {
            return "***";
        }
        int atIndex = identifier.indexOf('@');
        if (atIndex > 0) {
            String local = identifier.substring(0, atIndex);
            String domain = identifier.substring(atIndex);
            if (local.length() <= 2) {
                return "***" + domain;
            }
            return local.substring(0, Math.min(3, local.length())) + "***" + domain;
        }
        if (identifier.length() <= 3) {
            return identifier.charAt(0) + "***";
        }
        return identifier.substring(0, 3) + "***";
    }

    private static String maskIdentifier(String identifier) {
        if (identifier == null || identifier.length() <= 3) {
            return "***";
        }
        return identifier.substring(0, 3) + "***";
    }

    // -----------------------------------------------------------------------
    // Other methods (createUser, changePassword, etc.)
    // -----------------------------------------------------------------------

    @Transactional
    public UserEntity createUser(CreateUserCommand command, UserCreationContext context) {
        validateUniqueness(command.email(), command.username());

        String passwordHash = passwordEncoder.encode(command.password());

        UserCreationSpec spec = new UserCreationSpec(
                command.username(),
                command.email(),
                passwordHash,
                command.displayName(),
                command.gender(),
                command.avatarUrl()
        );
        UserCreationPolicy policy = UserCreationPolicy.identityRegistration();

        RoleCode initialRole = initialRoleResolver.resolveInitialRole(context);
        UserEntity savedUser = userCreator.create(spec, policy, initialRole);

        eventPublisher.publishEvent(new UserRegisteredEvent(savedUser.getId()));

        audit.record()
            .custom(AuditEventType.USER_SELF_REGISTERED, "USER", savedUser.getId().toString(), savedUser.getUsername(),
                    UserManagementDetails.created(savedUser.getId(), savedUser.getUsername()))
            .commit();

        return savedUser;
    }

    @Transactional
    public void verifyEmail(VerifyEmailCommand command) {
        throw new BusinessException("Email verification not yet implemented");
    }

    @Transactional
    public void requestPasswordReset(PasswordResetRequestCommand command) {
        String email = command.email().trim().toLowerCase();
        log.info("PASSWORD_RESET_REQUEST email={}", email);

        java.util.Optional<UserEntity> optUser = userRepository.findNonDeletedByEmail(email);

        if (optUser.isEmpty()) {
            log.info("PASSWORD_RESET_REQUEST email={} — user not found, returning success", email);
            return;
        }

        UserEntity user = optUser.get();
        String token = UUID.randomUUID().toString();
        user.setPasswordResetToken(token);
        user.setPasswordResetTokenExpiresAt(clock.instant().plusSeconds(TOKEN_EXPIRATION_HOURS * 3600L));
        userRepository.save(user);

        String resetUrl = mailProperties.frontendUrl() + "/reset-password?token=" + token;
        String emailBody = emailTemplateService.buildPasswordResetTemplate(user.getDisplayName(), resetUrl, TOKEN_EXPIRATION_HOURS);
        emailService.send(email, "SchoolPoint — восстановление пароля", emailBody);

        log.info("PASSWORD_RESET_EMAIL_SENT email={} userId={}", email, user.getId());
    }

    @Transactional
    public void confirmPasswordReset(PasswordResetConfirmCommand command) {
        UserEntity user = userRepository.findByPasswordResetToken(command.token())
            .orElseThrow(() -> new BusinessException("Invalid or expired password reset token"));

        if (user.getPasswordResetTokenExpiresAt() != null
            && user.getPasswordResetTokenExpiresAt().isBefore(clock.instant())) {
            user.setPasswordResetToken(null);
            user.setPasswordResetTokenExpiresAt(null);
            userRepository.save(user);
            throw new BusinessException("Invalid or expired password reset token");
        }

        String newPassword = command.newPassword();
        passwordPolicyValidator.validate(newPassword);

        String encoded = passwordEncoder.encode(newPassword);
        user.updatePassword(encoded, clock.instant());
        user.setPasswordResetToken(null);
        user.setPasswordResetTokenExpiresAt(null);

        userRepository.saveAndFlush(user);
        entityManager.clear();

        UserEntity reloaded = userRepository.findById(user.getId()).orElseThrow();
        boolean verify = passwordEncoder.matches(newPassword, reloaded.getPasswordHash());
        log.info("PASSWORD_RESET_VERIFY userId={} matches={} tokenVersion={} mustChangePassword={}",
                reloaded.getId(), verify, reloaded.getTokenVersion(), reloaded.isMustChangePassword());

        if (!verify) {
            throw new BusinessException("Password reset failed due to internal error");
        }

        log.info("PASSWORD_RESET_SUCCESS userId={} username={}", reloaded.getId(), reloaded.getUsername());
    }

    @Transactional
    public void changePassword(Long userId, ChangePasswordCommand command) {
        UserEntity user = userRepository.findNonDeletedById(userId)
            .orElseThrow(() -> new UnauthorizedException("User not found"));

        if (user.isMustChangePassword()) {
            log.info("[PASSWORD_CHANGE] userId={} is in mustChangePassword flow", userId);
        } else {
            if (command.currentPassword() == null || command.currentPassword().isBlank()) {
                throw new UnauthorizedException("Current password is required");
            }
            if (!passwordEncoder.matches(command.currentPassword(), user.getPasswordHash())) {
                throw new UnauthorizedException("Invalid current password");
            }
            if (command.newPassword().equals(command.currentPassword())) {
                throw new IllegalArgumentException("New password must be different");
            }
        }

        passwordPolicyValidator.validate(command.newPassword());

        String encoded = passwordEncoder.encode(command.newPassword());
        user.updatePassword(encoded, clock.instant());

        userRepository.saveAndFlush(user);
        entityManager.clear();
        UserEntity reloaded = userRepository.findNonDeletedById(userId).orElseThrow();
        boolean verify = passwordEncoder.matches(command.newPassword(), reloaded.getPasswordHash());
        log.info("PASSWORD_CHANGE_VERIFY userId={} matches={} tokenVersion={} mustChangePassword={}",
                reloaded.getId(), verify, reloaded.getTokenVersion(), reloaded.isMustChangePassword());
    }

    @Transactional
    public LoginResponse changePasswordRequired(Long userId, ChangePasswordRequiredCommand command) {
        UserEntity user = userRepository.findNonDeletedById(userId)
            .orElseThrow(() -> new UnauthorizedException("User not found"));

        if (!user.isMustChangePassword()) {
            throw new BusinessException("Mandatory password change is not required for this user");
        }

        log.info("PASSWORD_CHANGE_REQUEST userId={} passwordLength={}",
                userId, command.newPassword().length());

        passwordPolicyValidator.validate(command.newPassword());

        Long oldTokenVersion = user.getTokenVersion();
        String encoded = passwordEncoder.encode(command.newPassword());
        log.info("PASSWORD_CHANGE_HASH_CREATED userId={} hashPrefix={}",
                userId, encoded.substring(0, Math.min(15, encoded.length())));
        user.updatePassword(encoded, clock.instant());

        log.info("PASSWORD_CHANGE_SUCCESS userId={} tokenVersionBefore={} tokenVersionAfter={}",
                userId, oldTokenVersion, user.getTokenVersion());

        userRepository.saveAndFlush(user);
        entityManager.clear();
        UserEntity reloaded = userRepository.findNonDeletedById(userId).orElseThrow();
        boolean verify = passwordEncoder.matches(command.newPassword(), reloaded.getPasswordHash());
        log.info("PASSWORD_CHANGE_VERIFY userId={} matches={} hashPrefix={}",
                userId, verify, reloaded.getPasswordHash().substring(0, Math.min(15, reloaded.getPasswordHash().length())));

        String token = jwtService.generateAccessToken(reloaded);
        IdentityResponse identity = identityAssembler.assemble(reloaded);

        log.info("PASSWORD_CHANGE_NEW_TOKEN userId={} tokenVersion={}",
                userId, reloaded.getTokenVersion());

        return new LoginResponse(token, "Bearer", jwtService.getExpirationMillis(), identity);
    }

    public UserResponse getUserById(Long userId) {
        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new BusinessException("User not found"));

        String role = user.getRole().getCode().name();
        Set<String> permissions = permissionService.resolveEffectivePermissions(user);

        return new UserResponse(
            user.getId(),
            user.getUsername(),
            user.getDisplayName(),
            user.getEmail(),
            user.getStatus(),
            user.isEmailVerified(),
            user.getAvatarUrl(),
            user.isMustChangePassword(),
            user.getGender(),
            user.getCreatedAt(),
            role,
            permissions
        );
    }

    @Transactional(readOnly = true)
    public IdentityResponse getIdentity(Long userId) {
        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new BusinessException("User not found"));

        log.info("===== DIAG: IdentityService.getIdentity() =====");
        log.info("User ID       = {}", userId);
        log.info("Username      = {}", user.getUsername());
        log.info("Role ID       = {}", user.getRole() != null ? user.getRole().getId() : null);
        log.info("Role Code     = {}", user.getRole() != null ? user.getRole().getCode() : null);
        log.info("User loaded via = UserRepository.findByIdWithRole()");
        log.info("================================================");

        return identityAssembler.assemble(user);
    }

    public java.util.Optional<UserEntity> findUserByEmail(String email) {
        return userRepository.findNonDeletedByEmail(email);
    }

    public String generateToken(Long userId) {
        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new BusinessException("User not found"));

        return jwtService.generateAccessToken(user);
    }

    private void validateUniqueness(String email, String username) {
        if (email != null && !email.isBlank()) {
            if (userRepository.existsByEmailIgnoreCase(email)) {
                throw new DuplicateException("Email is already in use");
            }
        }
        if (username != null && !username.isBlank()) {
            if (userRepository.existsByUsernameIgnoreCase(username)) {
                throw new DuplicateException("Username is already in use");
            }
        }
    }

}
