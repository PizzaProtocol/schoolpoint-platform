package ru.ildar.schoolpoint.common.exception;

public abstract class BaseException extends RuntimeException {

    private final String code;

    public BaseException(String message, String code) {
        super(message);
        this.code = code;
    }

    public BaseException(String message, String code, Throwable cause) {
        super(message, cause);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
