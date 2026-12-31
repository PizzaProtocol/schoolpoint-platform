package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import ru.ildar.schoolpoint.education.application.dto.YoutubeVerifyResponse;
import ru.ildar.schoolpoint.education.application.service.YoutubeVerifyService;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * YT-3: Контроллерные тесты {@link YoutubeVerifyController}.
 * Проверяет HTTP-слой эндпоинта {@code GET /api/youtube/verify?videoId=...}
 * с моком {@link YoutubeVerifyService}.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("YT-3 YoutubeVerifyController: GET /api/youtube/verify")
class YoutubeVerifyControllerTest {

    private MockMvc mockMvc;

    @Mock
    private YoutubeVerifyService youtubeVerifyService;

    @BeforeEach
    void setUp() {
        YoutubeVerifyController controller = new YoutubeVerifyController(youtubeVerifyService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    @DisplayName("валидный videoId, OK → 200 с телом ответа")
    void validVideoIdOk() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.ok(
                "Заголовок", true, "data-api", false);
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", "dQw4w9WgXcQ"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OK"))
                .andExpect(jsonPath("$.title").value("Заголовок"))
                .andExpect(jsonPath("$.embeddable").value(true))
                .andExpect(jsonPath("$.source").value("data-api"));
    }

    @Test
    @DisplayName("EMBED_DISABLED → 200 с кодом ошибки EMBED_DISABLED")
    void embedDisabled() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.embedDisabled(
                "Заголовок", "data-api", false);
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", "dQw4w9WgXcQ"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EMBED_DISABLED"))
                .andExpect(jsonPath("$.errorCode").value("EMBED_DISABLED"))
                .andExpect(jsonPath("$.embeddable").value(false));
    }

    @Test
    @DisplayName("PRIVATE → 200 с кодом ошибки PRIVATE")
    void privateVideo() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.privateVideo(
                null, "data-api", false);
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", "dQw4w9WgXcQ"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PRIVATE"))
                .andExpect(jsonPath("$.errorCode").value("PRIVATE"));
    }

    @Test
    @DisplayName("DELETED → 200 с кодом ошибки DELETED")
    void deletedVideo() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.deleted(
                null, "data-api", false);
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", "dQw4w9WgXcQ"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELETED"))
                .andExpect(jsonPath("$.errorCode").value("DELETED"));
    }

    @Test
    @DisplayName("невалидный videoId → 400 с кодом INVALID_ID")
    void invalidIdReturns400() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.invalidId();
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", "bad"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value("INVALID_ID"))
                .andExpect(jsonPath("$.errorCode").value("INVALID_ID"));
    }

    @Test
    @DisplayName("пустой videoId → 400 с кодом INVALID_ID")
    void emptyVideoIdReturns400() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.invalidId();
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", ""))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_ID"));
    }

    @Test
    @DisplayName("отсутствующий параметр videoId → 400 от Spring (без тела INVALID_ID)")
    void missingVideoIdReturns400() throws Exception {
        mockMvc.perform(get("/api/youtube/verify"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").doesNotExist());
    }

    @Test
    @DisplayName("oEmbed OK с embeddableHeuristic=true → источник oembed")
    void oembedHeuristic() throws Exception {
        YoutubeVerifyResponse response = YoutubeVerifyResponse.ok(
                "Заголовок", true, "oembed", true);
        lenient().when(youtubeVerifyService.verify(anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/youtube/verify")
                .param("videoId", "dQw4w9WgXcQ"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("oembed"))
                .andExpect(jsonPath("$.embeddableHeuristic").value(true));
    }
}
