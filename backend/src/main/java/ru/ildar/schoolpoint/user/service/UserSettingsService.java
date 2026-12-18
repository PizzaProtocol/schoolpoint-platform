package ru.ildar.schoolpoint.user.service;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.dto.UpdateUserSettingsRequest;
import ru.ildar.schoolpoint.user.dto.UserSettingsResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserSettingsEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.repository.UserSettingsRepository;

import java.util.Optional;

/**
 * Application service for the current user's UI settings.
 *
 * <p>Settings are stored in a separate 1:1 table ({@code user_settings}) and
 * are created lazily on first read with database-defined defaults. All values
 * returned to clients are read from the database — no hardcoded defaults are
 * applied in this service.
 *
 * <p><b>Concurrency:</b> the lazy-create path is protected against the
 * TOCTOU race on the {@code UNIQUE(user_id)} constraint. If two requests for
 * the same user arrive concurrently and neither finds an existing row, the
 * second {@code INSERT} will fail with
 * {@link DataIntegrityViolationException} — we catch it and re-read the
 * row that the winning thread has produced.
 */
@Service
@RequiredArgsConstructor
public class UserSettingsService {

    private final UserRepository userRepository;
    private final UserSettingsRepository userSettingsRepository;
    private final Audit audit;

    /** Default value for {@code default_lessons_per_topic} when the stored value is {@code null}. */
    public static final int DEFAULT_LESSONS_PER_TOPIC = 5;

    /** Minimum allowed value for {@code default_lessons_per_topic}. */
    public static final int MIN_LESSONS_PER_TOPIC = 1;

    /** Maximum allowed value for {@code default_lessons_per_topic}. */
    public static final int MAX_LESSONS_PER_TOPIC = 50;

    /**
     * Returns the current user's settings, creating a default record on first read.
     */
    @Transactional
    public UserSettingsResponse getCurrentUserSettings(CurrentUser currentUser) {
        UserEntity user = loadActiveUser(currentUser);
        UserSettingsEntity settings = getOrCreateSettings(user);
        return UserSettingsResponse.fromEntity(settings);
    }

    /**
     * Applies a full-replace update to the current user's settings.
     *
     * <p>If no settings record exists yet, a default one is created first and
     * then mutated in-place. The returned DTO reflects the persisted state.
     */
    @Transactional
    public UserSettingsResponse updateCurrentUserSettings(CurrentUser currentUser, UpdateUserSettingsRequest request) {
        UserEntity user = loadActiveUser(currentUser);
        UserSettingsEntity settings = getOrCreateSettings(user);

        settings.changeLanguage(request.language());
        settings.changeTheme(request.theme());
        settings.changeTimezone(request.timezone());
        settings.setEmailNotificationsEnabled(request.emailNotificationsEnabled());
        settings.setPushNotificationsEnabled(request.pushNotificationsEnabled());

        UserSettingsEntity saved = userSettingsRepository.save(settings);
        audit.record()
            .custom(AuditEventType.USER_SETTINGS_UPDATED, "USER_SETTINGS", String.valueOf(currentUser.userId()), currentUser.displayName(),
                    ContentDetails.updated("USER_SETTINGS", String.valueOf(currentUser.userId()), currentUser.displayName()))
            .by(currentUser.userId(), currentUser.username(), currentUser.displayName(), currentUser.roles())
            .commit();
        return UserSettingsResponse.fromEntity(saved);
    }

    /**
     * Returns the user's {@code default_lessons_per_topic} value.
     *
     * <p>If the user does not exist, throws {@link NotFoundException}.
     * If the stored value is {@code null} (legacy data), returns {@link #DEFAULT_LESSONS_PER_TOPIC}.
     *
     * @param userId the user id
     * @return the default lessons per topic (never {@code null})
     */
    @Transactional(readOnly = true)
    public Integer getDefaultLessonsPerTopic(Long userId) {
        UserEntity user = loadActiveUserById(userId);
        Integer value = user.getDefaultLessonsPerTopic();
        return value != null ? value : DEFAULT_LESSONS_PER_TOPIC;
    }

    /**
     * Updates the user's {@code default_lessons_per_topic} value.
     *
     * <p>Rejects {@code null} and values outside {@code [1, 50]} before touching the database.
     * If the user does not exist, throws {@link NotFoundException}.
     *
     * @param userId the user id
     * @param value the new value (must be between 1 and 50 inclusive)
     * @return the persisted value
     */
    @Transactional
    public Integer updateDefaultLessonsPerTopic(Long userId, Integer value) {
        if (value == null) {
            throw new IllegalArgumentException("defaultLessonsPerTopic must not be null");
        }
        if (value < MIN_LESSONS_PER_TOPIC || value > MAX_LESSONS_PER_TOPIC) {
            throw new IllegalArgumentException(
                "defaultLessonsPerTopic must be between %d and %d".formatted(MIN_LESSONS_PER_TOPIC, MAX_LESSONS_PER_TOPIC));
        }
        int updated = userRepository.updateDefaultLessonsPerTopic(userId, value);
        if (updated == 0) {
            throw new NotFoundException("User not found: id=" + userId);
        }
        return value;
    }

    private UserEntity loadActiveUserById(Long userId) {
        return userRepository.findNonDeletedById(userId)
                .orElseThrow(() -> new NotFoundException("User not found: id=" + userId));
    }

    /**
     * Returns the existing settings row for the given user, or creates a
     * default one. Safe under concurrent first-read access.
     */
    private UserSettingsEntity getOrCreateSettings(UserEntity user) {
        Optional<UserSettingsEntity> existing = userSettingsRepository.findByUserId(user.getId());
        if (existing.isPresent()) {
            return existing.get();
        }

        try {
            return userSettingsRepository.saveAndFlush(UserSettingsEntity.createDefaultFor(user));
        } catch (DataIntegrityViolationException raceLost) {
            return userSettingsRepository.findByUserId(user.getId())
                    .orElseThrow(() -> new IllegalStateException(
                            "User settings race recovery failed: row reported as conflicting "
                                    + "but cannot be re-read for userId=" + user.getId(), raceLost));
        }
    }

    private UserEntity loadActiveUser(CurrentUser currentUser) {
        return userRepository.findNonDeletedById(currentUser.userId())
                .orElseThrow(() -> new NotFoundException("User not found: id=" + currentUser.userId()));
    }
}
