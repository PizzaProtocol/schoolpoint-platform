package ru.ildar.schoolpoint.authorization.model;

/**
 * Marker interface for resources that have an owner.
 * Used by {@link ru.ildar.schoolpoint.authorization.service.AuthorizationService}
 * for ownership-based access control.
 */
public interface OwnableResource {
    Long getOwnerId();
}