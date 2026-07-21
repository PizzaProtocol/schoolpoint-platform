package ru.ildar.schoolpoint.common.exception;

public class ConflictException extends BaseException {

    public ConflictException(String message) {
        super(message, "BUSINESS_CONFLICT");
    }

    public ConflictException(String message, String code) {
        super(message, code);
    }
}
