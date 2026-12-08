package ru.ildar.schoolpoint.onboarding.application.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.lang.reflect.Method;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Validates the contextual expiration rules for invitations based on their type.
 * 
 * <p>Rules:
 * - TRIAL: trialDurationDays is required, must be integer 1-90
 * - REGISTRATION: trialDurationDays must be null
 * 
 * <p>Email requirement (validated in service, not here):
 * - PERSONAL: email required
 * - GROUP: email optional
 */
public class ValidInvitationExpirationValidator implements ConstraintValidator<ValidInvitationExpiration, Object> {

    private String invitationTypeField;
    private String trialDurationDaysField;

    private static final ConcurrentMap<Class<?>, ConcurrentMap<String, Method>> METHOD_CACHE =
        new ConcurrentHashMap<>();

    @Override
    public void initialize(ValidInvitationExpiration constraint) {
        this.invitationTypeField = constraint.invitationTypeField();
        this.trialDurationDaysField = constraint.trialDurationDaysField();
    }

    @Override
    public boolean isValid(Object bean, ConstraintValidatorContext ctx) {
        if (bean == null) {
            return true;
        }

        Object rawType = readValue(bean, invitationTypeField);
        Object rawTrialDurationDays = readValue(bean, trialDurationDaysField);

        if (rawType == null) {
            // Type is not set - let @NotNull handle it
            return true;
        }

        InvitationType type;
        if (rawType instanceof InvitationType t) {
            type = t;
        } else if (rawType instanceof String s) {
            try {
                type = InvitationType.valueOf(s.trim().toUpperCase());
            } catch (IllegalArgumentException e) {
                ctx.disableDefaultConstraintViolation();
                ctx.buildConstraintViolationWithTemplate("Unknown invitation type: " + s)
                    .addPropertyNode(invitationTypeField)
                    .addConstraintViolation();
                return false;
            }
        } else {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("Invitation type must be a String or InvitationType enum")
                .addPropertyNode(invitationTypeField)
                .addConstraintViolation();
            return false;
        }

        // Validate based on type
        return switch (type) {
            case TRIAL -> validateTrialDuration(rawTrialDurationDays, ctx);
            case REGISTRATION -> validateRegistrationDuration(rawTrialDurationDays, ctx);
        };
    }

    private boolean validateTrialDuration(Object trialDurationDays, ConstraintValidatorContext ctx) {
        if (trialDurationDays == null) {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("trialDurationDays is required for TRIAL invitations")
                .addPropertyNode(trialDurationDaysField)
                .addConstraintViolation();
            return false;
        }

        Integer days;
        if (trialDurationDays instanceof Integer i) {
            days = i;
        } else if (trialDurationDays instanceof String s) {
            try {
                days = Integer.valueOf(s.trim());
            } catch (NumberFormatException e) {
                ctx.disableDefaultConstraintViolation();
                ctx.buildConstraintViolationWithTemplate("trialDurationDays must be an integer")
                    .addPropertyNode(trialDurationDaysField)
                    .addConstraintViolation();
                return false;
            }
        } else if (trialDurationDays instanceof Number n) {
            // Reject non-integer numbers (doubles, etc.)
            if (n instanceof Double || n instanceof Float) {
                ctx.disableDefaultConstraintViolation();
                ctx.buildConstraintViolationWithTemplate("trialDurationDays must be an integer")
                    .addPropertyNode(trialDurationDaysField)
                    .addConstraintViolation();
                return false;
            }
            days = n.intValue();
            // Check if the original number was actually an integer
            if (n.doubleValue() != days) {
                ctx.disableDefaultConstraintViolation();
                ctx.buildConstraintViolationWithTemplate("trialDurationDays must be an integer")
                    .addPropertyNode(trialDurationDaysField)
                    .addConstraintViolation();
                return false;
            }
        } else {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("trialDurationDays must be an integer")
                .addPropertyNode(trialDurationDaysField)
                .addConstraintViolation();
            return false;
        }

        if (days < 1 || days > 90) {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("trialDurationDays must be between 1 and 90 for TRIAL invitations")
                .addPropertyNode(trialDurationDaysField)
                .addConstraintViolation();
            return false;
        }

        return true;
    }

    private boolean validateRegistrationDuration(Object trialDurationDays, ConstraintValidatorContext ctx) {
        if (trialDurationDays != null) {
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate("trialDurationDays must be null for REGISTRATION invitations")
                .addPropertyNode(trialDurationDaysField)
                .addConstraintViolation();
            return false;
        }
        return true;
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
