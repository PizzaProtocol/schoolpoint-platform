package ru.ildar.schoolpoint.education.application.dto;

/**
 * Ответ эндпоинта {@code GET /api/youtube/verify?videoId=...} (YT-3).
 * <p>
 * Статус проверки видео YouTube:
 * <ul>
 *   <li>{@code OK} — видео существует, доступно для встраивания.</li>
 *   <li>{@code EMBED_DISABLED} — видео существует, но встраивание отключено владельцем.</li>
 *   <li>{@code PRIVATE} — видео приватное (или иначе ограничено).</li>
 *   <li>{@code DELETED} — видео удалено или не существует.</li>
 *   <li>{@code INVALID_ID} — videoId не соответствует формату YouTube (400 без внешнего запроса).</li>
 * </ul>
 */
public record YoutubeVerifyResponse(
        /** Статус проверки. */
        String status,
        /** Признак доступности встраивания (если известен). */
        Boolean embeddable,
        /** Название видео (из snippet Data API или oEmbed). */
        String title,
        /** Источник данных: {@code data-api} или {@code oembed}. */
        String source,
        /** true, если embeddable определён эвристически через oEmbed, а не через Data API. */
        boolean embeddableHeuristic,
        /** Код ошибки для клиента (например, INVALID_ID, EMBED_DISABLED, PRIVATE, DELETED). */
        String errorCode,
        /** Человекочитаемое сообщение об ошибке. */
        String message
) {
    public static YoutubeVerifyResponse ok(String title, boolean embeddable, String source, boolean heuristic) {
        return new YoutubeVerifyResponse("OK", embeddable, title, source, heuristic, null, null);
    }

    public static YoutubeVerifyResponse embedDisabled(String title, String source, boolean heuristic) {
        return new YoutubeVerifyResponse("EMBED_DISABLED", false, title, source, heuristic,
                "EMBED_DISABLED", "YouTube video is not embeddable");
    }

    public static YoutubeVerifyResponse privateVideo(String title, String source, boolean heuristic) {
        return new YoutubeVerifyResponse("PRIVATE", null, title, source, heuristic,
                "PRIVATE", "YouTube video is private");
    }

    public static YoutubeVerifyResponse deleted(String title, String source, boolean heuristic) {
        return new YoutubeVerifyResponse("DELETED", null, title, source, heuristic,
                "DELETED", "YouTube video is deleted or not found");
    }

    public static YoutubeVerifyResponse invalidId() {
        return new YoutubeVerifyResponse("INVALID_ID", null, null, null, false,
                "INVALID_ID", "Invalid YouTube videoId");
    }
}
