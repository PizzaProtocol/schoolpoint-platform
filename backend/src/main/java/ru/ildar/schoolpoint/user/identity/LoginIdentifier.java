package ru.ildar.schoolpoint.user.identity;

/**
 * A normalized, classified and format-validated authentication identifier.
 *
 * <p>The {@code value} is always normalized (trimmed, lowercased with
 * {@link java.util.Locale#ROOT}). The {@code type} field captures the
 * classification produced by {@link LoginIdentifierResolver}.
 */
public record LoginIdentifier(IdentityType type, String value) {

    public boolean isEmail() {
        return type == IdentityType.EMAIL;
    }

    public boolean isUsername() {
        return type == IdentityType.USERNAME;
    }
}
