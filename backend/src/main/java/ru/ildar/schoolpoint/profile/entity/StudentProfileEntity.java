package ru.ildar.schoolpoint.profile.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import ru.ildar.schoolpoint.school.SchoolEntity;
import ru.ildar.schoolpoint.school.entity.SchoolClassEntity;
import ru.ildar.schoolpoint.title.entity.TitleEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

@Entity
@Table(name = "student_profiles")
@Getter
@EntityListeners(AuditingEntityListener.class)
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
    private TitleEntity currentTitle;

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

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id")
    private SchoolEntity school;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @OneToMany(
        mappedBy = "studentProfile",
        cascade = CascadeType.ALL,
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    private Set<ParentStudentEntity> parentRelations = new HashSet<>();

    protected StudentProfileEntity() {
    }

    public static StudentProfileEntity create(UserEntity user, String classCode, int starterXp, int calculatedLevel) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with ID is required");
        }
        if (starterXp < 0) {
            throw new IllegalArgumentException("starterXp must not be negative");
        }
        if (calculatedLevel < 1) {
            throw new IllegalArgumentException("calculatedLevel must be >= 1");
        }
        StudentProfileEntity profile = new StudentProfileEntity();
        profile.user = user;
        profile.userId = user.getId();
        profile.totalXp = starterXp;
        profile.level = calculatedLevel;
        profile.classCode = classCode;
        profile.active = true;
        return profile;
    }

    public void assignToSchool(SchoolEntity school) {
        this.school = Objects.requireNonNull(school, "school must not be null");
    }

    public void assignToClass(SchoolClassEntity schoolClass) {
        this.schoolClass = schoolClass;
    }

    public void updateStreak(int currentStreak) {
        if (currentStreak < 0) {
            throw new IllegalArgumentException("currentStreak must not be negative");
        }
        this.currentStreak = currentStreak;
    }

    public void updateEnrollment(Instant enrollmentDate) {
        this.enrollmentDate = enrollmentDate;
    }

    public void updateLevel(int level) {
        if (level < 1) {
            throw new IllegalArgumentException("level must be >= 1");
        }
        this.level = level;
    }

    public void awardXp(int newXp, int newLevel) {
        if (newXp < 0) {
            throw new IllegalArgumentException("totalXp must not be negative");
        }
        if (newLevel < 1) {
            throw new IllegalArgumentException("level must be >= 1");
        }
        this.totalXp = newXp;
        this.level = newLevel;
    }

    public void deactivate() {
        this.active = false;
    }

    public void activate() {
        this.active = true;
    }

    public boolean isActive() {
        return active;
    }

    public void completeOnboarding(int xpEarned, Instant completedAt) {
        this.onboardingCompleted = true;
        this.onboardingXpEarned = xpEarned;
        this.onboardingCompletedAt = completedAt;
    }

    public void updateTitle(TitleEntity titleEntity) {
        this.currentTitle = titleEntity;
    }

    public String getGradeLevel() {
        return classCode;
    }

    public Long getId() {
        return userId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof StudentProfileEntity that)) return false;
        return Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId);
    }
}
