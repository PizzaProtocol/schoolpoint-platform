package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentValidationService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("YOUTUBE block: YT-1 schema, startTime and runtime-state boundary")
class YoutubeBlockValidationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String BLOCK_ID = "a1b2c3d4-1111-2222-3333-444455556666";
    private static final LessonDocumentValidationService VALIDATION =
            new LessonDocumentValidationService();

    @Test
    @DisplayName("Полный YOUTUBE-блок с startTime/aspectRatio/флагами валиден")
    void completeYoutubeBlockIsValid() {
        assertThatCode(() -> VALIDATION.validateContent(document("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Учебное видео", "startTime": 42,
                 "aspectRatio": "16:9", "width": 640, "height": 360,
                 "controls": false, "allowFullscreen": false, "embeddable": false}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Legacy startAt принимается схемой как входной алиас")
    void legacyStartAtIsSchemaCompatible() {
        assertThatCode(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                 "startTime": 15, "startAt": 30,
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("videoId обязателен, непуст и совпадает с URL")
    void videoIdIsRequiredAndConsistent() {
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "title": "Видео", "aspectRatio": "16:9", "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("videoId");
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": " ", "title": "Видео", "aspectRatio": "16:9", "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> BlockRegistry.validateBlock(block("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "abcde-fghij", "title": "Видео", "aspectRatio": "16:9", "width": 640, "height": 360}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("does not match url");
    }

    @Test
    @DisplayName("title обязателен, непуст и ограничен 255 символами")
    void titleIsRequiredNonBlankAndBounded() {
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "aspectRatio": "16:9",
                 "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "   ", "aspectRatio": "16:9",
                 "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "%s", "aspectRatio": "16:9",
                 "width": 640, "height": 360}
                """.formatted("x".repeat(256))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("startTime — неотрицательное число секунд; отрицательное/строка отклоняются")
    void startTimeIsNonNegativeSeconds() {
        assertThatCode(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "startTime": 0,
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "startTime": -1,
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "startTime": "30",
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("aspectRatio — только 16:9/9:16, controls/allowFullscreen — boolean")
    void enumAndBooleanContract() {
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "aspectRatio": "4:3",
                 "width": 640, "height": 360}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "aspectRatio": "16:9",
                 "width": 640, "height": 360, "controls": "yes"}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "aspectRatio": "16:9",
                 "width": 640, "height": 360, "allowFullscreen": 1}
                """))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("isPlaying запрещён в JSON урока")
    void isPlayingIsForbiddenInDocument() {
        assertThatThrownBy(() -> validate("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "aspectRatio": "16:9",
                 "width": 640, "height": 360, "isPlaying": true}
                """))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> BlockRegistry.validateBlock(block("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео", "aspectRatio": "16:9",
                 "width": 640, "height": 360, "isPlaying": false}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("isPlaying");
    }

    @Test
    @DisplayName("Normalizer: Shorts → aspectRatio 9:16, legacy startAt → startTime, defaults")
    void normalizerCanonicalizesYoutubeFields() {
        JsonNode document = document("""
                {"url": "https://www.youtube.com/shorts/dQw4w9WgXcQ?t=30",
                 "startAt": 30, "isPlaying": true}
                """);
        BlockNormalizer.normalize(document);

        JsonNode data = document.path("blocks").get(0).path("data");
        assertThat(data.path("videoId").asText()).isEqualTo("dQw4w9WgXcQ");
        assertThat(data.path("title").asText()).isEqualTo("dQw4w9WgXcQ");
        assertThat(data.path("startTime").asInt()).isEqualTo(30);
        assertThat(data.has("startAt")).isFalse();
        assertThat(data.path("aspectRatio").asText()).isEqualTo("9:16");
        assertThat(data.path("width").asInt()).isEqualTo(360);
        assertThat(data.path("height").asInt()).isEqualTo(640);
        assertThat(data.path("controls").asBoolean()).isTrue();
        assertThat(data.path("allowFullscreen").asBoolean()).isTrue();
        assertThat(data.has("isPlaying")).isFalse();
    }

    @Test
    @DisplayName("Normalizer: startTime приоритетнее legacy startAt, включая явный 0")
    void normalizerPrefersStartTimeOverLegacyStartAt() {
        JsonNode withSeconds = document("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90",
                 "startTime": 15, "startAt": 30}
                """);
        BlockNormalizer.normalize(withSeconds);
        JsonNode withSecondsData = withSeconds.path("blocks").get(0).path("data");
        assertThat(withSecondsData.path("startTime").asInt()).isEqualTo(15);
        assertThat(withSecondsData.has("startAt")).isFalse();

        JsonNode withZero = document("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90",
                 "startTime": 0, "startAt": 30}
                """);
        BlockNormalizer.normalize(withZero);
        JsonNode withZeroData = withZero.path("blocks").get(0).path("data");
        assertThat(withZeroData.path("startTime").asInt()).isZero();
        assertThat(withZeroData.has("startAt")).isFalse();
    }

    @Test
    @DisplayName("Normalizer: t/start из URL извлекаются до канонизации URL")
    void normalizerPreservesUrlTimecodeBeforeCanonicalization() {
        JsonNode watch = document("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s"}
                """);
        BlockNormalizer.normalize(watch);
        JsonNode watchData = watch.path("blocks").get(0).path("data");
        assertThat(watchData.path("startTime").asDouble()).isEqualTo(90.0);
        assertThat(watchData.path("url").asText())
                .isEqualTo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

        JsonNode shortLink = document("""
                {"url": "https://youtu.be/dQw4w9WgXcQ?start=42"}
                """);
        BlockNormalizer.normalize(shortLink);
        JsonNode shortLinkData = shortLink.path("blocks").get(0).path("data");
        assertThat(shortLinkData.path("startTime").asInt()).isEqualTo(42);
        assertThat(shortLinkData.path("url").asText())
                .isEqualTo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    }

    @Test
    @DisplayName("Normalizer не пересчитывает сохранённый aspectRatio из width/height")
    void normalizerKeepsPersistedAspectRatio() {
        JsonNode document = document("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "title": "Видео", "aspectRatio": "9:16",
                 "width": 640, "height": 360}
                """);
        BlockNormalizer.normalize(document);

        JsonNode data = document.path("blocks").get(0).path("data");
        assertThat(data.path("aspectRatio").asText()).isEqualTo("9:16");
        assertThat(data.path("width").asInt()).isEqualTo(640);
        assertThat(data.path("height").asInt()).isEqualTo(360);
    }

    @Test
    @DisplayName("UrlPolicy распознаёт Shorts и URL с start-параметром")
    void urlPolicySupportsStartAndShorts() {
        assertThat(UrlPolicy.parseYoutubeVideoId(
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30")).isEqualTo("dQw4w9WgXcQ");
        assertThat(UrlPolicy.parseYoutubeVideoId(
                "https://youtu.be/dQw4w9WgXcQ?t=30")).isEqualTo("dQw4w9WgXcQ");
        assertThat(UrlPolicy.detectYoutubeAspectRatio(
                "https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share")).isEqualTo("9:16");
        assertThat(UrlPolicy.detectYoutubeAspectRatio(
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ")).isEqualTo("16:9");
        assertThat(UrlPolicy.tryExtractYoutubeStartTime(
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s"))
                .hasValue(3723.0);
        assertThat(UrlPolicy.tryExtractYoutubeStartTime(
                "https://youtu.be/dQw4w9WgXcQ?start=42"))
                .hasValue(42.0);
        assertThat(UrlPolicy.tryExtractYoutubeStartTime(
                "https://youtu.be/dQw4w9WgXcQ?t=bad&start=42"))
                .hasValue(42.0);
        assertThat(UrlPolicy.tryExtractYoutubeStartTime(
                "https://youtu.be/dQw4w9WgXcQ?t=15&start=42"))
                .hasValue(15.0);
    }

    private static void validate(String rawData) {
        VALIDATION.validateContent(document(rawData));
    }

    private static JsonNode document(String rawData) {
        return json("""
                {"schemaVersion": 1, "blocks": [%s]}
                """.formatted(block(rawData)));
    }

    private static JsonNode block(String rawData) {
        return json("""
                {"id": "%s", "type": "YOUTUBE", "version": 1, "data": %s}
                """.formatted(BLOCK_ID, rawData));
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
