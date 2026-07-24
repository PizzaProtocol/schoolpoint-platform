package ru.ildar.schoolpoint.context;

public class TenantContextNotAvailableException extends RuntimeException {

    public TenantContextNotAvailableException() {
        super("No tenant context available");
    }
}
