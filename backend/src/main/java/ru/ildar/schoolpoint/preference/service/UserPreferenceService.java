package ru.ildar.schoolpoint.preference.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.preference.dto.UpdateUserPreferenceRequest;
import ru.ildar.schoolpoint.preference.dto.UserPreferenceResponse;
import ru.ildar.schoolpoint.preference.entity.UserPreferenceEntity;
import ru.ildar.schoolpoint.preference.repository.UserPreferenceRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.ZoneId;

/**
 * Service for managing user preferences.
 *
 * <p>Default preferences are created once at user registration time
 * via {@link #createDefaultPreferences(UserEntity)} and exist for every user.
 * Read and update operations assume preferences already exist.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class UserPreferenceService {

    private final UserPreferenceRepository userPreferenceRepository;
    private final Audit audit;

    /**
     * Creates default preferences for a newly registered user.
     * Called from {@code UserCreator} (universal creation pipeline).
     */
    @Transactional
    public void createDefaultPreferences(UserEntity user) {
        if (userPreferenceRepository.existsByUserId(user.getId())) {
            log.warn("Preferences already exist for user: userId={}", user.getId());
            return;
        }
        UserPreferenceEntity preferences = UserPreferenceEntity.createDefaultFor(user);
        userPreferenceRepository.save(preferences);

        log.info("Created default preferences for user: userId={}", user.getId());
        audit.record()
            .custom(AuditEventType.USER_SETTINGS_UPDATED, "USER_PREFERENCE", user.getId().toString(), user.getUsername(),
                    ContentDetails.created("USER_PREFERENCE", user.getId().toString(), user.getUsername()))
            .commit();
    }

    /**
     * Retrieves preferences for the given user.
     *
     * @throws EntityNotFoundException if no preferences exist for this user
     */
    @Transactional(readOnly = true)
    public UserPreferenceEntity getPreferences(Long userId) {
        return userPreferenceRepository.findByUserId(userId)
            .orElseThrow(() -> new EntityNotFoundException("Preferences not found for user: " + userId));
    }

    /**
     * Updates preferences for the given user.
     * Preferences must already exist (created during registration).
     */
    @Transactional
    public UserPreferenceEntity updatePreferences(Long userId, UpdateUserPreferenceRequest request) {
        UserPreferenceEntity preferences = getPreferences(userId);

        if (request.language() != null) {
            preferences.setLanguage(request.language());
        }
        if (request.theme() != null) {
            preferences.setTheme(request.theme());
        }
        preferences.setSidebarCollapsed(request.sidebarCollapsed());
        if (request.timezone() != null) {
            validateTimezone(request.timezone());
            preferences.setTimezone(request.timezone());
        }
        if (request.dateFormat() != null) {
            preferences.setDateFormat(request.dateFormat());
        }
        if (request.timeFormat() != null) {
            preferences.setTimeFormat(request.timeFormat());
        }
        if (request.uiDensity() != null) {
            preferences.setUiDensity(request.uiDensity());
        }
        if (request.landingPage() != null) {
            preferences.setLandingPage(request.landingPage());
        }
        if (request.accentColor() != null) {
            preferences.setAccentColor(request.accentColor());
        }

        log.info("Updated preferences for user: userId={}", userId);
        audit.record()
            .custom(AuditEventType.USER_SETTINGS_UPDATED, "USER_PREFERENCE", userId.toString(), String.valueOf(userId),
                    ContentDetails.updated("USER_PREFERENCE", userId.toString(), String.valueOf(userId)))
            .commit();
        return preferences;
    }

    /**
     * Retrieves preferences for the current authenticated user.
     */
    @Transactional(readOnly = true)
    public UserPreferenceResponse getCurrentUserPreferences(CurrentUser currentUser) {
        UserPreferenceEntity preferences = getPreferences(currentUser.userId());
        return UserPreferenceResponse.fromEntity(preferences);
    }

    /**
     * Updates preferences for the current authenticated user.
     */
    @Transactional
    public UserPreferenceResponse updateCurrentUserPreferences(CurrentUser currentUser, UpdateUserPreferenceRequest request) {
        UserPreferenceEntity preferences = updatePreferences(currentUser.userId(), request);
        audit.record()
            .custom(AuditEventType.USER_SETTINGS_UPDATED, "USER_PREFERENCE", currentUser.userId().toString(), currentUser.username(),
                    ContentDetails.updated("USER_PREFERENCE", currentUser.userId().toString(), currentUser.username()))
            .by(currentUser)
            .commit();
        return UserPreferenceResponse.fromEntity(preferences);
    }

    private static void validateTimezone(String timezone) {
        try {
            ZoneId.of(timezone);
        } catch (Exception e) {
            throw new BusinessException("Invalid timezone: " + timezone);
        }
    }
}
