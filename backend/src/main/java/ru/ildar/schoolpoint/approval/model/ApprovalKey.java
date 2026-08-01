package ru.ildar.schoolpoint.approval.model;

import ru.ildar.schoolpoint.approval.enums.Operation;

import java.util.Objects;

public record ApprovalKey(
        ResourceType resourceType,
        Operation operation
) {

    public ApprovalKey {
        Objects.requireNonNull(resourceType, "resourceType must not be null");
        Objects.requireNonNull(operation, "operation must not be null");
    }

    public static ApprovalKey of(ResourceType resourceType, Operation operation) {
        return new ApprovalKey(resourceType, operation);
    }
}
