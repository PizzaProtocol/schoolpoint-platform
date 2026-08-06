package ru.ildar.schoolpoint.bootstrap;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Temporary debug endpoint for diagnosing 403 issues.
 * MUST be called with the same JWT that causes 403.
 * DO NOT commit to production.
 */
@Slf4j
@RestController
@RequestMapping("/api/debug")
public class SecurityDebugController {

    @GetMapping("/security")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> debugSecurity() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return ResponseEntity.ok(Map.of("error", "No authentication in SecurityContext"));
        }

        List<String> authorities = auth.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .sorted()
            .toList();

        Object principal = auth.getPrincipal();
        String principalClass = principal != null ? principal.getClass().getName() : "null";
        String principalValue = principal != null ? principal.toString() : "null";

        Map<String, Object> currentUserInfo = null;
        if (principal instanceof CurrentUser cu) {
            currentUserInfo = Map.of(
                "id", cu.userId(),
                "username", cu.username(),
                "mustChangePassword", cu.mustChangePassword()
            );
        }

        log.info("[DIAG_DEBUG] principalClass={}, authenticationClass={}, authenticated={}, authorityCount={}",
            principalClass, auth.getClass().getSimpleName(), auth.isAuthenticated(), authorities.size());
        log.info("[DIAG_DEBUG] authorities={}", authorities);

        return ResponseEntity.ok(Map.of(
            "principalClass", principalClass,
            "principal", principalValue,
            "authenticationClass", auth.getClass().getSimpleName(),
            "authenticated", auth.isAuthenticated(),
            "credentialsClass", auth.getCredentials() != null ? auth.getCredentials().getClass().getSimpleName() : "null",
            "authorities", authorities,
            "authorityCount", authorities.size(),
            "currentUser", currentUserInfo != null ? currentUserInfo : "not a CurrentUser instance"
        ));
    }

    @GetMapping("/compare-permissions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> comparePermissions() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return ResponseEntity.ok(Map.of("error", "No authentication in SecurityContext"));
        }

        Set<String> authorities = auth.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .collect(Collectors.toSet());

        Set<String> knownProgramPermissions = Set.of(
            "PROGRAM_VIEW", "PROGRAM_CREATE", "PROGRAM_EDIT", "PROGRAM_DELETE",
            "PROGRAM_ACTIVATE", "PROGRAM_DEACTIVATE", "PROGRAM_RESTORE",
            "CURRICULUM_GRADE_SUBJECT_VIEW", "CURRICULUM_GRADE_SUBJECT_EDIT"
        );

        Set<String> missing = new LinkedHashSet<>(knownProgramPermissions);
        missing.removeAll(authorities);

        Set<String> present = new LinkedHashSet<>(knownProgramPermissions);
        present.retainAll(authorities);

        log.info("[DIAG_COMPARE] Present program permissions: {}", present);
        log.info("[DIAG_COMPARE] Missing program permissions: {}", missing);

        return ResponseEntity.ok(Map.of(
            "present", present,
            "missing", missing,
            "totalAuthorities", authorities.size(),
            "allAuthorities", authorities.stream().sorted().toList()
        ));
    }

    @GetMapping("/test-program-view")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Map<String, Object> testProgramView() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        log.info("[DIAG_TEST] test-program-view called, authorities={}",
            auth != null ? auth.getAuthorities() : "null");
        return Map.of(
            "status", "OK",
            "message", "PROGRAM_VIEW check passed",
            "expectedPermission", PermissionCode.PROGRAM_VIEW
        );
    }
}
