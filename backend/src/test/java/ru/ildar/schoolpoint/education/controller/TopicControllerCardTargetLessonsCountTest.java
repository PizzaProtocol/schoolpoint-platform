package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.education.application.service.TopicService;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BE-4.3: Controller-level тесты для {@link TopicController} с фокусом на поле
 * {@code targetLessonsCount} в ответе {@code GET /topics/{id}} (карточка темы).
 *
 * <p>Проверяется, что карточка темы использует тот же {@link TopicQueryService}
 * и тот же {@code TopicMapper}, что и список, поэтому {@code targetLessonsCount}
 * мапится одинаково. Также проверяется, что тела ошибок 404/403 не содержат
 * {@code targetLessonsCount}.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("TopicController: targetLessonsCount в карточке темы (BE-4.3)")
class TopicControllerCardTargetLessonsCountTest {

    private static final Long SUBJECT_ID = 100L;
    private static final Long USER_ID = 1L;
    private static final Long TOPIC_ID = 1L;

    @Mock
    private TopicQueryService topicQueryService;

    @Mock
    private TopicService topicService;

    @Mock
    private AuthorizationDiagnosticService authorizationDiagnosticService;

    @Mock
    private AuditFailureHandler auditFailureHandler;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        TopicController controller = new TopicController(topicService, topicQueryService);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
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
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        authorizationDiagnosticService,
                        auditFailureHandler))
                .build();
    }

    // ========================================================================
    //Кейс a) Тема с override = 4 → 200, $.targetLessonsCount = 4
    // ========================================================================

    @Test
    @DisplayName("Карточка темы: targetLessonsCount = 4 → 200")
    void cardReturnsTargetLessonsCountFour() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, 4, TopicStatus.PUBLISHED);

        when(topicQueryService.findById(SUBJECT_ID, TOPIC_ID))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", SUBJECT_ID, TOPIC_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(4));
    }

    // ========================================================================
    //Кейс b) Тема с null → 200, поле присутствует и равно null
    // ========================================================================

    @Test
    @DisplayName("Карточка темы: targetLessonsCount = null → 200, поле присутствует")
    void cardReturnsTargetLessonsCountNull() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, null, TopicStatus.DRAFT);

        when(topicQueryService.findById(SUBJECT_ID, TOPIC_ID))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", SUBJECT_ID, TOPIC_ID))
                .andExpect(status().isOk())
                // Поле присутствует в JSON: явный ассерт на содержимое строки защищает
                // от регрессии, если на TopicResponse повесят @JsonInclude(NON_NULL)
                // и поле исчезнет из сериализации.
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()))
                .andExpect(content().string(containsString("\"targetLessonsCount\":null")));
    }

    // ========================================================================
    //Кейс c) Несуществующий id → 404, тело без targetLessonsCount
    // ========================================================================

    @Test
    @DisplayName("Карточка темы: несуществующий id → 404, без targetLessonsCount в теле ошибки")
    void cardNotFoundReturnsErrorWithoutTargetLessonsCount() throws Exception {
        when(topicQueryService.findById(SUBJECT_ID, 999L))
                .thenThrow(new NotFoundException("Topic not found: 999"));

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", SUBJECT_ID, 999L))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.targetLessonsCount").doesNotExist());
    }

    // ========================================================================
    //Кейс d) Нет прав на чтение → 403, тело без targetLessonsCount
    // ========================================================================

    @Test
    @DisplayName("Карточка темы: нет прав на чтение → 403, без targetLessonsCount в теле ошибки")
    void cardAccessDeniedReturnsErrorWithoutTargetLessonsCount() throws Exception {
        // Примечание: standaloneSetup не поднимает Spring Security, поэтому
        // @PreAuthorize на контроллере здесь не срабатывает. Тест проверяет
        // проброс AccessDeniedException из сервиса через GlobalExceptionHandler
        // и отсутствие targetLessonsCount в теле 403-ответа. Полный путь 403
        // через security-фильтр — вне рамок BE-4.3.
        when(topicQueryService.findById(SUBJECT_ID, TOPIC_ID))
                .thenThrow(new AccessDeniedException("Access denied"));

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", SUBJECT_ID, TOPIC_ID))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.targetLessonsCount").doesNotExist());
    }

    // ========================================================================
    // Хелперы
    // ========================================================================

    private TopicResponse topicResponse(Long id, Integer targetLessonsCount, TopicStatus status) {
        TopicResponse response = new TopicResponse();
        response.setId(id);
        response.setTitle("Тема");
        response.setTargetLessonsCount(targetLessonsCount);
        response.setStatus(status);
        return response;
    }
}
