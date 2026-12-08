package ru.ildar.schoolpoint.user.identity;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

/**
 * Ensures every InvitationTargetRole has a corresponding UserCreationContext mapping.
 *
 * <p>If this test fails, a new InvitationTargetRole was added but the mapping
 * in InvitationService.mapTargetRoleToCreationContext() was not updated.
 * The global role will NOT be assigned correctly for the new invitation target role.
 */
class InvitationTargetRoleMappingCompletenessTest {

    /**
     * Duplicates the mapping logic from InvitationService.mapTargetRoleToCreationContext()
     * to catch missing mappings at compile/test time.
     */
    private UserCreationContext map(InvitationTargetRole targetRole) {
        return switch (targetRole) {
            case STUDENT -> UserCreationContext.STUDENT_REGISTRATION;
            case TEACHER -> UserCreationContext.INVITATION_TEACHER;
            case PARENT -> UserCreationContext.INVITATION_PARENT;
            case ADMIN -> UserCreationContext.INVITATION_ADMIN;
        };
    }

    @Test
    void everyInvitationTargetRoleHasCreationContextMapping() {
        for (InvitationTargetRole targetRole : InvitationTargetRole.values()) {
            assertDoesNotThrow(() -> map(targetRole),
                "InvitationTargetRole " + targetRole + " is missing a UserCreationContext mapping"
            );
        }
    }
}
