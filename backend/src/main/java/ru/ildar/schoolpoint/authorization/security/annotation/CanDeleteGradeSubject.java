package ru.ildar.schoolpoint.authorization.security.annotation;

import org.springframework.security.access.prepost.PreAuthorize;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)
@Documented
@PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_DELETE)")
public @interface CanDeleteGradeSubject {
}
