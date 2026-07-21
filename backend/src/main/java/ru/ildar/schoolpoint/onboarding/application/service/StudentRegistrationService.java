package ru.ildar.schoolpoint.onboarding.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.identity.application.dto.command.CreateUserCommand;
import ru.ildar.schoolpoint.identity.application.dto.response.UserResponse;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.user.entity.Gender;
import ru.ildar.schoolpoint.user.identity.UserCreationContext;
import ru.ildar.schoolpoint.onboarding.application.dto.StudentRegistrationRequest;
import ru.ildar.schoolpoint.onboarding.config.OnboardingProperties;
import ru.ildar.schoolpoint.organization.application.service.MembershipService;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.progression.domain.LevelCalculator;

/**
 * Application service for student registration.
 * 
 * <p>This service orchestrates the complete student registration flow:
 * 1. Create user (Identity Context)
 * 2. Create student profile with starter XP
 * 3. Create membership with STUDENT role
 * 4. Return user response
 * 
 * <p>All operations are transactional - if any step fails, everything rolls back.
 */
@Service
@RequiredArgsConstructor
public class StudentRegistrationService {

    private final IdentityService identityService;
    private final StudentProfileRepository studentProfileRepository;
    private final MembershipService membershipService;
    private final OnboardingProperties onboardingProperties;
    private final Audit audit;

    /**
     * Register a new student.
     * 
     * <p>This is the ONLY public self-registration endpoint.
     * Role is hardcoded to STUDENT and assigned via membership.
     * 
     * @param request the student registration request
     * @return the created user response
     */
    @Transactional
    public UserResponse register(StudentRegistrationRequest request) {
        // Map external DTO to internal command
        CreateUserCommand createUserCommand = mapToCreateUserCommand(request);
        
        // Create user
        UserEntity user = identityService.createUser(createUserCommand, UserCreationContext.STUDENT_REGISTRATION);
        
        // Create student profile with starter XP
        int starterXp = onboardingProperties.starterXp();
        int calculatedLevel = LevelCalculator.calculate(starterXp);
        String classCode = request.gradeLevel() != null ? String.valueOf(request.gradeLevel()) : null;
        StudentProfileEntity studentProfile = StudentProfileEntity.createNewStudent(
            user,
            classCode,
            starterXp,
            calculatedLevel
        );
        studentProfileRepository.save(studentProfile);
        
        // Create membership with STUDENT role in default organization
        membershipService.createMembership(
            onboardingProperties.defaultOrganizationId(),
            user.getId(),
            MembershipRole.STUDENT
        );

        audit.record()
            .custom(AuditEventType.USER_SELF_REGISTERED, "STUDENT", user.getId().toString(), request.displayName(),
                    ContentDetails.created("STUDENT", user.getId().toString(), request.displayName()))
            .commit();
        
        // Return user response
        return identityService.getUserById(user.getId());
    }

    /**
     * Map external StudentRegistrationRequest to internal CreateUserCommand.
     */
    private CreateUserCommand mapToCreateUserCommand(StudentRegistrationRequest request) {
        // Convert gender string to enum
        Gender gender = null;
        if (request.gender() != null && !request.gender().isBlank()) {
            try {
                gender = Gender.valueOf(request.gender().toUpperCase());
            } catch (IllegalArgumentException e) {
                // If invalid gender, set to null - validation will handle it
                gender = null;
            }
        }
        
        return new CreateUserCommand(
            request.email(),
            request.username(),
            request.password(),
            request.displayName(),
            request.gradeLevel(),
            gender,
            request.avatarUrl()
        );
    }
}
