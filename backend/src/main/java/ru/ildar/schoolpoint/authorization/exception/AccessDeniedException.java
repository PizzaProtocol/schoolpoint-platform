package ru.ildar.schoolpoint.authorization.exception;

import ru.ildar.schoolpoint.common.exception.BaseException;

public class AccessDeniedException extends BaseException {

    public AccessDeniedException(String message) {
        super(message, "ACCESS_DENIED");
    }
}
