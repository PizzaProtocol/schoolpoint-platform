package ru.ildar.schoolpoint.profile.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import ru.ildar.schoolpoint.school.entity.SchoolClassEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * JPA Entity representing a student profile.
 *
 * Uses @MapsId pattern to share the primary key with UserEntity.
 * This ensures a strict 1-to-0..1 relationship where the profile ID
 * is exactly the same as the user ID.
 *
 * <p>Students have a Many-to-One relationship with SchoolClassEntity
 * to represent their class assignment.
 */
@Entity
@Table(name = "student_profiles")
@Getter
public class StudentProfileEntity {

    @Id
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private UserEntity user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "class_id")
    private SchoolClassEntity schoolClass;

    @Column(name = "total_xp", nullable = false)
    private int totalXp = 0;

    @Column(nullable = false)
    private int level = 1;

    @Column(name = "current_streak", nullable = false)
    private int currentStreak = 0;

    @Column(name = "class_code")
    private String classCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "current_title_id")
    private ru.ildar.schoolpoint.title.entity.TitleEntity currentTitle;

    @Column(name = "onboarding_completed", nullable = false)
    private boolean onboardingCompleted = false;

    @Column(name = "starter_xp_granted", nullable = false)
    private boolean starterXpGranted = false;

    @Column(name = "enrollment_date")
    private Instant enrollmentDate;

    @Column(name = "onboarding_completed_at")
    private Instant onboardingCompletedAt;

    @Column(name = "onboarding_xp_earned")
    private Integer onboardingXpEarned;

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
     * Managed through ParentProfileEntity.addChild() method.
     */
    @OneToMany(
        mappedBy = "studentProfile",
        cascade = CascadeType.ALL,
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    private Set<ParentStudentEntity> parentRelations = new HashSet<>();

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected StudentProfileEntity() {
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
     * Domain factory method for creating a new student profile.
     * Ensures @MapsId synchronization and proper initialization.
     *
     * @param user the associated user (must have ID)
     * @param classCode the school class code (optional)
     * @param starterXp initial XP value
     * @param calculatedLevel pre-calculated level from LevelCalculator
     * @return new StudentProfileEntity instance
     */
    public static StudentProfileEntity createNewStudent(UserEntity user, String classCode, int starterXp, int calculatedLevel) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with ID is required");
        }
        StudentProfileEntity profile = new StudentProfileEntity();
        profile.user = user;
        profile.userId = user.getId(); // Synchronize Shared PK for @MapsId
        profile.totalXp = starterXp;
        profile.level = calculatedLevel;
        profile.classCode = classCode;
        profile.active = true;
        return profile;
    }


    /**
     * Sets the student's school class.
     *
     * @param schoolClass the school class
     */
    public void setSchoolClass(SchoolClassEntity schoolClass) {
        this.schoolClass = schoolClass;
    }

    /**
     * Sets the student's enrollment date.
     *
     * @param enrollmentDate the enrollment date
     */
    public void setEnrollmentDate(Instant enrollmentDate) {
        this.enrollmentDate = enrollmentDate;
    }

    /**
     * Awards XP to this student profile with level recalculation.
     * Encapsulates XP mutation logic.
     *
     * @param newXp the new total XP value
     * @param newLevel the recalculated level
     */
    public void awardXp(int newXp, int newLevel) {
        this.totalXp = newXp;
        this.level = newLevel;
    }

    /**
     * Deactivates this student profile (soft delete).
     */
    public void deactivate() {
        this.active = false;
    }

    /**
     * Activates this student profile (reactivation).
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

    /**
     * Completes onboarding for this student profile.
     * Atomic domain method for onboarding completion.
     *
     * @param xpEarned XP earned from onboarding
     * @param completedAt timestamp when onboarding was completed
     */
    public void completeOnboarding(int xpEarned, Instant completedAt) {
        this.onboardingCompleted = true;
        this.onboardingXpEarned = xpEarned;
        this.onboardingCompletedAt = completedAt;
    }

    /**
     * Updates the current title for this student profile.
     * Encapsulates title mutation logic.
     *
     * @param titleEntity the title entity to set as current
     */
    public void updateTitle(ru.ildar.schoolpoint.title.entity.TitleEntity titleEntity) {
        this.currentTitle = titleEntity;
    }

    /**
     * Gets the grade level (class code) for this student.
     *
     * @return the class code
     */
    public String getGradeLevel() {
        return classCode;
    }

    /**
     * Gets the primary key (user ID) of this student profile.
     *
     * @return the user ID
     */
    public Long getId() {
        return userId;
    }

    /**
     * Sets the total XP for this student profile.
     *
     * @param totalXp the new total XP value
     */
    public void setTotalXp(int totalXp) {
        this.totalXp = totalXp;
    }

    public void setCurrentStreak(int currentStreak) {
        this.currentStreak = currentStreak;
    }

    public void setLevel(int level) {
        this.level = level;
    }

    /**
     * Sets the onboarding completion status.
     *
     * @param onboardingCompleted the onboarding completion status
     */
    public void setOnboardingCompleted(boolean onboardingCompleted) {
        this.onboardingCompleted = onboardingCompleted;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof StudentProfileEntity)) return false;
        StudentProfileEntity that = (StudentProfileEntity) o;
        return Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId);
    }
}
