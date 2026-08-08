package ru.ildar.schoolpoint.content.context.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.content.context.dto.GradeContextResponse;
import ru.ildar.schoolpoint.content.context.dto.ProgramContextResponse;
import ru.ildar.schoolpoint.content.context.dto.SubjectContextResponse;
import ru.ildar.schoolpoint.content.context.service.AcademicContextQueryService;
import ru.ildar.schoolpoint.education.domain.model.ProgramStatus;

import java.util.List;

import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("AcademicContextController MVC")
class AcademicContextControllerTest {

    private MockMvc mockMvc;

    @Mock
    private AcademicContextQueryService contextQueryService;

    @Mock
    private ErrorCodeHttpStatusResolver statusResolver;

    @BeforeEach
    void setUp() {
        lenient().when(statusResolver.resolve("NOT_FOUND")).thenReturn(HttpStatus.NOT_FOUND);

        var controller = new AcademicContextController(contextQueryService);
        var handler = new GlobalExceptionHandler(statusResolver,
                Mockito.mock(AuthorizationDiagnosticService.class),
                Mockito.mock(AuditFailureHandler.class));
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(handler)
                .build();
    }

    @Nested
    @DisplayName("GET /api/content/context/programs")
    class GetPrograms {

        @Test
        @DisplayName("returns 200 with programs list")
        void returnsPrograms() throws Exception {
            given(contextQueryService.findPrograms())
                    .willReturn(List.of(new ProgramContextResponse(1L, "Program 1", 1L, false, ProgramStatus.DRAFT)));

            mockMvc.perform(get("/api/content/context/programs"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$[0].id").value(1))
                    .andExpect(jsonPath("$[0].name").value("Program 1"))
                    .andExpect(jsonPath("$[0].status").value("DRAFT"));

            verify(contextQueryService).findPrograms();
        }

        @Test
        @DisplayName("returns empty array when no programs")
        void returnsEmpty() throws Exception {
            given(contextQueryService.findPrograms()).willReturn(List.of());

            mockMvc.perform(get("/api/content/context/programs"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$").isEmpty());

            verify(contextQueryService).findPrograms();
        }
    }

    @Nested
    @DisplayName("GET /api/content/context/programs/{programId}/subjects")
    class GetSubjects {

        @Test
        @DisplayName("returns 200 with subjects for existing program")
        void returnsSubjects() throws Exception {
            given(contextQueryService.findSubjects(1L))
                    .willReturn(List.of(new SubjectContextResponse(10L, "Math")));

            mockMvc.perform(get("/api/content/context/programs/1/subjects"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$[0].id").value(10))
                    .andExpect(jsonPath("$[0].name").value("Math"));

            verify(contextQueryService).findSubjects(1L);
        }

        @Test
        @DisplayName("returns 404 when program not found")
        void programNotFound() throws Exception {
            given(contextQueryService.findSubjects(999L))
                    .willThrow(new NotFoundException("Program not found with id: 999"));

            mockMvc.perform(get("/api/content/context/programs/999/subjects"))
                    .andExpect(status().isNotFound());

            verify(contextQueryService).findSubjects(999L);
        }
    }

    @Nested
    @DisplayName("GET /api/content/context/programs/{programId}/subjects/{subjectId}/grades")
    class GetGrades {

        @Test
        @DisplayName("returns 200 with grades for valid program and subject")
        void returnsGrades() throws Exception {
            given(contextQueryService.findGrades(1L, 10L))
                    .willReturn(List.of(new GradeContextResponse(5L, "5")));

            mockMvc.perform(get("/api/content/context/programs/1/subjects/10/grades"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$[0].id").value(5))
                    .andExpect(jsonPath("$[0].name").value("5"));

            verify(contextQueryService).findGrades(1L, 10L);
        }

        @Test
        @DisplayName("returns 404 when program not found")
        void programNotFound() throws Exception {
            given(contextQueryService.findGrades(999L, 10L))
                    .willThrow(new NotFoundException("Program not found with id: 999"));

            mockMvc.perform(get("/api/content/context/programs/999/subjects/10/grades"))
                    .andExpect(status().isNotFound());

            verify(contextQueryService).findGrades(999L, 10L);
        }

        @Test
        @DisplayName("returns 200 with empty array when subject not in program")
        void subjectNotInProgram() throws Exception {
            given(contextQueryService.findGrades(1L, 999L))
                    .willReturn(List.of());

            mockMvc.perform(get("/api/content/context/programs/1/subjects/999/grades"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$").isEmpty());

            verify(contextQueryService).findGrades(1L, 999L);
        }
    }
}
