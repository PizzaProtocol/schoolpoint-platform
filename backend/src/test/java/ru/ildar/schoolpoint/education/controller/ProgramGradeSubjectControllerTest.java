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

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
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
    }

    @Test
    @DisplayName("GET /{id}: передаёт currentUser.userId() и возвращает 200 с полным JSON-контрактом")
    void getByIdPassesCurrentUserAndReturnsResponseStructure() throws Exception {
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
                .andExpect(jsonPath("$.lessonsActualTotal", is(7)))
                .andExpect(jsonPath("$.lessonsPlannedTotal", is(10)));

        verify(programGradeSubjectService).getById(SUBJECT_ID, USER_ID);
    }

    @Test
    @DisplayName("GET /{id}: несуществующий program grade subject → 404 с телом ErrorResponse")
    void getByIdNotFoundReturns404() throws Exception {
        when(programGradeSubjectService.getById(SUBJECT_ID, USER_ID))
                .thenThrow(new NotFoundException("ProgramGradeSubject not found: " + SUBJECT_ID));

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", SUBJECT_ID))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.message", is("ProgramGradeSubject not found: " + SUBJECT_ID)))
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        verify(programGradeSubjectService).getById(SUBJECT_ID, USER_ID);
    }

    @Test
    @DisplayName("GET /: передаёт currentUser.userId() в поиск и возвращает страницу с агрегатами")
    void searchPassesCurrentUserAndReturnsAggregates() throws Exception {
        Page<ProgramGradeSubjectResponse> page = new PageImpl<>(
                List.of(subjectResponse()), PageRequest.of(0, 20), 1);

        when(programGradeSubjectService.search(
                isNull(), isNull(), isNull(), isNull(), isNull(), any(Pageable.class), eq(USER_ID)))
                .thenReturn(page);

        mockMvc.perform(get("/api/v1/program-grade-subjects"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].lessonsActualTotal", is(7)))
                .andExpect(jsonPath("$.content[0].lessonsPlannedTotal", is(10)));

        verify(programGradeSubjectService).search(
                isNull(), isNull(), isNull(), isNull(), isNull(), any(Pageable.class), eq(USER_ID));
    }

    private static ProgramGradeSubjectResponse subjectResponse() {
        return new ProgramGradeSubjectResponse(
                100L,
                20L,
                10L,
                1L,
                "5 класс",
                5,
                3L,
                "Математика",
                1,
                true,
                7,
                10
        );
    }
}
