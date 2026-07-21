package ru.ildar.schoolpoint.grade.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.grade.model.GradeRole;
import ru.ildar.schoolpoint.user.repository.ParentProfileRepository;

@Component
public class GradeRoleResolver {

    private final PermissionResolver permissionResolver;
    private final ParentProfileRepository parentProfileRepository;

    public GradeRoleResolver(PermissionResolver permissionResolver,
                             ParentProfileRepository parentProfileRepository) {
        this.permissionResolver = permissionResolver;
        this.parentProfileRepository = parentProfileRepository;
    }

    public GradeRole resolve(CurrentUser currentUser) {
        if (permissionResolver.hasAnyPermission(
                PermissionCode.STUDENT_GRADE_APPROVE, PermissionCode.STUDENT_GRADE_REJECT)) {
            return GradeRole.ADMIN;
        }
        if (permissionResolver.hasAnyPermission(
                PermissionCode.STUDENT_GRADE_CREATE, PermissionCode.STUDENT_GRADE_EDIT)) {
            return GradeRole.TEACHER;
        }
        if (parentProfileRepository.existsById(currentUser.userId())) {
            return GradeRole.PARENT;
        }
        return GradeRole.STUDENT;
    }
}
