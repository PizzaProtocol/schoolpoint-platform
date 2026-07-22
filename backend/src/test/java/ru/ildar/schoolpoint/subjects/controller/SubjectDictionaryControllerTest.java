package ru.ildar.schoolpoint.subjects.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import com.jayway.jsonpath.JsonPath;

import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@ActiveProfiles("test")
class SubjectDictionaryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SubjectTypeRepository subjectTypeRepository;

    private Long testTypeId;

    @BeforeEach
    void setUp() {
        SubjectTypeEntity type = new SubjectTypeEntity("MAIN", "Main Subject", "subject.type.main.name", 1, 0L);
        subjectTypeRepository.save(type);
        testTypeId = type.getId();
    }

    @Test
    void shouldCreateSubject() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"математика\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isCreated())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.name").value("математика"))
                .andExpect(jsonPath("$.type.code").value("MAIN"));
    }

    @Test
    void shouldFailWhenNameIsBlank() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shouldFailWhenNameTooShort() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"a\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shouldReturnExistingWhenDuplicate() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("math"));
    }

    @Test
    void shouldReturnAllSubjects() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"physics\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(get("/api/v1/subjects"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.content.length()").value(2));
    }

    @Test
    void shouldRespectPagination() throws Exception {
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/subjects")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\":\"sub" + i + "\",\"typeId\":" + testTypeId + "}"));
        }

        mockMvc.perform(get("/api/v1/subjects")
                .param("size", "2")
                .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));
    }

    @Test
    void shouldSortByName() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"zoo\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"apple\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(get("/api/v1/subjects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].name").value("apple"))
                .andExpect(jsonPath("$.content[1].name").value("zoo"));
    }

    @Test
    void shouldReturnEmptyWhenSearchNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/subjects")
                .param("search", "unknown"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    @Test
    void shouldReturnPageMetadata() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(get("/api/v1/subjects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.number").value(0));
    }

    @Test
    void shouldSearchSubjects() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"));

        mockMvc.perform(get("/api/v1/subjects")
                .param("search", "mat"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].name").value("math"));
    }

    @Test
    void shouldUpdateSubject() throws Exception {
        var response = mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andReturn();

        String body = response.getResponse().getContentAsString();
        Long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mockMvc.perform(put("/api/v1/subjects/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"physics\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("physics"));
    }

    @Test
    void shouldFailUpdateDuplicate() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"));

        var response = mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"physics\",\"typeId\":" + testTypeId + "}"))
                .andReturn();

        Long id = ((Number) JsonPath.read(response.getResponse().getContentAsString(), "$.id")).longValue();

        mockMvc.perform(put("/api/v1/subjects/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shouldDeleteSubject() throws Exception {
        var response = mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andReturn();

        String body = response.getResponse().getContentAsString();
        Long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mockMvc.perform(delete("/api/v1/subjects/" + id))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/subjects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    @Test
    void shouldDeleteAndNotFindById() throws Exception {
        var response = mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andReturn();

        Long id = ((Number) JsonPath.read(
                response.getResponse().getContentAsString(), "$.id")).longValue();

        mockMvc.perform(delete("/api/v1/subjects/" + id))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/subjects/" + id))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldReturnSubjectById() throws Exception {
        var response = mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andReturn();

        String body = response.getResponse().getContentAsString();
        Long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mockMvc.perform(get("/api/v1/subjects/" + id))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.name").value("math"));
    }

    @Test
    void shouldReturnNotFoundWhenUpdatingNonExistent() throws Exception {
        mockMvc.perform(put("/api/v1/subjects/99999")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"math\",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldReturnNotFoundWhenDeletingNonExistent() throws Exception {
        mockMvc.perform(delete("/api/v1/subjects/99999"))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldNormalizeSubjectName() throws Exception {
        mockMvc.perform(post("/api/v1/subjects")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"  MATH  \",\"typeId\":" + testTypeId + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("math"));

        mockMvc.perform(get("/api/v1/subjects")
                .param("search", "MaTh"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].name").value("math"));
    }
}
