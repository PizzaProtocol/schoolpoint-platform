package ru.ildar.schoolpoint.authorization.security.model;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RoleCodeTest {

    @Test
    void containsAllRequiredRoles() {
        assertThat(RoleCode.values())
            .containsExactlyInAnyOrder(
                RoleCode.SYSTEM_ADMIN,
                RoleCode.ADMINISTRATOR,
                RoleCode.CONTENT_MANAGER,
                RoleCode.TEACHER,
                RoleCode.STUDENT,
                RoleCode.PARENT
            );
    }

    @Test
    void administratorRequiresEmail() {
        assertThat(RoleCode.ADMINISTRATOR.requiresEmail()).isTrue();
    }
}
