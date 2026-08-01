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
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.preference.dto.UpdateUserPreferenceRequest;
import ru.ildar.schoolpoint.preference.dto.UserPreferenceResponse;
import ru.ildar.schoolpoint.preference.entity.UserPreferenceEntity;
import ru.ildar.schoolpoint.preference.repository.UserPreferenceRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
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
    private final EducationProgramRepository programRepository;
    private final SubjectRepository subjectRepository;
    private final GradeLevelRepository gradeLevelRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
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

        validateAcademicContext(
                request.selectedProgramId(),
                request.selectedSubjectId(),
                request.selectedGradeId()
        );

        preferences.setSelectedProgramId(request.selectedProgramId());
        preferences.setSelectedProgramName(resolveProgramName(
                request.selectedProgramId(), request.selectedProgramName()));
        preferences.setSelectedSubjectId(request.selectedSubjectId());
        preferences.setSelectedSubjectName(resolveSubjectName(
                request.selectedSubjectId(), request.selectedSubjectName()));
        preferences.setSelectedGradeId(request.selectedGradeId());
        preferences.setSelectedGradeName(resolveGradeName(
                request.selectedGradeId(), request.selectedGradeName()));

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
        return toResponse(preferences);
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
        return toResponse(preferences);
    }

    private void validateAcademicContext(Long programId, Long subjectId, Long gradeId) {
        if (programId != null) {
            programRepository.findByIdAndIsDeletedFalse(programId)
                    .orElseThrow(() -> new NotFoundException("Program not found with id: " + programId));
        }
        if (subjectId != null) {
            subjectRepository.findById(subjectId)
                    .orElseThrow(() -> new NotFoundException("Subject not found with id: " + subjectId));
        }
        if (gradeId != null) {
            gradeLevelRepository.findById(gradeId)
                    .orElseThrow(() -> new NotFoundException("Grade not found with id: " + gradeId));
        }
        if (programId != null && subjectId != null && gradeId != null) {
            boolean valid = programGradeSubjectRepository
                    .existsByProgramIdAndSubjectIdAndGradeLevelIdAndIsDeletedFalse(programId, subjectId, gradeId);
            if (!valid) {
                throw new BusinessException(
                        "Subject " + subjectId + " and grade " + gradeId
                                + " do not belong to program " + programId);
            }
        }
    }

    private String resolveProgramName(Long programId, String fallback) {
        if (programId == null) return null;
        return programRepository.findByIdAndIsDeletedFalse(programId)
                .map(Program::getTitle)
                .orElse(fallback);
    }

    private String resolveSubjectName(Long subjectId, String fallback) {
        if (subjectId == null) return null;
        return subjectRepository.findById(subjectId)
                .map(SubjectEntity::getName)
                .orElse(fallback);
    }

    private String resolveGradeName(Long gradeId, String fallback) {
        if (gradeId == null) return null;
        return gradeLevelRepository.findById(gradeId)
                .map(GradeLevelEntity::getName)
                .orElse(fallback);
    }

    private static void validateTimezone(String timezone) {
        try {
            ZoneId.of(timezone);
        } catch (Exception e) {
            throw new BusinessException("Invalid timezone: " + timezone);
        }
    }

    private UserPreferenceResponse toResponse(UserPreferenceEntity preferences) {
        EducationSystemEntity educationSystem = resolveEducationSystem(preferences.getSelectedProgramId());
        return UserPreferenceResponse.fromEntity(preferences, educationSystem);
    }

    private EducationSystemEntity resolveEducationSystem(Long programId) {
        if (programId == null) {
            return null;
        }
        return programRepository.findByIdAndIsDeletedFalse(programId)
                .map(Program::getEducationSystem)
                .orElse(null);
    }
}
