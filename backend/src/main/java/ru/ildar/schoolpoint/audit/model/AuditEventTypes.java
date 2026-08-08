package ru.ildar.schoolpoint.audit.model;

import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.Map;

public final class AuditEventTypes {

    private static final String FAILED_SUFFIX = "_FAILED";

    private static final Map<String, AuditEventType> TYPES_BY_NAME;

    private static final Map<String, String> SUFFIX_RULES;

    private static final Map<AuditEventType, AuditEventType> FAILED_CACHE;

    private static final Map<AuditEventType, AuditEventType> SUCCESS_CACHE;

    static {
        TYPES_BY_NAME = buildTypesByName();
        SUFFIX_RULES = buildSuffixRules();
        FAILED_CACHE = buildPairCache();
        SUCCESS_CACHE = buildSuccessCache();
    }

    private AuditEventTypes() {
    }

    public static AuditEventType failedEventType(AuditEventType type) {
        if (type.isFailedType()) return type;
        AuditEventType failed = FAILED_CACHE.get(type);
        if (failed == null) {
            throw new IllegalStateException("No FAILED variant found for " + type.name());
        }
        return failed;
    }

    public static AuditEventType correspondingSuccessType(AuditEventType type) {
        if (!type.isFailedType()) return type;
        AuditEventType success = SUCCESS_CACHE.get(type);
        return success != null ? success : type;
    }

    public static boolean hasFailedEventType(AuditEventType type) {
        return type.isFailedType() || FAILED_CACHE.containsKey(type);
    }

    private static Map<AuditEventType, AuditEventType> buildSuccessCache() {
        EnumMap<AuditEventType, AuditEventType> cache = new EnumMap<>(AuditEventType.class);
        for (Map.Entry<AuditEventType, AuditEventType> entry : FAILED_CACHE.entrySet()) {
            cache.put(entry.getValue(), entry.getKey());
        }
        return cache;
    }

    private static Map<String, AuditEventType> buildTypesByName() {
        LinkedHashMap<String, AuditEventType> map = new LinkedHashMap<>();
        for (AuditEventType type : AuditEventType.values()) {
            map.put(type.name(), type);
        }
        return map;
    }

    private static Map<String, String> buildSuffixRules() {
        LinkedHashMap<String, String> rules = new LinkedHashMap<>();
        rules.put("_CREATE_BY_ADMIN", "_CREATED_BY_ADMIN");
        rules.put("_UPDATE_BY_ADMIN", "_UPDATED_BY_ADMIN");
        rules.put("_DEACTIVATE", "_DEACTIVATED");
        rules.put("_ACTIVATE", "_ACTIVATED");
        rules.put("_REGISTER", "_REGISTERED");
        rules.put("_GENERATE", "_GENERATED");
        rules.put("_COMPLETE", "_COMPLETED");
        rules.put("_ARCHIVE", "_ARCHIVED");
        rules.put("_RESTORE", "_RESTORED");
        rules.put("_PUBLISH", "_PUBLISHED");
        rules.put("_RESEND", "_RESENT");
        rules.put("_UNLOCK", "_UNLOCKED");
        rules.put("_ENABLE", "_ENABLED");
        rules.put("_DISABLE", "_DISABLED");
        rules.put("_DECLINE", "_DECLINED");
        rules.put("_APPROVE", "_APPROVED");
        rules.put("_REPLACE", "_REPLACED");
        rules.put("_REJECT", "_REJECTED");
        rules.put("_REMOVE", "_REMOVED");
        rules.put("_ASSIGN", "_ASSIGNED");
        rules.put("_REVOKE", "_REVOKED");
        rules.put("_GRANT", "_GRANTED");
        rules.put("_CREATE", "_CREATED");
        rules.put("_UPDATE", "_UPDATED");
        rules.put("_DELETE", "_DELETED");
        rules.put("_VERIFY", "_VERIFIED");
        rules.put("_ACCEPT", "_ACCEPTED");
        rules.put("_CLEAR", "_CLEARED");
        rules.put("_LOCK", "_LOCKED");
        rules.put("_CHANGE", "_CHANGED");
        rules.put("_DUPLICATE", "_DUPLICATED");
        rules.put("_ROTATE", "_ROTATED");
        rules.put("_EXPIRE", "_EXPIRED");
        rules.put("_START", "_STARTED");
        rules.put("_SEND", "_SENT");
        rules.put("_MOVE", "_MOVED");
        rules.put("_RESET", "_RESET");
        return rules;
    }

    private static EnumMap<AuditEventType, AuditEventType> buildPairCache() {
        EnumMap<AuditEventType, AuditEventType> map = new EnumMap<>(AuditEventType.class);
        for (AuditEventType type : AuditEventType.values()) {
            if (!type.isFailedType()) continue;
            String name = type.name();
            String base = name.substring(0, name.length() - FAILED_SUFFIX.length());
            AuditEventType success = findSuccessByRules(base);
            if (success == null) {
                success = TYPES_BY_NAME.get(base + "_SUCCESS");
            }
            if (success == null) {
                success = TYPES_BY_NAME.get(base);
            }
            if (success != null) {
                map.put(success, type);
            }
        }
        return map;
    }

    private static AuditEventType findSuccessByRules(String base) {
        for (Map.Entry<String, String> rule : SUFFIX_RULES.entrySet()) {
            if (base.endsWith(rule.getKey())) {
                String successName = base.substring(0, base.length() - rule.getKey().length()) + rule.getValue();
                AuditEventType success = TYPES_BY_NAME.get(successName);
                if (success != null) {
                    return success;
                }
            }
        }
        return null;
    }
}
