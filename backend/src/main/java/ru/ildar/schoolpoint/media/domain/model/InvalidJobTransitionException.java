package ru.ildar.schoolpoint.media.domain.model;

public class InvalidJobTransitionException extends IllegalStateException {
    public InvalidJobTransitionException(String message) {
        super(message);
    }
}
