package ru.ildar.schoolpoint.subjects.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.subjects.dto.CreateSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.PatchSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.SubjectResponse;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectRequest;
import ru.ildar.schoolpoint.subjects.service.SubjectService;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.*;
import org.mockito.ArgumentCaptor;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.springframework.test.web.servlet.ResultMatcher;

@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = SubjectController.class,
    excludeFilters = @ComponentScan.Filter(
        type = FilterType.ASSIGNABLE_TYPE,
        classes = ru.ildar.schoolpoint.config.SecurityConfig.class))
class SubjectCommandControllerTest {

    private static final Long ID = 1L;
    private static final Long LEARNING_AREA_ID = 10L;
    private static final String NAME = "mathematics";
    private static final Long TYPE_ID = 1L;
    private static final String TYPE_CODE = "MATH";
    private static final String TYPE_NAME = "Mathematics";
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

    private SubjectResponse response;

    @BeforeEach
    void setUp() {
        response = new SubjectResponse(ID, NAME, TYPE_ID, TYPE_CODE, TYPE_NAME,
                LEARNING_AREA_ID, LEARNING_AREA_NAME, SORT_ORDER, ACTIVE);
    }

    // ── Helpers ──────────────────────────────────────────────────────────

    private ResultActions postSubject(CreateSubjectRequest dto) throws Exception {
        return mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content(serialize(dto)));
    }

    private ResultActions putSubject(Object dto) throws Exception {
        return mockMvc.perform(put("/api/v1/subjects/{id}", ID)
                .contentType(MediaType.APPLICATION_JSON)
                .content(serialize(dto)));
    }

    private ResultActions patchSubject(Object dto) throws Exception {
        return mockMvc.perform(patch("/api/v1/subjects/{id}", ID)
                .contentType(MediaType.APPLICATION_JSON)
                .content(serialize(dto)));
    }

    private ResultActions deleteSubject() throws Exception {
        return mockMvc.perform(delete("/api/v1/subjects/{id}", ID));
    }

    private ResultActions deleteSubject(Long id) throws Exception {
        return mockMvc.perform(delete("/api/v1/subjects/{id}", id));
    }

    private String serialize(Object dto) {
        try {
            return objectMapper.writeValueAsString(dto);
        } catch (Exception e) {
            throw new RuntimeException("Failed to serialize " + dto.getClass().getSimpleName(), e);
        }
    }

    // ── POST ─────────────────────────────────────────────────────────────

    @Nested
    class Create {

        @Test
        void shouldReturn201WithFullResponse() throws Exception {
            given(subjectService.create(any(CreateSubjectRequest.class), any())).willReturn(response);

            var result = postSubject(new CreateSubjectRequest(NAME, TYPE_ID, LEARNING_AREA_ID, SORT_ORDER));

            assertSubjectResponse(result, status().isCreated());
            verify(subjectService).create(any(CreateSubjectRequest.class), any());
            verifyNoMoreInteractions(subjectService);
        }

        @Test
        void shouldCreateWithoutOptionalFields() throws Exception {
            var minimal = new SubjectResponse(ID, NAME, TYPE_ID, TYPE_CODE, TYPE_NAME,
                    null, null, SORT_ORDER, ACTIVE);
            given(subjectService.create(any(CreateSubjectRequest.class), any())).willReturn(minimal);

            postSubject(new CreateSubjectRequest(NAME, TYPE_ID, null, null))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.learningAreaId").doesNotExist());
        }

        @Test
        void shouldPassCurrentUser() throws Exception {
            given(subjectService.create(any(CreateSubjectRequest.class), any())).willReturn(response);

            postSubject(new CreateSubjectRequest(NAME, TYPE_ID, LEARNING_AREA_ID, SORT_ORDER));

            var captor = ArgumentCaptor.forClass(CurrentUser.class);
            verify(subjectService).create(any(CreateSubjectRequest.class), captor.capture());
            verifyNoMoreInteractions(subjectService);
        }

        @Nested
        class Validation {

            @ParameterizedTest
            @ValueSource(strings = {"", "   "})
            void shouldRejectBlankName(String name) throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(name, TYPE_ID, null, SORT_ORDER)));
            }

            @Test
            void shouldRejectNullName() throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(null, TYPE_ID, null, SORT_ORDER)));
            }

            @Test
            void shouldRejectTooShortName() throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest("a", TYPE_ID, null, SORT_ORDER)));
            }

            @Test
            void shouldRejectTooLongName() throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest("n".repeat(101), TYPE_ID, null, SORT_ORDER)));
            }

            @Test
            void shouldRejectNullTypeId() throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(NAME, null, null, SORT_ORDER)));
            }

            @ParameterizedTest
            @ValueSource(longs = {0, -1})
            void shouldRejectNonPositiveTypeId(Long typeId) throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(NAME, typeId, null, SORT_ORDER)));
            }

            @Test
            void shouldRejectZeroLearningAreaId() throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(NAME, TYPE_ID, 0L, SORT_ORDER)));
            }

            @Test
            void shouldRejectNullSortOrder() throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(NAME, TYPE_ID, null, null)));
            }

            @ParameterizedTest
            @ValueSource(ints = {0, -1})
            void shouldRejectNonPositiveSortOrder(Integer sortOrder) throws Exception {
                assertValidationError(postSubject(new CreateSubjectRequest(NAME, TYPE_ID, null, sortOrder)));
            }
        }

        @Nested
        class BusinessErrors {

            @Test
            void shouldReturn400WhenTypeNotFound() throws Exception {
                given(subjectService.create(any(), any()))
                        .willThrow(new BusinessException("Subject type not found"));

                assertBusinessError(postSubject(validDto()), "Subject type not found");
            }

            @Test
            void shouldReturn400WhenTypeInactive() throws Exception {
                given(subjectService.create(any(), any()))
                        .willThrow(new BusinessException("Subject type is inactive"));

                assertBusinessError(postSubject(validDto()), "Subject type is inactive");
            }

            @Test
            void shouldReturn400WhenLearningAreaNotFound() throws Exception {
                given(subjectService.create(any(), any()))
                        .willThrow(new BusinessException("Learning area not found"));

                assertBusinessError(postSubject(validDto()), "Learning area not found");
            }

            @Test
            void shouldReturn400WhenDuplicate() throws Exception {
                given(subjectService.create(any(), any()))
                        .willThrow(new BusinessException("Subject already exists"));

                assertBusinessError(postSubject(validDto()), "Subject already exists");
            }
        }

        @Nested
        class MalformedJson {

            @Test
            void shouldRejectEmptyBody() throws Exception {
                mockMvc.perform(post("/api/v1/subjects")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(""))
                        .andExpect(status().isBadRequest());
            }

            @Test
            void shouldRejectInvalidJson() throws Exception {
                mockMvc.perform(post("/api/v1/subjects")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{invalid}"))
                        .andExpect(status().isBadRequest());
            }

            @Test
            void shouldRejectMissingContentType() throws Exception {
                mockMvc.perform(post("/api/v1/subjects")
                                .content(serialize(validDto())))
                        .andExpect(status().isBadRequest());
            }
        }

        private CreateSubjectRequest validDto() {
            return new CreateSubjectRequest(NAME, TYPE_ID, LEARNING_AREA_ID, SORT_ORDER);
        }
    }

    // ── PUT ──────────────────────────────────────────────────────────────

    @Nested
    class Update {

        @Test
        void shouldReturn200WithFullResponse() throws Exception {
            given(subjectService.update(eq(ID), any(UpdateSubjectRequest.class), any())).willReturn(response);

            var result = putSubject(new UpdateSubjectRequest(NAME, TYPE_ID, LEARNING_AREA_ID, SORT_ORDER, ACTIVE));

            assertSubjectResponse(result, status().isOk());
            verify(subjectService).update(eq(ID), any(UpdateSubjectRequest.class), any());
            verifyNoMoreInteractions(subjectService);
        }

        @Test
        void shouldReturn422WhenTypeIdIsNull() throws Exception {
            assertValidationError(putSubject(new UpdateSubjectRequest(NAME, null, null, SORT_ORDER, ACTIVE)));
        }
    }

    // ── PATCH ────────────────────────────────────────────────────────────

    @Nested
    class PartialUpdate {

        @Test
        void shouldReturn200WithFullResponse() throws Exception {
            given(subjectService.partialUpdate(eq(ID), any(PatchSubjectRequest.class), any())).willReturn(response);

            var result = patchSubject(new PatchSubjectRequest(NAME, TYPE_ID, LEARNING_AREA_ID, null, SORT_ORDER, ACTIVE));

            assertSubjectResponse(result, status().isOk());
            verify(subjectService).partialUpdate(eq(ID), any(PatchSubjectRequest.class), any());
            verifyNoMoreInteractions(subjectService);
        }

        @Test
        void shouldClearLearningArea() throws Exception {
            given(subjectService.partialUpdate(eq(ID), any(PatchSubjectRequest.class), any())).willReturn(response);

            patchSubject(new PatchSubjectRequest(null, null, null, true, null, null))
                    .andExpect(status().isOk());

            verify(subjectService).partialUpdate(eq(ID), any(PatchSubjectRequest.class), any());
        }
    }

    // ── DELETE ───────────────────────────────────────────────────────────

    @Nested
    class Delete {

        @Test
        void shouldReturn204() throws Exception {
            deleteSubject().andExpect(status().isNoContent());
            verify(subjectService).delete(eq(ID), any());
            verifyNoMoreInteractions(subjectService);
        }

        @Test
        void shouldReturn404WhenNotFound() throws Exception {
            willThrow(new NotFoundException("Not found"))
                    .given(subjectService).delete(eq(999L), any());

            deleteSubject(999L).andExpect(status().isNotFound());
        }
    }

    // ── Shared assertions ────────────────────────────────────────────────

    private void assertSubjectResponse(ResultActions result, ResultMatcher statusMatcher) throws Exception {
        result.andExpect(statusMatcher)
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.id").value(ID))
                .andExpect(jsonPath("$.name").value(NAME))
                .andExpect(jsonPath("$.typeId").value(TYPE_ID))
                .andExpect(jsonPath("$.typeCode").value(TYPE_CODE))
                .andExpect(jsonPath("$.typeName").value(TYPE_NAME))
                .andExpect(jsonPath("$.learningAreaId").value(LEARNING_AREA_ID))
                .andExpect(jsonPath("$.learningAreaName").value(LEARNING_AREA_NAME))
                .andExpect(jsonPath("$.sortOrder").value(SORT_ORDER))
                .andExpect(jsonPath("$.active").value(ACTIVE));
    }

    private static void assertValidationError(ResultActions result) throws Exception {
        result.andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("https://schoolpoint.ru/errors/validation"));
    }

    private static void assertBusinessError(ResultActions result, String message) throws Exception {
        result.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.type").value("https://schoolpoint.ru/errors/business-error"))
                .andExpect(jsonPath("$.detail").value(message));
    }
}
