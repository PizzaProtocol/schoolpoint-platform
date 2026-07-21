package ru.ildar.schoolpoint.admin.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.admin.dto.PasswordCreationMode;
import ru.ildar.schoolpoint.admin.dto.PasswordResetResult;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;
import ru.ildar.schoolpoint.auth.service.PasswordPolicyValidator;
import ru.ildar.schoolpoint.user.service.PasswordResetService;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Slf4j
@Service
public class AccessRecoveryService {

    static final int MAX_BULK_SIZE = 100;
    private static final String SYSTEM_ERROR_MSG = "Unexpected system error";

    private static final String UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijklmnopqrstuvwxyz";
    private static final String DIGITS = "0123456789";
    private static final String SPECIAL = "!@#$%&*";
    private static final String ALL = UPPER + LOWER + DIGITS + SPECIAL;
    private static final int PASSWORD_LENGTH = 12;

    private final PasswordResetService passwordResetService;
    private final Audit audit;
    private final SecureRandom secureRandom;
    private final PasswordPolicyValidator passwordPolicyValidator;

    public AccessRecoveryService(PasswordResetService passwordResetService,
                                  Audit audit,
                                  SecureRandom secureRandom,
                                  PasswordPolicyValidator passwordPolicyValidator) {
        this.passwordResetService = passwordResetService;
        this.audit = audit;
        this.secureRandom = secureRandom;
        this.passwordPolicyValidator = passwordPolicyValidator;
    }

    public List<PasswordResetResult> bulkResetPasswords(
            Long actorId, String actorUsername, List<Long> userIds, PasswordCreationMode mode, String newPassword) {

        if (actorId == null) {
            throw new BusinessException("actorId must not be null");
        }
        if (mode == null) {
            throw new BusinessException("mode is required");
        }
        if (userIds == null) {
            throw new BusinessException("userIds must not be null");
        }
        if (userIds.isEmpty()) {
            throw new BusinessException("userIds must not be empty");
        }
        if (userIds.size() > MAX_BULK_SIZE) {
            throw new BusinessException(
                    "Bulk operation exceeds maximum size of " + MAX_BULK_SIZE
                            + ", got " + userIds.size());
        }

        switch (mode) {
            case MANUAL -> {
                if (newPassword == null || newPassword.isBlank()) {
                    throw new BusinessException("newPassword is required in MANUAL mode");
                }
                if (newPassword.trim().length() != newPassword.length()) {
                    throw new BusinessException("Password must not contain leading or trailing whitespace");
                }
                passwordPolicyValidator.validate(newPassword);
            }
            case AUTO -> {
                if (newPassword != null && !newPassword.isBlank()) {
                    throw new BusinessException("newPassword must not be provided in AUTO mode");
                }
            }
        }

        Set<Long> uniqueIds = new LinkedHashSet<>(userIds);
        if (uniqueIds.isEmpty()) {
            throw new BusinessException("userIds must not be empty");
        }

        List<PasswordResetResult> results = new ArrayList<>();

        for (Long userId : uniqueIds) {
            processSingleUser(actorId, actorUsername, userId, results, mode, newPassword);
        }

        long successCount = results.stream().filter(PasswordResetResult::success).count();
        long failCount = results.size() - successCount;

        AuditEventType eventType = results.stream().allMatch(PasswordResetResult::success)
                ? AuditEventType.ACCESS_RECOVERY_TEMP_PASSWORD_CREATED
                : AuditEventType.ACCESS_RECOVERY_BULK_RESET;

        for (PasswordResetResult r : results) {
            if (r.success()) {
                audit.record()
                    .custom(AuditEventType.ACCESS_RECOVERY_TEMP_PASSWORD_CREATED, "USER",
                            r.userId() != null ? r.userId().toString() : null, r.username(),
                            r.userId() != null ? UserManagementDetails.passwordReset(r.userId(), r.username()) : null)
                    .commit();
            } else {
                audit.record()
                    .custom(eventType, "USER",
                            r.userId() != null ? r.userId().toString() : null, r.username(),
                            r.error() != null
                                    ? SecurityDetails.of("USER", r.userId() != null ? r.userId().toString() : null,
                                            r.username(), "ACCESS_RECOVERY_FAILED", null, null, r.error())
                                    : null)
                    .commit();
            }
        }

        return results;
    }

    private void processSingleUser(Long actorId, String actorUsername, Long userId,
                                     List<PasswordResetResult> results,
                                     PasswordCreationMode mode, String manualPassword) {
        if (userId == null) {
            log.warn("BULK_RESET_SKIP_NULL_USERID");
            results.add(new PasswordResetResult(
                    null, null, null, false,
                    "User identifier must not be null"
            ));
            return;
        }

        if (userId.equals(actorId)) {
            log.warn("BULK_RESET_SELF_SKIP userId={}", userId);
            results.add(new PasswordResetResult(
                    userId, null, null, false,
                    "Cannot reset your own password via bulk recovery operation"
            ));
            return;
        }

        try {
            String rawPassword = switch (mode) {
                case MANUAL -> manualPassword;
                case AUTO -> generateSecurePassword();
            };
            var response = passwordResetService.resetPassword(actorId, actorUsername, userId, rawPassword);
            results.add(new PasswordResetResult(
                    response.userId(),
                    response.username(),
                    response.temporaryPassword(),
                    true,
                    null
            ));
        } catch (BusinessException e) {
            log.warn("BULK_RESET_BUSINESS_FAILURE userId={} reason={}", userId, e.getMessage());
            results.add(new PasswordResetResult(userId, null, null, false, e.getMessage()));
        } catch (RuntimeException e) {
            log.error("BULK_RESET_UNEXPECTED_ERROR userId={}", userId, e);
            results.add(new PasswordResetResult(userId, null, null, false, SYSTEM_ERROR_MSG));
        }
    }

    private String generateSecurePassword() {
        char[] password = new char[PASSWORD_LENGTH];
        password[0] = UPPER.charAt(secureRandom.nextInt(UPPER.length()));
        password[1] = LOWER.charAt(secureRandom.nextInt(LOWER.length()));
        password[2] = DIGITS.charAt(secureRandom.nextInt(DIGITS.length()));
        password[3] = SPECIAL.charAt(secureRandom.nextInt(SPECIAL.length()));
        for (int i = 4; i < PASSWORD_LENGTH; i++) {
            password[i] = ALL.charAt(secureRandom.nextInt(ALL.length()));
        }
        for (int i = PASSWORD_LENGTH - 1; i > 0; i--) {
            int j = secureRandom.nextInt(i + 1);
            char tmp = password[i];
            password[i] = password[j];
            password[j] = tmp;
        }
        return new String(password);
    }
}
