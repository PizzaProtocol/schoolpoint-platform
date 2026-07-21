package ru.ildar.schoolpoint.authorization;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies migration V15 has added the {@code assignable} column and
 * marked WORKSPACE permissions as non-assignable.
 */
class V15PermissionsAssignableIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private PermissionRepository permissionRepository;

    @Test
    void assignableColumnExistsAndDefaultsAreCorrect() {
        // Every permission row must now carry an assignable flag.
        var permissions = permissionRepository.findByActiveTrue();
        assertFalse(permissions.isEmpty(), "Test fixture must include active permissions");

        // WORKSPACE permissions are marked as non-assignable by V15.
        Set<String> workspaceCodes = permissions.stream()
            .filter(p -> p.getCategory().name().equals("WORKSPACE"))
            .map(p -> p.getCode())
            .collect(Collectors.toSet());
        assertFalse(workspaceCodes.isEmpty(), "Test fixture must include WORKSPACE permissions");

        for (var p : permissions) {
            if (workspaceCodes.contains(p.getCode())) {
                assertFalse(p.isAssignable(),
                    "WORKSPACE permission " + p.getCode() + " must be non-assignable");
            } else {
                assertTrue(p.isAssignable(),
                    "Non-WORKSPACE permission " + p.getCode() + " must be assignable");
            }
        }
    }
}
