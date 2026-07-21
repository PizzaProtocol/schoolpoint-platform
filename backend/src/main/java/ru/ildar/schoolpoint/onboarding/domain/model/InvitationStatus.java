package ru.ildar.schoolpoint.onboarding.domain.model;

/**
 * Invitation lifecycle status enum.
 * 
 * <p>Single source of truth for invitation lifecycle state.
 * 
 * <ul>
 *   <li>PENDING - Invitation created, awaiting acceptance</li>
 *   <li>ACCEPTED - Invitation accepted by user</li>
 *   <li>DECLINED - Invitation declined by user</li>
 *   <li>REVOKED - Invitation revoked by admin</li>
 *   <li>EXPIRED - Invitation expired (time-based)</li>
 * </ul>
 * 
 * <p>State transitions:
 * <ul>
 *   <li>PENDING → ACCEPTED (user accepts)</li>
 *   <li>PENDING → DECLINED (user declines)</li>
 *   <li>PENDING → REVOKED (admin revokes)</li>
 *   <li>PENDING → EXPIRED (time-based)</li>
 * </ul>
 * 
 * <p>Invariants:
 * - Once ACCEPTED, DECLINED, or REVOKED, cannot transition back
 * - EXPIRED invitations cannot be accepted
 * - Each token is unique and single-use
 */
public enum InvitationStatus {
    PENDING,
    ACCEPTED,
    DECLINED,
    REVOKED,
    EXPIRED
}
