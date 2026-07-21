package ru.ildar.schoolpoint.user.identity;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import static org.assertj.core.api.Assertions.assertThat;

class InitialRoleResolverTest {

    private final InitialRoleResolver resolver = new InitialRoleResolver();

    @Test
    void everyUserCreationContextHasMapping() {
        // If this doesn't compile, a new UserCreationContext was added
        // without a corresponding InitialRoleResolver mapping.
        // This is by design — the resolver uses an exhaustive switch.
        for (UserCreationContext context : UserCreationContext.values()) {
            assertThat(resolver.resolveInitialRole(context))
                    .isNotNull();
        }
    }

    @Test
    void studentRegistrationResolvesToStudent() {
        assertThat(resolver.resolveInitialRole(UserCreationContext.STUDENT_REGISTRATION))
                .isEqualTo(RoleCode.STUDENT);
    }

    @Test
    void invitationTeacherResolvesToTeacher() {
        assertThat(resolver.resolveInitialRole(UserCreationContext.INVITATION_TEACHER))
                .isEqualTo(RoleCode.TEACHER);
    }

    @Test
    void invitationParentResolvesToParent() {
        assertThat(resolver.resolveInitialRole(UserCreationContext.INVITATION_PARENT))
                .isEqualTo(RoleCode.PARENT);
    }

    @Test
    void invitationAdminResolvesToAdministrator() {
        assertThat(resolver.resolveInitialRole(UserCreationContext.INVITATION_ADMIN))
                .isEqualTo(RoleCode.ADMINISTRATOR);
    }
}
