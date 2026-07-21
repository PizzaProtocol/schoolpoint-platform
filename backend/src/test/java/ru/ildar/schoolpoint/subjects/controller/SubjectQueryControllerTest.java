package ru.ildar.schoolpoint.subjects.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.subjects.dto.SubjectResponse;
import ru.ildar.schoolpoint.subjects.service.SubjectService;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = SubjectController.class,
    excludeFilters = @ComponentScan.Filter(
        type = FilterType.ASSIGNABLE_TYPE,
        classes = ru.ildar.schoolpoint.config.SecurityConfig.class))
class SubjectQueryControllerTest {

    private static final Long ID = 1L;
    private static final String NAME = "mathematics";
    private static final Long TYPE_ID = 1L;
    private static final String TYPE_CODE = "MATH";
    private static final String TYPE_NAME = "Mathematics";
    private static final Long LEARNING_AREA_ID = 10L;
    private static final String LEARNING_AREA_NAME = "STEM";
    private static final int SORT_ORDER = 1;
    private static final boolean ACTIVE = true;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private SubjectService subjectService;

    private SubjectResponse response() {
        return new SubjectResponse(ID, NAME, TYPE_ID, TYPE_CODE, TYPE_NAME,
                LEARNING_AREA_ID, LEARNING_AREA_NAME, SORT_ORDER, ACTIVE);
    }

    private static void assertSubject(ResultActions result, Long id, String name, Long typeId,
                                       String typeCode, String typeName, Long learningAreaId,
                                       String learningAreaName, int sortOrder, boolean active) throws Exception {
        result.andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.name").value(name))
                .andExpect(jsonPath("$.typeId").value(typeId))
                .andExpect(jsonPath("$.typeCode").value(typeCode))
                .andExpect(jsonPath("$.typeName").value(typeName))
                .andExpect(jsonPath("$.learningAreaId").value(learningAreaId))
                .andExpect(jsonPath("$.learningAreaName").value(learningAreaName))
                .andExpect(jsonPath("$.sortOrder").value(sortOrder))
                .andExpect(jsonPath("$.active").value(active));
    }

    @Nested
    class GetAll {

        @Test
        void shouldReturnAllSubjects() throws Exception {
            given(subjectService.search(any(), any()))
                    .willReturn(new PageImpl<>(List.of(response())));

            var result = mockMvc.perform(get("/api/v1/subjects"));

            assertSubject(result, ID, NAME, TYPE_ID, TYPE_CODE, TYPE_NAME,
                    LEARNING_AREA_ID, LEARNING_AREA_NAME, SORT_ORDER, ACTIVE);
            verify(subjectService).search(any(), any(Pageable.class));
            verifyNoMoreInteractions(subjectService);
        }

        @Test
        void shouldSearchByQuery() throws Exception {
            given(subjectService.search(eq("math"), any()))
                    .willReturn(new PageImpl<>(List.of(response())));

            mockMvc.perform(get("/api/v1/subjects?search=math"))
                    .andExpect(status().isOk());

            verify(subjectService).search(eq("math"), any(Pageable.class));
        }

        @Test
        void shouldFilterByLearningArea() throws Exception {
            given(subjectService.searchByLearningArea(eq(LEARNING_AREA_ID), any()))
                    .willReturn(new PageImpl<>(List.of(response())));

            mockMvc.perform(get("/api/v1/subjects?learningAreaId=" + LEARNING_AREA_ID))
                    .andExpect(status().isOk());

            verify(subjectService).searchByLearningArea(eq(LEARNING_AREA_ID), any(Pageable.class));
        }

        @ParameterizedTest
        @CsvSource({
            "?page=0&size=20&sort=name,0,20,name",
            "?page=1&size=10&sort=name,desc,1,10,name",
            "?page=0&size=5&sort=sortOrder,asc,0,5,sortOrder"
        })
        void shouldAcceptPaginationParams(String query, int page, int size, String sort)
                throws Exception {
            given(subjectService.search(any(), any()))
                    .willReturn(new PageImpl<>(List.of()));

            mockMvc.perform(get("/api/v1/subjects" + query))
                    .andExpect(status().isOk());
        }

        @Test
        void shouldReturnEmptyList() throws Exception {
            given(subjectService.search(any(), any()))
                    .willReturn(new PageImpl<>(List.of()));

            mockMvc.perform(get("/api/v1/subjects"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.content").isEmpty());
        }

        @Test
        void shouldReturnBadRequestWhenLearningAreaIdIsNegative() throws Exception {
            mockMvc.perform(get("/api/v1/subjects?learningAreaId=-1"))
                    .andExpect(status().isBadRequest());
        }
    }

    @Nested
    class GetById {

        @Test
        void shouldReturnSubject() throws Exception {
            given(subjectService.getById(ID)).willReturn(response());

            var result = mockMvc.perform(get("/api/v1/subjects/{id}", ID));

            assertSubject(result, ID, NAME, TYPE_ID, TYPE_CODE, TYPE_NAME,
                    LEARNING_AREA_ID, LEARNING_AREA_NAME, SORT_ORDER, ACTIVE);
            verify(subjectService).getById(ID);
            verifyNoMoreInteractions(subjectService);
        }

        @Test
        void shouldReturn404WhenNotFound() throws Exception {
            given(subjectService.getById(999L)).willThrow(new NotFoundException("Not found"));

            mockMvc.perform(get("/api/v1/subjects/{id}", 999L))
                    .andExpect(status().isNotFound());
        }
    }
}
