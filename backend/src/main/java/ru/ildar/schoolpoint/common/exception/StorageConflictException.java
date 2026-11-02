package ru.ildar.schoolpoint.common.exception;

import java.util.Map;

public class StorageConflictException extends RuntimeException {
    private final Map<String, Object> details;
    private final String code;

    public StorageConflictException(String message, Map<String, Object> details) {
        this(message, details, "MEDIA-ASSET-REFERENCED");
    }

    public StorageConflictException(String message, Map<String, Object> details, String code) {
        super(message);
        this.details = details != null ? details : Map.of();
        this.code = code != null ? code : "MEDIA-ASSET-REFERENCED";
    }

    public Map<String, Object> getDetails() {
        return details != null ? details : Map.of();
    }

    public String getCode() {
        return code;
    }
}
