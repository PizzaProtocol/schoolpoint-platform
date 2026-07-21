package ru.ildar.schoolpoint.auth.annotation;

import java.lang.annotation.*;

/**
 * Marks a controller method parameter to be resolved as the currently
 * authenticated user.
 *
 * <p>Resolved by {@link ru.ildar.schoolpoint.auth.web.CurrentUserArgumentResolver} from the Spring Security
 * context. The parameter type must be {@link ru.ildar.schoolpoint.auth.model.CurrentUser}.
 */
@Target(ElementType.PARAMETER)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface CurrentUser {
}
