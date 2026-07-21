package ru.ildar.schoolpoint.setup.exception;

import ru.ildar.schoolpoint.common.exception.BaseException;

public class SetupAlreadyCompletedException extends BaseException {

    public SetupAlreadyCompletedException(String message) {
        super(message, "SETUP_ALREADY_COMPLETED");
    }
}
