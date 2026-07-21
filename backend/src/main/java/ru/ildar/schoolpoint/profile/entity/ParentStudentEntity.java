package ru.ildar.schoolpoint.profile.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.Objects;

/**
 * Rich join entity for Parent-Student many-to-many relationship.
 *
 * This entity replaces the @ManyToMany annotation to allow metadata
 * on the relationship (e.g., relationship_type, assigned_at, etc.).
 * Uses composite primary key (parentProfile, studentProfile) for proper
 * mapping with @MapsId pattern in parent and student profiles.
 *
 * <p>Safe equals/hashCode implementation based on composite primary key.
 */
@Entity
@Table(
    name = "parent_students",
    indexes = {
        @Index(name = "idx_parent_students_parent_id", columnList = "parent_profile_id"),
        @Index(name = "idx_parent_students_student_id", columnList = "student_profile_id")
    }
)
@IdClass(ParentStudentId.class)
@Getter
@Setter
public class ParentStudentEntity {

    @Id
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_profile_id", nullable = false, referencedColumnName = "user_id")
    private ParentProfileEntity parentProfile;

    @Id
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity studentProfile;

    @Enumerated(EnumType.STRING)
    @Column(name = "relationship_type", nullable = false, length = 20)
    private RelationshipType relationshipType;

    @Column(name = "assigned_at", nullable = false, updatable = false)
    @CreationTimestamp
    private Instant assignedAt;

    /**
     * Package-private constructor for use by ParentProfileEntity.
     *
     * @param parentProfile the parent profile
     * @param studentProfile the student profile
     * @param relationshipType the relationship type
     */
    ParentStudentEntity(ParentProfileEntity parentProfile, StudentProfileEntity studentProfile, RelationshipType relationshipType) {
        this.parentProfile = parentProfile;
        this.studentProfile = studentProfile;
        this.relationshipType = relationshipType;
        // assignedAt is automatically set by @CreationTimestamp
    }

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected ParentStudentEntity() {
        // JPA/Hibernate uses this constructor
    }

    /**
     * Safe equals implementation based on composite primary key:
     * parentProfile and studentProfile IDs.
     *
     * @param o the object to compare
     * @return true if objects are equal
     */
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ParentStudentEntity)) return false;
        ParentStudentEntity that = (ParentStudentEntity) o;
        return Objects.equals(this.parentProfile != null ? this.parentProfile.getUserId() : null,
                that.parentProfile != null ? that.parentProfile.getUserId() : null)
                && Objects.equals(this.studentProfile != null ? this.studentProfile.getUserId() : null,
                that.studentProfile != null ? that.studentProfile.getUserId() : null);
    }

    /**
     * Safe hashCode implementation based on composite primary key.
     *
     * @return hash code
     */
    @Override
    public int hashCode() {
        return Objects.hash(
                parentProfile != null ? parentProfile.getUserId() : null,
                studentProfile != null ? studentProfile.getUserId() : null
        );
    }
}
