package ru.ildar.schoolpoint.onboarding.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

import java.time.Clock;
import java.time.LocalDateTime;

/**
 * Invitation entity representing an invitation to join an organization.
 * 
 * <p>Supports two modes:
 * <ul>
 *   <li>PERSONAL - single-use invitation for a specific email</li>
 *   <li>GROUP - multi-use shared link invitation (optional email)</li>
 * </ul>
 * 
 * <p>Status lifecycle:
 * <ul>
 *   <li>CREATED → ACTIVE (immediately after creation)</li>
 *   <li>ACTIVE → EXHAUSTED (GROUP: when currentUsages reaches maxUsages)</li>
 *   <li>ACTIVE → EXPIRED (when expiresAt is reached)</li>
 *   <li>ACTIVE → REVOKED (admin revokes)</li>
 *   <li>ACTIVE → ACCEPTED (PERSONAL: user accepts - legacy terminal)</li>
 *   <li>ACTIVE/PENDING → DECLINED (PERSONAL: user declines - legacy terminal)</li>
 * </ul>
 * 
 * <p>Once terminal (EXHAUSTED, EXPIRED, REVOKED, ACCEPTED, DECLINED), no further transitions allowed.
 */
@Entity
@Getter
@NoArgsConstructor
@Table(name = "invitations")
public class Invitation extends BaseEntity {

    @Column(length = 255)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(name = "invitation_type", nullable = false, length = 20)
    private InvitationType type;

    @Enumerated(EnumType.STRING)
    @Column(name = "invitation_mode", nullable = false, length = 20)
    private InvitationMode mode;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_role", nullable = false, length = 20)
    private InvitationTargetRole targetRole;

    @Column(nullable = false)
    private Long organizationId;

    @Column(name = "token_hash", nullable = true, length = 64)
    private String tokenHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationStatus status = InvitationStatus.CREATED;

    @Column(nullable = false)
    private Long createdByUserId;

    @Column(length = 30)
    private String createdByUsername;

    @Column(length = 1000)
    private String message;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "trial_duration_days")
    private Integer trialDurationDays;

    @Column(name = "max_usages")
    private Integer maxUsages;

    @Column(name = "current_usages")
    private Integer currentUsages = 0;

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    @Column(name = "declined_at")
    private LocalDateTime declinedAt;

    @Column(name = "revoked_at")
    private LocalDateTime revokedAt;

    @Column(name = "revoked_by_id")
    private Long revokedById;

    @Column(name = "revoked_by_username", length = 30)
    private String revokedByUsername;

    @Column(name = "accepted_by_user_id")
    private Long acceptedByUserId;

    // ----- Construction setters -----

    public void setEmail(String email) { this.email = email; }
    public void setType(InvitationType type) { this.type = type; }
    public void setMode(InvitationMode mode) { this.mode = mode; }
    public void setTargetRole(InvitationTargetRole targetRole) { this.targetRole = targetRole; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public void setTokenHash(String tokenHash) { this.tokenHash = tokenHash; }
    public void setCreatedByUserId(Long createdByUserId) { this.createdByUserId = createdByUserId; }
    public void setCreatedByUsername(String createdByUsername) { this.createdByUsername = createdByUsername; }
    public void setMessage(String message) { this.message = message; }
    public void setExpiresAt(LocalDateTime expiresAt) { this.expiresAt = expiresAt; }
    public void setTrialDurationDays(Integer trialDurationDays) { this.trialDurationDays = trialDurationDays; }
    public void setMaxUsages(Integer maxUsages) { this.maxUsages = maxUsages; }
    public void setCurrentUsages(Integer currentUsages) { this.currentUsages = currentUsages; }
    void setStatus(InvitationStatus status) { this.status = status; }

    // ----- Domain behavior methods -----

    /**
     * Activates the invitation (CREATED → ACTIVE).
     * Called after successful creation.
     */
    public void activate() {
        if (status != InvitationStatus.CREATED) {
            throw new IllegalStateException("Can only activate CREATED invitation, current status: " + status);
        }
        this.status = InvitationStatus.ACTIVE;
    }

    /**
     * Accepts the invitation.
     * 
     * <p>For PERSONAL: becomes ACCEPTED (terminal). Only one acceptance allowed.
     * For GROUP: increments currentUsages, stays ACTIVE unless maxUsages reached (then EXHAUSTED).
     * 
     * @param userId ID of user accepting the invitation
     * @param clock clock for timestamp
     * @throws IllegalStateException if invitation cannot be accepted
     */
    public void accept(Long userId, Clock clock) {
        LocalDateTime now = LocalDateTime.now(clock);
        
        // Validate domain invariants FIRST - ensures invitation has valid state
        validateInvariants();
        
        // Check if invitation is in a state that allows acceptance
        if (!canBeAccepted()) {
            throw new IllegalStateException("Invitation cannot be accepted, current status: " + status);
        }
        
        // Check expiration using single rule: now.isBefore(expiresAt)
        if (!now.isBefore(expiresAt)) {
            throw new IllegalStateException("Invitation has expired");
        }
        
        // Check GROUP usage limit
        if (mode == InvitationMode.GROUP) {
            if (currentUsages >= maxUsages) {
                throw new IllegalStateException("GROUP invitation usage limit exhausted");
            }
        }
        
        // PERSONAL can only be accepted once
        if (mode == InvitationMode.PERSONAL && status == InvitationStatus.ACCEPTED) {
            throw new IllegalStateException("PERSONAL invitation already accepted");
        }

        // Process acceptance
        this.acceptedAt = now;
        this.acceptedByUserId = userId;
        this.currentUsages = currentUsages + 1;

        // Update status based on mode
        if (mode == InvitationMode.PERSONAL) {
            this.status = InvitationStatus.ACCEPTED;
        } else if (mode == InvitationMode.GROUP) {
            // Check if limit reached after this acceptance
            if (this.currentUsages >= maxUsages) {
                this.status = InvitationStatus.EXHAUSTED;
            } else {
                // Remains ACTIVE for further use
                this.status = InvitationStatus.ACTIVE;
            }
        }
    }

    /**
     * Validates domain invariants for the invitation.
     * Throws IllegalStateException if any invariant is violated.
     */
    private void validateInvariants() {
        // currentUsages must not be null and must be non-negative
        if (currentUsages == null) {
            throw new IllegalStateException("currentUsages is null - invalid invitation state");
        }
        if (currentUsages < 0) {
            throw new IllegalStateException("currentUsages cannot be negative: " + currentUsages);
        }
        
        // Validate maxUsages based on mode
        if (mode == InvitationMode.PERSONAL) {
            if (maxUsages != null) {
                throw new IllegalStateException("PERSONAL invitation must have maxUsages = null, but got: " + maxUsages);
            }
        } else if (mode == InvitationMode.GROUP) {
            if (maxUsages == null) {
                throw new IllegalStateException("GROUP invitation must have maxUsages >= 1, but got null");
            }
            if (maxUsages < 1) {
                throw new IllegalStateException("GROUP invitation maxUsages must be >= 1, but got: " + maxUsages);
            }
            // currentUsages must not exceed maxUsages
            if (currentUsages > maxUsages) {
                throw new IllegalStateException("currentUsages (" + currentUsages + ") cannot exceed maxUsages (" + maxUsages + ")");
            }
        }
    }

    /**
     * Declines the invitation (PERSONAL only).
     */
    public void decline(Clock clock) {
        if (mode == InvitationMode.GROUP) {
            throw new IllegalStateException("GROUP invitation cannot be declined");
        }
        if (status != InvitationStatus.ACTIVE && status != InvitationStatus.PENDING) {
            throw new IllegalStateException("Invitation cannot be declined, current status: " + status);
        }
        this.status = InvitationStatus.DECLINED;
        this.declinedAt = LocalDateTime.now(clock);
    }

    /**
     * Revokes the invitation.
     * Can be called on any non-terminal invitation.
     * Idempotent: calling on already revoked/terminal throws exception.
     */
    public void revoke(Long revokedById, String revokedByUsername, Clock clock) {
        if (isTerminal()) {
            throw new IllegalStateException("Cannot revoke terminal invitation, current status: " + status);
        }
        this.status = InvitationStatus.REVOKED;
        this.revokedAt = LocalDateTime.now(clock);
        this.revokedById = revokedById;
        this.revokedByUsername = revokedByUsername;
    }

    /**
     * Expires the invitation (time-based).
     * Transitions ACTIVE/PENDING/CREATED → EXPIRED.
     * Idempotent: calling on already expired/terminal does nothing.
     */
    public void expire() {
        if (status == InvitationStatus.ACTIVE || status == InvitationStatus.PENDING || status == InvitationStatus.CREATED) {
            this.status = InvitationStatus.EXPIRED;
        }
    }

    /**
     * Checks if invitation can be accepted right now (status allows acceptance).
     * Does not check expiration or usage limits - use {@link #isValid(Clock)} for full check.
     */
    public boolean canBeAccepted() {
        return status == InvitationStatus.ACTIVE || status == InvitationStatus.PENDING;
    }

    /**
     * Checks if invitation is valid for acceptance (active, not expired, with usage available).
     * Uses single expiration rule: now.isBefore(expiresAt)
     * 
     * <p>This method validates all domain invariants and returns false if any are violated.
     * It does not throw exceptions - use {@link #accept(Long, Clock)} for acceptance with validation.
     */
    public boolean isValid(Clock clock) {
        LocalDateTime now = LocalDateTime.now(clock);
        
        // Validate domain invariants first
        if (currentUsages == null || currentUsages < 0) {
            return false;
        }
        
        // Validate maxUsages based on mode
        if (mode == InvitationMode.PERSONAL) {
            if (maxUsages != null) {
                return false;
            }
        } else if (mode == InvitationMode.GROUP) {
            if (maxUsages == null || maxUsages < 1) {
                return false;
            }
            // GROUP: currentUsages must not exceed maxUsages
            if (currentUsages > maxUsages) {
                return false;
            }
        }
        
        // Must be in acceptable state
        if (!canBeAccepted()) {
            return false;
        }
        
        // Must not be expired (single rule: now.isBefore(expiresAt))
        if (!now.isBefore(expiresAt)) {
            return false;
        }
        
        // PERSONAL: must not be already accepted (redundant with canBeAccepted but explicit)
        if (mode == InvitationMode.PERSONAL && status == InvitationStatus.ACCEPTED) {
            return false;
        }
        
        // GROUP: must have usage capacity
        if (mode == InvitationMode.GROUP && currentUsages >= maxUsages) {
            return false;
        }
        
        return true;
    }

    /**
     * Checks if invitation is expired (time-based only).
     * Uses single rule: now.isBefore(expiresAt)
     * At the exact moment expiresAt, invitation is already expired.
     */
    public boolean isExpired(Clock clock) {
        return !LocalDateTime.now(clock).isBefore(expiresAt);
    }

    /**
     * Checks if invitation is in a terminal state.
     * Terminal states: ACCEPTED, DECLINED, REVOKED, EXPIRED, EXHAUSTED
     */
    public boolean isTerminal() {
        return status == InvitationStatus.ACCEPTED
            || status == InvitationStatus.DECLINED
            || status == InvitationStatus.REVOKED
            || status == InvitationStatus.EXPIRED
            || status == InvitationStatus.EXHAUSTED;
    }

    /**
     * Checks if invitation is processed (accepted/declined/revoked).
     * Legacy compatibility method.
     */
    public boolean isProcessed() {
        return status == InvitationStatus.ACCEPTED
            || status == InvitationStatus.DECLINED
            || status == InvitationStatus.REVOKED;
    }

    public boolean isTrial() {
        return type == InvitationType.TRIAL;
    }

    public boolean isRegistration() {
        return type == InvitationType.REGISTRATION;
    }
}
