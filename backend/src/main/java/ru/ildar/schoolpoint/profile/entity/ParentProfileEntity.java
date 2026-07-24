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
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

@Entity
@Table(name = "parent_profiles")
@Getter
@EntityListeners(AuditingEntityListener.class)
public class ParentProfileEntity {

    @Id
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private UserEntity user;

    @Column(name = "contact_notes", columnDefinition = "TEXT")
    private String contactNotes;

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
        mappedBy = "parentProfile",
        cascade = CascadeType.ALL,
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    private Set<ParentStudentEntity> children = new HashSet<>();

    ParentProfileEntity(UserEntity user, String contactNotes) {
        this.user = user;
        this.userId = user.getId();
        this.contactNotes = contactNotes;
        this.active = true;
    }

    public static ParentProfileEntity create(UserEntity user) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with ID is required");
        }
        return new ParentProfileEntity(user, null);
    }

    protected ParentProfileEntity() {
    }

    public void assignToSchool(SchoolEntity school) {
        this.school = Objects.requireNonNull(school, "school must not be null");
    }

    public void updateContactNotes(String contactNotes) {
        this.contactNotes = contactNotes;
    }

    public void addChild(StudentProfileEntity child, RelationshipType relationshipType) {
        if (child != null && relationshipType != null) {
            boolean alreadyExists = children.stream()
                .anyMatch(ps -> ps.getStudentProfile().equals(child));

            if (!alreadyExists) {
                ParentStudentEntity parentStudent = new ParentStudentEntity(this, child, relationshipType);
                children.add(parentStudent);
            }
        }
    }

    public void removeChild(StudentProfileEntity child) {
        children.removeIf(ps -> ps.getStudentProfile().equals(child));
    }

    public boolean isParentOf(Long studentUserId) {
        return children.stream()
            .anyMatch(ps -> Objects.equals(ps.getStudentProfile().getUserId(), studentUserId));
    }

    public Long getId() {
        return userId;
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
        if (!(o instanceof ParentProfileEntity that)) return false;
        return Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId);
    }
}
