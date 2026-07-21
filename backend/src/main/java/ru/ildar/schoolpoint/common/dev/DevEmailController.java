package ru.ildar.schoolpoint.common.dev;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.developer.annotation.DevelopmentComponent;
import ru.ildar.schoolpoint.common.mail.EmailService;

/**
 * Dev-only endpoint to verify that the configured mail provider is
 * reachable and that the SMTP credentials in the {@code MAIL_PASSWORD}
 * env var are correct.
 *
 * <p>Active only for development environments
 * (when the {@code dev} or {@code local} Spring profile is enabled
 * and {@code schoolpoint.development.enabled=true}).
 * Production builds MUST NOT activate these profiles, which keeps
 * this endpoint off the attack surface.
 *
 * <p>Endpoint: {@code POST /api/dev/test-email}
 * <pre>
 *   { "email": "user@example.com" }
 * </pre>
 */
@Slf4j
@RestController
@RequestMapping("/api/dev")
@DevelopmentComponent
@RequiredArgsConstructor
public class DevEmailController {

    private final EmailService emailService;

    record TestEmailRequest(@NotBlank @Email String email) {}

    record TestEmailResponse(String status, String provider, String email) {}

    @PostMapping("/test-email")
    public ResponseEntity<TestEmailResponse> testEmail(@RequestBody @Valid TestEmailRequest request) {
        log.info("DEV_EMAIL_TEST: email={}", maskEmail(request.email()));
        try {
            emailService.send(
                    request.email(),
                    "SchoolPoint Test",
                    "<h1>Hello from SchoolPoint</h1>"
                            + "<p>This is a test email to verify the email infrastructure "
                            + "is working correctly.</p>"
                            + "<p>Provider is configured at startup and exercised here.</p>"
            );
            return ResponseEntity.ok(new TestEmailResponse("sent", null, request.email()));
        } catch (Exception e) {
            log.warn("DEV_EMAIL_TEST_FAILED: email={}, exceptionType={}, detail={}",
                    maskEmail(request.email()), e.getClass().getSimpleName(), e.getMessage());
            return ResponseEntity.status(502).body(
                    new TestEmailResponse("failed", e.getClass().getSimpleName(), request.email()));
        }
    }

    private static String maskEmail(String email) {
        if (email == null || email.isBlank()) {
            return "***";
        }
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) {
            return "***";
        }
        String localPart = email.substring(0, atIndex);
        String domain = email.substring(atIndex);
        if (localPart.length() <= 2) {
            return "***" + domain;
        }
        return localPart.charAt(0) + "***" + localPart.charAt(localPart.length() - 1) + domain;
    }
}
