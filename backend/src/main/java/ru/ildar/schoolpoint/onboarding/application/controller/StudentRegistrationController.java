package ru.ildar.schoolpoint.onboarding.application.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.identity.application.dto.response.UserResponse;
import ru.ildar.schoolpoint.onboarding.application.dto.StudentRegistrationRequest;
import ru.ildar.schoolpoint.onboarding.application.service.StudentRegistrationService;

/**
 * Student registration controller.
 * 
 * <p>CRITICAL: This is the ONLY public self-registration endpoint.
 * 
 * <p>Privileged roles (TEACHER, PARENT, ADMIN) CANNOT self-register.
 * They MUST go through invitation-based onboarding.
 * 
 * <p>Role assignment:
 * - NEVER from request body
 * - Always hardcoded to STUDENT
 * - Assigned via Membership in default organization
 * 
 * <p>This controller is a thin facade that delegates to StudentRegistrationService.
 * All business logic is in the application service layer.
 */
@RestController
@RequestMapping("/api/v1/onboarding/students")
@RequiredArgsConstructor
public class StudentRegistrationController {

    private final StudentRegistrationService studentRegistrationService;

    /**
     * Student self-registration endpoint.
     * 
     * <p>Public endpoint for student registration only.
     * 
     * <p>CRITICAL: Role is NOT in request body.
     * Role is hardcoded to STUDENT and assigned via membership.
     * 
     * <p>This prevents privilege escalation vulnerability.
     */
    @PostMapping("/register")
    public ResponseEntity<UserResponse> registerStudent(@Valid @RequestBody StudentRegistrationRequest request) {
        UserResponse response = studentRegistrationService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
