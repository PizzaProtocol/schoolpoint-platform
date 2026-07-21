package ru.ildar.schoolpoint.user.identity;

/**
 * Classification of an authentication identifier.
 *
 * <p>Used by {@link LoginIdentifierResolver} to make identifier classification
 * explicit instead of relying on fragile heuristics like {@code contains("@")}.
 *
 * <p>{@code FUTURE_PHONE} is reserved for future phone-based authentication and
 * is not currently routed to any repository accessor; resolvers that encounter
 * it should reject it until phone auth is wired up end-to-end.
 */
public enum IdentityType {
    EMAIL,
    USERNAME,
    FUTURE_PHONE
}
