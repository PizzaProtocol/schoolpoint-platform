package ru.ildar.schoolpoint.grade.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.ForbiddenException;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;
import ru.ildar.schoolpoint.grade.entity.GradeEntity;
import ru.ildar.schoolpoint.user.entity.ParentProfile;
import ru.ildar.schoolpoint.user.entity.StudentProfile;
import ru.ildar.schoolpoint.user.entity.UserEntity;

@Component
public class GradeAccessValidator {

    public void validateCanCreateGrade(UserEntity currentUser, StudentProfile student, CourseEntity course) {
        if (currentUser.getRole() == null) {
            throw new ForbiddenException("User role cannot create grades");
        }
        switch (currentUser.getRole().getCode()) {
            case TEACHER -> {
                if (!course.getTeacher().getId().equals(currentUser.getId())) {
                    throw new ForbiddenException("Teacher can only grade their own courses");
                }
            }
            case PARENT -> {
                ParentProfile parent = student.getParent();
                if (parent == null || !parent.getUser().getId().equals(currentUser.getId())) {
                    throw new ForbiddenException("Parent can only suggest grades for their own children");
                }
            }
            case STUDENT -> {
                if (!student.getUser().getId().equals(currentUser.getId())) {
                    throw new ForbiddenException("Student can only suggest grades for themselves");
                }
            }
            default -> throw new ForbiddenException("User role cannot create grades");
        }
    }

    public void validateCanModerateGrade(GradeEntity grade, UserEntity user) {
        if (user.getRole() == null) {
            throw new ForbiddenException("User role cannot moderate grades");
        }
        switch (user.getRole().getCode()) {
            case TEACHER -> {
                if (!grade.getCourse().getTeacher().getId().equals(user.getId())) {
                    throw new ForbiddenException("Teacher can only moderate grades in their own courses");
                }
            }
            case PARENT -> {
                ParentProfile parent = grade.getStudent().getParent();
                if (parent == null || !parent.getUser().getId().equals(user.getId())) {
                    throw new ForbiddenException("Parent can only moderate grades for their own children");
                }
            }
            default -> throw new ForbiddenException("User role cannot moderate grades");
        }
    }
}