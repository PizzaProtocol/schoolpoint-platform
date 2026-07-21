package ru.ildar.schoolpoint.user.identity;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

@Component
public class InitialRoleResolver {

    public RoleCode resolveInitialRole(UserCreationContext context) {
        return switch (context) {
            case STUDENT_REGISTRATION -> RoleCode.STUDENT;
            case INVITATION_TEACHER -> RoleCode.TEACHER;
            case INVITATION_PARENT -> RoleCode.PARENT;
            case INVITATION_ADMIN -> RoleCode.ADMINISTRATOR;
        };
    }
}
