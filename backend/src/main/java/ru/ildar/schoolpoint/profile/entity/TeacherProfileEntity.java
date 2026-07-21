package ru.ildar.schoolpoint.profile.entity;

import jakarta.persistence.*;
import lombok.Getter;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * JPA Entity representing a teacher profile.
 * 
 * Uses @MapsId pattern to share the primary key with UserEntity.
 * This ensures a strict 1-to-0..1 relationship where the profile ID
 * is exactly the same as the user ID.
 * 
 * <p>Teachers have a Many-to-Many relationship with subjects via
 * the rich join entity TeacherSubjectEntity (not @ManyToMany annotation).
 * This allows metadata like assigned_at on the relationship.
 */
@Entity
@Table(name = "teacher_profiles")
@Getter
public class TeacherProfileEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private UserEntity user;

    @Column(length = 100)
    private String specialization;

    @Column(name = "experience_years")
    private Integer experienceYears;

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
     * Bidirectional relationship with TeacherSubjectEntity.
     * Encapsulated - no public setters.
     * Managed through domain methods addSubject() and removeSubject().
     */
    @OneToMany(
        mappedBy = "teacherProfile",
        cascade = CascadeType.ALL,
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    private Set<TeacherSubjectEntity> subjects = new HashSet<>();

    /**
     * Package-private constructor for use by repository/factory.
     * 
     * @param user the associated user
     * @param specialization the teacher's specialization
     * @param experienceYears years of teaching experience
     */
    TeacherProfileEntity(UserEntity user, String specialization, Integer experienceYears) {
        this.user = user;
        this.userId = user.getId(); // Synchronize Shared PK for @MapsId
        this.specialization = specialization;
        this.experienceYears = experienceYears;
        this.active = true;
    }

    /**
     * Domain factory method for creating a new teacher profile.
     * Ensures @MapsId synchronization and proper initialization.
     *
     * @param user the associated user (must have ID)
     * @return new TeacherProfileEntity instance
     */
    public static TeacherProfileEntity create(UserEntity user) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with ID is required");
        }
        return new TeacherProfileEntity(user, null, null);
    }

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected TeacherProfileEntity() {
        // JPA/Hibernate uses this constructor
    }

    /**
     * Sets the teacher's specialization.
     * 
     * @param specialization the specialization
     */
    public void setSpecialization(String specialization) {
        this.specialization = specialization;
    }

    /**
     * Sets the teacher's years of experience.
     * 
     * @param experienceYears the years of experience
     */
    public void setExperienceYears(Integer experienceYears) {
        this.experienceYears = experienceYears;
    }

    /**
     * Domain method to add a subject to this teacher.
     * 
     * @param subject the subject to add
     */
    public void addSubject(SubjectEntity subject) {
        if (subject != null) {
            // Check if subject already exists
            boolean alreadyExists = subjects.stream()
                .anyMatch(ts -> ts.getSubject().equals(subject));
            
            if (!alreadyExists) {
                TeacherSubjectEntity teacherSubject = new TeacherSubjectEntity(this, subject);
                subjects.add(teacherSubject);
            }
        }
    }

    /**
     * Domain method to remove a subject from this teacher.
     * 
     * @param subject the subject to remove
     */
    public void removeSubject(SubjectEntity subject) {
        subjects.removeIf(ts -> ts.getSubject().equals(subject));
    }

    /**
     * Returns true if this teacher teaches the specified subject.
     * 
     * @param subjectId the subject ID to check
     * @return true if the teacher teaches the subject
     */
    public boolean teachesSubject(Long subjectId) {
        return subjects.stream()
            .anyMatch(ts -> Objects.equals(ts.getSubject().getId(), subjectId));
    }

    /**
     * Deactivates this teacher profile (soft delete).
     */
    public void deactivate() {
        this.active = false;
    }

    /**
     * Activates this teacher profile (reactivation).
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
        if (!(o instanceof TeacherProfileEntity)) return false;
        TeacherProfileEntity that = (TeacherProfileEntity) o;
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
