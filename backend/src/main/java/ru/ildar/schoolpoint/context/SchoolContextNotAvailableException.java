package ru.ildar.schoolpoint.context;

public class SchoolContextNotAvailableException extends RuntimeException {

    public SchoolContextNotAvailableException() {
        super("No school context available");
    }
}
