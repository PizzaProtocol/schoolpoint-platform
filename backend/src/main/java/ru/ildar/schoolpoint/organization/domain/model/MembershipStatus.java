package ru.ildar.schoolpoint.organization.domain.model;

/**
 * Membership lifecycle status enum.
 * 
 * <p>Single source of truth for membership lifecycle state.
 * 
 * <ul>
 *   <li>ACTIVE - User is active member of organization</li>
 *   <li>SUSPENDED - User membership temporarily suspended by admin</li>
 *   <li>ARCHIVED - User membership archived (preserved but not active)</li>
 *   <li>REMOVED - User membership removed (cannot be reactivated)</li>
 * </ul>
 */
public enum MembershipStatus {
    ACTIVE,
    SUSPENDED,
    ARCHIVED,
    REMOVED
}
