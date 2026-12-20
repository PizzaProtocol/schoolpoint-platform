package ru.ildar.schoolpoint.education.contract;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.education.application.service.TopicService;
import ru.ildar.schoolpoint.education.controller.TopicController;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BE-7.6: Контрактные тесты для тем.
 *
 * <p>Проверяется соответствие фактических ответов OpenAPI-схеме
 * ({@code backend/docs/api/openapi-topics.yaml} и
 * {@code backend/docs/api/openapi-topics-patch.yaml}):
 * <ul>
 *   <li>{@code PATCH /program-grade-subjects/{subjectId}/topics/{id}} — три варианта
 *       {@code targetLessonsCount}: число, {@code null}, отсутствие поля.</li>
 *   <li>Ответы 400/403/404 соответствуют схеме {@code ErrorResponse}.</li>
 *   <li>{@code GET /program-grade-subjects/{subjectId}/topics} — поле
 *       {@code targetLessonsCount} присутствует (число или null).</li>
 *   <li>{@code GET /program-grade-subjects/{subjectId}/topics/{id}} — поле
 *       {@code targetLessonsCount} присутствует (число или null).</li>
 * </ul>
 *
 * <p>Тесты изолированы: сервисы замоканы, Spring Security не поднимается.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Topic contract: PATCH/GET /topics (BE-7.6)")
class TopicContractTest {

    private static final Long SUBJECT_ID = 100L;
    private static final Long USER_ID = 1L;
    private static final Long TOPIC_ID = 1L;

    @Mock
    private TopicService topicService;

    @Mock
    private TopicQueryService topicQueryService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        TopicController controller = new TopicController(topicService, topicQueryService);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(
                        new PageableHandlerMethodArgumentResolver(),
                        new HandlerMethodArgumentResolver() {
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
                        null,
                        null))
                .build();
    }

    // ========================================================================
    // PATCH /topics/{id} — targetLessonsCount: число (валидное)
    // ========================================================================

    @Test
    @DisplayName("PATCH /topics/{id}: targetLessonsCount = 10 → 200, topic с targetLessonsCount = 10")
    void patchTopic_targetLessonsCountNumber_returns200() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, 10);

        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenReturn(response);

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Новое название",
                                  "sortOrder": 3,
                                  "targetLessonsCount": 10
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(10));
    }

    // ========================================================================
    // PATCH /topics/{id} — targetLessonsCount: null
    // ========================================================================

    @Test
    @DisplayName("PATCH /topics/{id}: targetLessonsCount = null → 200, targetLessonsCount = null")
    void patchTopic_targetLessonsCountNull_returns200() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, null);

        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenReturn(response);

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Новое название",
                                  "sortOrder": 3,
                                  "targetLessonsCount": null
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));
    }

    // ========================================================================
    // PATCH /topics/{id} — targetLessonsCount отсутствует
    // ========================================================================

    @Test
    @DisplayName("PATCH /topics/{id}: targetLessonsCount отсутствует → 200 (поле не передано, presence-семантика)")
    void patchTopic_targetLessonsCountAbsent_returns200() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, null);

        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenReturn(response);

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Новое название",
                                  "sortOrder": 3
                                }
                                """))
                .andExpect(status().isOk());
    }

    // ========================================================================
    // PATCH /topics/{id} — ошибки 400/403/404
    // ========================================================================

    @Test
    @DisplayName("PATCH /topics/{id}: пустой title → 400 с телом ошибки ErrorResponse")
    void patchTopic_blankTitle_returns400() throws Exception {
        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenThrow(new BusinessException("Title must not be blank"));

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "   "
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    @DisplayName("PATCH /topics/{id}: targetLessonsCount = 100 (вне диапазона) → 400 с телом ошибки")
    void patchTopic_targetLessonsCountOutOfRange_returns400() throws Exception {
        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenThrow(new BusinessException("Target lessons count must be between 1 and 50"));

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Новое название",
                                  "sortOrder": 3,
                                  "targetLessonsCount": 100
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    @DisplayName("PATCH /topics/{id}: нет прав на редактирование → 403 с телом ошибки")
    void patchTopic_accessDenied_returns403() throws Exception {
        // standaloneSetup не поднимает Spring Security, поэтому @PreAuthorize
        // не срабатывает. Проверяем проброс AccessDeniedException из сервиса.
        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenThrow(new AccessDeniedException("Access denied"));

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Новое название",
                                  "sortOrder": 3,
                                  "targetLessonsCount": 10
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    @DisplayName("PATCH /topics/{id}: тема не найдена → 404 с телом ошибки")
    void patchTopic_notFound_returns404() throws Exception {
        lenient().when(topicService.patch(eq(SUBJECT_ID), eq(TOPIC_ID), any(), eq(USER_ID)))
                .thenThrow(new NotFoundException("Topic not found: " + TOPIC_ID));

        mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Новое название",
                                  "sortOrder": 3,
                                  "targetLessonsCount": 10
                                }
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.message").isString());
    }

    // ========================================================================
    // GET /topics — список с targetLessonsCount
    // ========================================================================

    @Test
    @DisplayName("GET /topics: каждая тема содержит targetLessonsCount (число или null)")
    void listTopics_targetLessonsCountPresent() throws Exception {
        lenient().when(topicQueryService.findTopics(any(), any(), any(), any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(3, Pageable.class);
                    var content = java.util.List.of(
                            topicWithTargetLessonsCount(1L, 4, TopicStatus.PUBLISHED),
                            topicWithTargetLessonsCount(2L, null, TopicStatus.DRAFT),
                            topicWithTargetLessonsCount(3L, 25, TopicStatus.PUBLISHED)
                    );
                    return new org.springframework.data.domain.PageImpl<>(content, pageable, content.size());
                });

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", org.hamcrest.Matchers.hasSize(3)))
                .andExpect(jsonPath("$.content[0].targetLessonsCount", org.hamcrest.Matchers.is(4)))
                .andExpect(jsonPath("$.content[1].targetLessonsCount", nullValue()))
                .andExpect(jsonPath("$.content[2].targetLessonsCount", org.hamcrest.Matchers.is(25)));
    }

    // ========================================================================
    // GET /topics/{id} — карточка с targetLessonsCount
    // ========================================================================

    @Test
    @DisplayName("GET /topics/{id}: targetLessonsCount = 4 → 200, поле присутствует")
    void getTopic_targetLessonsCountNumber_returns200() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, 4);

        lenient().when(topicQueryService.findById(eq(SUBJECT_ID), eq(TOPIC_ID)))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(4));
    }

    @Test
    @DisplayName("GET /topics/{id}: targetLessonsCount = null → 200, поле присутствует")
    void getTopic_targetLessonsCountNull_returns200() throws Exception {
        TopicResponse response = topicResponse(TOPIC_ID, null);

        lenient().when(topicQueryService.findById(eq(SUBJECT_ID), eq(TOPIC_ID)))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}",
                        SUBJECT_ID, TOPIC_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));
    }

    // ========================================================================
    // Хелперы
    // ========================================================================

    private TopicResponse topicResponse(Long id, Integer targetLessonsCount) {
        TopicResponse response = new TopicResponse();
        response.setId(id);
        response.setTitle("Тема");
        response.setSortOrder(1);
        response.setStatus(TopicStatus.PUBLISHED);
        response.setTargetLessonsCount(targetLessonsCount);
        return response;
    }

    private TopicResponse topicWithTargetLessonsCount(Long id, Integer targetLessonsCount, TopicStatus status) {
        TopicResponse t = new TopicResponse();
        t.setId(id);
        t.setTitle("Тема " + id);
        t.setSortOrder(1);
        t.setTargetLessonsCount(targetLessonsCount);
        t.setStatus(status);
        return t;
    }
}
