package ru.ildar.schoolpoint.education.controller;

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
import ru.ildar.schoolpoint.education.application.service.ProgramService;

import java.util.List;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.instanceOf;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("ProgramSubjectsController: GET /api/v1/programs/{programId}/subjects")
class ProgramSubjectsControllerTest {

    private static final Long PROGRAM_ID = 10L;
    private static final Long USER_ID = 42L;

    // Зависимости конструктора GlobalExceptionHandler.
    // При NotFoundException (404) они не вызываются — только в обработчике AccessDeniedException.
    @Mock
    private ProgramService programService;

    @Mock
    private AuthorizationDiagnosticService authorizationDiagnosticService;

    @Mock
    private AuditFailureHandler auditFailureHandler;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        ProgramSubjectsController controller = new ProgramSubjectsController(programService);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(
                        new TestCurrentUserArgumentResolver(USER_ID)
                )
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        authorizationDiagnosticService,
                        auditFailureHandler))
                .build();
    }

    @Test
    @DisplayName("Возвращает 200 и lessonsActualTotal/lessonsPlannedTotal для каждого предмета (contains)")
    void getProgramSubjects_shouldReturnLessonsTotalsForEachSubject() throws Exception {
        // Порядок элементов гарантирован репозиторием: ORDER BY gl.sortOrder ASC, pgs.sortOrder ASC, pgs.id ASC
        ProgramGradeSubjectResponse math = new ProgramGradeSubjectResponse(
                100L, 20L, PROGRAM_ID, 1L, "5 класс", 5, 3L, "Математика", 1, true, 10, 15);
        ProgramGradeSubjectResponse russian = new ProgramGradeSubjectResponse(
                101L, 20L, PROGRAM_ID, 1L, "5 класс", 5, 4L, "Русский язык", 2, true, 20, 25);
        ProgramGradeSubjectResponse literature = new ProgramGradeSubjectResponse(
                102L, 20L, PROGRAM_ID, 1L, "5 класс", 5, 5L, "Литература", 3, true, 30, 35);

        List<ProgramGradeSubjectResponse> subjects = List.of(math, russian, literature);

        when(programService.getSubjects(PROGRAM_ID, USER_ID)).thenReturn(subjects);

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", PROGRAM_ID))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$", hasSize(3)))
                // Поэлементные проверки: каждое значение не null и имеет числовой тип
                .andExpect(jsonPath("$[*].lessonsActualTotal", everyItem(notNullValue())))
                .andExpect(jsonPath("$[*].lessonsPlannedTotal", everyItem(notNullValue())))
                .andExpect(jsonPath("$[*].lessonsActualTotal", everyItem(instanceOf(Number.class))))
                .andExpect(jsonPath("$[*].lessonsPlannedTotal", everyItem(instanceOf(Number.class))))
                // Поля имеют ожидаемые числовые значения в порядке, заданном сервисом (sortOrder)
                .andExpect(jsonPath("$[*].lessonsActualTotal").value(contains(10, 20, 30)))
                .andExpect(jsonPath("$[*].lessonsPlannedTotal").value(contains(15, 25, 35)))
                // Дополнительно: точные значения по индексам
                .andExpect(jsonPath("$[0].lessonsActualTotal", is(10)))
                .andExpect(jsonPath("$[0].lessonsPlannedTotal", is(15)))
                .andExpect(jsonPath("$[1].lessonsActualTotal", is(20)))
                .andExpect(jsonPath("$[1].lessonsPlannedTotal", is(25)))
                .andExpect(jsonPath("$[2].lessonsActualTotal", is(30)))
                .andExpect(jsonPath("$[2].lessonsPlannedTotal", is(35)));

        verify(programService).getSubjects(PROGRAM_ID, USER_ID);
    }

    @Test
    @DisplayName("Передаёт currentUser.userId() в сервис и возвращает 200 с полным JSON-контрактом")
    void getSubjectsPassesCurrentUserAndReturnsResponseStructure() throws Exception {
        ProgramGradeSubjectResponse response = new ProgramGradeSubjectResponse(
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

        when(programService.getSubjects(PROGRAM_ID, USER_ID))
                .thenReturn(List.of(response));

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", PROGRAM_ID))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is(100)))
                .andExpect(jsonPath("$[0].programGradeId", is(20)))
                .andExpect(jsonPath("$[0].programId", is(10)))
                .andExpect(jsonPath("$[0].gradeLevelId", is(1)))
                .andExpect(jsonPath("$[0].gradeLevelName", is("5 класс")))
                .andExpect(jsonPath("$[0].gradeLevel", is(5)))
                .andExpect(jsonPath("$[0].subjectId", is(3)))
                .andExpect(jsonPath("$[0].subjectName", is("Математика")))
                .andExpect(jsonPath("$[0].sortOrder", is(1)))
                .andExpect(jsonPath("$[0].active", is(true)))
                // Явная проверка числового типа и значения агрегатов уроков
                .andExpect(jsonPath("$[0].lessonsActualTotal").isNumber())
                .andExpect(jsonPath("$[0].lessonsActualTotal", is(7)))
                .andExpect(jsonPath("$[0].lessonsPlannedTotal").isNumber())
                .andExpect(jsonPath("$[0].lessonsPlannedTotal", is(10)));

        verify(programService).getSubjects(PROGRAM_ID, USER_ID);
    }

    @Test
    @DisplayName("Пустой список возвращает 200 и []")
    void getSubjectsReturnsEmptyArray() throws Exception {
        when(programService.getSubjects(PROGRAM_ID, USER_ID))
                .thenReturn(List.of());

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", PROGRAM_ID))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$", hasSize(0)));

        verify(programService).getSubjects(PROGRAM_ID, USER_ID);
    }

    @Test
    @DisplayName("Несуществующая программа → 404 с телом ErrorResponse")
    void getSubjectsNonExistentProgramReturns404() throws Exception {
        when(programService.getSubjects(PROGRAM_ID, USER_ID))
                .thenThrow(new NotFoundException("Program not found: " + PROGRAM_ID));

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", PROGRAM_ID))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.message", is("Program not found: " + PROGRAM_ID)))
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        verify(programService).getSubjects(PROGRAM_ID, USER_ID);
        // При NotFoundException (404) authorizationDiagnosticService и auditFailureHandler не вызываются
        verifyNoInteractions(authorizationDiagnosticService, auditFailureHandler);
    }
}
