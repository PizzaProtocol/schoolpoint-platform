package ru.ildar.schoolpoint.delegation.util;

import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;

import java.util.List;

/**
 * Helper for logging security-denied events in the delegation framework.
 * These audit records document attempted policy violations for forensic analysis.
 */
public final class AuditFailureLogger {

    private AuditFailureLogger() {
    }

    public static void logRuleCreateDenied(
            Audit audit,
            String roleCode, Long permissionId, String reason) {
        audit.record()
            .custom(AuditEventType.DELEGATION_RULE_CREATE_DENIED, "ROLE", roleCode, null,
                    SecurityDetails.of("DELEGATION_RULE", roleCode, null, "RULE_CREATE_DENIED", roleCode,
                            List.of(String.valueOf(permissionId)), reason))
            .commit();
    }

    public static void logRuleRemoveDenied(
            Audit audit,
            Long ruleId, String reason) {
        audit.record()
            .custom(AuditEventType.DELEGATION_RULE_REMOVE_DENIED, "ROLE", String.valueOf(ruleId), null,
                    SecurityDetails.of("DELEGATION_RULE", String.valueOf(ruleId), null, "RULE_REMOVE_DENIED",
                            null, List.of(), reason))
            .commit();
    }
}
