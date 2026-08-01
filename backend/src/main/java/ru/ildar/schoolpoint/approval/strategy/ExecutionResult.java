package ru.ildar.schoolpoint.approval.strategy;

public record ExecutionResult(
        Long resourceId,
        String message
) {

    public static ExecutionResult success(Long resourceId) {
        return new ExecutionResult(resourceId, "Executed successfully");
    }

    public static ExecutionResult success(Long resourceId, String message) {
        return new ExecutionResult(resourceId, message);
    }
}
