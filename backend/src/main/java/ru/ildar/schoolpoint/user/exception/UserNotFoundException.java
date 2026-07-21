package ru.ildar.schoolpoint.user.exception;

import ru.ildar.schoolpoint.common.exception.BaseException;

public class UserNotFoundException extends BaseException {

    public UserNotFoundException(String message) {
        super(message, "USER_NOT_FOUND");
    }
}
