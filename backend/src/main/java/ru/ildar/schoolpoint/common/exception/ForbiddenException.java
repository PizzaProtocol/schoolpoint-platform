package ru.ildar.schoolpoint.common.exception;

public class ForbiddenException extends BaseException {

    public ForbiddenException(String message) {
        super(message, "FORBIDDEN");
    }
}
