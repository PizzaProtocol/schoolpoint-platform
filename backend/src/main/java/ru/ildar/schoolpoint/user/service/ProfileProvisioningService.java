package ru.ildar.schoolpoint.user.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.profile.entity.ParentProfileEntity;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.profile.entity.TeacherProfileEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.ParentProfileRepository;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.repository.TeacherProfileRepository;
import ru.ildar.schoolpoint.progression.domain.LevelCalculator;

/**
 * Domain service responsible for synchronizing user profiles with assigned roles.
 *
 * <p>Guarantees 100% consistency between RBAC roles and profile existence:
 * <ul>
 *   <li>STUDENT role → StudentProfile must exist</li>
 *   <li>TEACHER role → TeacherProfile must exist</li>
 *   <li>PARENT role → ParentProfile must exist</li>
 * </ul>
 *
 * <p>This service is called after any role change to ensure profiles
 * are provisioned or deprovisioned accordingly.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProfileProvisioningService {

    private final StudentProfileRepository studentRepository;
    private final TeacherProfileRepository teacherRepository;
    private final ParentProfileRepository parentRepository;
    private final Audit audit;

    /**
     * Synchronizes profiles for the given user based on their current roles.
     * Creates missing profiles and removes orphaned profiles.
     *
     * @param user the user whose profiles should be synchronized
     */
    @Transactional
    public void syncProfiles(UserEntity user) {
        if (user == null || user.getId() == null) {
            log.warn("Cannot sync profiles for null user or user without ID");
            return;
        }

        String roleCode = user.getRole() != null ? user.getRole().getCode().name() : null;
        boolean hasStudentRole = "STUDENT".equals(roleCode);
        boolean hasTeacherRole = "TEACHER".equals(roleCode);
        boolean hasParentRole = "PARENT".equals(roleCode);

        // Provision student profile
        if (hasStudentRole) {
            provisionStudentProfile(user);
        } else {
            deprovisionStudentProfile(user);
        }

        // Provision teacher profile
        if (hasTeacherRole) {
            provisionTeacherProfile(user);
        } else {
            deprovisionTeacherProfile(user);
        }

        // Provision parent profile
        if (hasParentRole) {
            provisionParentProfile(user);
        } else {
            deprovisionParentProfile(user);
        }

        log.debug("Synced profiles for user {}: student={}, teacher={}, parent={}",
                user.getId(), hasStudentRole, hasTeacherRole, hasParentRole);
    }

    private void provisionStudentProfile(UserEntity user) {
        studentRepository.findByUser_Id(user.getId()).ifPresentOrElse(
            profile -> {
                if (!profile.isActive()) {
                    profile.activate();
                    studentRepository.save(profile);
                    log.info("Reactivated student profile for user {}", user.getId());
                    audit.record()
                        .custom(AuditEventType.USER_UPDATED, "STUDENT_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                                ContentDetails.activated("STUDENT_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                        .commit();
                }
            },
            () -> {
                int starterXp = 0;
                int calculatedLevel = LevelCalculator.calculate(starterXp);
                StudentProfileEntity profile = StudentProfileEntity.createNewStudent(user, null, starterXp, calculatedLevel);
                studentRepository.save(profile);
                log.info("Created student profile for user {}", user.getId());
                audit.record()
                    .custom(AuditEventType.USER_CREATED, "STUDENT_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                            ContentDetails.created("STUDENT_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                    .commit();
            }
        );
    }

    private void deprovisionStudentProfile(UserEntity user) {
        studentRepository.findByUser_Id(user.getId()).ifPresent(profile -> {
            profile.deactivate();
            studentRepository.save(profile);
            log.info("Deactivated student profile for user {}", user.getId());
            audit.record()
                .custom(AuditEventType.USER_DELETED, "STUDENT_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                        ContentDetails.deactivated("STUDENT_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                .commit();
        });
    }

    private void provisionTeacherProfile(UserEntity user) {
        teacherRepository.findById(user.getId()).ifPresentOrElse(
            profile -> {
                if (!profile.isActive()) {
                    profile.activate();
                    teacherRepository.save(profile);
                    log.info("Reactivated teacher profile for user {}", user.getId());
                    audit.record()
                        .custom(AuditEventType.USER_UPDATED, "TEACHER_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                                ContentDetails.activated("TEACHER_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                        .commit();
                }
            },
            () -> {
                TeacherProfileEntity profile = TeacherProfileEntity.create(user);
                teacherRepository.save(profile);
                log.info("Created teacher profile for user {}", user.getId());
                audit.record()
                    .custom(AuditEventType.USER_CREATED, "TEACHER_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                            ContentDetails.created("TEACHER_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                    .commit();
            }
        );
    }

    private void deprovisionTeacherProfile(UserEntity user) {
        teacherRepository.findById(user.getId()).ifPresent(profile -> {
            profile.deactivate();
            teacherRepository.save(profile);
            log.info("Deactivated teacher profile for user {}", user.getId());
            audit.record()
                .custom(AuditEventType.USER_DELETED, "TEACHER_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                        ContentDetails.deactivated("TEACHER_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                .commit();
        });
    }

    private void provisionParentProfile(UserEntity user) {
        parentRepository.findById(user.getId()).ifPresentOrElse(
            profile -> {
                if (!profile.isActive()) {
                    profile.activate();
                    parentRepository.save(profile);
                    log.info("Reactivated parent profile for user {}", user.getId());
                    audit.record()
                        .custom(AuditEventType.USER_UPDATED, "PARENT_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                                ContentDetails.activated("PARENT_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                        .commit();
                }
            },
            () -> {
                ParentProfileEntity profile = ParentProfileEntity.create(user);
                parentRepository.save(profile);
                log.info("Created parent profile for user {}", user.getId());
                audit.record()
                    .custom(AuditEventType.USER_CREATED, "PARENT_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                            ContentDetails.created("PARENT_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                    .commit();
            }
        );
    }

    private void deprovisionParentProfile(UserEntity user) {
        parentRepository.findById(user.getId()).ifPresent(profile -> {
            profile.deactivate();
            parentRepository.save(profile);
            log.info("Deactivated parent profile for user {}", user.getId());
            audit.record()
                .custom(AuditEventType.USER_DELETED, "PARENT_PROFILE", String.valueOf(user.getId()), user.getEmail(),
                        ContentDetails.deactivated("PARENT_PROFILE", String.valueOf(user.getId()), user.getEmail()))
                .commit();
        });
    }
}
