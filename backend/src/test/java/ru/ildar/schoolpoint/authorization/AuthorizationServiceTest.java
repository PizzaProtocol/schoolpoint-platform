package ru.ildar.schoolpoint.authorization;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.service.AuthorizationService;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
public class AuthorizationServiceTest {

    @Autowired
    private AuthorizationService authorizationService;

    private Authentication createAuth(Long userId, String... authorities) {
        CurrentUser currentUser = new CurrentUser(userId, "test", false);
        return new UsernamePasswordAuthenticationToken(
                currentUser,
                null,
                java.util.Arrays.stream(authorities)
                        .map(SimpleGrantedAuthority::new)
                        .toList()
        );
    }

    // ========== OWNERSHIP AUTHORIZATION TESTS ==========

    @Test
    void ownershipBypass_canAccessOtherResources() {
        Authentication admin = createAuth(1L, "OWNERSHIP_BYPASS");

        assertDoesNotThrow(() -> authorizationService.requireOwnership(admin, 999L));
    }

    @Test
    void user_cannotAccessOtherResources() {
        Authentication user = createAuth(2L);
        Long otherUserId = 999L;

        AccessDeniedException exception = assertThrows(
                AccessDeniedException.class,
                () -> authorizationService.requireOwnership(user, otherUserId)
        );

        assertEquals("ACCESS_DENIED", exception.getCode());
    }

    @Test
    void user_canAccessOwnResources() {
        Authentication user = createAuth(2L);

        assertDoesNotThrow(() -> authorizationService.requireOwnership(user, 2L));
    }

    // ========== PERMISSION AUTHORIZATION TESTS ==========

    @Test
    void requirePermission_allowsCorrectPermission() {
        Authentication teacher = createAuth(2L, "COURSE_CREATE");

        assertDoesNotThrow(() -> authorizationService.requirePermission(teacher, "COURSE_CREATE"));
    }

    @Test
    void requirePermission_rejectsMissingPermission() {
        Authentication student = createAuth(3L, "GRADE_SELF");

        AccessDeniedException exception = assertThrows(
                AccessDeniedException.class,
                () -> authorizationService.requirePermission(student, "COURSE_CREATE")
        );

        assertEquals("ACCESS_DENIED", exception.getCode());
    }

    @Test
    void hasAuthority_checksAuthorities() {
        Authentication admin = createAuth(1L, "USER_MANAGE", "AUDIT_READ");

        assertTrue(authorizationService.hasAuthority(admin, "USER_MANAGE"));
        assertTrue(authorizationService.hasAuthority(admin, "AUDIT_READ"));
        assertFalse(authorizationService.hasAuthority(admin, "COURSE_CREATE"));
    }
}