package ru.ildar.schoolpoint.bootstrap;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Diagnostic controller for admin bootstrap state.
 *
 * <p>Provides read-only insight into the admin user for troubleshooting
 * bootstrap and authentication issues during development.
 *
 * <p>This endpoint is DISABLED by default and must be explicitly enabled
 * via the {@code app.admin.diagnostic-enabled=true} property.
 * NEVER enable this in production — it exposes internal system state.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/admin/diagnostic")
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.admin.diagnostic-enabled", havingValue = "true", matchIfMissing = false)
public class AdminDiagnosticController {

    private final UserRepository userRepository;

    @GetMapping("/admin-state")
    public ResponseEntity<AdminDiagnosticResponse> getAdminState() {
        UserEntity admin = userRepository.findNonDeletedByUsername("admin").orElse(null);

        if (admin == null) {
            return ResponseEntity.ok(new AdminDiagnosticResponse(false, null, null, null, false));
        }

        return ResponseEntity.ok(new AdminDiagnosticResponse(
            true,
            admin.getStatus().name(),
            admin.getRole() != null ? admin.getRole().getCode().name() : null,
            admin.getRole() != null ? admin.getRole().getId() : null,
            admin.getRole() != null && admin.getRole().getCode() == RoleCode.SYSTEM_ADMIN
        ));
    }

    /**
     * Diagnostic response representing the admin user's bootstrap state.
     *
     * @param found             whether an admin user was found
     * @param status            the admin's account status
     * @param roleCode          the admin's role code (e.g. SYSTEM_ADMIN)
     * @param roleId            the internal role identifier
     * @param hasSystemAdminRole whether the admin has the SYSTEM_ADMIN role
     */
    public record AdminDiagnosticResponse(
        boolean found,
        String status,
        String roleCode,
        Long roleId,
        boolean hasSystemAdminRole
    ) {
    }
}
