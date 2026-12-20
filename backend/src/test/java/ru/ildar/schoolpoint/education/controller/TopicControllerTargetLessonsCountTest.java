package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.core.MethodParameter;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.education.application.service.TopicService;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;

import java.util.List;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BE-4.2: Controller-level тесты для {@link TopicController} с фокусом на поле
 * {@code targetLessonsCount} в ответе {@code GET /topics} (список).
 *
 * <p>Проверяется, что каждый элемент {@code Page<TopicResponse>} содержит поле
 * {@code targetLessonsCount} со значением из сущности темы (включая {@code null}),
 * независимо от пагинации и фильтров.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("TopicController: targetLessonsCount в списке тем (BE-4.2)")
class TopicControllerTargetLessonsCountTest {

    private static final Long SUBJECT_ID = 100L;
    private static final Long USER_ID = 1L;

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
                        authorizationDiagnosticService,
                        auditFailureHandler))
                .build();

        // Default stubbing: возвращаем список из 3 тем с targetLessonsCount = 4, null, 25
        lenient().when(topicQueryService.findTopics(eq(SUBJECT_ID), any(), any(), any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(3, Pageable.class);
                    List<TopicResponse> content = buildTopicResponses();
                    return new PageImpl<>(content, pageable, content.size());
                });
    }

    /**
     * Строит список из 3 тем с разными значениями {@code targetLessonsCount}:
     * 4, null, 25 — как требуется кейсом №1.
     */
    private List<TopicResponse> buildTopicResponses() {
        TopicResponse t1 = new TopicResponse();
        t1.setId(1L);
        t1.setTitle("Тема с override = 4");
        t1.setTargetLessonsCount(4);
        t1.setStatus(TopicStatus.PUBLISHED);

        TopicResponse t2 = new TopicResponse();
        t2.setId(2L);
        t2.setTitle("Тема с override = null");
        t2.setTargetLessonsCount(null);
        t2.setStatus(TopicStatus.DRAFT);

        TopicResponse t3 = new TopicResponse();
        t3.setId(3L);
        t3.setTitle("Тема с override = 25");
        t3.setTargetLessonsCount(25);
        t3.setStatus(TopicStatus.PUBLISHED);

        return List.of(t1, t2, t3);
    }

    // ========================================================================
    // Кейс 1: Список из 3 тем — проверка $.content[0..2].targetLessonsCount
    // ========================================================================

    @Test
    @DisplayName("Возвращает targetLessonsCount 4, null, 25 для трёх тем")
    void listReturnsTargetLessonsCountForThreeTopics() throws Exception {
        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(3)))
                .andExpect(jsonPath("$.content[0].targetLessonsCount", is(4)))
                .andExpect(jsonPath("$.content[1].targetLessonsCount", nullValue()))
                .andExpect(jsonPath("$.content[2].targetLessonsCount", is(25)));
    }

    // ========================================================================
    // Кейс 2: Пустой список тем — контракт не ломается
    // ========================================================================

    @Test
    @DisplayName("Пустой список тем возвращает content: [] без ошибок сериализации")
    void emptyListReturnsContentArray() throws Exception {
        when(topicQueryService.findTopics(any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)));
    }

    // ========================================================================
    // Кейс 3: Фильтр по статусу — поле присутствует в каждом элементе
    // ========================================================================

    @Test
    @DisplayName("Фильтр по статусу: targetLessonsCount присутствует в каждом элементе")
    void listWithStatusFilterIncludesTargetLessonsCount() throws Exception {
        when(topicQueryService.findTopics(any(), any(), any(), any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(3, Pageable.class);
                    List<TopicResponse> content = List.of(
                            topicWithTargetLessonsCount(1L, 4, TopicStatus.PUBLISHED),
                            topicWithTargetLessonsCount(3L, 25, TopicStatus.PUBLISHED)
                    );
                    return new PageImpl<>(content, pageable, content.size());
                });

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", SUBJECT_ID)
                        .param("status", "PUBLISHED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].targetLessonsCount", is(4)))
                .andExpect(jsonPath("$.content[1].targetLessonsCount", is(25)));
    }

    // ========================================================================
    // Кейс 4: Фильтр по предмету — поле присутствует в каждом элементе
    // ========================================================================
    //
    // В данном API предмет (subject) фиксируется через pathVariable subjectId,
    // поэтому «фильтр по предмету» означает запрос к конкретному subjectId.
    // Проверяем, что для другого subjectId поле тоже присутствует.

    @Test
    @DisplayName("Для другого subjectId поле targetLessonsCount присутствует в каждом элементе")
    void listForAnotherSubjectIncludesTargetLessonsCount() throws Exception {
        Long anotherSubjectId = 200L;
        when(topicQueryService.findTopics(any(), any(), any(), any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(3, Pageable.class);
                    List<TopicResponse> content = List.of(
                            topicWithTargetLessonsCount(10L, null, TopicStatus.DRAFT),
                            topicWithTargetLessonsCount(11L, 7, TopicStatus.PUBLISHED)
                    );
                    return new PageImpl<>(content, pageable, content.size());
                });

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", anotherSubjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].targetLessonsCount", nullValue()))
                .andExpect(jsonPath("$.content[1].targetLessonsCount", is(7)));
    }

    // ========================================================================
    // Кейс 5: Явная проверка null и числового значения
    // ========================================================================

    @Test
    @DisplayName("Явная проверка null и числового значения targetLessonsCount")
    void explicitNullAndNumericTargetLessonsCount() throws Exception {
        when(topicQueryService.findTopics(any(), any(), any(), any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(3, Pageable.class);
                    List<TopicResponse> content = List.of(
                            topicWithTargetLessonsCount(1L, 4, TopicStatus.PUBLISHED),
                            topicWithTargetLessonsCount(2L, null, TopicStatus.DRAFT)
                    );
                    return new PageImpl<>(content, pageable, content.size());
                });

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].targetLessonsCount", is(4)))
                .andExpect(jsonPath("$.content[1].targetLessonsCount", nullValue()));
    }

    // ========================================================================
    // Пагинация: поле присутствует независимо от page/size/sort
    // ========================================================================

    @Test
    @DisplayName("Пагинация: targetLessonsCount присутствует при page/size/sort")
    void listWithPaginationIncludesTargetLessonsCount() throws Exception {
        when(topicQueryService.findTopics(any(), any(), any(), any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(3, Pageable.class);
                    List<TopicResponse> content = List.of(
                            topicWithTargetLessonsCount(1L, 4, TopicStatus.PUBLISHED)
                    );
                    return new PageImpl<>(content, pageable, 1);
                });

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics", SUBJECT_ID)
                        .param("page", "0")
                        .param("size", "10")
                        .param("sort", "sortOrder,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].targetLessonsCount", is(4)));
    }

    // ========================================================================
    // Вспомогательные методы
    // ========================================================================

    private TopicResponse topicWithTargetLessonsCount(Long id, Integer targetLessonsCount, TopicStatus status) {
        TopicResponse t = new TopicResponse();
        t.setId(id);
        t.setTitle("Тема " + id);
        t.setTargetLessonsCount(targetLessonsCount);
        t.setStatus(status);
        return t;
    }
}
