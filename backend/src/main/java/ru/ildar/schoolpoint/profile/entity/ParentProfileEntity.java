package ru.ildar.schoolpoint.profile.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * JPA Entity representing a parent profile.
 *
 * Uses @MapsId pattern to share the primary key with UserEntity.
 * This ensures a strict 1-to-0..1 relationship where the profile ID
 * is exactly the same as the user ID.
 *
 * <p>Parents have a Many-to-Many relationship with StudentProfileEntity
 * via the rich join entity ParentStudentEntity (not @ManyToMany annotation).
 * This allows metadata like relationship_type and assigned_at on the relationship.
 */
@Entity
@Table(name = "parent_profiles")
@Getter
public class ParentProfileEntity {

    @Id
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private UserEntity user;

    @Column(name = "contact_notes", columnDefinition = "TEXT")
    private String contactNotes;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    /**
     * Bidirectional relationship with ParentStudentEntity.
     * Encapsulated - no public setters.
     * Managed through domain methods addChild() and removeChild().
     */
    @OneToMany(
        mappedBy = "parentProfile",
        cascade = CascadeType.ALL,
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    private Set<ParentStudentEntity> children = new HashSet<>();

    /**
     * Package-private constructor for use by repository/factory.
     * 
     * @param user the associated user
     * @param contactNotes contact notes for the parent
     */
    ParentProfileEntity(UserEntity user, String contactNotes) {
        this.user = user;
        this.userId = user.getId(); // Synchronize Shared PK for @MapsId
        this.contactNotes = contactNotes;
        this.active = true;
    }

    /**
     * Domain factory method for creating a new parent profile.
     * Ensures @MapsId synchronization and proper initialization.
     *
     * @param user the associated user (must have ID)
     * @return new ParentProfileEntity instance
     */
    public static ParentProfileEntity create(UserEntity user) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with ID is required");
        }
        return new ParentProfileEntity(user, null);
    }

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected ParentProfileEntity() {
        // JPA/Hibernate uses this constructor
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    /**
     * Gets the primary key (user ID) of this parent profile.
     *
     * @return the user ID
     */
    public Long getId() {
        return userId;
    }

    /**
     * Sets the contact notes.
     * 
     * @param contactNotes the contact notes
     */
    public void setContactNotes(String contactNotes) {
        this.contactNotes = contactNotes;
    }

    /**
     * Domain method to add a child to this parent.
     *
     * @param child the student profile to add as a child
     * @param relationshipType the relationship type
     */
    public void addChild(StudentProfileEntity child, RelationshipType relationshipType) {
        if (child != null && relationshipType != null) {
            // Check if child already exists
            boolean alreadyExists = children.stream()
                .anyMatch(ps -> ps.getStudentProfile().equals(child));
            
            if (!alreadyExists) {
                ParentStudentEntity parentStudent = new ParentStudentEntity(this, child, relationshipType);
                children.add(parentStudent);
            }
        }
    }

    /**
     * Domain method to remove a child from this parent.
     * 
     * @param child the student profile to remove
     */
    public void removeChild(StudentProfileEntity child) {
        children.removeIf(ps -> ps.getStudentProfile().equals(child));
    }

    /**
     * Returns true if this parent is linked to the specified student.
     * 
     * @param studentUserId the student user ID to check
     * @return true if the parent is linked to the student
     */
    public boolean isParentOf(Long studentUserId) {
        return children.stream()
            .anyMatch(ps -> Objects.equals(ps.getStudentProfile().getUserId(), studentUserId));
    }

    /**
     * Deactivates this parent profile (soft delete).
     */
    public void deactivate() {
        this.active = false;
    }

    /**
     * Activates this parent profile (reactivation).
     */
    public void activate() {
        this.active = true;
    }

    /**
     * Returns true if this profile is active.
     *
     * @return active status
     */
    public boolean isActive() {
        return active;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ParentProfileEntity)) return false;
        ParentProfileEntity that = (ParentProfileEntity) o;
        // Use ID-based comparison for safety with lazy associations
        if (this.userId != null && that.userId != null) {
            return Objects.equals(this.userId, that.userId);
        }
        // Fallback to business key comparison for transient entities
        return Objects.equals(this.userId, that.userId);
    }

    @Override
    public int hashCode() {
        // Use ID-based hash for safety with lazy associations
        if (this.userId != null) {
            return Objects.hash(this.userId);
        }
        // Use getClass().hashCode() for transient entities to avoid hashCode changes after persist
        return getClass().hashCode();
    }
}
