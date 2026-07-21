package ru.ildar.schoolpoint.common.mail;

import org.slf4j.MDC;

import java.util.UUID;

/**
 * Shared static utilities for the mail subsystem.
 *
 * <p>Eliminates duplicated {@code maskEmail}, {@code truncate},
 * {@code ensureCorrelationId}, {@code elapsedMillis}, and
 * {@code safeMessage} methods previously copied across every provider.
 */
public final class MailUtils {

    public static final int MAX_DETAIL_LENGTH = 500;

    private MailUtils() {
    }

    public static String maskEmail(String email) {
        if (email == null || email.isBlank()) {
            return "***";
        }
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) {
            return "***";
        }
        String localPart = email.substring(0, atIndex);
        String domain = email.substring(atIndex);
        if (localPart.length() <= 2) {
            return "***" + domain;
        }
        return localPart.charAt(0) + "***" + localPart.charAt(localPart.length() - 1) + domain;
    }

    public static String truncate(String value, int maxLength) {
        if (value == null) {
            return "";
        }
        return value.length() > maxLength ? value.substring(0, maxLength) + "...(truncated)" : value;
    }

    public static String truncate(String value) {
        return truncate(value, MAX_DETAIL_LENGTH);
    }

    public static String ensureCorrelationId(String mdcKey) {
        String existing = MDC.get(mdcKey);
        if (existing != null && !existing.isBlank()) {
            return existing;
        }
        return UUID.randomUUID().toString();
    }

    public static long elapsedMillis(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }

    public static String safeMessage(Throwable t) {
        return t == null || t.getMessage() == null ? "" : t.getMessage();
    }
}
