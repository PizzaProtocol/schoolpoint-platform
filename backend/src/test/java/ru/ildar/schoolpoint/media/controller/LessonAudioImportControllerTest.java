package ru.ildar.schoolpoint.media.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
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
import ru.ildar.schoolpoint.media.application.dto.ImportedLessonAudioDto;
import ru.ildar.schoolpoint.media.application.service.AudioStreamAccessPolicy;
import ru.ildar.schoolpoint.media.application.service.MediaAssetQueryService;
import ru.ildar.schoolpoint.media.application.service.MediaDownloadService;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaAssetController: POST /lessons/{lessonId}/assets/import-audio")
class LessonAudioImportControllerTest {

    private static final Long LESSON_ID = 734L;
    private static final Long USER_ID = 42L;
    private static final String SOURCE_KEY = "11111111-1111-4111-8111-111111111111";
    private static final String COPY_KEY = "22222222-2222-4222-8222-222222222222";

    @Mock
    private MediaUploadService mediaUploadService;
    @Mock
    private MediaDownloadService mediaDownloadService;
    @Mock
    private AudioStreamAccessPolicy audioStreamAccessPolicy;
    @Mock
    private MediaAssetQueryService mediaAssetQueryService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        MediaAssetController controller = new MediaAssetController(
                mediaUploadService, mediaDownloadService, audioStreamAccessPolicy, mediaAssetQueryService);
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

    private ImportedLessonAudioDto response() {
        return new ImportedLessonAudioDto(77L, LESSON_ID, AssetType.AUDIO, "sen_001.mp3",
                "audio/mpeg", 1234L, COPY_KEY, COPY_KEY, "Лекция 1", "sha256", Instant.now());
    }

    @Test
    @DisplayName("JSON body import returns 200 with assetUuid/assetStorageKey/title")
    void importJsonBodyReturnsDto() throws Exception {
        when(mediaUploadService.importAudioAsset(LESSON_ID, SOURCE_KEY, "Лекция 1", USER_ID))
                .thenReturn(response());

        mockMvc.perform(post("/api/v1/lessons/{lessonId}/assets/import-audio", LESSON_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assetStorageKey\":\"" + SOURCE_KEY + "\",\"title\":\"Лекция 1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(77))
                .andExpect(jsonPath("$.lessonId").value(LESSON_ID))
                .andExpect(jsonPath("$.assetType").value("AUDIO"))
                .andExpect(jsonPath("$.assetUuid").value(COPY_KEY))
                .andExpect(jsonPath("$.assetStorageKey").value(COPY_KEY))
                .andExpect(jsonPath("$.title").value("Лекция 1"))
                .andExpect(jsonPath("$.originalName").value("sen_001.mp3"));
    }

    @Test
    @DisplayName("Legacy query parameters remain accepted")
    void importQueryParamsReturnsDto() throws Exception {
        when(mediaUploadService.importAudioAsset(LESSON_ID, SOURCE_KEY, null, USER_ID))
                .thenReturn(response());

        mockMvc.perform(post("/api/v1/lessons/{lessonId}/assets/import-audio", LESSON_ID)
                        .param("assetStorageKey", SOURCE_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assetUuid").value(COPY_KEY));
    }

    @Test
    @DisplayName("GET available-audio marks lesson-owned assets alreadyAttached and lessonOwned")
    void availableAudioMarksLessonOwnedAssets() throws Exception {
        Lesson lesson = new Lesson(null, "Урок 734", 1, USER_ID);
        ReflectionTestUtils.setField(lesson, "id", LESSON_ID);
        MediaAsset owned = new MediaAsset(lesson, AssetType.AUDIO, "sen_001.mp3", COPY_KEY,
                "audio/mpeg", 1234L, "sha256", USER_ID);
        when(mediaAssetQueryService.findAvailableAudioForLessonPicker(USER_ID, LESSON_ID, null))
                .thenReturn(List.of(owned));

        mockMvc.perform(get("/api/v1/assets/available-audio").param("lessonId", String.valueOf(LESSON_ID)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].assetStorageKey").value(COPY_KEY))
                .andExpect(jsonPath("$[0].alreadyAttached").value(true))
                .andExpect(jsonPath("$[0].lessonOwned").value(true));
    }

    @Test
    @DisplayName("Blank assetStorageKey in body is rejected by validation")
    void blankKeyRejected() throws Exception {
        mockMvc.perform(post("/api/v1/lessons/{lessonId}/assets/import-audio", LESSON_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assetStorageKey\":\"  \"}"))
                .andExpect(status().isBadRequest());
    }
}
