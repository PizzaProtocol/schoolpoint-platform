package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.dto.ChangeEntry;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuthenticationDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.audit.model.ErrorAuditDetails;
import ru.ildar.schoolpoint.audit.model.PermissionDelta;
import ru.ildar.schoolpoint.audit.model.PermissionSnapshot;
import ru.ildar.schoolpoint.audit.model.RoleAssignmentDelta;
import ru.ildar.schoolpoint.audit.model.RolePermissionDelta;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.audit.model.SystemHealthDetails;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Component
public class ChangeSetBuilder {

    public List<ChangeEntry> build(AuditDetails details) {
        if (details == null) return Collections.emptyList();

        return switch (details) {
            case PermissionDelta d -> buildPermissionDelta(d);
            case RolePermissionDelta d -> buildRolePermissionDelta(d);
            case RoleAssignmentDelta d -> buildRoleAssignmentDelta(d);
            case ContentDetails d -> buildContentDetails(d);
            case UserManagementDetails d -> buildUserManagementDetails(d);
            case SecurityDetails d -> buildSecurityDetails(d);
            case AuthenticationDetails d -> buildAuthenticationDetails(d);
            case SystemHealthDetails d -> buildSystemHealthDetails(d);
            case ErrorAuditDetails d -> buildErrorDetails(d);
            case StringAuditDetails d -> buildStringDetails(d);
            default -> Collections.emptyList();
        };
    }

    private List<ChangeEntry> buildPermissionDelta(PermissionDelta delta) {
        List<ChangeEntry> entries = new ArrayList<>();
        for (PermissionSnapshot s : delta.added()) {
            String value = s.name() != null ? s.name() : s.code();
            entries.add(new ChangeEntry("ADD", "Разрешение", value, null, null));
        }
        for (PermissionSnapshot s : delta.removed()) {
            String value = s.name() != null ? s.name() : s.code();
            entries.add(new ChangeEntry("REMOVE", "Разрешение", value, null, null));
        }
        if (!delta.before().isEmpty() || !delta.after().isEmpty()) {
            entries.add(new ChangeEntry("UPDATE", "Количество разрешений", null,
                String.valueOf(delta.before().size()),
                String.valueOf(delta.after().size())));
        }
        return entries;
    }

    private List<ChangeEntry> buildRolePermissionDelta(RolePermissionDelta delta) {
        List<ChangeEntry> entries = new ArrayList<>();
        for (String code : delta.added()) {
            entries.add(new ChangeEntry("ADD", "Разрешение", code, null, null));
        }
        for (String code : delta.removed()) {
            entries.add(new ChangeEntry("REMOVE", "Разрешение", code, null, null));
        }
        if (!delta.added().isEmpty() || !delta.removed().isEmpty()) {
            int oldTotal = delta.total() - delta.added().size() + delta.removed().size();
            entries.add(new ChangeEntry("UPDATE", "Количество разрешений", null,
                String.valueOf(oldTotal), String.valueOf(delta.total())));
        }
        return entries;
    }

    private List<ChangeEntry> buildRoleAssignmentDelta(RoleAssignmentDelta delta) {
        return List.of(new ChangeEntry("UPDATE", "Роль", null, delta.previousRole(), delta.newRole()));
    }

    private List<ChangeEntry> buildContentDetails(ContentDetails details) {
        if (details.changes() == null) return Collections.emptyList();
        List<ChangeEntry> entries = new ArrayList<>();
        for (ContentDetails.FieldChange change : details.changes()) {
            entries.add(new ChangeEntry("UPDATE", change.field(),
                null,
                change.oldValue() != null ? change.oldValue().toString() : null,
                change.newValue() != null ? change.newValue().toString() : null));
        }
        return entries;
    }

    private List<ChangeEntry> buildUserManagementDetails(UserManagementDetails details) {
        List<ChangeEntry> entries = new ArrayList<>();
        String action = details.action() != null ? details.action() : "";

        switch (action) {
            case "LOCKED" ->
                entries.add(new ChangeEntry("UPDATE", "Статус", null, "Активен", "Заблокирован"));
            case "UNLOCKED" ->
                entries.add(new ChangeEntry("UPDATE", "Статус", null, "Заблокирован", "Активен"));
            case "DELETED" ->
                entries.add(new ChangeEntry("UPDATE", "Статус", null, "Активен", "Удалён"));
            case "RESTORED" ->
                entries.add(new ChangeEntry("UPDATE", "Статус", null, "Удалён", "Активен"));
            default -> {
                if (details.changedFields() != null) {
                    for (var entry : details.changedFields().entrySet()) {
                        String label = switch (entry.getKey()) {
                            case "displayName" -> "Отображаемое имя";
                            case "firstName" -> "Имя";
                            case "lastName" -> "Фамилия";
                            case "email" -> "Email";
                            case "gender" -> "Пол";
                            case "avatarUrl" -> "Аватар";
                            default -> entry.getKey();
                        };
                        entries.add(new ChangeEntry("UPDATE", label, null,
                            entry.getValue() != null ? entry.getValue().toString() : null,
                            null));
                    }
                }
            }
        }

        if (details.reason() != null) {
            entries.add(new ChangeEntry("INFO", "Причина", details.reason(), null, null));
        }
        return entries;
    }

    private List<ChangeEntry> buildSecurityDetails(SecurityDetails details) {
        List<ChangeEntry> entries = new ArrayList<>();
        if (details.role() != null) {
            entries.add(new ChangeEntry("UPDATE", "Роль", null, null, details.role()));
        }
        if (details.permissionCodes() != null && !details.permissionCodes().isEmpty()) {
            for (String code : details.permissionCodes()) {
                entries.add(new ChangeEntry("ADD", "Разрешение", code, null, null));
            }
        }
        if (details.reason() != null) {
            entries.add(new ChangeEntry("INFO", "Причина", details.reason(), null, null));
        }
        return entries;
    }

    private List<ChangeEntry> buildAuthenticationDetails(AuthenticationDetails details) {
        List<ChangeEntry> entries = new ArrayList<>();
        entries.add(new ChangeEntry("INFO", "Пользователь", details.username(), null, null));
        if (details.failureReason() != null) {
            entries.add(new ChangeEntry("INFO", "Причина", details.failureReason(), null, null));
        }
        return entries;
    }

    private List<ChangeEntry> buildSystemHealthDetails(SystemHealthDetails details) {
        List<ChangeEntry> entries = new ArrayList<>();
        entries.add(new ChangeEntry("INFO", "Статус", details.healthStatus(), null, null));
        if (details.message() != null) {
            entries.add(new ChangeEntry("INFO", "Сообщение", details.message(), null, null));
        }
        return entries;
    }

    private List<ChangeEntry> buildErrorDetails(ErrorAuditDetails details) {
        List<ChangeEntry> entries = new ArrayList<>();
        if (details.reason() != null) {
            entries.add(new ChangeEntry("INFO", "Причина", details.reason(), null, null));
        }
        if (details.errorCode() != null) {
            entries.add(new ChangeEntry("INFO", "Код ошибки", details.errorCode().name(), null, null));
        }
        return entries;
    }

    private List<ChangeEntry> buildStringDetails(StringAuditDetails details) {
        if (details.message() != null && !details.message().isBlank()) {
            return List.of(new ChangeEntry("INFO", "Сообщение", details.message(), null, null));
        }
        return Collections.emptyList();
    }
}
