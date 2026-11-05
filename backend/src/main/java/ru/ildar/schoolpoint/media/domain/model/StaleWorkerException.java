package ru.ildar.schoolpoint.media.domain.model;

public class StaleWorkerException extends IllegalStateException {
    public StaleWorkerException(String message) {
        super(message);
    }
}
