package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.core.MethodParameter;
import org.springframework.web.context.request.NativeWebRequest;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("TopicController: targetLessonsCount в ответах GET")
class TopicControllerTargetLessonsCountResponseTest {

    private static final Long SUBJECT_ID = 1L;
    private static final Long USER_ID = 1L;

    @Mock
    private TopicQueryService topicQueryService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        TopicController controller = new TopicController(null, topicQueryService);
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
                        }
                )
                .build();
    }

    private static TopicResponse topicResponse(Integer targetLessonsCount) {
        TopicResponse response = new TopicResponse();
        response.setId(10L);
        response.setProgramGradeSubjectId(SUBJECT_ID);
        response.setCode("TOP-0001");
        response.setTitle("Натуральные числа");
        response.setSortOrder(1);
        response.setStatus(TopicStatus.DRAFT);
        response.setTargetLessonsCount(targetLessonsCount);
        response.setCreatedAt(Instant.now());
        response.setUpdatedAt(Instant.now());
        return response;
    }

    @Test
    @DisplayName("GET /topics: поле targetLessonsCount присутствует в каждом элементе списка")
    void listIncludesTargetLessonsCount() throws Exception {
        TopicResponse withOverride = topicResponse(12);
        TopicResponse withoutOverride = topicResponse(null);
        Pageable pageable = PageRequest.of(0, 20);
        Page<TopicResponse> page = new PageImpl<>(
                new java.util.ArrayList<>(List.of(withOverride, withoutOverride)), pageable, 2);

        lenient().when(topicQueryService.findTopics(any(), any(), any(), eq(pageable)))
                .thenReturn(page);

        mockMvc.perform(get("/api/v1/program-grade-subjects/" + SUBJECT_ID + "/topics")
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].targetLessonsCount").value(12))
                .andExpect(jsonPath("$.content[1].targetLessonsCount").isEmpty());
    }

    @Test
    @DisplayName("GET /topics/{id}: поле targetLessonsCount присутствует в карточке темы")
    void getByIdIncludesTargetLessonsCount() throws Exception {
        when(topicQueryService.findById(eq(SUBJECT_ID), eq(10L)))
                .thenReturn(topicResponse(25));

        mockMvc.perform(get("/api/v1/program-grade-subjects/" + SUBJECT_ID + "/topics/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(25));
    }

    @Test
    @DisplayName("GET /topics/{id}: targetLessonsCount=null если не задано")
    void getByIdNullWhenNotSet() throws Exception {
        when(topicQueryService.findById(eq(SUBJECT_ID), eq(10L)))
                .thenReturn(topicResponse(null));

        mockMvc.perform(get("/api/v1/program-grade-subjects/" + SUBJECT_ID + "/topics/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").isEmpty());
    }
}
