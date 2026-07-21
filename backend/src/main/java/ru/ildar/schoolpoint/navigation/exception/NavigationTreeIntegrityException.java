package ru.ildar.schoolpoint.navigation.exception;

import ru.ildar.schoolpoint.common.exception.BusinessException;

public class NavigationTreeIntegrityException extends BusinessException {

    public NavigationTreeIntegrityException(String message) {
        super(message);
    }
}
