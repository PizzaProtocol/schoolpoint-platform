package ru.ildar.schoolpoint.common.infrastructure.outbox;

import java.util.Locale;
import java.util.Objects;

/**
 * Immutable value object for aggregate identity.
 * Type is normalized to lowercase for deterministic identity.
 * Id is treated as opaque.
 */
public record AggregateRef(String type, String id) {

    private static final int MAX_TYPE_LENGTH = 100;
    private static final int MAX_ID_LENGTH = 255;

    public AggregateRef {
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(id, "id must not be null");
        
        String normalizedType = type.trim().toLowerCase(Locale.ROOT);
        String normalizedId = id.trim();
        
        if (normalizedType.isEmpty()) {
            throw new IllegalArgumentException("type must not be blank");
        }
        
        if (normalizedId.isEmpty()) {
            throw new IllegalArgumentException("id must not be blank");
        }
        
        if (normalizedType.length() > MAX_TYPE_LENGTH) {
            throw new IllegalArgumentException("type must not exceed " + MAX_TYPE_LENGTH + " characters");
        }
        
        if (normalizedId.length() > MAX_ID_LENGTH) {
            throw new IllegalArgumentException("id must not exceed " + MAX_ID_LENGTH + " characters");
        }
        
        if (normalizedType.contains(":")) {
            throw new IllegalArgumentException("type must not contain ':'");
        }
        
        if (normalizedId.contains(":")) {
            throw new IllegalArgumentException("id must not contain ':'");
        }
        
        if (containsControlCharacters(normalizedType)) {
            throw new IllegalArgumentException("type must not contain control characters");
        }
        
        if (containsControlCharacters(normalizedId)) {
            throw new IllegalArgumentException("id must not contain control characters");
        }
        
        type = normalizedType;
        id = normalizedId;
    }
    
    /**
     * Canonical representation: "type:id"
     */
    public String canonical() {
        return type + ":" + id;
    }
    
    private static boolean containsControlCharacters(String value) {
        for (int i = 0; i < value.length(); i++) {
            if (Character.isISOControl(value.charAt(i))) {
                return true;
            }
        }
        return false;
    }
}
