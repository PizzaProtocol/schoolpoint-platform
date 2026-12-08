package ru.ildar.schoolpoint.onboarding.domain.model;

/**
 * Invitation lifecycle status enum.
 * 
 * <p>Single source of truth for invitation lifecycle state.
 * 
 * <ul>
 *   <li>CREATED - Invitation record created, not yet activated (legacy compatibility)</li>
 *   <li>ACTIVE - Invitation is active and can be accepted</li>
 *   <li>EXHAUSTED - GROUP invitation usage limit reached</li>
 *   <li>EXPIRED - Invitation expired (time-based)</li>
 *   <li>REVOKED - Invitation revoked by admin</li>
 * </ul>
 * 
 * <p>State transitions:
 * <ul>
 *   <li>CREATED → ACTIVE (immediately after creation, or via activation)</li>
 *   <li>ACTIVE → EXHAUSTED (GROUP: when currentUsages reaches maxUsages)</li>
 *   <li>ACTIVE → EXPIRED (when expiresAt is reached)</li>
 *   <li>ACTIVE → REVOKED (admin revokes)</li>
 *   <li>PERSONAL: ACTIVE → ACCEPTED (user accepts) - legacy terminal state</li>
 *   <li>PERSONAL: ACTIVE → DECLINED (user declines) - legacy terminal state</li>
 * </ul>
 * 
 * <p>Legacy statuses (PENDING, ACCEPTED, DECLINED) kept for backward compatibility:
 * - PENDING maps to ACTIVE for new invitations
 * - ACCEPTED/DECLINED only for PERSONAL invitations that were accepted/declined
 * 
 * <p>Invariants:
 * - Once EXHAUSTED, EXPIRED, REVOKED, ACCEPTED, DECLINED - cannot transition back
 * - EXPIRED/EXHAUSTED/REVOKED invitations cannot be accepted
 * - Each token is unique
 * - GROUP invitations can be accepted multiple times until EXHAUSTED
 * - PERSONAL invitations can be accepted only once
 */
public enum InvitationStatus {
    // New lifecycle statuses
    CREATED,
    ACTIVE,
    EXHAUSTED,
    EXPIRED,
    REVOKED,
    
    // Legacy statuses (for backward compatibility with existing data)
    PENDING,
    ACCEPTED,
    DECLINED
}
