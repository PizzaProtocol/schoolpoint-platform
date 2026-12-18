package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.education.application.service.TopicService;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("TopicController: права доступа на обновление targetLessonsCount")
class TopicControllerTargetLessonsCountSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private TopicService topicService;

    @MockBean
    private TopicQueryService topicQueryService;

    private static final String UPDATE_BODY = """
            {
              "title": "Тема",
              "sortOrder": 1,
              "targetLessonsCount": 10
            }
            """;

    @Test
    @WithMockUser(authorities = "TOPIC_VIEW")
    @DisplayName("Пользователь без TOPIC_EDIT получает 403 при обновлении targetLessonsCount")
    void updateWithoutTopicEditPermission_returns403() throws Exception {
        mockMvc.perform(put("/api/v1/program-grade-subjects/1/topics/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(UPDATE_BODY))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(authorities = "TOPIC_VIEW")
    @DisplayName("Пользователь без TOPIC_EDIT получает 403 на PATCH с targetLessonsCount")
    void patchWithoutTopicEditPermission_returns403() throws Exception {
        mockMvc.perform(patch("/api/v1/program-grade-subjects/1/topics/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(UPDATE_BODY))
                .andExpect(status().isForbidden());
    }
}
