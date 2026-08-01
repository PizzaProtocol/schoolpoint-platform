package ru.ildar.schoolpoint.preference.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.domain.Persistable;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import ru.ildar.schoolpoint.preference.enumeration.AccentColor;
import ru.ildar.schoolpoint.preference.enumeration.DateFormatType;
import ru.ildar.schoolpoint.preference.enumeration.LandingPage;
import ru.ildar.schoolpoint.preference.enumeration.Language;
import ru.ildar.schoolpoint.preference.enumeration.Theme;
import ru.ildar.schoolpoint.preference.enumeration.TimeFormatType;
import ru.ildar.schoolpoint.preference.enumeration.UiDensity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;

/**
 * JPA entity representing user UI preferences.
 *
 * <p>Uses Shared Primary Key pattern via {@code @MapsId} to enforce a strict
 * 1:1 relationship with {@link UserEntity}. The {@code user_id} column serves
 * as both the primary key and the foreign key to {@code users.id}.
 *
 * <p>Preferences are stored in a separate table to keep the core {@code users}
 * aggregate focused on identity and lifecycle.
 */
@Entity
@Table(name = "user_preferences",
       uniqueConstraints = @UniqueConstraint(columnNames = "user_id", name = "uk_user_preferences_user_id"))
@Getter
@Setter
@EntityListeners(AuditingEntityListener.class)
public class UserPreferenceEntity implements Persistable<Long> {

    private static final String DEFAULT_TIMEZONE = "UTC";

    @Id
    @Column(name = "user_id")
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId
    @JoinColumn(
            name = "user_id",
            nullable = false,
            unique = true,
            foreignKey = @ForeignKey(name = "fk_user_preferences_user")
    )
    private UserEntity user;

    @Transient
    private boolean isNew = true;

    @Version
    @Column(nullable = false)
    private long version = 0L;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private Language language = Language.EN;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Theme theme = Theme.SYSTEM;

    @Column(nullable = false)
    private boolean sidebarCollapsed = false;

    @Column(nullable = false, length = 50)
    private String timezone = DEFAULT_TIMEZONE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private DateFormatType dateFormat = DateFormatType.DD_MM_YYYY;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TimeFormatType timeFormat = TimeFormatType.FORMAT_24H;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private UiDensity uiDensity = UiDensity.COMFORTABLE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LandingPage landingPage = LandingPage.DASHBOARD;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AccentColor accentColor = AccentColor.GREEN;

    @Column(name = "selected_program_id")
    private Long selectedProgramId;

    @Column(name = "selected_program_name", length = 255)
    private String selectedProgramName;

    @Column(name = "selected_subject_id")
    private Long selectedSubjectId;

    @Column(name = "selected_subject_name", length = 255)
    private String selectedSubjectName;

    @Column(name = "selected_grade_id")
    private Long selectedGradeId;

    @Column(name = "selected_grade_name", length = 255)
    private String selectedGradeName;

    @CreatedDate
    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(nullable = false)
    private Instant updatedAt;

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected UserPreferenceEntity() {
        // JPA/Hibernate uses this constructor
    }

    /**
     * Package-private constructor for factory methods.
     *
     * @param user the associated user (must have a non-null id)
     */
    UserPreferenceEntity(UserEntity user) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with persisted id is required");
        }
        this.user = user;
        this.userId = user.getId();
    }

    /**
     * Factory method for creating default preferences for a user.
     *
     * @param user the user to attach preferences to (must have a non-null id)
     * @return new preferences entity with default values
     */
    public static UserPreferenceEntity createDefaultFor(UserEntity user) {
        return new UserPreferenceEntity(user);
    }

    @Override
    public Long getId() {
        return userId;
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    @PostPersist
    @PostLoad
    void markNotNew() {
        this.isNew = false;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof UserPreferenceEntity that)) {
            return false;
        }
        return userId != null &&
                userId.equals(that.userId);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
