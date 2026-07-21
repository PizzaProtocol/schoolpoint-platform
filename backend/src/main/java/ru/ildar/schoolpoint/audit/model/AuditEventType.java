package ru.ildar.schoolpoint.audit.model;

import java.util.HashMap;
import java.util.Map;

/**
 * Specific audit event types in the system.
 *
 * <p>Each type is assigned to an {@link AuditEventCategory} so that the
 * category does not need to be passed separately when logging events.
 *
 * <p>For every CRUD/mutation event there is a corresponding {@code *_FAILED} variant
 * that is automatically derived via {@link #failedEventType()}.
 *
 * <p>Add new types here as new auditable actions are introduced.
 */
public enum AuditEventType {

    // ───────────── AUTHENTICATION ─────────────
    LOGIN_SUCCESS(AuditEventCategory.AUTHENTICATION),
    LOGIN_FAILED(AuditEventCategory.AUTHENTICATION, RiskLevel.MEDIUM),
    LOGOUT(AuditEventCategory.AUTHENTICATION),
    AUTHENTICATION_REQUIRED(AuditEventCategory.AUTHENTICATION, RiskLevel.MEDIUM),
    JWT_TOKEN_EXPIRED(AuditEventCategory.AUTHENTICATION, RiskLevel.MEDIUM),
    JWT_TOKEN_INVALID(AuditEventCategory.AUTHENTICATION, RiskLevel.MEDIUM),
    JWT_TOKEN_MISSING(AuditEventCategory.AUTHENTICATION, RiskLevel.LOW),
    REFRESH_TOKEN_INVALID(AuditEventCategory.AUTHENTICATION, RiskLevel.MEDIUM),

    // ───────────── USER MANAGEMENT ─────────────
    USER_CREATED(AuditEventCategory.USER_MANAGEMENT),
    USER_CREATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_CREATED_BY_ADMIN(AuditEventCategory.USER_MANAGEMENT),
    USER_CREATE_BY_ADMIN_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_UPDATED(AuditEventCategory.USER_MANAGEMENT),
    USER_UPDATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_UPDATED_BY_ADMIN(AuditEventCategory.USER_MANAGEMENT),
    USER_UPDATE_BY_ADMIN_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_DELETED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.MEDIUM),
    USER_DELETE_FAILED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.MEDIUM),
    USER_HARD_DELETED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.HIGH),
    USER_HARD_DELETE_FAILED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.HIGH),
    USER_RESTORED(AuditEventCategory.USER_MANAGEMENT),
    USER_RESTORE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_LOCKED(AuditEventCategory.USER_MANAGEMENT),
    USER_LOCK_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_UNLOCKED(AuditEventCategory.USER_MANAGEMENT),
    USER_UNLOCK_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_ENABLED(AuditEventCategory.USER_MANAGEMENT),
    USER_ENABLE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_DISABLED(AuditEventCategory.USER_MANAGEMENT),
    USER_DISABLE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_SELF_REGISTERED(AuditEventCategory.USER_MANAGEMENT),
    USER_SELF_REGISTER_FAILED(AuditEventCategory.USER_MANAGEMENT),
    PASSWORD_RESET(AuditEventCategory.USER_MANAGEMENT, RiskLevel.MEDIUM),
    PASSWORD_RESET_FAILED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.MEDIUM),
    PASSWORD_CHANGED(AuditEventCategory.USER_MANAGEMENT),
    PASSWORD_CHANGE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    MFA_ENABLED(AuditEventCategory.USER_MANAGEMENT),
    MFA_ENABLE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    MFA_DISABLED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.HIGH),
    MFA_DISABLE_FAILED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.HIGH),
    EMAIL_CHANGED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.MEDIUM),
    EMAIL_CHANGE_FAILED(AuditEventCategory.USER_MANAGEMENT, RiskLevel.MEDIUM),
    USERNAME_CHANGED(AuditEventCategory.USER_MANAGEMENT),
    USERNAME_CHANGE_FAILED(AuditEventCategory.USER_MANAGEMENT),

    CLASS_LETTER_CREATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_CREATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_UPDATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_UPDATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_ACTIVATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_ACTIVATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_DEACTIVATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_LETTER_DEACTIVATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATE_CREATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATE_CREATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATE_ACTIVATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATE_ACTIVATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATE_DEACTIVATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATE_DEACTIVATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATES_GENERATED(AuditEventCategory.USER_MANAGEMENT),
    CLASS_TEMPLATES_GENERATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    USER_SETTINGS_UPDATED(AuditEventCategory.USER_MANAGEMENT),
    USER_SETTINGS_UPDATE_FAILED(AuditEventCategory.USER_MANAGEMENT),

    // ───────────── SECURITY ─────────────
    ACCESS_DENIED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    ROLE_CREATED(AuditEventCategory.SECURITY),
    ROLE_CREATE_FAILED(AuditEventCategory.SECURITY),
    ROLE_UPDATED(AuditEventCategory.SECURITY),
    ROLE_UPDATE_FAILED(AuditEventCategory.SECURITY),
    ROLE_DELETED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    ROLE_DELETE_FAILED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    ROLE_ASSIGNED(AuditEventCategory.SECURITY),
    ROLE_ASSIGN_FAILED(AuditEventCategory.SECURITY),
    ROLE_REMOVED(AuditEventCategory.SECURITY),
    ROLE_REMOVE_FAILED(AuditEventCategory.SECURITY),
    PERMISSION_ASSIGNED(AuditEventCategory.SECURITY),
    PERMISSION_ASSIGN_FAILED(AuditEventCategory.SECURITY),
    PERMISSION_REMOVED(AuditEventCategory.SECURITY),
    PERMISSION_REMOVE_FAILED(AuditEventCategory.SECURITY),
    PERMISSION_GRANTED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    PERMISSION_GRANT_FAILED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    PERMISSION_REVOKED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    PERMISSION_REVOKE_FAILED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    PERMISSION_EXPIRED(AuditEventCategory.SYSTEM),
    ROLE_PERMISSIONS_REPLACED(AuditEventCategory.SECURITY),
    ROLE_PERMISSIONS_REPLACE_FAILED(AuditEventCategory.SECURITY),
    USER_PERMISSIONS_REPLACED(AuditEventCategory.SECURITY),
    USER_PERMISSIONS_REPLACE_FAILED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_CREATED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_CREATE_FAILED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_UPDATED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_UPDATE_FAILED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_DELETED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_DELETE_FAILED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_REMOVED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_REMOVE_FAILED(AuditEventCategory.SECURITY),
    DELEGATION_RULE_CREATE_DENIED(AuditEventCategory.SECURITY, RiskLevel.MEDIUM),
    DELEGATION_RULE_REMOVE_DENIED(AuditEventCategory.SECURITY, RiskLevel.MEDIUM),
    STAFF_PASSWORD_RESET(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    STAFF_PASSWORD_RESET_FAILED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    SYSTEM_ADMIN_CREATED(AuditEventCategory.SECURITY, RiskLevel.CRITICAL),
    SYSTEM_ADMIN_CREATE_FAILED(AuditEventCategory.SECURITY, RiskLevel.CRITICAL),
    SYSTEM_BOOTSTRAP_COMPLETED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    SYSTEM_BOOTSTRAP_COMPLETE_FAILED(AuditEventCategory.SECURITY, RiskLevel.HIGH),
    ACCESS_RECOVERY_BULK_RESET(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_BULK_RESET_FAILED(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_TEMP_PASSWORD_CREATED(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_TEMP_PASSWORD_CREATE_FAILED(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_RESET_LINK_SENT(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_RESET_LINK_SEND_FAILED(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_ACCOUNT_UNLOCKED(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_ACCOUNT_UNLOCK_FAILED(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_LOGIN_ATTEMPTS_RESET(AuditEventCategory.SECURITY),
    ACCESS_RECOVERY_LOGIN_ATTEMPTS_RESET_FAILED(AuditEventCategory.SECURITY),

    // ───────────── CONTENT ─────────────
    SUBJECT_CREATED(AuditEventCategory.CONTENT),
    SUBJECT_CREATE_FAILED(AuditEventCategory.CONTENT),
    LEARNING_AREA_CREATED(AuditEventCategory.CONTENT),
    LEARNING_AREA_CREATE_FAILED(AuditEventCategory.CONTENT),
    LEARNING_AREA_UPDATED(AuditEventCategory.CONTENT),
    LEARNING_AREA_UPDATE_FAILED(AuditEventCategory.CONTENT),
    LEARNING_AREA_DELETED(AuditEventCategory.CONTENT),
    LEARNING_AREA_DELETE_FAILED(AuditEventCategory.CONTENT),
    GRADE_SCALE_CREATED(AuditEventCategory.CONTENT),
    GRADE_SCALE_CREATE_FAILED(AuditEventCategory.CONTENT),
    GRADE_SCALE_UPDATED(AuditEventCategory.CONTENT),
    GRADE_SCALE_UPDATE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_UPDATED(AuditEventCategory.CONTENT),
    SUBJECT_UPDATE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_ARCHIVED(AuditEventCategory.CONTENT),
    SUBJECT_ARCHIVE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_RESTORED(AuditEventCategory.CONTENT),
    SUBJECT_RESTORE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_DELETED(AuditEventCategory.CONTENT),
    SUBJECT_DELETE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_TYPE_CREATED(AuditEventCategory.CONTENT),
    SUBJECT_TYPE_CREATE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_TYPE_UPDATED(AuditEventCategory.CONTENT),
    SUBJECT_TYPE_UPDATE_FAILED(AuditEventCategory.CONTENT),
    SUBJECT_TYPE_DELETED(AuditEventCategory.CONTENT),
    SUBJECT_TYPE_DELETE_FAILED(AuditEventCategory.CONTENT),

    TOPIC_CREATED(AuditEventCategory.CONTENT),
    TOPIC_CREATE_FAILED(AuditEventCategory.CONTENT),
    TOPIC_UPDATED(AuditEventCategory.CONTENT),
    TOPIC_UPDATE_FAILED(AuditEventCategory.CONTENT),
    TOPIC_MOVED(AuditEventCategory.CONTENT),
    TOPIC_MOVE_FAILED(AuditEventCategory.CONTENT),
    TOPIC_DELETED(AuditEventCategory.CONTENT),
    TOPIC_DELETE_FAILED(AuditEventCategory.CONTENT),

    SECTION_CREATED(AuditEventCategory.CONTENT),
    SECTION_CREATE_FAILED(AuditEventCategory.CONTENT),
    SECTION_UPDATED(AuditEventCategory.CONTENT),
    SECTION_UPDATE_FAILED(AuditEventCategory.CONTENT),
    SECTION_DELETED(AuditEventCategory.CONTENT),
    SECTION_DELETE_FAILED(AuditEventCategory.CONTENT),

    LESSON_CREATED(AuditEventCategory.CONTENT),
    LESSON_CREATE_FAILED(AuditEventCategory.CONTENT),
    LESSON_UPDATED(AuditEventCategory.CONTENT),
    LESSON_UPDATE_FAILED(AuditEventCategory.CONTENT),
    LESSON_PUBLISHED(AuditEventCategory.CONTENT),
    LESSON_PUBLISH_FAILED(AuditEventCategory.CONTENT),
    LESSON_ARCHIVED(AuditEventCategory.CONTENT),
    LESSON_ARCHIVE_FAILED(AuditEventCategory.CONTENT),
    LESSON_DELETED(AuditEventCategory.CONTENT),
    LESSON_DELETE_FAILED(AuditEventCategory.CONTENT),

    QUESTION_CREATED(AuditEventCategory.ASSESSMENT),
    QUESTION_CREATE_FAILED(AuditEventCategory.ASSESSMENT),
    QUESTION_UPDATED(AuditEventCategory.ASSESSMENT),
    QUESTION_UPDATE_FAILED(AuditEventCategory.ASSESSMENT),
    QUESTION_DELETED(AuditEventCategory.ASSESSMENT),
    QUESTION_DELETE_FAILED(AuditEventCategory.ASSESSMENT),
    QUESTION_PUBLISHED(AuditEventCategory.ASSESSMENT),
    QUESTION_PUBLISH_FAILED(AuditEventCategory.ASSESSMENT),

    QUIZ_CREATED(AuditEventCategory.ASSESSMENT),
    QUIZ_CREATE_FAILED(AuditEventCategory.ASSESSMENT),
    QUIZ_UPDATED(AuditEventCategory.ASSESSMENT),
    QUIZ_UPDATE_FAILED(AuditEventCategory.ASSESSMENT),
    QUIZ_DELETED(AuditEventCategory.ASSESSMENT),
    QUIZ_DELETE_FAILED(AuditEventCategory.ASSESSMENT),
    QUIZ_PUBLISHED(AuditEventCategory.ASSESSMENT),
    QUIZ_PUBLISH_FAILED(AuditEventCategory.ASSESSMENT),

    PROGRAM_CREATED(AuditEventCategory.CONTENT),
    PROGRAM_CREATE_FAILED(AuditEventCategory.CONTENT),
    PROGRAM_UPDATED(AuditEventCategory.CONTENT),
    PROGRAM_UPDATE_FAILED(AuditEventCategory.CONTENT),
    PROGRAM_ARCHIVED(AuditEventCategory.CONTENT),
    PROGRAM_ARCHIVE_FAILED(AuditEventCategory.CONTENT),
    PROGRAM_DELETED(AuditEventCategory.CONTENT),
    PROGRAM_DELETE_FAILED(AuditEventCategory.CONTENT),

    CURRICULUM_CREATED(AuditEventCategory.CONTENT),
    CURRICULUM_CREATE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_UPDATED(AuditEventCategory.CONTENT),
    CURRICULUM_UPDATE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_PUBLISHED(AuditEventCategory.CONTENT),
    CURRICULUM_PUBLISH_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_ARCHIVED(AuditEventCategory.CONTENT),
    CURRICULUM_ARCHIVE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_RESTORED(AuditEventCategory.CONTENT),
    CURRICULUM_RESTORE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_DELETED(AuditEventCategory.CONTENT),
    CURRICULUM_DELETE_FAILED(AuditEventCategory.CONTENT),

    CURRICULUM_GRADE_CREATED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_CREATE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_UPDATED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_UPDATE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_DELETED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_DELETE_FAILED(AuditEventCategory.CONTENT),

    CURRICULUM_GRADE_SUBJECT_CREATED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_CREATE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_UPDATED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_UPDATE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_ARCHIVED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_ARCHIVE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_RESTORED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_RESTORE_FAILED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_DELETED(AuditEventCategory.CONTENT),
    CURRICULUM_GRADE_SUBJECT_DELETE_FAILED(AuditEventCategory.CONTENT),

    TOPIC_PROPOSAL_CREATED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_CREATE_FAILED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_REVIEW_STARTED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_REVIEW_START_FAILED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_APPROVED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_APPROVE_FAILED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_REJECTED(AuditEventCategory.CONTENT),
    TOPIC_PROPOSAL_REJECT_FAILED(AuditEventCategory.CONTENT),

    // ───────────── GAMIFICATION ─────────────
    ACHIEVEMENT_CREATED(AuditEventCategory.GAMIFICATION),
    ACHIEVEMENT_CREATE_FAILED(AuditEventCategory.GAMIFICATION),
    ACHIEVEMENT_UPDATED(AuditEventCategory.GAMIFICATION),
    ACHIEVEMENT_UPDATE_FAILED(AuditEventCategory.GAMIFICATION),
    ACHIEVEMENT_DELETED(AuditEventCategory.GAMIFICATION),
    ACHIEVEMENT_DELETE_FAILED(AuditEventCategory.GAMIFICATION),

    // ───────────── ORGANIZATION ─────────────
    SCHOOL_CREATED(AuditEventCategory.ORGANIZATION),
    SCHOOL_CREATE_FAILED(AuditEventCategory.ORGANIZATION),
    SCHOOL_UPDATED(AuditEventCategory.ORGANIZATION),
    SCHOOL_UPDATE_FAILED(AuditEventCategory.ORGANIZATION),
    SCHOOL_DELETED(AuditEventCategory.ORGANIZATION, RiskLevel.HIGH),
    SCHOOL_DELETE_FAILED(AuditEventCategory.ORGANIZATION, RiskLevel.HIGH),
    ORGANIZATION_MEMBERSHIP_CREATED(AuditEventCategory.ORGANIZATION),
    ORGANIZATION_MEMBERSHIP_CREATE_FAILED(AuditEventCategory.ORGANIZATION),
    ORGANIZATION_MEMBERSHIP_UPDATED(AuditEventCategory.ORGANIZATION),
    ORGANIZATION_MEMBERSHIP_UPDATE_FAILED(AuditEventCategory.ORGANIZATION),
    ORGANIZATION_MEMBERSHIP_DELETED(AuditEventCategory.ORGANIZATION),
    ORGANIZATION_MEMBERSHIP_DELETE_FAILED(AuditEventCategory.ORGANIZATION),

    // ───────────── AUTH ─────────────
    ACCOUNT_ACTIVATED(AuditEventCategory.AUTHENTICATION),
    ACCOUNT_ACTIVATE_FAILED(AuditEventCategory.AUTHENTICATION),
    EMAIL_VERIFIED(AuditEventCategory.AUTHENTICATION),
    EMAIL_VERIFY_FAILED(AuditEventCategory.AUTHENTICATION),
    EMAIL_VERIFICATION_RESENT(AuditEventCategory.AUTHENTICATION),
    EMAIL_VERIFICATION_RESEND_FAILED(AuditEventCategory.AUTHENTICATION),

    // ───────────── INVITATION ─────────────
    INVITATION_CREATED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_CREATE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_ACCEPTED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_ACCEPT_FAILED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_DECLINED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_DECLINE_FAILED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_REVOKED(AuditEventCategory.USER_MANAGEMENT),
    INVITATION_REVOKE_FAILED(AuditEventCategory.USER_MANAGEMENT),

    // ───────────── SYSTEM ─────────────
    SYSTEM_SETTING_UPDATED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    SYSTEM_SETTING_UPDATE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    SMTP_CONFIGURATION_UPDATED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    SMTP_CONFIGURATION_UPDATE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    JWT_CONFIGURATION_UPDATED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    JWT_CONFIGURATION_UPDATE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    FEATURE_FLAG_CHANGED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    FEATURE_FLAG_CHANGE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    PLATFORM_CONFIGURATION_UPDATED(AuditEventCategory.SYSTEM),
    PLATFORM_CONFIGURATION_UPDATE_FAILED(AuditEventCategory.SYSTEM),
    PLATFORM_FEATURE_CREATED(AuditEventCategory.SYSTEM),
    PLATFORM_FEATURE_CREATE_FAILED(AuditEventCategory.SYSTEM),
    PLATFORM_FEATURE_UPDATED(AuditEventCategory.SYSTEM),
    PLATFORM_FEATURE_UPDATE_FAILED(AuditEventCategory.SYSTEM),

    IMPORT_STARTED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    IMPORT_START_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    IMPORT_COMPLETED(AuditEventCategory.SYSTEM),
    IMPORT_COMPLETE_FAILED(AuditEventCategory.SYSTEM),
    IMPORT_FAILED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    EXPORT_STARTED(AuditEventCategory.SYSTEM, RiskLevel.LOW),
    EXPORT_START_FAILED(AuditEventCategory.SYSTEM, RiskLevel.LOW),
    EXPORT_COMPLETED(AuditEventCategory.SYSTEM),
    EXPORT_COMPLETE_FAILED(AuditEventCategory.SYSTEM),
    BACKUP_CREATED(AuditEventCategory.SYSTEM, RiskLevel.LOW),
    BACKUP_CREATE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.LOW),
    RESTORE_STARTED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    RESTORE_START_FAILED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    RESTORE_COMPLETED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    RESTORE_COMPLETE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),

    SYSTEM_HEALTH_WARNING(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    SYSTEM_HEALTH_CRITICAL(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    SYSTEM_STARTUP(AuditEventCategory.SYSTEM),
    SYSTEM_SHUTDOWN(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    SCHEDULER_TASK_STARTED(AuditEventCategory.SYSTEM),
    SCHEDULER_TASK_START_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    SCHEDULER_TASK_COMPLETED(AuditEventCategory.SYSTEM),
    SCHEDULER_TASK_COMPLETE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    EMAIL_SENT(AuditEventCategory.SYSTEM),
    EMAIL_SEND_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    CACHE_CLEARED(AuditEventCategory.SYSTEM),
    CACHE_CLEAR_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),

    // ───────────── DEVELOPER SESSION ─────────────
    DEVELOPER_SESSION_ENABLED(AuditEventCategory.SYSTEM, RiskLevel.CRITICAL),
    DEVELOPER_SESSION_ENABLE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    DEVELOPER_SESSION_DISABLED(AuditEventCategory.SYSTEM, RiskLevel.HIGH),
    INTEGRATION_CALL_STARTED(AuditEventCategory.SYSTEM),
    INTEGRATION_CALL_START_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),
    INTEGRATION_CALL_COMPLETED(AuditEventCategory.SYSTEM),
    INTEGRATION_CALL_COMPLETE_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM),

    OPERATION_FAILED(AuditEventCategory.SYSTEM, RiskLevel.MEDIUM);

    private static final Map<AuditEventType, AuditEventType> FAILED_CACHE = buildPairCache();
    private static final Map<AuditEventType, AuditEventType> SUCCESS_CACHE = buildPairCache().entrySet().stream()
        .collect(HashMap::new, (m, e) -> m.put(e.getValue(), e.getKey()), HashMap::putAll);

    private final AuditEventCategory category;
    private final RiskLevel riskLevel;

    AuditEventType(AuditEventCategory category) {
        this(category, RiskLevel.MEDIUM);
    }

    AuditEventType(AuditEventCategory category, RiskLevel riskLevel) {
        this.category = category;
        this.riskLevel = riskLevel;
    }

    public AuditEventCategory getCategory() {
        return category;
    }

    public RiskLevel getRiskLevel() {
        return riskLevel;
    }

    public AuditEventType failedEventType() {
        if (isFailedType()) return this;
        AuditEventType failed = FAILED_CACHE.get(this);
        if (failed == null) {
            throw new IllegalStateException("No FAILED variant found for " + name());
        }
        return failed;
    }

    public boolean hasFailedEventType() {
        return isFailedType() || FAILED_CACHE.containsKey(this);
    }

    public AuditEventType correspondingSuccessType() {
        if (!isFailedType()) return this;
        AuditEventType success = SUCCESS_CACHE.get(this);
        return success != null ? success : this;
    }

    public boolean isFailedType() {
        return name().endsWith("_FAILED");
    }

    private static Map<AuditEventType, AuditEventType> buildPairCache() {
        Map<String, String> suffixMap = new HashMap<>();
        suffixMap.put("_CREATE_BY_ADMIN", "_CREATED_BY_ADMIN");
        suffixMap.put("_CREATE", "_CREATED");
        suffixMap.put("_UPDATE_BY_ADMIN", "_UPDATED_BY_ADMIN");
        suffixMap.put("_UPDATE", "_UPDATED");
        suffixMap.put("_DELETE", "_DELETED");
        suffixMap.put("_ARCHIVE", "_ARCHIVED");
        suffixMap.put("_RESTORE", "_RESTORED");
        suffixMap.put("_PUBLISH", "_PUBLISHED");
        suffixMap.put("_ACTIVATE", "_ACTIVATED");
        suffixMap.put("_DEACTIVATE", "_DEACTIVATED");
        suffixMap.put("_ASSIGN", "_ASSIGNED");
        suffixMap.put("_REMOVE", "_REMOVED");
        suffixMap.put("_GRANT", "_GRANTED");
        suffixMap.put("_REVOKE", "_REVOKED");
        suffixMap.put("_REPLACE", "_REPLACED");
        suffixMap.put("_COMPLETE", "_COMPLETED");
        suffixMap.put("_START", "_STARTED");
        suffixMap.put("_RESEND", "_RESENT");
        suffixMap.put("_SEND", "_SENT");
        suffixMap.put("_VERIFY", "_VERIFIED");
        suffixMap.put("_ACCEPT", "_ACCEPTED");
        suffixMap.put("_DECLINE", "_DECLINED");
        suffixMap.put("_REGISTER", "_REGISTERED");
        suffixMap.put("_GENERATE", "_GENERATED");
        suffixMap.put("_CLEAR", "_CLEARED");
        suffixMap.put("_LOCK", "_LOCKED");
        suffixMap.put("_UNLOCK", "_UNLOCKED");
        suffixMap.put("_ENABLE", "_ENABLED");
        suffixMap.put("_DISABLE", "_DISABLED");
        suffixMap.put("_CHANGE", "_CHANGED");
        suffixMap.put("_MOVE", "_MOVED");
        suffixMap.put("_APPROVE", "_APPROVED");
        suffixMap.put("_REJECT", "_REJECTED");
        suffixMap.put("_RESET", "_RESET");

        Map<AuditEventType, AuditEventType> map = new HashMap<>();
        for (AuditEventType type : values()) {
            if (!type.isFailedType()) continue;
            String base = type.name().substring(0, type.name().length() - 7);
            AuditEventType success = null;
            for (Map.Entry<String, String> entry : suffixMap.entrySet()) {
                if (base.endsWith(entry.getKey())) {
                    String successName = base.substring(0, base.length() - entry.getKey().length()) + entry.getValue();
                    try {
                        success = valueOf(successName);
                    } catch (IllegalArgumentException ignored) {
                    }
                    break;
                }
            }
            if (success == null) {
                try {
                    success = valueOf(base + "_SUCCESS");
                } catch (IllegalArgumentException ignored) {
                }
            }
            if (success == null) {
                try {
                    success = valueOf(base);
                } catch (IllegalArgumentException ignored) {
                }
            }
            if (success != null) {
                map.put(success, type);
            }
        }
        return Map.copyOf(map);
    }
}
