package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.lang.reflect.Method;

/**
 * Validates that at least one of two String accessors on the bean is non-blank.
 *
 * <p>Reads accessors using JavaBean naming (e.g. {@code email} -&gt; {@code email()}
 * for records or {@code getEmail()} for classes). Falls back gracefully if a
 * field is absent (treated as blank), which keeps the validator usable across
 * heterogeneous DTOs.
 */
public class ValidIdentifierCombinationValidator
        implements ConstraintValidator<ValidIdentifierCombination, Object> {

    private String emailField;
    private String usernameField;

    @Override
    public void initialize(ValidIdentifierCombination constraint) {
        this.emailField = constraint.emailField();
        this.usernameField = constraint.usernameField();
    }

    @Override
    public boolean isValid(Object bean, ConstraintValidatorContext ctx) {
        if (bean == null) {
            return true;
        }
        String email = readString(bean, emailField);
        String username = readString(bean, usernameField);
        boolean hasEmail = email != null && !email.isBlank();
        boolean hasUsername = username != null && !username.isBlank();
        return hasEmail || hasUsername;
    }

    private static String readString(Object bean, String property) {
        Class<?> type = bean.getClass();

        // record-style accessor: property()
        try {
            Method m = type.getMethod(property);
            Object v = m.invoke(bean);
            return v == null ? null : v.toString();
        } catch (NoSuchMethodException ignored) {
            // fallthrough
        } catch (ReflectiveOperationException e) {
            return null;
        }

        // bean-style accessor: getProperty()
        String getter = "get" + Character.toUpperCase(property.charAt(0)) + property.substring(1);
        try {
            Method m = type.getMethod(getter);
            Object v = m.invoke(bean);
            return v == null ? null : v.toString();
        } catch (ReflectiveOperationException e) {
            return null;
        }
    }
}
