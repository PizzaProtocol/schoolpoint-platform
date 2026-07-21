package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonValue;

/**
 * Стабильные бизнес-коды ошибок.
 *
 * <p>Каждый код соответствует бизнес-сценарию, а не техническому исключению.
 * Используется в {@link ErrorAuditDetails} для локализации во frontend.
 *
 * <p>Jackson сериализует значения enum как строки ({@code name()}).
 */
public enum ErrorCode {

    // ───────────── Authentication ─────────────
    AUTHENTICATION_REQUIRED,
    BAD_CREDENTIALS,
    TOKEN_EXPIRED,
    INVALID_TOKEN,
    ACCOUNT_LOCKED,
    ACCOUNT_DISABLED,

    // ───────────── Authorization ─────────────
    ACCESS_DENIED,

    // ───────────── Validation ─────────────
    VALIDATION_ERROR,
    INVALID_ARGUMENT,

    // ───────────── Database ─────────────
    DUPLICATE_ENTITY,
    ENTITY_IN_USE,
    OPTIMISTIC_LOCK,
    DATA_INTEGRITY,

    // ───────────── Business ─────────────
    NOT_FOUND,
    CONFLICT,
    BUSINESS_ERROR,
    METHOD_NOT_ALLOWED,

    // ───────────── Infrastructure ─────────────
    RATE_LIMIT,
    INTERNAL_ERROR,
    UNKNOWN_ERROR;

    /**
     * Возвращает имя enum как строку для Jackson и внешнего API.
     */
    @JsonValue
    public String toValue() {
        return name();
    }
}
