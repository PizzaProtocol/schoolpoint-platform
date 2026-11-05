package ru.ildar.schoolpoint.education.application.service.cleaner;

public class ActiveReferencesRemainingException extends RuntimeException {
    public ActiveReferencesRemainingException(String message) {
        super(message);
    }
}
