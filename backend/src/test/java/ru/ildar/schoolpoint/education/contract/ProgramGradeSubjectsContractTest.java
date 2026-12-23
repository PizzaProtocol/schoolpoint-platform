package ru.ildar.schoolpoint.education.contract;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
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
import ru.ildar.schoolpoint.education.application.service.ProgramService;
import ru.ildar.schoolpoint.education.controller.ProgramGradeSubjectController;
import ru.ildar.schoolpoint.education.controller.ProgramSubjectsController;

import java.util.List;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Контрактные тесты для {@code ProgramGradeSubjectResponse} и эндпоинтов
 * {@code GET /api/v1/programs/{programId}/subjects} и
 * {@code GET /api/v1/program-grade-subjects/{id}}.
 *
 * <p>Соответствие OpenAPI-схеме
 * {@code backend/docs/api/openapi-program-grade-subjects.yaml}.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ProgramGradeSubjects contract: summaries with lesson aggregates")
class ProgramGradeSubjectsContractTest {

    private static final Long PROGRAM_ID = 10L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long USER_ID = 42L;

    @Mock
    private ProgramService programService;

    @Mock
    private ProgramGradeSubjectService programGradeSubjectService;

    @Mock
    private AuthorizationDiagnosticService authorizationDiagnosticService;

    @Mock
    private AuditFailureHandler auditFailureHandler;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        ProgramSubjectsController programSubjectsController = new ProgramSubjectsController(programService);
        ProgramGradeSubjectController programGradeSubjectController =
                new ProgramGradeSubjectController(programGradeSubjectService);

        mockMvc = MockMvcBuilders.standaloneSetup(programSubjectsController, programGradeSubjectController)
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

    @Test
    @DisplayName("GET /programs/{programId}/subjects: все поля ProgramGradeSubjectResponse включая агрегаты")
    void getProgramSubjectsMatchesOpenApiSchema() throws Exception {
        when(programService.getSubjects(PROGRAM_ID, USER_ID))
                .thenReturn(List.of(subjectResponse()));

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", PROGRAM_ID))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").isNumber())
                .andExpect(jsonPath("$[0].programGradeId").isNumber())
                .andExpect(jsonPath("$[0].programId").isNumber())
                .andExpect(jsonPath("$[0].gradeLevelId").isNumber())
                .andExpect(jsonPath("$[0].gradeLevelName").isString())
                .andExpect(jsonPath("$[0].gradeLevel").isNumber())
                .andExpect(jsonPath("$[0].subjectId").isNumber())
                .andExpect(jsonPath("$[0].subjectName").isString())
                .andExpect(jsonPath("$[0].sortOrder").isNumber())
                .andExpect(jsonPath("$[0].active").isBoolean())
                .andExpect(jsonPath("$[0].lessonsActualTotal", is(7)))
                .andExpect(jsonPath("$[0].lessonsPlannedTotal", is(10)));
    }

    @Test
    @DisplayName("GET /program-grade-subjects/{id}: все поля ProgramGradeSubjectResponse включая агрегаты")
    void getProgramGradeSubjectMatchesOpenApiSchema() throws Exception {
        when(programGradeSubjectService.getById(SUBJECT_ID, USER_ID))
                .thenReturn(subjectResponse());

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
    }

    @Test
    @DisplayName("404-ответы соответствуют схеме ErrorResponse")
    void notFoundResponsesMatchErrorSchema() throws Exception {
        when(programService.getSubjects(PROGRAM_ID, USER_ID))
                .thenThrow(new NotFoundException("Program not found: " + PROGRAM_ID));
        when(programGradeSubjectService.getById(SUBJECT_ID, USER_ID))
                .thenThrow(new NotFoundException("ProgramGradeSubject not found: " + SUBJECT_ID));

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", PROGRAM_ID))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", SUBJECT_ID))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));
    }

    private static ProgramGradeSubjectResponse subjectResponse() {
        return new ProgramGradeSubjectResponse(
                100L,
                20L,
                PROGRAM_ID,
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
