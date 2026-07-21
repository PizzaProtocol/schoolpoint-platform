package ru.ildar.schoolpoint.organization.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Organization aggregate root.
 * 
 * <p>CRITICAL: This is a DDD aggregate root with UUID-based identity.
 * 
 * <p>Responsibilities:
 * - Organization information
 * - Organization lifecycle
 * - Tenant isolation boundary
 * 
 * <p>Forbidden responsibilities:
 * - User identity (belongs to identity context)
 * - Authentication (belongs to identity context)
 * - Membership management (belongs to Membership aggregate)
 * 
 * <p>Design principles:
 * - UUID-based identifiers (distributed-system friendly)
 * - Optimistic locking (@Version)
 * - Domain methods instead of setters
 * - Aggregate identity exists at creation time
 */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "organizations")
public class Organization {

    /**
     * Aggregate identifier (UUID-based).
     * 
     * <p>CRITICAL: Identity exists immediately at creation time.
     * No database lifecycle leakage - UUID generated in domain.
     */
    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    /**
     * Optimistic locking version.
     */
    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 500)
    private String description;

    @Column(length = 500)
    private String address;

    @Column(name = "is_default", nullable = false)
    private boolean isDefault = false;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "created_by_id")
    private Long createdById;

    @Column(name = "created_by_username", length = 30)
    private String createdByUsername;

    // -----------------------------------------------------------------------
    // Domain methods
    // -----------------------------------------------------------------------

    /**
     * Sets organization name.
     */
    public void setName(String name) {
        this.name = name;
    }

    /**
     * Sets organization description.
     */
    public void setDescription(String description) {
        this.description = description;
    }

    /**
     * Sets organization address.
     */
    public void setAddress(String address) {
        this.address = address;
    }

    /**
     * Sets default flag.
     */
    public void setDefault(boolean isDefault) {
        this.isDefault = isDefault;
    }

    /**
     * Initializes organization for a new entity.
     * 
     * <p>This method is ONLY for initial entity creation.
     */
    void initializeOrganization(String name, String description, String address, 
                                  boolean isDefault, Long createdById, 
                                  String createdByUsername, LocalDateTime createdAt) {
        this.name = name;
        this.description = description;
        this.address = address;
        this.isDefault = isDefault;
        this.createdById = createdById;
        this.createdByUsername = createdByUsername;
        this.createdAt = createdAt;
    }
}
