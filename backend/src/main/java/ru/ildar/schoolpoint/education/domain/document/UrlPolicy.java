package ru.ildar.schoolpoint.education.domain.document;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Политики URL документа (RFC раздел 6).
 * <p>
 * Разрешены схемы {@code http}/{@code https}; {@code javascript:},
 * {@code data:}, {@code vbscript:} — reject. YouTube-URL нормализуется
 * в {@code videoId}.
 */
public final class UrlPolicy {

    private UrlPolicy() {
    }

    private static final List<Pattern> YOUTUBE_PATTERNS = List.of(
            Pattern.compile("^(?:https?://)?(?:www\\.)?youtube\\.com/watch\\?[^#]*v=([A-Za-z0-9_-]{5,20})"),
            Pattern.compile("^(?:https?://)?(?:www\\.)?youtube\\.com/shorts/([A-Za-z0-9_-]{5,20})"),
            Pattern.compile("^(?:https?://)?(?:www\\.)?youtu\\.be/([A-Za-z0-9_-]{5,20})"),
            Pattern.compile("^(?:https?://)?(?:www\\.)?youtube\\.com/embed/([A-Za-z0-9_-]{5,20})"));

    /**
     * Проверяет безопасность URL: схема из allowlist, есть host, длина в лимитах.
     */
    public static void assertSafeUrl(String url) {
        if (url == null || url.isBlank()) {
            throw new BlockValidationException("URL must not be blank");
        }
        if (url.length() > DocumentLimits.MAX_URL_LENGTH) {
            throw new BlockValidationException("URL exceeds max length: " + DocumentLimits.MAX_URL_LENGTH);
        }
        String scheme = extractScheme(url);
        if (!DocumentLimits.ALLOWED_URL_SCHEMES.contains(scheme)) {
            throw new BlockValidationException("URL scheme is not allowed: " + scheme);
        }
        try {
            URI uri = new URI(url);
            if (uri.getHost() == null) {
                throw new BlockValidationException("URL must have a host");
            }
        } catch (URISyntaxException e) {
            throw new BlockValidationException("URL is malformed: " + url);
        }
    }

    /**
     * Распознаёт YouTube-URL (watch/shorts/youtu.be/embed) и возвращает videoId.
     * Не-YouTube или неизвестный формат — {@link BlockValidationException}.
     */
    public static String parseYoutubeVideoId(String url) {
        assertSafeUrl(url);
        for (Pattern pattern : YOUTUBE_PATTERNS) {
            Matcher matcher = pattern.matcher(url);
            if (matcher.matches()) {
                return matcher.group(1);
            }
        }
        throw new BlockValidationException("Not a supported YouTube URL: " + url);
    }

    public static Optional<String> tryParseYoutubeVideoId(String url) {
        try {
            return Optional.of(parseYoutubeVideoId(url));
        } catch (BlockValidationException e) {
            return Optional.empty();
        }
    }

    public static boolean isYoutubeUrl(String url) {
        if (url == null) {
            return false;
        }
        for (Pattern pattern : YOUTUBE_PATTERNS) {
            if (pattern.matcher(url).matches()) {
                return true;
            }
        }
        return false;
    }

    private static String extractScheme(String url) {
        String trimmed = url.trim();
        int colon = trimmed.indexOf(':');
        if (colon <= 0) {
            throw new BlockValidationException("URL must have a scheme");
        }
        return trimmed.substring(0, colon).toLowerCase();
    }
}