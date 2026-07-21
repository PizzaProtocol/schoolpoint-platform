package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dto.TargetDto;
import ru.ildar.schoolpoint.audit.model.ResourceType;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.Map;

@Service
public class ResourceTypeFormatter {

    private static final Map<ResourceType, String> DISPLAY_NAMES = Map.ofEntries(
        Map.entry(ResourceType.USER, "Пользователь"),
        Map.entry(ResourceType.ROLE, "Роль"),
        Map.entry(ResourceType.PERMISSION, "Разрешение"),
        Map.entry(ResourceType.SUBJECT, "Предмет"),
        Map.entry(ResourceType.SUBJECT_TYPE, "Категория предметов"),
        Map.entry(ResourceType.TOPIC, "Тема"),
        Map.entry(ResourceType.SECTION, "Раздел"),
        Map.entry(ResourceType.LESSON, "Урок"),
        Map.entry(ResourceType.QUESTION, "Вопрос"),
        Map.entry(ResourceType.QUIZ, "Тест"),
        Map.entry(ResourceType.PROGRAM, "Программа"),
        Map.entry(ResourceType.CURRICULUM, "Учебный план"),
        Map.entry(ResourceType.GRADE, "Класс"),
        Map.entry(ResourceType.GRADE_SUBJECT, "Предмет в классе"),
        Map.entry(ResourceType.ACHIEVEMENT, "Достижение"),
        Map.entry(ResourceType.SCHOOL, "Школа"),
        Map.entry(ResourceType.ORGANIZATION, "Организация"),
        Map.entry(ResourceType.CLASS_LETTER, "Литер класса"),
        Map.entry(ResourceType.CLASS_TEMPLATE, "Шаблон класса"),
        Map.entry(ResourceType.SYSTEM_CONFIGURATION, "Системная конфигурация"),
        Map.entry(ResourceType.FEATURE_FLAG, "Флаг функции"),
        Map.entry(ResourceType.PLATFORM_FEATURE, "Функция платформы"),
        Map.entry(ResourceType.NAVIGATION, "Навигация"),
        Map.entry(ResourceType.EMAIL_TEMPLATE, "Шаблон письма"),
        Map.entry(ResourceType.DELEGATION_RULE, "Правило делегирования"),
        Map.entry(ResourceType.PERMISSION_GRANT, "Назначение разрешения"),
        Map.entry(ResourceType.TOPIC_PROPOSAL, "Предложение темы"),
        Map.entry(ResourceType.USER_SETTINGS, "Настройки пользователя"),
        Map.entry(ResourceType.IMPORT, "Импорт"),
        Map.entry(ResourceType.EXPORT, "Экспорт"),
        Map.entry(ResourceType.BACKUP, "Резервная копия"),
        Map.entry(ResourceType.INVITATION, "Приглашение"),
        Map.entry(ResourceType.SYSTEM, "Система"),
        Map.entry(ResourceType.UNKNOWN, "Не определён")
    );

    private final TranslationService translationService;

    public ResourceTypeFormatter(TranslationService translationService) {
        this.translationService = translationService;
    }

    public String format(ResourceType resourceType, TargetDto target) {
        if (resourceType == null) {
            return formatFromTarget(target);
        }

        if (resourceType == ResourceType.UNKNOWN) {
            String fromTarget = formatFromTarget(target);
            if (fromTarget != null) {
                return fromTarget;
            }
            return resolveTypeName(resourceType);
        }

        String typeName = resolveTypeName(resourceType);
        String identifier = extractIdentifier(target);

        if (identifier != null) {
            return typeName + ": " + identifier;
        }
        return typeName;
    }

    public String resourceTypeDisplayName(ResourceType resourceType) {
        if (resourceType == null) return "—";
        return resolveTypeName(resourceType);
    }

    private String resolveTypeName(ResourceType resourceType) {
        String key = "resourceType." + resourceType.name();
        String translated = translationService.translate(key);
        if (translated != null && !translated.equals(key)) {
            return translated;
        }
        return DISPLAY_NAMES.getOrDefault(resourceType, resourceType.name());
    }

    private static String formatFromTarget(TargetDto target) {
        if (target == null) return null;
        String identifier = extractIdentifier(target);
        return identifier;
    }

    private static String extractIdentifier(TargetDto target) {
        if (target == null) return null;

        if (target.name() != null && !target.name().isBlank()) {
            return target.name();
        }
        if (target.code() != null && !target.code().isBlank()) {
            return target.code();
        }
        if (target.id() != null && !target.id().isBlank()) {
            return target.id();
        }
        return null;
    }
}
