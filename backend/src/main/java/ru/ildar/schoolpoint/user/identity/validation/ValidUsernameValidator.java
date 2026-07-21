package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import ru.ildar.schoolpoint.user.identity.UserIdentityNormalizer;

public class ValidUsernameValidator implements ConstraintValidator<ValidUsername, String> {

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // presence is enforced elsewhere
        }
        try {
            UserIdentityNormalizer.normalizeUsername(value);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
