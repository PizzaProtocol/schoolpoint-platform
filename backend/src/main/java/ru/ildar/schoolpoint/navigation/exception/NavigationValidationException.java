package ru.ildar.schoolpoint.navigation.exception;

import ru.ildar.schoolpoint.common.exception.BusinessException;

public class NavigationValidationException extends BusinessException {

    public NavigationValidationException(String message) {
        super(message);
    }
}
