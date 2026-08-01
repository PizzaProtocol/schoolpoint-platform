package ru.ildar.schoolpoint.user.identity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.auth.service.PasswordExpirationPolicy;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.identity.application.dto.command.CreateUserCommand;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.identity.LoginIdentifierResolver;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.UserCreator;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

@ExtendWith(MockitoExtension.class)
class IdentityServiceCreateUserRoleFailFastTest {
    @Mock private UserRepository userRepository;
    @Mock private UserCreator userCreator;
    @Mock private PasswordService passwordService;
    @Mock private InitialRoleResolver initialRoleResolver;
    private IdentityService identityService;

    @BeforeEach
    void setUp() {
        identityService = new IdentityService(
            mock(JwtService.class),
            userRepository,
            passwordService,
            mock(ru.ildar.schoolpoint.auth.service.PasswordExpirationPolicy.class),
            mock(LoginIdentifierResolver.class),
            mock(ApplicationEventPublisher.class),
            mock(Audit.class),
            initialRoleResolver,
            userCreator,
            mock(ru.ildar.schoolpoint.common.mail.EmailService.class),
            mock(ru.ildar.schoolpoint.common.mail.EmailTemplateService.class),
            mock(ru.ildar.schoolpoint.common.mail.MailProperties.class),
            mock(java.time.Clock.class),
            mock(ru.ildar.schoolpoint.authorization.permission.service.PermissionService.class),
            mock(ru.ildar.schoolpoint.identity.application.service.IdentityAssembler.class),
            mock(ru.ildar.schoolpoint.user.identity.UserIdentityValidator.class)
        );
    }

    private CreateUserCommand createCommand() {
        return new CreateUserCommand(
            "test@test.com", "testuser", "password123", "Test User",
            null, null, null
        );
    }

    @Test
    void throwsExceptionWhenStudentRoleMissingFromDatabase() {
        given(initialRoleResolver.resolveInitialRole(UserCreationContext.STUDENT_REGISTRATION))
            .willReturn(RoleCode.STUDENT);
        given(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.STUDENT)))
            .willThrow(new BusinessException("Required role STUDENT is missing from the database"));
        CreateUserCommand command = createCommand();
        assertThatThrownBy(() ->
            identityService.createUser(command, UserCreationContext.STUDENT_REGISTRATION)
        )
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("STUDENT");
    }

    @Test
    void throwsExceptionWhenTeacherRoleMissingFromDatabase() {
        given(initialRoleResolver.resolveInitialRole(UserCreationContext.INVITATION_TEACHER))
            .willReturn(RoleCode.TEACHER);
        given(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.TEACHER)))
            .willThrow(new BusinessException("Required role TEACHER is missing from the database"));
        CreateUserCommand command = createCommand();
        assertThatThrownBy(() ->
            identityService.createUser(command, UserCreationContext.INVITATION_TEACHER)
        )
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("TEACHER");
    }

    @Test
    void throwsExceptionWhenParentRoleMissingFromDatabase() {
        given(initialRoleResolver.resolveInitialRole(UserCreationContext.INVITATION_PARENT))
            .willReturn(RoleCode.PARENT);
        given(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.PARENT)))
            .willThrow(new BusinessException("Required role PARENT is missing from the database"));
        CreateUserCommand command = createCommand();
        assertThatThrownBy(() ->
            identityService.createUser(command, UserCreationContext.INVITATION_PARENT)
        )
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("PARENT");
    }

    @Test
    void throwsExceptionWhenAdministratorRoleMissingFromDatabase() {
        given(initialRoleResolver.resolveInitialRole(UserCreationContext.INVITATION_ADMIN))
            .willReturn(RoleCode.ADMINISTRATOR);
        given(userCreator.create(any(UserCreationSpec.class), any(UserCreationPolicy.class), eq(RoleCode.ADMINISTRATOR)))
            .willThrow(new BusinessException("Required role ADMINISTRATOR is missing from the database"));
        CreateUserCommand command = createCommand();
        assertThatThrownBy(() ->
            identityService.createUser(command, UserCreationContext.INVITATION_ADMIN)
        )
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("ADMINISTRATOR");
    }
}
