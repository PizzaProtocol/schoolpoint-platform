package ru.ildar.schoolpoint.audit.model;

import java.util.HashMap;
import java.util.Map;

/**
 * Utility methods for working with {@link AuditEventType} pairs.
 *
 * <p>This class handles the derivation of SUCCESS ↔ FAILED event type
 * mappings by naming convention. The logic is kept separate from
 * {@link AuditEventType} so that the enum itself can be generated
 * from {@code docs/architecture/audit-event-types.yaml}.
 *
 * <p>Suffix mapping conventions:
 * <pre>
 *   _CREATE     → _CREATED     _DELETE    → _DELETED
 *   _UPDATE     → _UPDATED     _PUBLISH   → _PUBLISHED
 *   _ARCHIVE    → _ARCHIVED    _RESTORE   → _RESTORED
 *   _ACTIVATE   → _ACTIVATED   _DEACTIVATE→ _DEACTIVATED
 *   _ASSIGN     → _ASSIGNED    _REMOVE    → _REMOVED
 *   _GRANT      → _GRANTED     _REVOKE    → _REVOKED
 *   _REPLACE    → _REPLACED    _COMPLETE  → _COMPLETED
 *   _START      → _STARTED     _RESEND    → _RESENT
 *   _SEND       → _SENT        _VERIFY    → _VERIFIED
 *   _ACCEPT     → _ACCEPTED    _DECLINE   → _DECLINED
 *   _REGISTER   → _REGISTERED  _GENERATE  → _GENERATED
 *   _CLEAR      → _CLEARED     _LOCK      → _LOCKED
 *   _UNLOCK     → _UNLOCKED    _ENABLE    → _ENABLED
 *   _DISABLE    → _DISABLED    _CHANGE    → _CHANGED
 *   _MOVE       → _MOVED       _APPROVE   → _APPROVED
 *   _REJECT     → _REJECTED    _RESET     → _RESET
 * </pre>
 */
public final class AuditEventTypes {

    private static final Map<AuditEventType, AuditEventType> FAILED_CACHE = buildPairCache();
    private static final Map<AuditEventType, AuditEventType> SUCCESS_CACHE = FAILED_CACHE.entrySet().stream()
        .collect(HashMap::new, (m, e) -> m.put(e.getValue(), e.getKey()), HashMap::putAll);

    private AuditEventTypes() {
    }

    /**
     * Returns the FAILED variant for the given event type.
     *
     * @throws IllegalStateException if no FAILED variant exists
     */
    public static AuditEventType failedEventType(AuditEventType type) {
        if (type.isFailedType()) return type;
        AuditEventType failed = FAILED_CACHE.get(type);
        if (failed == null) {
            throw new IllegalStateException("No FAILED variant found for " + type.name());
        }
        return failed;
    }

    /**
     * Returns the SUCCESS variant for the given event type.
     * Returns the type itself if it is not a FAILED variant.
     */
    public static AuditEventType correspondingSuccessType(AuditEventType type) {
        if (!type.isFailedType()) return type;
        AuditEventType success = SUCCESS_CACHE.get(type);
        return success != null ? success : type;
    }

    /**
     * Returns {@code true} if a FAILED variant exists for the given type.
     */
    public static boolean hasFailedEventType(AuditEventType type) {
        return type.isFailedType() || FAILED_CACHE.containsKey(type);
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
        for (AuditEventType type : AuditEventType.values()) {
            if (!type.isFailedType()) continue;
            String base = type.name().substring(0, type.name().length() - 7);
            AuditEventType success = null;
            for (Map.Entry<String, String> entry : suffixMap.entrySet()) {
                if (base.endsWith(entry.getKey())) {
                    String successName = base.substring(0, base.length() - entry.getKey().length()) + entry.getValue();
                    try {
                        success = AuditEventType.valueOf(successName);
                    } catch (IllegalArgumentException ignored) {
                    }
                    break;
                }
            }
            if (success == null) {
                try {
                    success = AuditEventType.valueOf(base + "_SUCCESS");
                } catch (IllegalArgumentException ignored) {
                }
            }
            if (success == null) {
                try {
                    success = AuditEventType.valueOf(base);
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
