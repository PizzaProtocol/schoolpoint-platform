package ru.ildar.schoolpoint.audit.model;

/**
 * Тип инициатора действия в системе.
 *
 * <p>Используется для фильтрации и группировки событий аудита по типу actor'а.
 * Позволяет отличить действия реальных пользователей от системных операций.
 */
public enum ActorType {
    USER,
    SYSTEM_ADMIN,
    ADMINISTRATOR,
    SYSTEM,
    SCHEDULER,
    SERVICE_ACCOUNT,
    ANONYMOUS,
    UNAUTHORIZED
}
