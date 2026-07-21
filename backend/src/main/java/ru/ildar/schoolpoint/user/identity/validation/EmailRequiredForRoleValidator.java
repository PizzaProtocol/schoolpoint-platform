package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import java.lang.reflect.Method;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Validates that an email address is present when the user's role requires it.
 *
 * <p>The email requirement policy is defined in {@link RoleCode#requiresEmail()}.
 * This validator does <b>not</b> check for null/blank role — that is the
 * responsibility of {@link jakarta.validation.constraints.NotNull} on the
 * role field itself.
 *
 * <p>Unknown role values produce a validation violation. Configuration errors
 * (e.g., a misspelled field name) throw {@link IllegalStateException} to
 * fail fast during development.
 *
 * <p>The role field may be either a {@link String} (role code name) or a
 * {@link RoleCode} enum value — both are handled transparently.
 */
public class EmailRequiredForRoleValidator implements ConstraintValidator<EmailRequiredForRole, Object> {

    private String emailField;
    private String roleField;

    private static final ConcurrentMap<Class<?>, ConcurrentMap<String, Method>> METHOD_CACHE =
        new ConcurrentHashMap<>();

    @Override
    public void initialize(EmailRequiredForRole constraint) {
        this.emailField = constraint.emailField();
        this.roleField = constraint.roleField();
    }

    @Override
    public boolean isValid(Object bean, ConstraintValidatorContext ctx) {
        if (bean == null) {
            return true;
        }

        String email = readString(bean, emailField);
        Object rawRole = readValue(bean, roleField);

        if (rawRole == null) {
            return true;
        }

        if (rawRole instanceof String roleStr && roleStr.isBlank()) {
            return true;
        }

        RoleCode role = resolveRole(rawRole);
        if (role == null) {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("Unknown role: " + rawRole.toString().trim())
                .addPropertyNode(roleField)
                .addConstraintViolation();
            return false;
        }

        if (!role.requiresEmail()) {
            return true;
        }

        if (email == null || email.isBlank()) {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("Email is required for " + role.name())
                .addPropertyNode(emailField)
                .addConstraintViolation();
            return false;
        }

        return true;
    }

    private static RoleCode resolveRole(Object rawRole) {
        if (rawRole instanceof RoleCode role) {
            return role;
        }
        if (rawRole instanceof String roleName) {
            try {
                return RoleCode.valueOf(roleName.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                return null;
            }
        }
        throw new IllegalStateException(
            "Role field must be a String or RoleCode, but got " + rawRole.getClass().getName()
        );
    }

    private static String readString(Object bean, String property) {
        Object value = readValue(bean, property);
        if (value == null) {
            return null;
        }
        if (value instanceof String s) {
            return s;
        }
        throw new IllegalStateException(
            "Email field must be a String, but got " + value.getClass().getName()
        );
    }

    private static Object readValue(Object bean, String property) {
        Class<?> type = bean.getClass();
        ConcurrentMap<String, Method> classCache = METHOD_CACHE
            .computeIfAbsent(type, k -> new ConcurrentHashMap<>());

        Method method = classCache.computeIfAbsent(property, p -> resolveMethod(type, p));

        try {
            return method.invoke(bean);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(
                "Failed to read property '" + property + "' from " + type.getName(), e
            );
        }
    }

    private static Method resolveMethod(Class<?> type, String property) {
        try {
            return type.getMethod(property);
        } catch (NoSuchMethodException e) {
            // fall through
        }
        String getter = "get" + Character.toUpperCase(property.charAt(0)) + property.substring(1);
        try {
            return type.getMethod(getter);
        } catch (NoSuchMethodException e) {
            throw new IllegalStateException(
                "Cannot find property '" + property + "' or '" + getter + "' on " + type.getName()
            );
        }
    }
}