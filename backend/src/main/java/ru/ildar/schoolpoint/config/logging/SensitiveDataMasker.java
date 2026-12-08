package ru.ildar.schoolpoint.config.logging;

import java.util.regex.Pattern;

/**
 * Utility for masking sensitive data in log messages.
 *
 * Usage in service code:
 * <pre>
 * log.atInfo()
 *     .addKeyValue("email", SensitiveDataMasker.maskEmail(user.getEmail()))
 *     .log("User created");
 * </pre>
 *
 * Automatic masking via {@link MaskingMessageConverter} in logback-spring.xml.
 * Path-based invitation token masking is applied at the MDC source in
 * {@link RequestContextEnricher#sanitizeUri(String)}.
 */
public final class SensitiveDataMasker {

    private static final Pattern EMAIL_PATTERN =
        Pattern.compile("(\\w{1,3})\\w*@(\\w+\\.\\w+)");

    private static final Pattern PHONE_PATTERN =
        Pattern.compile("(\\+?\\d{1,3})?\\d{4}(\\d{4})");

    private static final Pattern BEARER_PATTERN =
        Pattern.compile("(Bearer\\s+)[A-Za-z0-9._\\-]{20,}");

    private static final Pattern JWT_PATTERN =
        Pattern.compile("(eyJ[A-Za-z0-9._\\-]{20,})\\.([A-Za-z0-9._\\-]{20,})\\.([A-Za-z0-9._\\-]{20,})");

    private static final Pattern PASSWORD_kv =
        Pattern.compile("(password\\s*=\\s*)\\S+", Pattern.CASE_INSENSITIVE);

    private static final Pattern TOKEN_kv =
        Pattern.compile("(token\\s*=\\s*)\\S+", Pattern.CASE_INSENSITIVE);

    /**
     * Matches an invitation token (32 alphanumeric chars) appearing as a path segment
     * after {@code /invitations/}. Example: {@code /api/v1/onboarding/invitations/Abc123.../accept}
     * The token segment itself is replaced with {@code [REDACTED]}.
     */
    private static final Pattern INVITATION_TOKEN_PATH_PATTERN =
        Pattern.compile("(/invitations/)[A-Za-z0-9]{32}(?=/|$)");

    private SensitiveDataMasker() {}

    /**
     * Masks email: "john.doe@example.com" → "j***@example.com"
     */
    public static String maskEmail(String email) {
        if (email == null || email.isBlank()) return email;
        return EMAIL_PATTERN.matcher(email).replaceAll("$1***@$2");
    }

    /**
     * Masks phone: "+79161234567" → "****4567"
     */
    public static String maskPhone(String phone) {
        if (phone == null || phone.isBlank()) return phone;
        return PHONE_PATTERN.matcher(phone).replaceAll("****$2");
    }

    /**
     * Masks Bearer token: "Bearer eyJhb..." → "Bearer ********"
     */
    public static String maskBearer(String bearer) {
        if (bearer == null || bearer.isBlank()) return bearer;
        return BEARER_PATTERN.matcher(bearer).replaceAll("$1********");
    }

    /**
     * Masks JWT: "eyJhbGci.eyJzdWI.SflK..." → "eyJ***...***SflK"
     */
    public static String maskJwt(String jwt) {
        if (jwt == null || jwt.isBlank()) return jwt;
        return JWT_PATTERN.matcher(jwt).replaceAll("$1...***...$3");
    }

    /**
     * Masks password value: "password=secret123" → "password=********"
     */
    public static String maskPassword(String value) {
        if (value == null || value.isBlank()) return value;
        return PASSWORD_kv.matcher(value).replaceAll("$1********");
    }

    /**
     * Masks token value: "token=abc123" → "token=********"
     */
    public static String maskTokenValue(String value) {
        if (value == null || value.isBlank()) return value;
        return TOKEN_kv.matcher(value).replaceAll("$1********");
    }

    /**
     * Masks IP last octet: "192.168.1.100" → "192.168.***.***"
     */
    public static String maskIp(String ip) {
        if (ip == null || ip.isBlank()) return ip;
        String[] parts = ip.split("\\.");
        if (parts.length != 4) return ip;
        return parts[0] + "." + parts[1] + ".***.***";
    }

    /**
     * Masks an invitation token embedded in a URL path.
     * Example: {@code /api/v1/onboarding/invitations/aBcD.../accept}
     * → {@code /api/v1/onboarding/invitations/[REDACTED]/accept}
     *
     * @param path raw URL path that may contain an invitation token segment
     * @return path with the invitation token segment replaced by {@code [REDACTED]}
     */
    public static String maskInvitationTokenInPath(String path) {
        if (path == null || path.isBlank()) return path;
        return INVITATION_TOKEN_PATH_PATTERN.matcher(path).replaceAll("$1[REDACTED]");
    }

    /**
     * Applies all masking rules to a message string.
     * Used by MaskingMessageConverter for automatic log message sanitization.
     */
    public static String maskAll(String message) {
        if (message == null || message.isBlank()) return message;
        String result = maskBearer(message);
        result = maskJwt(result);
        result = maskPassword(result);
        result = maskTokenValue(result);
        result = maskInvitationTokenInPath(result);
        return result;
    }
}
