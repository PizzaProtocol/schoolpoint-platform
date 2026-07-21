package ru.ildar.schoolpoint.audit.annotation;

import java.lang.annotation.*;

/**
 * Аннотация для исключения поля из аудита.
 *
 * <p>Поля, помеченные этой аннотацией, не попадают:
 * <ul>
 *   <li>сравнения before/after (через JaVers Diff Engine)</li>
 *   <li>снепшота сущности</li>
 * </ul>
 *
 * <p>Применяется к полям сущности:
 * <pre>{@code
 * @AuditIgnore
 * private String passwordHash;
 * }</pre>
 */
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface AuditIgnore {
}
