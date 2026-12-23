package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramGradeSubjectService;

import java.util.List;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.instanceOf;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * MockMvc-тесты для {@code GET /api/v1/program-grade-subjects/{id}} и
 * {@code GET /api/v1/program-grade-subjects}.
 *
 * <p>Проверяется проброс {@code currentUser.userId()} в сервис, HTTP/JSON-контракт
 * {@link ProgramGradeSubjectResponse} (включая агрегаты уроков) и 404-ответ.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ProgramGradeSubjectController: GET /api/v1/program-grade-subjects/{id}")
class ProgramGradeSubjectControllerTest {

    private static final Long SUBJECT_ID = 100L;
    private static final Long USER_ID = 42L;

    // Зависимости конструктора GlobalExceptionHandler.
    // При NotFoundException (404) они не вызываются — только в обработчике AccessDeniedException.
    @Mock
    private ProgramGradeSubjectService programGradeSubjectService;

    @Mock
    private AuthorizationDiagnosticService authorizationDiagnosticService;

    @Mock
    private AuditFailureHandler auditFailureHandler;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        ProgramGradeSubjectController controller = new ProgramGradeSubjectController(programGradeSubjectService);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(
                        new PageableHandlerMethodArgumentResolver(),
                        new TestCurrentUserArgumentResolver(USER_ID)
                )
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        authorizationDiagnosticService,
                        auditFailureHandler))
                .build();
    }

    @Test
    @DisplayName("GET /{id}: передаёт currentUser.userId() и возвращает 200 с полным JSON-контрактом")
    void getProgramGradeSubject_whenExists_shouldReturnLessonsTotals() throws Exception {
        ProgramGradeSubjectResponse response = subjectResponse();

        when(programGradeSubjectService.getById(SUBJECT_ID, USER_ID)).thenReturn(response);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", SUBJECT_ID))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.id", is(100)))
                .andExpect(jsonPath("$.programGradeId", is(20)))
                .andExpect(jsonPath("$.programId", is(10)))
                .andExpect(jsonPath("$.gradeLevelId", is(1)))
                .andExpect(jsonPath("$.gradeLevelName", is("5 класс")))
                .andExpect(jsonPath("$.gradeLevel", is(5)))
                .andExpect(jsonPath("$.subjectId", is(3)))
                .andExpect(jsonPath("$.subjectName", is("Математика")))
                .andExpect(jsonPath("$.sortOrder", is(1)))
                .andExpect(jsonPath("$.active", is(true)))
                // Поля агрегатов уроков присутствуют, не null, числового типа и имеют ожидаемые значения
                .andExpect(jsonPath("$.lessonsActualTotal", notNullValue()))
                .andExpect(jsonPath("$.lessonsActualTotal").isNumber())
                .andExpect(jsonPath("$.lessonsActualTotal", is(7)))
                .andExpect(jsonPath("$.lessonsPlannedTotal", notNullValue()))
                .andExpect(jsonPath("$.lessonsPlannedTotal").isNumber())
                .andExpect(jsonPath("$.lessonsPlannedTotal", is(10)));

        verify(programGradeSubjectService).getById(SUBJECT_ID, USER_ID);
    }

    @Test
    @DisplayName("GET /{id}: несуществующий program grade subject → 404 с телом ErrorResponse")
    void getProgramGradeSubject_whenNotFound_shouldReturn404() throws Exception {
        when(programGradeSubjectService.getById(SUBJECT_ID, USER_ID))
                .thenThrow(new NotFoundException("ProgramGradeSubject not found: " + SUBJECT_ID));

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", SUBJECT_ID))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.message", is("ProgramGradeSubject not found: " + SUBJECT_ID)))
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        verify(programGradeSubjectService).getById(SUBJECT_ID, USER_ID);
        // При NotFoundException (404) authorizationDiagnosticService и auditFailureHandler не вызываются
        verifyNoInteractions(authorizationDiagnosticService, auditFailureHandler);
    }

    @Test
    @DisplayName("GET /: передаёт currentUser.userId() в поиск и возвращает страницу с агрегатами")
    void searchPassesCurrentUserAndReturnsAggregates() throws Exception {
        ProgramGradeSubjectResponse first = subjectResponse(100L, "Математика", 1, 7, 10);
        ProgramGradeSubjectResponse second = subjectResponse(101L, "Физика", 2, 12, 15);

        Page<ProgramGradeSubjectResponse> page = new PageImpl<>(
                List.of(first, second), PageRequest.of(0, 20), 2);

        when(programGradeSubjectService.search(
                isNull(), isNull(), isNull(), isNull(), isNull(), any(Pageable.class), eq(USER_ID)))
                .thenReturn(page);

        mockMvc.perform(get("/api/v1/program-grade-subjects"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.content", hasSize(2)))
                // Поэлементные проверки на всём массиве content[*]
                .andExpect(jsonPath("$.content[*].lessonsActualTotal", everyItem(notNullValue())))
                .andExpect(jsonPath("$.content[*].lessonsPlannedTotal", everyItem(notNullValue())))
                .andExpect(jsonPath("$.content[*].lessonsActualTotal", everyItem(instanceOf(Number.class))))
                .andExpect(jsonPath("$.content[*].lessonsPlannedTotal", everyItem(instanceOf(Number.class))))
                // Значения в порядке, заданном репозиторием (ORDER BY gl.sortOrder, pgs.sortOrder, pgs.id)
                .andExpect(jsonPath("$.content[*].lessonsActualTotal").value(contains(7, 12)))
                .andExpect(jsonPath("$.content[*].lessonsPlannedTotal").value(contains(10, 15)));

        verify(programGradeSubjectService).search(
                isNull(), isNull(), isNull(), isNull(), isNull(), any(Pageable.class), eq(USER_ID));
    }

    private static ProgramGradeSubjectResponse subjectResponse() {
        return subjectResponse(100L, "Математика", 1, 7, 10);
    }

    private static ProgramGradeSubjectResponse subjectResponse(
            Long id,
            String subjectName,
            int sortOrder,
            int lessonsActualTotal,
            int lessonsPlannedTotal
    ) {
        return new ProgramGradeSubjectResponse(
                id,
                20L,          // programGradeId
                10L,          // programId
                1L,           // gradeLevelId
                "5 класс",    // gradeLevelName
                5,            // gradeLevel
                id - 97L,     // subjectId: тестовое упрощение. В реальном DTO id и subjectId независимы
                subjectName,
                sortOrder,
                true,         // active
                lessonsActualTotal,
                lessonsPlannedTotal
        );
    }
}
