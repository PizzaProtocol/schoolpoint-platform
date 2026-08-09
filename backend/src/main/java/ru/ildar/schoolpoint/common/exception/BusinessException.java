package ru.ildar.schoolpoint.common.exception;

public class BusinessException extends BaseException {

    public BusinessException(String message) {
        super(message, "BUSINESS_ERROR");
    }

    public BusinessException(String message, String code) {
        super(message, code);
    }

    public BusinessException(String message, Throwable cause) {
        super(message, "BUSINESS_ERROR", cause);
    }

    public BusinessException(String message, String code, Throwable cause) {
        super(message, code, cause);
    }
}
