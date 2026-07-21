package ru.ildar.schoolpoint.preference.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.Set;
import java.util.TimeZone;

/**
 * Validates that a string is a valid IANA timezone identifier.
 */
public class TimezoneValidator implements ConstraintValidator<ValidTimezone, String> {

    private static final Set<String> INVALID_ZONES = Set.of(
            "GMT", "UTC", "EST", "EDT", "CST", "CDT", "MST", "MDT", "PST", "PDT"
    );

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // @NotBlank handles emptiness
        }
        try {
            TimeZone tz = TimeZone.getTimeZone(value);
            // getTimeZone returns GMT for invalid IDs, so we need to check
            if (tz.getID().equals("GMT") && !value.equals("GMT")) {
                return false;
            }
            // Reject common non-IANA abbreviations
            if (INVALID_ZONES.contains(value.toUpperCase())) {
                return false;
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
