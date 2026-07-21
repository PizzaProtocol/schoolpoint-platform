package ru.ildar.schoolpoint.authorization.annotation;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marker annotation for future method-level authorization.
 *
 * <p>Placeholder for RBAC Block 3 - Aspect-based authorization.
 * Usage (future): {@code @RequireRole("SYSTEM_ADMIN")}
 *
 * <p>No aspect implementation yet.
 */
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)
public @interface RequireRole {

    String[] value();
}
