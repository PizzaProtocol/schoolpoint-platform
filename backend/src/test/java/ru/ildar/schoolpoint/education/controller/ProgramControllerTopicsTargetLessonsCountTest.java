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
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramService;
import ru.ildar.schoolpoint.education.application.service.ProgramContentReadinessService;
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
 * BE-7.4: Controller-level тесты для {@link ProgramController} с фокусом на поле
 * {@code targetLessonsCount} в ответе
 * {@code GET /api/v1/programs/{programId}/subjects/{subjectId}/topics}
 * (вложенный список тем по программе и предмету).
 *
 * <p>Проверяется, что каждый элемент списка содержит поле
 * {@code targetLessonsCount} со значением из {@link TopicResponse} (включая {@code null}).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ProgramController: targetLessonsCount в списке тем по программе и предмету (BE-7.4)")
class ProgramControllerTopicsTargetLessonsCountTest {

    private static final Long PROGRAM_ID = 10L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long USER_ID = 1L;

    @Mock
    private ProgramService programService;

    @Mock
    private ProgramContentReadinessService programContentReadinessService;

    @Mock
    private AuthorizationDiagnosticService authorizationDiagnosticService;

    @Mock
    private AuditFailureHandler auditFailureHandler;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        ProgramController controller = new ProgramController(
                programService,
                programContentReadinessService
        );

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

        // Default stubbing: список из 3 тем с targetLessonsCount = 4, null, 25
        lenient().when(programService.getTopicsByProgramAndSubject(eq(PROGRAM_ID), eq(SUBJECT_ID)))
                .thenAnswer(invocation -> buildTopicResponses());
    }

    /**
     * Строит список из 3 тем с разными значениями {@code targetLessonsCount}:
     * 4, null, 25.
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
    // Кейс: вложенный список тем — проверка targetLessonsCount в каждом элементе
    // ========================================================================

    @Test
    @DisplayName("Вложенный список тем: targetLessonsCount = 4, null, 25 для трёх тем")
    void topicsByProgramAndSubjectReturnTargetLessonsCount() throws Exception {
        mockMvc.perform(get("/api/v1/programs/{programId}/subjects/{subjectId}/topics", PROGRAM_ID, SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].targetLessonsCount", is(4)))
                .andExpect(jsonPath("$[1].targetLessonsCount", nullValue()))
                .andExpect(jsonPath("$[2].targetLessonsCount", is(25)));
    }

    // ========================================================================
    // Кейс: пустой список тем — контракт не ломается
    // ========================================================================

    @Test
    @DisplayName("Пустой список тем по программе и предмету возвращает [] без ошибок сериализации")
    void topicsByProgramAndSubjectEmptyListReturnsEmptyArray() throws Exception {
        when(programService.getTopicsByProgramAndSubject(any(), any()))
                .thenReturn(List.of());

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects/{subjectId}/topics", PROGRAM_ID, SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }
}
