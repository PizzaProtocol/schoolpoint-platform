package ru.ildar.schoolpoint.education.domain.document;

import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;
import java.util.OptionalDouble;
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
            Pattern.compile("^(?:https?://)?(?:www\\.|m\\.)?youtube\\.com/watch\\?[^#]*v=([A-Za-z0-9_-]{5,20})(?:[&#].*)?$"),
            Pattern.compile("^(?:https?://)?(?:www\\.|m\\.)?youtube\\.com/shorts/([A-Za-z0-9_-]{5,20})(?:[?#].*)?$"),
            Pattern.compile("^(?:https?://)?(?:www\\.|m\\.)?youtu\\.be/([A-Za-z0-9_-]{5,20})(?:[?#].*)?$"),
            Pattern.compile("^(?:https?://)?(?:www\\.|m\\.)?youtube\\.com/embed/([A-Za-z0-9_-]{5,20})(?:[?#].*)?$"));

    private static final Pattern YOUTUBE_SHORTS_PATTERN = Pattern.compile(
            "^(?:https?://)?(?:www\\.|m\\.)?youtube\\.com/shorts/[A-Za-z0-9_-]{5,20}(?:[?#].*)?$");

    private static final Pattern YOUTUBE_START_DURATION_PATTERN =
            Pattern.compile("^(?:(\\d+)h)?(?:(\\d+)m)?(?:(\\d+)s)$");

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

    /**
     * Определяет сохраняемый aspectRatio по исходному URL.
     * <p>
     * Shorts — единственный URL-признак вертикального видео (9:16).
     * Watch/youtu.be/embed по умолчанию считаются горизонтальными (16:9).
     * Метод сначала проверяет, что это поддерживаемый YouTube-URL.
     */
    public static String detectYoutubeAspectRatio(String url) {
        parseYoutubeVideoId(url);
        return YOUTUBE_SHORTS_PATTERN.matcher(url.trim()).matches() ? "9:16" : "16:9";
    }

    /**
     * Извлекает таймкод YouTube из параметров {@code t} или {@code start}.
     * <p>
     * Поддерживаются целые/дробные секунды и формат {@code 1h2m3s}.
     * {@code t} имеет приоритет над {@code start}. Значение возвращается
     * в секундах; отсутствие/некорректный параметр — пустой результат.
     * URL при этом не канонизируется: метод нужен до замены исходного URL
     * на {@code https://www.youtube.com/watch?v={videoId}}.
     */
    public static OptionalDouble tryExtractYoutubeStartTime(String url) {
        parseYoutubeVideoId(url);
        String normalized = url.trim();
        if (!normalized.regionMatches(true, 0, "http://", 0, 7)
                && !normalized.regionMatches(true, 0, "https://", 0, 8)) {
            normalized = "https://" + normalized;
        }
        try {
            String query = new URI(normalized).getRawQuery();
            if (query == null || query.isBlank()) {
                return OptionalDouble.empty();
            }
            for (String name : List.of("t", "start")) {
                String raw = queryParameter(query, name);
                if (raw != null) {
                    OptionalDouble seconds = parseStartSeconds(raw);
                    if (seconds.isPresent()) {
                        return seconds;
                    }
                }
            }
            return OptionalDouble.empty();
        } catch (URISyntaxException e) {
            return OptionalDouble.empty();
        }
    }

    private static String queryParameter(String query, String name) {
        for (String part : query.split("&")) {
            int separator = part.indexOf('=');
            String rawKey = separator >= 0 ? part.substring(0, separator) : part;
            String rawValue = separator >= 0 ? part.substring(separator + 1) : "";
            try {
                String key = URLDecoder.decode(rawKey, StandardCharsets.UTF_8);
                if (name.equals(key)) {
                    return URLDecoder.decode(rawValue, StandardCharsets.UTF_8);
                }
            } catch (IllegalArgumentException ignored) {
                // Malformed percent-encoding cannot provide a useful startTime.
            }
        }
        return null;
    }

    private static OptionalDouble parseStartSeconds(String raw) {
        String value = raw.trim();
        if (value.isEmpty()) {
            return OptionalDouble.empty();
        }
        if (value.matches("^\\d+(?:\\.\\d+)?$")) {
            double seconds = Double.parseDouble(value);
            return Double.isFinite(seconds) && seconds >= 0
                    ? OptionalDouble.of(seconds)
                    : OptionalDouble.empty();
        }
        Matcher matcher = YOUTUBE_START_DURATION_PATTERN.matcher(value);
        if (!matcher.matches()) {
            return OptionalDouble.empty();
        }
        try {
            long hours = Long.parseLong(matcher.group(1) == null ? "0" : matcher.group(1));
            long minutes = Long.parseLong(matcher.group(2) == null ? "0" : matcher.group(2));
            long seconds = Long.parseLong(matcher.group(3) == null ? "0" : matcher.group(3));
            return OptionalDouble.of(hours * 3600.0 + minutes * 60.0 + seconds);
        } catch (NumberFormatException e) {
            return OptionalDouble.empty();
        }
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
