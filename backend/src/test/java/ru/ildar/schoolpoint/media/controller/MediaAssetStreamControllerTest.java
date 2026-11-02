package ru.ildar.schoolpoint.media.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.media.application.service.AudioStreamAccessPolicy;
import ru.ildar.schoolpoint.media.application.service.MediaDownloadService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.io.ByteArrayInputStream;
import java.util.Arrays;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Controller-слой AUDIO-стриминга (Phase 2): Range-матрица, заголовки и
 * маппинг ошибок. Standalone MockMvc по проектному паттерну
 * (реальный GlobalExceptionHandler + фиксированный CurrentUser);
 * {@code @PreAuthorize} здесь не исполняется — coarse-проверка следует
 * общей конвенции и покрывается security-матрицами уровня контекста.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("MediaAssetController.stream: HTTP Range для AUDIO (Phase 2)")
class MediaAssetStreamControllerTest {

    private static final String UUID = "audio-uuid";
    private static final Long USER_ID = 1L;
    private static final byte[] CONTENT = buildContent(4096);

    @Mock
    private MediaUploadService mediaUploadService;
    @Mock
    private MediaDownloadService mediaDownloadService;
    @Mock
    private AudioStreamAccessPolicy audioStreamAccessPolicy;
    @Mock
    private ru.ildar.schoolpoint.media.application.service.MediaAssetQueryService mediaAssetQueryService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        MediaAssetController controller =
                new MediaAssetController(mediaUploadService, mediaDownloadService,
                        audioStreamAccessPolicy, mediaAssetQueryService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler(new ErrorCodeHttpStatusResolver(),
                        Mockito.mock(AuthorizationDiagnosticService.class),
                        Mockito.mock(AuditFailureHandler.class)))
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.getParameterType().equals(CurrentUser.class);
                    }

                    @Override
                    public Object resolveArgument(MethodParameter parameter,
                                                  ModelAndViewContainer mavContainer,
                                                  NativeWebRequest webRequest,
                                                  WebDataBinderFactory binderFactory) {
                        return new CurrentUser(USER_ID, "teacher", false);
                    }
                })
                .build();
    }

    @Test
    @DisplayName("Без Range → 200, полный файл, inline, Accept-Ranges")
    void noRangeReturnsFullFile() throws Exception {
        stubPolicy();
        when(mediaDownloadService.open(anyString())).thenReturn(new ByteArrayInputStream(CONTENT));

        MvcResult started = mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID))
                .andExpect(request().asyncStarted())
                .andReturn();

        mockMvc.perform(asyncDispatch(started))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "audio/mpeg"))
                .andExpect(header().string(HttpHeaders.CONTENT_LENGTH, String.valueOf(CONTENT.length)))
                .andExpect(header().string(HttpHeaders.ACCEPT_RANGES, "bytes"))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        org.hamcrest.Matchers.containsString("inline")))
                .andExpect(content().bytes(CONTENT));
    }

    @Test
    @DisplayName("bytes=0-1023 → 206, первые 1024 байта, Content-Range")
    void firstKilobyteReturns206() throws Exception {
        stubPolicy();
        when(mediaDownloadService.openBounded(anyString(), eq(0L), eq(1024L)))
                .thenReturn(new ByteArrayInputStream(Arrays.copyOfRange(CONTENT, 0, 1024)));

        MvcResult started = mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=0-1023"))
                .andExpect(request().asyncStarted())
                .andReturn();

        mockMvc.perform(asyncDispatch(started))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "audio/mpeg"))
                .andExpect(header().string(HttpHeaders.CONTENT_LENGTH, "1024"))
                .andExpect(header().string(HttpHeaders.ACCEPT_RANGES, "bytes"))
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 0-1023/" + CONTENT.length))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        org.hamcrest.Matchers.containsString("inline")))
                .andExpect(content().bytes(Arrays.copyOfRange(CONTENT, 0, 1024)));
    }

    @Test
    @DisplayName("bytes=0- → 206, весь файл с 0")
    void openEndedRangeReturns206() throws Exception {
        stubPolicy();
        lenient().when(mediaDownloadService.openBounded(anyString(), eq(0L), eq((long) CONTENT.length)))
                .thenReturn(new ByteArrayInputStream(CONTENT));

        MvcResult started = mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=0-"))
                .andExpect(request().asyncStarted())
                .andReturn();

        mockMvc.perform(asyncDispatch(started))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 0-" + (CONTENT.length - 1)
                        + "/" + CONTENT.length))
                .andExpect(content().bytes(CONTENT));
    }

    @Test
    @DisplayName("Серединный диапазон → 206 с точной последовательностью байтов")
    void middleRangeReturnsExactBytes() throws Exception {
        stubPolicy();
        byte[] slice = Arrays.copyOfRange(CONTENT, 100, 201);
        when(mediaDownloadService.openBounded(anyString(), eq(100L), eq(101L)))
                .thenReturn(new ByteArrayInputStream(slice));

        MvcResult started = mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=100-200"))
                .andExpect(request().asyncStarted())
                .andReturn();

        mockMvc.perform(asyncDispatch(started))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 100-200/" + CONTENT.length))
                .andExpect(header().string(HttpHeaders.CONTENT_LENGTH, "101"))
                .andExpect(content().bytes(slice));
    }

    @Test
    @DisplayName("Диапазон за концом файла → 416 + Content-Range */size")
    void outOfRangeReturns416() throws Exception {
        stubPolicy();

        mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=" + CONTENT.length + "-" + (CONTENT.length + 100)))
                .andExpect(status().isRequestedRangeNotSatisfiable())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes */" + CONTENT.length));

        verifyNoInteractions(mediaDownloadService);
    }

    @Test
    @DisplayName("Мусорный Range → 416")
    void malformedRangeReturns416() throws Exception {
        stubPolicy();

        mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=abc"))
                .andExpect(status().isRequestedRangeNotSatisfiable())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes */" + CONTENT.length));

        verifyNoInteractions(mediaDownloadService);
    }

    @Test
    @DisplayName("Множественные диапазоны → 416 (multipart не поддерживаем)")
    void multipleRangesReturn416() throws Exception {
        stubPolicy();

        mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=0-10, 20-30"))
                .andExpect(status().isRequestedRangeNotSatisfiable());

        verifyNoInteractions(mediaDownloadService);
    }

    @Test
    @DisplayName("Неизвестный UUID → 404 (конвенция NotFoundException)")
    void unknownUuidReturns404() throws Exception {
        when(audioStreamAccessPolicy.requireStreamableAudio(anyString(), anyLong()))
                .thenThrow(new NotFoundException("Media asset not found"));

        mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID))
                .andExpect(status().isNotFound());

        verifyNoInteractions(mediaDownloadService);
    }

    @Test
    @DisplayName("Отказ политики (чужой урок) → 403, storage не трогаем")
    void deniedPolicyReturns403() throws Exception {
        when(audioStreamAccessPolicy.requireStreamableAudio(anyString(), anyLong()))
                .thenThrow(new org.springframework.security.access.AccessDeniedException("no access"));

        mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID))
                .andExpect(status().isForbidden());

        verifyNoInteractions(mediaDownloadService);
    }

    @Test
    @DisplayName("Не-AUDIO через stream-политику → 403")
    void nonAudioRejectedByPolicy() throws Exception {
        when(audioStreamAccessPolicy.requireStreamableAudio(anyString(), anyLong()))
                .thenThrow(new org.springframework.security.access.AccessDeniedException("not audio"));

        mockMvc.perform(get("/api/v1/assets/{uuid}/stream", UUID)
                        .header(HttpHeaders.RANGE, "bytes=0-10"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(mediaDownloadService);
    }

    // ── Helpers ──────────────────────────────────────────────────────────

    private void stubPolicy() {
        Lesson lesson = mock(Lesson.class);
        MediaAsset asset = new MediaAsset(lesson, AssetType.AUDIO, "track.mp3", UUID,
                "audio/mpeg", (long) CONTENT.length, "sha", USER_ID);
        when(audioStreamAccessPolicy.requireStreamableAudio(eq(UUID), eq(USER_ID))).thenReturn(asset);
    }

    private static byte[] buildContent(int size) {
        byte[] content = new byte[size];
        for (int i = 0; i < size; i++) {
            content[i] = (byte) (i % 251);
        }
        return content;
    }
}
