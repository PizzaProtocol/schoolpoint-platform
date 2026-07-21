package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import ru.ildar.schoolpoint.user.identity.UserIdentityNormalizer;

public class ValidEmailIfPresentValidator implements ConstraintValidator<ValidEmailIfPresent, String> {

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // optional; presence is enforced elsewhere
        }
        try {
            UserIdentityNormalizer.normalizeEmail(value);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
