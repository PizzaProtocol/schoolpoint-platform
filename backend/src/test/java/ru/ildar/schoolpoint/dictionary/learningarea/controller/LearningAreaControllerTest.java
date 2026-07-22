package ru.ildar.schoolpoint.dictionary.learningarea.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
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
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.LearningAreaCreateRequest;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.LearningAreaDetailResponse;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.LearningAreaResponse;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.LearningAreaUpdateRequest;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.PatchLearningAreaRequest;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.SubjectRefResponse;
import ru.ildar.schoolpoint.dictionary.learningarea.service.LearningAreaService;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = LearningAreaController.class, excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = ru.ildar.schoolpoint.config.SecurityConfig.class))
class LearningAreaControllerTest {

    private static final Long RESPONSE_ID = 1L;
    private static final String VALID_CODE = "stem";
    private static final String VALID_NAME = "STEM";
    private static final String VALID_ICON = "science";
    private static final String VALID_COLOR = "#4CAF50";
    private static final Integer VALID_SORT_ORDER = 10;
    private static final Boolean ACTIVE = true;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private LearningAreaService learningAreaService;

    // ── GET /api/v1/learning-areas ─────────────────────────────────────

    @Test
    void shouldReturnAllActiveLearningAreas() throws Exception {
        given(learningAreaService.getAllActive()).willReturn(List.of());

        mockMvc.perform(get("/api/v1/learning-areas"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON));

        verify(learningAreaService).getAllActive();
    }

    // ── GET /api/v1/learning-areas/{id} ───────────────────────────────

    @Test
    void shouldReturnLearningAreaById() throws Exception {
        LearningAreaDetailResponse response = validDetailResponse();
        given(learningAreaService.getById(RESPONSE_ID)).willReturn(response);

        mockMvc.perform(get("/api/v1/learning-areas/{id}", RESPONSE_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(RESPONSE_ID))
                .andExpect(jsonPath("$.code").value(VALID_CODE))
                .andExpect(jsonPath("$.name").value(VALID_NAME))
                .andExpect(jsonPath("$.icon").value(VALID_ICON))
                .andExpect(jsonPath("$.color").value(VALID_COLOR))
                .andExpect(jsonPath("$.sortOrder").value(VALID_SORT_ORDER))
                .andExpect(jsonPath("$.active").value(ACTIVE));

        verify(learningAreaService).getById(RESPONSE_ID);
    }

    @Test
    void shouldReturnNotFoundWhenLearningAreaDoesNotExist() throws Exception {
        given(learningAreaService.getById(999L))
                .willThrow(new NotFoundException("Learning area not found"));

        mockMvc.perform(get("/api/v1/learning-areas/{id}", 999L))
                .andExpect(status().isNotFound());
    }

    // ── POST /api/v1/learning-areas ───────────────────────────────────

    @Test
    void shouldReturnCreatedWhenValidLearningAreaIsPosted() throws Exception {
        LearningAreaResponse response = validBasicResponse();
        given(learningAreaService.create(any(LearningAreaCreateRequest.class))).willReturn(response);

        ResultActions result = performPost(validCreateRequest());

        result.andExpect(status().isCreated())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.id").value(RESPONSE_ID))
                .andExpect(jsonPath("$.code").value(VALID_CODE))
                .andExpect(jsonPath("$.name").value(VALID_NAME))
                .andExpect(jsonPath("$.icon").value(VALID_ICON))
                .andExpect(jsonPath("$.color").value(VALID_COLOR))
                .andExpect(jsonPath("$.sortOrder").value(VALID_SORT_ORDER))
                .andExpect(jsonPath("$.active").value(ACTIVE));

        verify(learningAreaService).create(any(LearningAreaCreateRequest.class));
    }

    @Test
    void shouldReturnBadRequestWhenCodeIsNull() throws Exception {
        ResultActions result = performPost(createRequest(null, null, null, VALID_SORT_ORDER));

        result.andExpect(status().isUnprocessableEntity());

        verify(learningAreaService, never()).create(any(LearningAreaCreateRequest.class));
    }

    @ParameterizedTest
    @ValueSource(strings = {"   ", ""})
    void shouldReturnBadRequestWhenCodeIsBlank(String code) throws Exception {
        performPost(createRequest(code, null, null, VALID_SORT_ORDER))
                .andExpect(status().isUnprocessableEntity());

        verify(learningAreaService, never()).create(any(LearningAreaCreateRequest.class));
    }

    @Test
    void shouldReturnBadRequestWhenNameIsNull() throws Exception {
        performPost(createRequest(null, null, null, VALID_SORT_ORDER))
                .andExpect(status().isUnprocessableEntity());

        verify(learningAreaService, never()).create(any(LearningAreaCreateRequest.class));
    }

    @ParameterizedTest
    @ValueSource(strings = {"   ", ""})
    void shouldReturnBadRequestWhenNameIsBlank(String name) throws Exception {
        performPost(createRequest(name, null, null, VALID_SORT_ORDER))
                .andExpect(status().isUnprocessableEntity());

        verify(learningAreaService, never()).create(any(LearningAreaCreateRequest.class));
    }

    @Test
    void shouldReturnBadRequestWhenSortOrderIsNull() throws Exception {
        performPost(createRequest(VALID_NAME, null, null, null))
                .andExpect(status().isUnprocessableEntity());

        verify(learningAreaService, never()).create(any(LearningAreaCreateRequest.class));
    }

    @Test
    void shouldReturnConflictWhenDuplicateCode() throws Exception {
        given(learningAreaService.create(any(LearningAreaCreateRequest.class)))
                .willThrow(new BusinessException("Learning area already exists"));

        performPost(validCreateRequest())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Learning area already exists"));

        verify(learningAreaService).create(any(LearningAreaCreateRequest.class));
    }

    // ── PUT /api/v1/learning-areas/{id} ───────────────────────────────

    @Test
    void shouldReturnOkWhenValidUpdate() throws Exception {
        LearningAreaResponse response = validBasicResponse();
        given(learningAreaService.update(eq(RESPONSE_ID), any(LearningAreaUpdateRequest.class)))
                .willReturn(response);

        LearningAreaUpdateRequest request = new LearningAreaUpdateRequest(
                VALID_NAME, null, VALID_ICON, VALID_COLOR, VALID_SORT_ORDER, ACTIVE);

        mockMvc.perform(put("/api/v1/learning-areas/{id}", RESPONSE_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(RESPONSE_ID));

        verify(learningAreaService).update(eq(RESPONSE_ID), any(LearningAreaUpdateRequest.class));
    }

    @Test
    void shouldReturnBadRequestWhenUpdateWithNullName() throws Exception {
        LearningAreaUpdateRequest request = new LearningAreaUpdateRequest(
                null, null, VALID_ICON, VALID_COLOR, VALID_SORT_ORDER, ACTIVE);

        mockMvc.perform(put("/api/v1/learning-areas/{id}", RESPONSE_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnprocessableEntity());

        verify(learningAreaService, never()).update(any(), any());
    }

    @Test
    void shouldReturnNotFoundWhenUpdateNonExisting() throws Exception {
        given(learningAreaService.update(eq(999L), any(LearningAreaUpdateRequest.class)))
                .willThrow(new NotFoundException("Learning area not found"));

        LearningAreaUpdateRequest request = new LearningAreaUpdateRequest(
                "New Name", null, null, null, 20, true);

        mockMvc.perform(put("/api/v1/learning-areas/{id}", 999L)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound());
    }

    // ── PATCH /api/v1/learning-areas/{id} ─────────────────────────────

    @Test
    void shouldReturnOkWhenValidPartialUpdate() throws Exception {
        LearningAreaResponse response = validBasicResponse();
        given(learningAreaService.partialUpdate(eq(RESPONSE_ID), any(PatchLearningAreaRequest.class)))
                .willReturn(response);

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                "Updated", null, null, null, null, null);

        mockMvc.perform(patch("/api/v1/learning-areas/{id}", RESPONSE_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(RESPONSE_ID));

        verify(learningAreaService).partialUpdate(eq(RESPONSE_ID), any(PatchLearningAreaRequest.class));
    }

    @Test
    void shouldReturnBadRequestWhenPartialUpdateNoChanges() throws Exception {
        given(learningAreaService.partialUpdate(eq(RESPONSE_ID), any(PatchLearningAreaRequest.class)))
                .willThrow(new BusinessException("No fields to update"));

        PatchLearningAreaRequest request = new PatchLearningAreaRequest(
                null, null, null, null, null, null);

        mockMvc.perform(patch("/api/v1/learning-areas/{id}", RESPONSE_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("No fields to update"));
    }

    // ── DELETE /api/v1/learning-areas/{id} ────────────────────────────

    @Test
    void shouldReturnNoContentWhenDeletingLearningArea() throws Exception {
        mockMvc.perform(delete("/api/v1/learning-areas/{id}", RESPONSE_ID))
                .andExpect(status().isNoContent());

        verify(learningAreaService).delete(RESPONSE_ID);
    }

    @Test
    void shouldReturnNotFoundWhenDeletingNonExisting() throws Exception {
        doThrow(new NotFoundException("Learning area not found"))
                .when(learningAreaService).delete(999L);

        mockMvc.perform(delete("/api/v1/learning-areas/{id}", 999L))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldReturnBadRequestWhenDeletingReferencedArea() throws Exception {
        doThrow(new BusinessException("Learning area is used in subjects and cannot be deleted"))
                .when(learningAreaService).delete(RESPONSE_ID);

        mockMvc.perform(delete("/api/v1/learning-areas/{id}", RESPONSE_ID))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Learning area is used in subjects and cannot be deleted"));
    }

    // ── HTTP Method / Content Type tests ──────────────────────────────

    @Test
    void shouldReturnMethodNotAllowedForUnsupportedMethods() throws Exception {
        mockMvc.perform(patch("/api/v1/learning-areas"))
                .andExpect(status().isMethodNotAllowed());
    }

    // ── Helper methods ────────────────────────────────────────────────

    private ResultActions performPost(LearningAreaCreateRequest request) throws Exception {
        return mockMvc.perform(post("/api/v1/learning-areas")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));
    }

    private LearningAreaCreateRequest createRequest(String name, String icon, String color,
                                                     Integer sortOrder) {
        return new LearningAreaCreateRequest(name, null, icon, color, sortOrder, 1L);
    }

    private LearningAreaCreateRequest validCreateRequest() {
        return createRequest(VALID_NAME, VALID_ICON, VALID_COLOR, VALID_SORT_ORDER);
    }

    private LearningAreaResponse validBasicResponse() {
        return new LearningAreaResponse(
                RESPONSE_ID, VALID_CODE, VALID_NAME, null,
                VALID_ICON, VALID_COLOR, VALID_SORT_ORDER, ACTIVE);
    }

    private LearningAreaDetailResponse validDetailResponse() {
        return new LearningAreaDetailResponse(
                RESPONSE_ID, VALID_CODE, VALID_NAME, null,
                VALID_ICON, VALID_COLOR, VALID_SORT_ORDER, ACTIVE,
                0, List.of(), null, null, null, null, null, null);
    }
}
