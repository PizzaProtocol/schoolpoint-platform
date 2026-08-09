package ru.ildar.schoolpoint.education.domain.document;

import ru.ildar.schoolpoint.common.exception.BusinessException;

/**
 * Ошибка валидации структуры документа/блока (structural validation, R4 RFC).
 * <p>
 * Маппится в HTTP 400 (код BUSINESS_ERROR по умолчанию).
 */
public class BlockValidationException extends BusinessException {

    public BlockValidationException(String message) {
        super(message, "DOCUMENT_INVALID");
    }

    public BlockValidationException(String message, Throwable cause) {
        super(message, "DOCUMENT_INVALID", cause);
    }
}