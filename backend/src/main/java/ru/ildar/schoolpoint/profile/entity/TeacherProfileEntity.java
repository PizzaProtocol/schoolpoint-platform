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
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

@Entity
@Table(name = "teacher_profiles")
@Getter
@EntityListeners(AuditingEntityListener.class)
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
        mappedBy = "teacherProfile",
        cascade = CascadeType.ALL,
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    private Set<TeacherSubjectEntity> subjects = new HashSet<>();

    TeacherProfileEntity(UserEntity user, String specialization, Integer experienceYears) {
        this.user = user;
        this.userId = user.getId();
        this.specialization = specialization;
        this.experienceYears = experienceYears;
        this.active = true;
    }

    public static TeacherProfileEntity create(UserEntity user) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with ID is required");
        }
        return new TeacherProfileEntity(user, null, null);
    }

    protected TeacherProfileEntity() {
    }

    public void assignToSchool(SchoolEntity school) {
        this.school = Objects.requireNonNull(school, "school must not be null");
    }

    public void changeSpecialization(String specialization) {
        this.specialization = specialization;
    }

    public void updateExperienceYears(Integer experienceYears) {
        if (experienceYears != null && experienceYears < 0) {
            throw new IllegalArgumentException("experienceYears must not be negative");
        }
        this.experienceYears = experienceYears;
    }

    public void addSubject(SubjectEntity subject) {
        if (subject != null) {
            boolean alreadyExists = subjects.stream()
                .anyMatch(ts -> ts.getSubject().equals(subject));

            if (!alreadyExists) {
                TeacherSubjectEntity teacherSubject = new TeacherSubjectEntity(this, subject);
                subjects.add(teacherSubject);
            }
        }
    }

    public void removeSubject(SubjectEntity subject) {
        subjects.removeIf(ts -> ts.getSubject().equals(subject));
    }

    public boolean teachesSubject(Long subjectId) {
        return subjects.stream()
            .anyMatch(ts -> Objects.equals(ts.getSubject().getId(), subjectId));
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

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TeacherProfileEntity that)) return false;
        return Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId);
    }
}
