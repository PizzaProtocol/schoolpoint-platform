package ru.ildar.schoolpoint.profile.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.CreationTimestamp;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.time.Instant;
import java.util.Objects;

/**
 * Rich join entity for Teacher-Subject many-to-many relationship.
 * 
 * This entity replaces the @ManyToMany annotation to allow metadata
 * on the relationship (e.g., assigned_at, assigned_by, etc.).
 * Uses surrogate primary key for simplicity and ORM compatibility.
 * 
 * <p>Safe equals/hashCode implementation based on surrogate ID only,
 * avoiding NPE issues with lazy-loaded associations in transient state.
 */
@Entity
@Table(
    name = "teacher_subjects",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_teacher_subjects", columnNames = {"teacher_profile_id", "subject_id"})
    },
    indexes = {
        @Index(name = "idx_teacher_subjects_teacher_id", columnList = "teacher_profile_id"),
        @Index(name = "idx_teacher_subjects_subject_id", columnList = "subject_id")
    }
)
@Getter
public class TeacherSubjectEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "teacher_profile_id", nullable = false, referencedColumnName = "user_id")
    private TeacherProfileEntity teacherProfile;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subject_id", nullable = false)
    private SubjectEntity subject;

    @Column(name = "assigned_at", nullable = false, updatable = false)
    @CreationTimestamp
    private Instant assignedAt;

    /**
     * Package-private constructor for use by TeacherProfileEntity.
     * 
     * @param teacherProfile the teacher profile
     * @param subject the subject
     */
    TeacherSubjectEntity(TeacherProfileEntity teacherProfile, SubjectEntity subject) {
        this.teacherProfile = teacherProfile;
        this.subject = subject;
        // assignedAt is automatically set by @CreationTimestamp
    }

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected TeacherSubjectEntity() {
        // JPA/Hibernate uses this constructor
    }

    /**
     * Safe equals implementation based on surrogate ID only.
     * This avoids NPE issues with lazy-loaded associations.
     * 
     * @param o the object to compare
     * @return true if objects are equal
     */
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TeacherSubjectEntity)) return false;
        TeacherSubjectEntity that = (TeacherSubjectEntity) o;
        // Use ID-based comparison for safety with lazy associations
        if (this.getId() != null && that.getId() != null) {
            return Objects.equals(this.getId(), that.getId());
        }
        // Fallback to database unique constraint comparison for transient entities
        return Objects.equals(this.teacherProfile, that.teacherProfile) 
            && Objects.equals(this.subject, that.subject);
    }

    /**
     * Safe hashCode implementation based on surrogate ID only.
     * This avoids NPE issues with lazy-loaded associations and hashCode changes after persist.
     * 
     * @return hash code
     */
    @Override
    public int hashCode() {
        // Use ID-based hash for safety with lazy associations
        if (this.getId() != null) {
            return Objects.hash(this.getId());
        }
        // Use getClass().hashCode() for transient entities to avoid hashCode changes after persist
        return getClass().hashCode();
    }
}
