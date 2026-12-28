package ru.ildar.schoolpoint.common.detector;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * E3.1: detector proxy requires authentication (401) and EXERCISE_EDIT (403);
 * a user with EXERCISE_EDIT reaches the proxy.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("DetectorProxyController security: 401/403/EXERCISE_EDIT")
class DetectorProxySecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private DetectorProxyService detectorProxyService;

    private static MockMultipartFile pdf() {
        return new MockMultipartFile("file", "test.pdf", "application/pdf",
                "%PDF-1.7\nbody".getBytes(StandardCharsets.US_ASCII));
    }

    @Test
    @DisplayName("unauthenticated request → 401")
    void unauthenticatedReturns401() throws Exception {
        mockMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isUnauthorized());
    }

    private static RequestPostProcessor authenticated(String... authorities) {
        CurrentUser user = new CurrentUser(1L, "teacher", false, "Teacher", List.of(authorities));
        return SecurityMockMvcRequestPostProcessors.authentication(new UsernamePasswordAuthenticationToken(
                user, null, AuthorityUtils.createAuthorityList(authorities)));
    }

    @Test
    @DisplayName("authenticated user without EXERCISE_EDIT → 403")
    void withoutExerciseEditReturns403() throws Exception {
        mockMvc.perform(multipart("/api/detect-fields").file(pdf()).with(authenticated("EXERCISE_VIEW")))
                .andExpect(status().isForbidden());
        mockMvc.perform(multipart("/api/detect-text").file(pdf()).with(authenticated("EXERCISE_VIEW")))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("user with EXERCISE_EDIT → 200")
    void withExerciseEditReturns200() throws Exception {
        when(detectorProxyService.detectFields(any()))
                .thenReturn(new DetectorUpstreamResponse(200, "application/json",
                        "{\"fields\":[],\"diagnostics\":{}}".getBytes(StandardCharsets.UTF_8), null));

        mockMvc.perform(multipart("/api/detect-fields").file(pdf()).with(authenticated("EXERCISE_EDIT")))
                .andExpect(status().isOk());
    }
}
