package ru.ildar.schoolpoint.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.Objects;

/**
 * JPA entity representing a user's UI settings.
 *
 * <p>One-to-one with {@link UserEntity} via {@code user_id} (UNIQUE, FK).
 * Settings live in a separate table to keep the core {@code users} aggregate
 * focused on identity, credentials and lifecycle — UI preferences are an
 * orthogonal concern with their own change cadence.
 *
 * <p>Defaults are applied at the database level (see V102) and are visible
 * to new users on the very first read.
 */
@Entity
@Table(
    name = "user_settings",
    uniqueConstraints = @UniqueConstraint(name = "uk_user_settings_user_id", columnNames = "user_id")
)
@Getter
public class UserSettingsEntity {

    public static final String DEFAULT_LANGUAGE = "ru";
    public static final String DEFAULT_THEME = "dark";
    public static final String DEFAULT_TIMEZONE = "UTC";
    public static final boolean DEFAULT_EMAIL_NOTIFICATIONS_ENABLED = true;
    public static final boolean DEFAULT_PUSH_NOTIFICATIONS_ENABLED = false;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private UserEntity user;

    @Column(nullable = false, length = 8)
    private String language = DEFAULT_LANGUAGE;

    @Column(nullable = false, length = 16)
    private String theme = DEFAULT_THEME;

    @Column(nullable = false, length = 64)
    private String timezone = DEFAULT_TIMEZONE;

    @Column(name = "email_notifications_enabled", nullable = false)
    private boolean emailNotificationsEnabled = DEFAULT_EMAIL_NOTIFICATIONS_ENABLED;

    @Column(name = "push_notifications_enabled", nullable = false)
    private boolean pushNotificationsEnabled = DEFAULT_PUSH_NOTIFICATIONS_ENABLED;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    /**
     * Protected no-arg constructor for JPA/Hibernate.
     */
    protected UserSettingsEntity() {
        // JPA/Hibernate uses this constructor
    }

    /**
     * Factory method for creating default settings for a user.
     *
     * <p>All defaults match the database column defaults defined in V102, so
     * even if this factory is bypassed the values are consistent.
     *
     * @param user the user to attach settings to (must have a non-null id)
     * @return new settings entity in valid state
     */
    public static UserSettingsEntity createDefaultFor(UserEntity user) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User with persisted id is required");
        }
        UserSettingsEntity settings = new UserSettingsEntity();
        settings.user = user;
        settings.language = DEFAULT_LANGUAGE;
        settings.theme = DEFAULT_THEME;
        settings.timezone = DEFAULT_TIMEZONE;
        settings.emailNotificationsEnabled = DEFAULT_EMAIL_NOTIFICATIONS_ENABLED;
        settings.pushNotificationsEnabled = DEFAULT_PUSH_NOTIFICATIONS_ENABLED;
        return settings;
    }

    /**
     * Domain method: applies a new language value.
     *
     * @param language new language code (validation enforced by caller / DTO)
     */
    public void changeLanguage(String language) {
        this.language = language;
    }

    /**
     * Domain method: applies a new theme value.
     *
     * @param theme new theme code (validation enforced by caller / DTO)
     */
    public void changeTheme(String theme) {
        this.theme = theme;
    }

    /**
     * Domain method: applies a new timezone value.
     *
     * @param timezone new IANA timezone identifier (validation enforced by caller / DTO)
     */
    public void changeTimezone(String timezone) {
        this.timezone = timezone;
    }

    /**
     * Domain method: toggles the email notifications master switch.
     */
    public void setEmailNotificationsEnabled(boolean enabled) {
        this.emailNotificationsEnabled = enabled;
    }

    /**
     * Domain method: toggles the push notifications master switch.
     */
    public void setPushNotificationsEnabled(boolean enabled) {
        this.pushNotificationsEnabled = enabled;
    }

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof UserSettingsEntity that)) return false;
        return Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}
