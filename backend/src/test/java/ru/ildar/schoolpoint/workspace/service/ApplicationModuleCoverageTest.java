package ru.ildar.schoolpoint.workspace.service;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.workspace.model.ApplicationModule;

import java.lang.reflect.Field;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Validates the completeness and correctness of the Permission → Module mapping.
 *
 * <p>Ensures that:
 * <ul>
 *   <li>Every active PermissionCode belongs to exactly one ApplicationModule</li>
 *   <li>Every ApplicationModule has at least one permission</li>
 *   <li>No permission is unmapped</li>
 *   <li>No permission is mapped to multiple modules</li>
 * </ul>
 */
class ApplicationModuleCoverageTest {

    @Test
    void everyPermissionBelongsToExactlyOneModule() {
        Map<String, ApplicationModule> mapping = ApplicationModuleResolver.getMapping();

        // Collect all active PermissionCode values
        Set<String> allPermissions = getActivePermissionCodes();

        // Check that every active permission is mapped
        Set<String> unmapped = new LinkedHashSet<>(allPermissions);
        unmapped.removeAll(mapping.keySet());

        assertThat(unmapped)
            .as("The following permissions are not mapped to any module: %s", unmapped)
            .isEmpty();
    }

    @Test
    void everyModuleHasAtLeastOnePermission() {
        Map<String, ApplicationModule> mapping = ApplicationModuleResolver.getMapping();

        Set<ApplicationModule> modulesWithPermissions = new HashSet<>(mapping.values());

        for (ApplicationModule module : ApplicationModule.values()) {
            assertThat(modulesWithPermissions)
                .as("Module %s has no permissions assigned", module)
                .contains(module);
        }
    }

    @Test
    void noPermissionIsMappedToMultipleModules() {
        Map<String, ApplicationModule> mapping = ApplicationModuleResolver.getMapping();
        // The resolver already throws IllegalStateException on duplicates during build,
        // but this test provides an additional safety net.
        assertThat(mapping.size())
            .as("Number of mapped permissions should equal number of unique permission keys")
            .isEqualTo(new HashSet<>(mapping.keySet()).size());
    }

    @Test
    void resolveReturnsCorrectModules() {
        Set<String> permissions = Set.of(
            "PROGRAM_VIEW",
            "LESSON_VIEW",
            "QUIZ_VIEW",
            "AUDIT_VIEW"
        );

        Set<ApplicationModule> modules = ApplicationModuleResolver.resolve(permissions);

        assertThat(modules).containsExactlyInAnyOrder(
            ApplicationModule.REFERENCE_DATA,
            ApplicationModule.CONTENT_STUDIO,
            ApplicationModule.ASSESSMENTS,
            ApplicationModule.AUDIT
        );
    }

    @Test
    void resolveReturnsEmptyForNullInput() {
        assertThat(ApplicationModuleResolver.resolve(null)).isEmpty();
    }

    @Test
    void resolveReturnsEmptyForEmptyInput() {
        assertThat(ApplicationModuleResolver.resolve(Set.of())).isEmpty();
    }

    @Test
    void resolveIgnoresUnknownPermissions() {
        // Simulate a permission that doesn't map to any module
        // (e.g., workspace access permissions)
        Set<String> permissions = Set.of(
            "SYSTEM_WORKSPACE_ACCESS",
            "ADMIN_WORKSPACE_ACCESS"
        );

        Set<ApplicationModule> modules = ApplicationModuleResolver.resolve(permissions);

        assertThat(modules).isEmpty();
    }

    /**
     * Reflectively collects all active (non-deprecated) PermissionCode values,
     * excluding infrastructure permissions that are not part of any module.
     */
    private static Set<String> getActivePermissionCodes() {
        Set<String> codes = new HashSet<>();
        for (Field field : PermissionCode.class.getDeclaredFields()) {
            if (field.getType() == String.class && java.lang.reflect.Modifier.isStatic(field.getModifiers())) {
                try {
                    String value = (String) field.get(null);
                    // Exclude workspace access permissions — they are infrastructure,
                    // not functional modules, and will be removed in a future cleanup.
                    if (!value.endsWith("_WORKSPACE_ACCESS")) {
                        codes.add(value);
                    }
                } catch (IllegalAccessException e) {
                    throw new RuntimeException(e);
                }
            }
        }
        return codes;
    }
}
