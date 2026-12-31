package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.education.application.dto.YoutubeVerifyResponse;
import ru.ildar.schoolpoint.education.application.service.YoutubeVerifyService;

/**
 * Прокси проверки видео YouTube (YT-3).
 * <p>
 * Эндпоинт {@code GET /api/youtube/verify?videoId=...} позволяет frontend
 * проверить наличие и доступность встраивания YouTube-видео перед публикацией
 * урока. Использует YouTube Data API v3 с оEmbed-фолбэком, кэширование
 * (успешные/негативные ответы раздельно) и rate-limit по IP.
 */
@RestController
@RequestMapping("/api/youtube")
@RequiredArgsConstructor
@Tag(name = "YouTube Verify", description = "Проверка доступности и встраиваемости видео YouTube (YT-3)")
public class YoutubeVerifyController {

    private final YoutubeVerifyService youtubeVerifyService;

    /**
     * Проверяет видео YouTube по videoId.
     *
     * @param videoId идентификатор видео YouTube (11 символов: [A-Za-z0-9_-])
     * @param request HTTP-запрос (извлекается IP клиента для rate-limit)
     * @return результат проверки с кодом состояния: OK, EMBED_DISABLED, PRIVATE,
     *         DELETED или INVALID_ID (400 при невалидном ID)
     */
    @GetMapping("/verify")
    @Operation(summary = "Проверить видео YouTube",
            description = "Возвращает статус видео: существует ли, доступно ли для "
                    + "встраивания, заголовок. При невалидном videoId — 400 с кодом INVALID_ID.")
    public ResponseEntity<YoutubeVerifyResponse> verify(
            @Parameter(description = "YouTube videoId (11 символов: [A-Za-z0-9_-])", required = true)
            @RequestParam String videoId,
            HttpServletRequest request) {
        String clientIp = resolveClientIp(request);
        YoutubeVerifyResponse response = youtubeVerifyService.verify(videoId, clientIp);

        if ("INVALID_ID".equals(response.status())) {
            return ResponseEntity.badRequest().body(response);
        }
        return ResponseEntity.ok(response);
    }

    /**
     * Извлекает IP клиента из HTTP-запроса (с учётом прокси-заголовков).
     */
    private static String resolveClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String xri = request.getHeader("X-Real-IP");
        if (xri != null && !xri.isBlank()) {
            return xri.trim();
        }
        return request.getRemoteAddr();
    }
}
