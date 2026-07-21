package ru.ildar.schoolpoint.i18n.exception;

import ru.ildar.schoolpoint.common.exception.BusinessException;

public class UnsupportedLanguageException extends BusinessException {

    public UnsupportedLanguageException(String language) {
        super("Unsupported language: " + language);
    }
}