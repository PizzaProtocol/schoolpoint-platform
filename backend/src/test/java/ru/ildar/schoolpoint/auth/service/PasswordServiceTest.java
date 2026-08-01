package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PasswordServiceTest {

    @Mock private PasswordEncoderFacade encoderFacade;
    @Mock private PasswordWorkflowService workflow;

    private PasswordService passwordService;

    private void init() {
        passwordService = new PasswordService(encoderFacade, workflow);
    }

    @Test
    void createPasswordHash_delegatesToEncoderFacade() {
        init();
        when(encoderFacade.encode("raw")).thenReturn("hash");

        assertThat(passwordService.createPasswordHash("raw")).isEqualTo("hash");
    }

    @Test
    void matches_delegatesToEncoderFacade() {
        init();
        when(encoderFacade.matches("raw", "hash")).thenReturn(true);

        assertThat(passwordService.matches("raw", "hash")).isTrue();
    }

    @Test
    void validate_delegatesToWorkflow() {
        init();
        passwordService.validateUserPassword("raw");
        passwordService.validateAdminPassword("raw");

        verify(workflow).validateUserPassword("raw");
        verify(workflow).validateAdminPassword("raw");
    }

    @Test
    void changeScenarios_delegateToWorkflow() {
        init();
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        PasswordChangeActor actor = new PasswordChangeActor(1L, "user");

        passwordService.changePasswordByUser(user, "new", PasswordChangeReason.USER_CHANGE, actor);
        passwordService.adminResetPassword(user, "new", PasswordChangeReason.ADMIN_RESET, true, actor);
        passwordService.activatePassword(user, "new", actor);
        passwordService.requirePasswordChange(user, PasswordChangeReason.PASSWORD_ROTATED, actor);
        passwordService.markPasswordExpired(user, actor);

        verify(workflow).changePasswordByUser(user, "new", PasswordChangeReason.USER_CHANGE, actor);
        verify(workflow).adminResetPassword(user, "new", PasswordChangeReason.ADMIN_RESET, true, actor);
        verify(workflow).activatePassword(user, "new", actor);
        verify(workflow).requirePasswordChange(user, PasswordChangeReason.PASSWORD_ROTATED, actor);
        verify(workflow).markPasswordExpired(user, actor);
    }
}
