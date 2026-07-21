package ru.ildar.schoolpoint.user.identity;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

/**
 * Ensures every InvitationType has a corresponding UserCreationContext mapping.
 *
 * <p>If this test fails, a new InvitationType was added but the mapping
 * in InvitationService.mapInvitationTypeToCreationContext() was not updated.
 * The global role will NOT be assigned correctly for the new invitation type.
 */
class InvitationTypeMappingCompletenessTest {

    /**
     * Duplicates the mapping logic from InvitationService.mapInvitationTypeToCreationContext()
     * to catch missing mappings at compile/test time.
     */
    private UserCreationContext map(InvitationType type) {
        return switch (type) {
            case TEACHER -> UserCreationContext.INVITATION_TEACHER;
            case PARENT -> UserCreationContext.INVITATION_PARENT;
            case ADMIN -> UserCreationContext.INVITATION_ADMIN;
        };
    }

    @Test
    void everyInvitationTypeHasCreationContextMapping() {
        for (InvitationType type : InvitationType.values()) {
            assertDoesNotThrow(() -> map(type),
                "InvitationType " + type + " is missing a UserCreationContext mapping"
            );
        }
    }
}
