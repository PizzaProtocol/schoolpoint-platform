package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ErrorAuditDetails;
import ru.ildar.schoolpoint.audit.model.PermissionDelta;
import ru.ildar.schoolpoint.audit.model.PermissionSnapshot;
import ru.ildar.schoolpoint.audit.model.RoleAssignmentDelta;
import ru.ildar.schoolpoint.audit.model.RolePermissionDelta;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.Arrays;
import java.util.stream.Collectors;

@Service
public class AuditEventNameResolver {

    private static final Logger log = LoggerFactory.getLogger(AuditEventNameResolver.class);

    private final TranslationService translationService;

    public AuditEventNameResolver(TranslationService translationService) {
        this.translationService = translationService;
    }

    public String resolveDisplayName(AuditEventType eventType) {
        if (eventType == null) return "";

        String key = "auditEvent." + eventType.name();
        String translated = translationService.translate(key);
        if (translated != null && !translated.equals(key)) {
            return translated;
        }

        String humanized = humanize(eventType.name());
        log.warn("AUDIT_I18N_MISSING key={} falling back to '{}'", key, humanized);
        return humanized;
    }

    public String resolveResultDisplay(AuditResult result) {
        if (result == null) return "";
        String key = "auditResult." + result.name();
        String translated = translationService.translate(key);
        if (translated != null && !translated.equals(key)) {
            return translated;
        }
        return result.name();
    }

    public String resolveSummary(AuditEventType eventType, AuditDetails details,
                                  String targetName, String targetCode) {
        if (eventType == null) return "";

        String key = "auditEvent." + eventType.name() + ".summary";
        String translated = translationService.translate(key);
        if (translated != null && !translated.equals(key)) {
            return formatSummary(translated, details, targetName, targetCode);
        }

        return buildDefaultSummary(eventType, details, targetName, targetCode);
    }

    private String formatSummary(String template, AuditDetails details,
                                  String targetName, String targetCode) {
        String result = template;
        if (details instanceof RolePermissionDelta d) {
            if (!d.added().isEmpty()) {
                result = result.replace("{added}", String.join(", ", d.added()));
            }
            if (!d.removed().isEmpty()) {
                result = result.replace("{removed}", String.join(", ", d.removed()));
            }
        }
        if (details instanceof PermissionDelta d) {
            if (!d.added().isEmpty()) {
                String value = d.added().getFirst().name() != null ? d.added().getFirst().name() : d.added().getFirst().code();
                result = result.replace("{added}", value);
            }
            if (!d.removed().isEmpty()) {
                String value = d.removed().getFirst().name() != null ? d.removed().getFirst().name() : d.removed().getFirst().code();
                result = result.replace("{removed}", value);
            }
        }
        if (targetName != null) {
            result = result.replace("{target}", targetName);
        } else if (targetCode != null) {
            result = result.replace("{target}", targetCode);
        }
        return result;
    }

    private String buildDefaultSummary(AuditEventType eventType, AuditDetails details,
                                        String targetName, String targetCode) {
        String eventName = eventType.name();

        if (eventName.endsWith("_CREATED") || eventName.endsWith("_CREATED_BY_ADMIN")) {
            String entity = extractEntityName(eventName, "_CREATED");
            String summary = "Создана " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_UPDATED") || eventName.endsWith("_UPDATED_BY_ADMIN")) {
            String entity = extractEntityName(eventName, "_UPDATED");
            String summary = "Изменена " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_DELETED")) {
            String entity = extractEntityName(eventName, "_DELETED");
            String summary = "Удалена " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_ARCHIVED")) {
            String entity = extractEntityName(eventName, "_ARCHIVED");
            String summary = "Архивирована " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_RESTORED")) {
            String entity = extractEntityName(eventName, "_RESTORED");
            String summary = "Восстановлена " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_PUBLISHED")) {
            String entity = extractEntityName(eventName, "_PUBLISHED");
            String summary = "Опубликована " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_ACTIVATED")) {
            String entity = extractEntityName(eventName, "_ACTIVATED");
            String summary = "Активирована " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.endsWith("_DEACTIVATED")) {
            String entity = extractEntityName(eventName, "_DEACTIVATED");
            String summary = "Деактивирована " + entity;
            if (targetName != null) summary += " \"" + targetName + "\"";
            return summary;
        }

        if (eventName.contains("_ASSIGNED")) {
            return buildRoleAssignmentSummary(details, targetName, true);
        }

        if (eventName.contains("_REMOVED")) {
            return buildRoleAssignmentSummary(details, targetName, false);
        }

        if (eventName.contains("ROLE_PERMISSIONS_REPLACED") || eventName.contains("USER_PERMISSIONS_REPLACED")) {
            return buildPermissionSummary(details);
        }

        if (eventName.contains("_LOCKED")) {
            String summary = "Пользователь заблокирован";
            if (targetName != null) summary += " — " + targetName;
            return summary;
        }

        if (eventName.contains("_UNLOCKED")) {
            String summary = "Пользователь разблокирован";
            if (targetName != null) summary += " — " + targetName;
            return summary;
        }

        if (eventName.endsWith("_FAILED")) {
            return resolveDisplayName(eventType);
        }

        return resolveDisplayName(eventType);
    }

    private static String buildRoleAssignmentSummary(AuditDetails details, String targetName, boolean assigned) {
        if (details instanceof RoleAssignmentDelta d) {
            if (assigned) {
                return "Роль \"" + d.newRole() + "\" назначена пользователю " + (targetName != null ? targetName : "");
            } else {
                return "Роль \"" + d.previousRole() + "\" отозвана у пользователя " + (targetName != null ? targetName : "");
            }
        }
        return assigned ? "Роль назначена" : "Роль отозвана";
    }

    private static String buildPermissionSummary(AuditDetails details) {
        if (details instanceof RolePermissionDelta d) {
            StringBuilder sb = new StringBuilder();
            if (!d.added().isEmpty()) {
                sb.append("Добавлено разрешение ").append(String.join(", ", d.added()));
            }
            if (!d.removed().isEmpty()) {
                if (!sb.isEmpty()) sb.append("; ");
                sb.append("Удалено разрешение ").append(String.join(", ", d.removed()));
            }
            return sb.toString();
        }
        if (details instanceof PermissionDelta d) {
            StringBuilder sb = new StringBuilder();
            if (!d.added().isEmpty()) {
                String value = d.added().getFirst().name() != null ? d.added().getFirst().name() : d.added().getFirst().code();
                sb.append("Добавлено разрешение ").append(value);
                if (d.added().size() > 1) sb.append(" и ещё ").append(d.added().size() - 1);
            }
            if (!d.removed().isEmpty()) {
                if (!sb.isEmpty()) sb.append("; ");
                String value = d.removed().getFirst().name() != null ? d.removed().getFirst().name() : d.removed().getFirst().code();
                sb.append("Удалено разрешение ").append(value);
                if (d.removed().size() > 1) sb.append(" и ещё ").append(d.removed().size() - 1);
            }
            return sb.toString();
        }
        return "Изменены разрешения";
    }

    private static String extractEntityName(String eventName, String suffix) {
        String name = eventName.replace(suffix, "");
        if (name.endsWith("_BY_ADMIN")) {
            name = name.replace("_BY_ADMIN", "");
        }
        return switch (name) {
            case "USER" -> "пользователь";
            case "ROLE" -> "роль";
            case "SUBJECT" -> "предмет";
            case "TOPIC" -> "тема";
            case "SECTION" -> "раздел";
            case "LESSON" -> "урок";
            case "PROGRAM" -> "учебная программа";
            case "CURRICULUM" -> "учебный план";
            case "QUESTION" -> "вопрос";
            case "QUIZ" -> "тест";
            case "ACHIEVEMENT" -> "достижение";
            case "SCHOOL" -> "школа";
            case "INVITATION" -> "приглашение";
            case "CLASS_LETTER" -> "литер класса";
            case "CLASS_TEMPLATE" -> "шаблон класса";
            case "DELEGATION_RULE" -> "правило делегирования";
            case "PERMISSION" -> "разрешение";
            case "TOPIC_PROPOSAL" -> "предложение темы";
            case "SYSTEM_SETTING" -> "системная настройка";
            case "FEATURE_FLAG" -> "флаг функции";
            case "PLATFORM_FEATURE" -> "функция платформы";
            case "EDUCATION_SYSTEM" -> "образовательная система";
            case "LEARNING_AREA" -> "учебная область";
            case "GRADE_SCALE" -> "шкала оценивания";
            case "SUBJECT_TYPE" -> "тип предмета";
            case "CURRICULUM_GRADE" -> "класс учебного плана";
            case "ORGANIZATION_MEMBERSHIP" -> "членство в организации";
            case "USER_SETTINGS" -> "настройки пользователя";
            default -> {
                String readable = Arrays.stream(name.split("_"))
                    .map(w -> w.isEmpty() ? w : Character.toUpperCase(w.charAt(0)) + w.substring(1).toLowerCase())
                    .collect(Collectors.joining(" "));
                yield readable;
            }
        };
    }

    private static String humanize(String name) {
        return Arrays.stream(name.split("_"))
            .map(word -> word.isEmpty() ? word : Character.toUpperCase(word.charAt(0)) + word.substring(1).toLowerCase())
            .collect(Collectors.joining(" "));
    }
}
