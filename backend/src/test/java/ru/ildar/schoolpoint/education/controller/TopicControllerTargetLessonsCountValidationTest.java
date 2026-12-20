package ru.ildar.schoolpoint.education.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.core.MethodParameter;
import org.springframework.web.context.request.NativeWebRequest;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.TopicService;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("TopicController: targetLessonsCount type rejection (400)")
class TopicControllerTargetLessonsCountValidationTest {

    private static final Long SUBJECT_ID = 1L;
    private static final Long USER_ID = 1L;

    @Mock
    private TopicService topicService;

    @Mock
    private TopicQueryService topicQueryService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        lenient().when(topicService.create(
                eq(SUBJECT_ID),
                any(),
                eq(USER_ID)
        )).thenReturn(null);
        lenient().when(topicService.update(
                eq(SUBJECT_ID),
                any(Long.class),
                any(),
                eq(USER_ID)
        )).thenReturn(null);

        TopicController controller = new TopicController(topicService, topicQueryService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        mock(AuthorizationDiagnosticService.class),
                        mock(AuditFailureHandler.class)
                ))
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

    private String path() {
        return "/api/v1/program-grade-subjects/" + SUBJECT_ID + "/topics";
    }

    private String putPath() {
        return path() + "/" + 1L;
    }

    private void performPut(String body) throws Exception {
        assertValidationError(mockMvc.perform(put(putPath())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body)));
    }

    private void performPutValid(String body) throws Exception {
        mockMvc.perform(put(putPath())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());
    }

    private void perform(String body) throws Exception {
        assertValidationError(mockMvc.perform(post(path())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body)));
    }

    private void assertValidationError(ResultActions result) throws Exception {
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors[0].field").value("targetLessonsCount"))
                .andExpect(jsonPath("$.errors[0].message").isNotEmpty())
                .andExpect(jsonPath("$.errors[0].message").value(not(containsString("VALUE_"))))
                .andExpect(jsonPath("$.errors[0].message").value(not(containsString("START_"))));
        verify(topicService, never()).create(any(), any(), any());
        verify(topicService, never()).update(any(), any(), any(), any());
    }

    @Test
    @DisplayName("targetLessonsCount=\"10\" (строка) → 400")
    void stringValueRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"10\"}");
    }

    @Test
    @DisplayName("targetLessonsCount=\"abc\" (строка) → 400")
    void alphaStringRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"abc\"}");
    }

    @Test
    @DisplayName("targetLessonsCount=\"\" (пустая строка) → 400")
    void emptyStringRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"\"}");
    }

    @Test
    @DisplayName("targetLessonsCount=true (булево) → 400")
    void booleanTrueRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":true}");
    }

    @Test
    @DisplayName("targetLessonsCount=false (булево) → 400")
    void booleanFalseRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":false}");
    }

    @Test
    @DisplayName("targetLessonsCount=1.5 (дробное) → 400")
    void fractionalRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":1.5}");
    }

    @Test
    @DisplayName("targetLessonsCount=[] (массив) → 400")
    void arrayRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":[]}");
    }

    @Test
    @DisplayName("targetLessonsCount={} (объект) → 400")
    void objectRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":{}}");
    }

    @Test
    @DisplayName("targetLessonsCount=0 (ниже минимума) → 400")
    void boundaryZeroRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":0}");
    }

    @Test
    @DisplayName("targetLessonsCount=51 (выше максимума) → 400")
    void boundaryFiftyOneRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":51}");
    }

    @Test
    @DisplayName("targetLessonsCount=-1 (отрицательное) → 400")
    void boundaryMinusOneRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":-1}");
    }

    @Test
    @DisplayName("targetLessonsCount=-50 (отрицательное) → 400")
    void boundaryMinusFiftyRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":-50}");
    }

    @Test
    @DisplayName("targetLessonsCount=10.0 (float выглядит как int) → 400, без коэрции")
    void floatAsIntRejected() throws Exception {
        mockMvc.perform(post(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":10.0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("targetLessonsCount"))
                .andExpect(jsonPath("$.errors[0].message").value("targetLessonsCount must be an integer"))
                .andExpect(jsonPath("$.errors[0].message").value(not(containsString("VALUE_NUMBER_FLOAT"))));
        verify(topicService, never()).create(any(), any(), any());
    }

    @Test
    @DisplayName("targetLessonsCount=\"NaN\" (строка) → 400")
    void nanStringRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"NaN\"}");
    }

    @Test
    @DisplayName("targetLessonsCount=\"Infinity\" (строка) → 400")
    void infinityStringRejected() throws Exception {
        perform("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"Infinity\"}");
    }

    @Test
    @DisplayName("targetLessonsCount=1e400 (переполнение double) → 400, errors[0].field заполнен")
    void overflowNumberRejected() throws Exception {
        mockMvc.perform(post(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":1e400}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("targetLessonsCount"))
                .andExpect(jsonPath("$.errors[0].message").value("targetLessonsCount must be an integer"))
                .andExpect(jsonPath("$.errors[0].message").value(not(containsString("VALUE_NUMBER_FLOAT"))));
        verify(topicService, never()).create(any(), any(), any());
    }

    @Test
    @DisplayName("отсутствие поля targetLessonsCount трактуется как null (POST)")
    void missingFieldAllowed() throws Exception {
        mockMvc.perform(post(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1}"))
                .andExpect(status().isCreated());

        ArgumentCaptor<TopicCreateRequest> captor = ArgumentCaptor.forClass(TopicCreateRequest.class);
        verify(topicService).create(eq(SUBJECT_ID), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isNull();
    }

    @Test
    @DisplayName("targetLessonsCount=null явно допустимо (POST)")
    void explicitNullAllowed() throws Exception {
        mockMvc.perform(post(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":null}"))
                .andExpect(status().isCreated());

        ArgumentCaptor<TopicCreateRequest> captor = ArgumentCaptor.forClass(TopicCreateRequest.class);
        verify(topicService).create(eq(SUBJECT_ID), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isNull();
    }

    @Test
    @DisplayName("targetLessonsCount=10 (валидное) → 201")
    void validValueAccepted() throws Exception {
        mockMvc.perform(post(path())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":10}"))
                .andExpect(status().isCreated());

        ArgumentCaptor<TopicCreateRequest> captor = ArgumentCaptor.forClass(TopicCreateRequest.class);
        verify(topicService).create(eq(SUBJECT_ID), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isEqualTo(10);
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=\"10\" (строка) → 400")
    void putStringValueRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"10\"}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=\"abc\" (строка) → 400")
    void putAlphaStringRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"abc\"}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=\"\" (пустая строка) → 400")
    void putEmptyStringRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"\"}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=true (булево) → 400")
    void putBooleanTrueRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":true}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=false (булево) → 400")
    void putBooleanFalseRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":false}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=1.5 (дробное) → 400")
    void putFractionalRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":1.5}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=[] (массив) → 400")
    void putArrayRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":[]}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount={} (объект) → 400")
    void putObjectRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":{}}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=0 (ниже минимума) → 400")
    void putBoundaryZeroRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":0}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=51 (выше максимума) → 400")
    void putBoundaryFiftyOneRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":51}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=-1 (отрицательное) → 400")
    void putBoundaryMinusOneRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":-1}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=-50 (отрицательное) → 400")
    void putBoundaryMinusFiftyRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":-50}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=10.0 (float выглядит как int) → 400, без коэрции")
    void putFloatAsIntRejected() throws Exception {
        mockMvc.perform(put(putPath())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":10.0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("targetLessonsCount"))
                .andExpect(jsonPath("$.errors[0].message").value("targetLessonsCount must be an integer"))
                .andExpect(jsonPath("$.errors[0].message").value(not(containsString("VALUE_NUMBER_FLOAT"))));
        verify(topicService, never()).update(any(), any(), any(), any());
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=\"NaN\" (строка) → 400")
    void putNanStringRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"NaN\"}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=\"Infinity\" (строка) → 400")
    void putInfinityStringRejected() throws Exception {
        performPut("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":\"Infinity\"}");
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=1e400 (переполнение double) → 400, errors[0].field заполнен")
    void putOverflowNumberRejected() throws Exception {
        mockMvc.perform(put(putPath())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":1e400}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("targetLessonsCount"))
                .andExpect(jsonPath("$.errors[0].message").value("targetLessonsCount must be an integer"))
                .andExpect(jsonPath("$.errors[0].message").value(not(containsString("VALUE_NUMBER_FLOAT"))));
        verify(topicService, never()).update(any(), any(), any(), any());
    }

    @Test
    @DisplayName("PUT: отсутствие поля targetLessonsCount трактуется как null (сброс)")
    void putMissingFieldAllowed() throws Exception {
        mockMvc.perform(put(putPath())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1}"))
                .andExpect(status().isOk());

        ArgumentCaptor<TopicUpdateRequest> captor = ArgumentCaptor.forClass(TopicUpdateRequest.class);
        verify(topicService).update(eq(SUBJECT_ID), eq(1L), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isNull();
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=null явно допустимо (сброс)")
    void putExplicitNullAllowed() throws Exception {
        mockMvc.perform(put(putPath())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":null}"))
                .andExpect(status().isOk());

        ArgumentCaptor<TopicUpdateRequest> captor = ArgumentCaptor.forClass(TopicUpdateRequest.class);
        verify(topicService).update(eq(SUBJECT_ID), eq(1L), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isNull();
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=1 (нижняя граница) → 200")
    void putBoundaryOneAccepted() throws Exception {
        performPutValid("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":1}");

        ArgumentCaptor<TopicUpdateRequest> captor = ArgumentCaptor.forClass(TopicUpdateRequest.class);
        verify(topicService).update(eq(SUBJECT_ID), eq(1L), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=10 (валидное) → 200")
    void putValidValueAccepted() throws Exception {
        performPutValid("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":10}");

        ArgumentCaptor<TopicUpdateRequest> captor = ArgumentCaptor.forClass(TopicUpdateRequest.class);
        verify(topicService).update(eq(SUBJECT_ID), eq(1L), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isEqualTo(10);
    }

    @Test
    @DisplayName("PUT: targetLessonsCount=50 (верхняя граница) → 200")
    void putBoundaryFiftyAccepted() throws Exception {
        performPutValid("{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":50}");

        ArgumentCaptor<TopicUpdateRequest> captor = ArgumentCaptor.forClass(TopicUpdateRequest.class);
        verify(topicService).update(eq(SUBJECT_ID), eq(1L), captor.capture(), eq(USER_ID));
        assertThat(captor.getValue().getTargetLessonsCount()).isEqualTo(50);
    }

}
