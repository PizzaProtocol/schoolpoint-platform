package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.core.MethodParameter;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.education.application.dto.LessonEditorStateResponse;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;
import ru.ildar.schoolpoint.education.application.service.LessonEditorStateService;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * {@code ./mvnw -Dtest=LessonEditorStateControllerTest test}.
 *
 * Standalone MockMvc по проектному паттерну (реальный GlobalExceptionHandler
 * + фиксированный CurrentUser, как в MediaAssetStreamControllerTest);
 * {@code @PreAuthorize} здесь не исполняется — покрытие политик следует общей
 * конвенции (security-матрицы уровня контекста + ручная проверка ниже).
 *
 * Проверяется: маршрутизация, lazy default, передача userId ТОЛЬКО из
 * аутентификации (в запросе нет user id — IDOR невозможен по построению),
 * 400 на некорректный UUID через @Valid.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("LessonEditorStateController: per-user состояние панели PDF")
class LessonEditorStateControllerTest {

    private static final Long TOPIC_ID = 10L;
    private static final Long LESSON_ID = 200L;
    private static final Long USER_ID = 1L;
    private static final String BLOCK_ID = "123e4567-e89b-12d3-a456-426614174000";

    @Mock
    private LessonEditorStateService stateService;
    @Mock
    private LessonAccessGuard lessonAccessGuard;

    private MockMvc mockMvc;

    private String path() {
        return "/api/v1/topics/" + TOPIC_ID + "/lessons/" + LESSON_ID + "/editor-state";
    }

    @BeforeEach
    void setUp() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lessonAccessGuard.requireLessonReadable(eq(LESSON_ID), eq(TOPIC_ID), eq(USER_ID)))
                .thenReturn(lesson);
        LessonEditorStateController controller =
                new LessonEditorStateController(stateService, lessonAccessGuard);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler(new ErrorCodeHttpStatusResolver(),
                        mock(AuthorizationDiagnosticService.class),
                        mock(AuditFailureHandler.class)))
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
    @DisplayName("GET возвращает персональное состояние текущего пользователя")
    void getReturnsOwnState() throws Exception {
        when(stateService.getState(any(Lesson.class), eq(USER_ID)))
                .thenReturn(new LessonEditorStateResponse(BLOCK_ID, null));

        mockMvc.perform(get(path()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expandedPdfBlockId").value(BLOCK_ID));

        verify(stateService).getState(any(Lesson.class), eq(USER_ID));
    }

    @Test
    @DisplayName("GET без строки возвращает null (lazy default)")
    void getMissingRowReadsNull() throws Exception {
        when(stateService.getState(any(Lesson.class), eq(USER_ID)))
                .thenReturn(new LessonEditorStateResponse(null, null));

        mockMvc.perform(get(path()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expandedPdfBlockId").doesNotExist());
    }

    @Test
    @DisplayName("PUT сохраняет значение текущего пользователя")
    void putSavesOwnState() throws Exception {
        when(stateService.setExpandedPdfBlockId(any(Lesson.class), eq(BLOCK_ID), eq(USER_ID)))
                .thenReturn(new LessonEditorStateResponse(BLOCK_ID, null));

        mockMvc.perform(put(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"expandedPdfBlockId\": \"" + BLOCK_ID + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expandedPdfBlockId").value(BLOCK_ID));

        verify(stateService).setExpandedPdfBlockId(any(Lesson.class), eq(BLOCK_ID), eq(USER_ID));
    }

    @Test
    @DisplayName("PUT null сворачивает панель")
    void putNullCollapses() throws Exception {
        when(stateService.setExpandedPdfBlockId(any(Lesson.class), eq(null), eq(USER_ID)))
                .thenReturn(new LessonEditorStateResponse(null, null));

        mockMvc.perform(put(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"expandedPdfBlockId\": null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expandedPdfBlockId").doesNotExist());
    }

    @Test
    @DisplayName("PUT некорректного UUID отклоняется валидацией (@Valid → 400)")
    void putMalformedUuidIsBadRequest() throws Exception {
        mockMvc.perform(put(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"expandedPdfBlockId\": \"not-a-uuid\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(result -> assertTrue(
                        result.getResolvedException() instanceof MethodArgumentNotValidException));
    }
}
