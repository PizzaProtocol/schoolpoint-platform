package ru.ildar.schoolpoint.grade.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;

@Component
@RequiredArgsConstructor
public class GradePermissionService {

    private final PermissionResolver permissionResolver;

    public boolean hasModerationPrivilege() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.STUDENT_GRADE_APPROVE,
                PermissionCode.STUDENT_GRADE_REJECT);
    }

}
