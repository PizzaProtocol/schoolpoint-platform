package ru.ildar.schoolpoint.grade.dto;

import java.util.Objects;
import java.util.Set;

/**
 * Full authorization context for grade operations.
 * Assembled in service layer from repository data.
 * 
 * <p><b>Responsibility:</b> Provides the minimal data needed for authorization checks
 * without requiring the full aggregate or object graph traversal.
 * 
 * <p><b>Architectural Role:</b> This is a dedicated authorization model, separate from:
 * <ul>
 *   <li><b>Domain Model:</b> GradeEntity - rich domain behavior and invariants</li>
 *   <li><b>Read Model:</b> GradeProjection - efficient read operations</li>
 *   <li><b>Authorization Model:</b> GradeAuthorizationContext - authorization data</li>
 * </ul>
 * 
 * <p><b>Why Separate:</b>
 * <ul>
 *   <li>Aggregate should not be an ID provider for application layers</li>
 *   <li>Authorization needs specific data, not full domain behavior</li>
 *   <li>Enables efficient authorization queries without loading full aggregate</li>
 *   <li>Clean separation of concerns between domain, read, and authorization</li>
 * </ul>
 * 
 * <p><b>Usage:</b> Assembled in service layer from repository data, passed to
 * GradeAuthorizationPolicy for permission evaluation.
 * 
 * <p><b>Multiple Parents:</b> Supports students with multiple parents (mother, father, guardian)
 * by returning a Set of parent user IDs instead of a single parent ID.
 * 
 * <p><b>Invariants:</b> parentUserIds is never null - empty set if student has no parents.
 */
public record GradeAuthorizationContext(
    Long studentUserId,
    Long courseTeacherId,
    Set<Long> parentUserIds
) {
    public GradeAuthorizationContext {
        if (studentUserId == null) {
            throw new IllegalArgumentException("studentUserId cannot be null");
        }
        if (courseTeacherId == null) {
            throw new IllegalArgumentException("courseTeacherId cannot be null");
        }
        // parentUserIds is never null - use empty set if student has no parents
        parentUserIds = Set.copyOf(Objects.requireNonNullElse(parentUserIds, Set.of()));
    }
}
