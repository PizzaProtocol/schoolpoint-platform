package ru.ildar.schoolpoint.organization.domain.model;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.organization.domain.event.MembershipActivatedEvent;
import ru.ildar.schoolpoint.organization.domain.event.MembershipArchivedEvent;
import ru.ildar.schoolpoint.organization.domain.event.MembershipCreatedEvent;
import ru.ildar.schoolpoint.organization.domain.event.MembershipSuspendedEvent;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Organization membership aggregate root.
 * 
 * <p>Aggregate lifecycle: ACTIVE ↔ SUSPENDED → REMOVED
 * 
 * <p>Factory methods:
 * - create() - new aggregate creation
 * - restore() - persistence reconstruction
 */
public class Membership {

    private final MembershipId id;
    private final UserId userId;
    private final OrganizationId organizationId;
    private MembershipRole role;
    private MembershipStatus status;
    private final Instant joinedAt;
    private final long version;

    private final List<DomainEvent> domainEvents = new ArrayList<>();

    // -----------------------------------------------------------------------
    // Factory methods
    // -----------------------------------------------------------------------

    public static Membership create(UserId userId, OrganizationId organizationId, MembershipRole role, Instant joinedAt) {
        Objects.requireNonNull(userId, "UserId cannot be null");
        Objects.requireNonNull(organizationId, "OrganizationId cannot be null");
        Objects.requireNonNull(role, "Role cannot be null");
        Objects.requireNonNull(joinedAt, "JoinedAt cannot be null");

        MembershipId id = MembershipId.newId();
        MembershipStatus status = MembershipStatus.ACTIVE;
        long version = 0;

        Membership membership = new Membership(id, userId, organizationId, role, status, joinedAt, version);
        membership.registerEvent(new MembershipCreatedEvent(UUID.randomUUID(), id, userId, organizationId, joinedAt));
        return membership;
    }

    public static Membership restore(MembershipId id, UserId userId, OrganizationId organizationId,
                                    MembershipRole role, MembershipStatus status, Instant joinedAt, long version) {
        Objects.requireNonNull(id, "MembershipId cannot be null");
        Objects.requireNonNull(userId, "UserId cannot be null");
        Objects.requireNonNull(organizationId, "OrganizationId cannot be null");
        Objects.requireNonNull(role, "Role cannot be null");
        Objects.requireNonNull(status, "Status cannot be null");
        Objects.requireNonNull(joinedAt, "JoinedAt cannot be null");
        
        if (version < 0) {
            throw new IllegalArgumentException("Version cannot be negative: " + version);
        }

        return new Membership(id, userId, organizationId, role, status, joinedAt, version);
    }

    private Membership(MembershipId id, UserId userId, OrganizationId organizationId, 
                       MembershipRole role, MembershipStatus status, Instant joinedAt, long version) {
        this.id = Objects.requireNonNull(id, "MembershipId cannot be null");
        this.userId = Objects.requireNonNull(userId, "UserId cannot be null");
        this.organizationId = Objects.requireNonNull(organizationId, "OrganizationId cannot be null");
        this.role = Objects.requireNonNull(role, "Role cannot be null");
        this.status = Objects.requireNonNull(status, "Status cannot be null");
        this.joinedAt = Objects.requireNonNull(joinedAt, "JoinedAt cannot be null");
        
        if (version < 0) {
            throw new IllegalArgumentException("Version cannot be negative: " + version);
        }
        
        this.version = version;
    }

    // -----------------------------------------------------------------------
    // Getters
    // -----------------------------------------------------------------------

    public MembershipId getId() {
        return id;
    }

    public UserId getUserId() {
        return userId;
    }

    public OrganizationId getOrganizationId() {
        return organizationId;
    }

    public MembershipRole getRole() {
        return role;
    }

    public MembershipStatus getStatus() {
        return status;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }

    public long getVersion() {
        return version;
    }

    public void suspend(Instant occurredAt) {
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
        
        if (status != MembershipStatus.ACTIVE) {
            throw new IllegalStateException(
                "Cannot suspend membership: only ACTIVE membership can be suspended. Current status: " + status
            );
        }

        this.status = MembershipStatus.SUSPENDED;
        registerEvent(new MembershipSuspendedEvent(UUID.randomUUID(), id, userId, organizationId, occurredAt));
    }

    public void activate(Instant occurredAt) {
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
        
        if (status != MembershipStatus.SUSPENDED) {
            throw new IllegalStateException(
                "Cannot activate membership: only SUSPENDED membership can be activated. Current status: " + status
            );
        }

        this.status = MembershipStatus.ACTIVE;
        registerEvent(new MembershipActivatedEvent(UUID.randomUUID(), id, userId, organizationId, occurredAt));
    }

    public void archive(Instant occurredAt) {
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
        
        if (status == MembershipStatus.ARCHIVED) {
            throw new IllegalStateException(
                "Cannot archive membership: membership is already ARCHIVED"
            );
        }

        this.status = MembershipStatus.ARCHIVED;
        registerEvent(new MembershipArchivedEvent(UUID.randomUUID(), id, userId, organizationId, occurredAt));
    }

    public void changeRole(MembershipRole newRole, Instant occurredAt) {
        Objects.requireNonNull(newRole, "newRole cannot be null");
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
        
        if (this.role == newRole) {
            throw new IllegalStateException(
                "Cannot change role: new role is the same as current role"
            );
        }

        this.role = newRole;
        // Note: Could emit a MembershipRoleChangedEvent here if needed
    }

    public void remove(Instant occurredAt) {
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
        
        if (status == MembershipStatus.REMOVED) {
            throw new IllegalStateException(
                "Cannot remove membership: membership is already REMOVED"
            );
        }

        this.status = MembershipStatus.REMOVED;
        registerEvent(new MembershipArchivedEvent(UUID.randomUUID(), id, userId, organizationId, occurredAt));
    }

    public boolean isActive() {
        return status == MembershipStatus.ACTIVE;
    }

    public boolean isSuspended() {
        return status == MembershipStatus.SUSPENDED;
    }

    public boolean isArchived() {
        return status == MembershipStatus.ARCHIVED;
    }

    public boolean isRemoved() {
        return status == MembershipStatus.REMOVED;
    }

    public boolean hasRole(MembershipRole requiredRole) {
        return this.role == requiredRole;
    }

    private void registerEvent(DomainEvent event) {
        Objects.requireNonNull(event, "Event cannot be null");
        this.domainEvents.add(event);
    }

    public List<DomainEvent> pullDomainEvents() {
        List<DomainEvent> events = List.copyOf(this.domainEvents);
        this.domainEvents.clear();
        return events;
    }

    public List<DomainEvent> getDomainEvents() {
        return List.copyOf(this.domainEvents);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Membership that = (Membership) o;
        return Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }

    @Override
    public String toString() {
        return "Membership{" +
                "id=" + id +
                ", userId=" + userId +
                ", organizationId=" + organizationId +
                ", role=" + role +
                ", status=" + status +
                ", joinedAt=" + joinedAt +
                '}';
    }
}
