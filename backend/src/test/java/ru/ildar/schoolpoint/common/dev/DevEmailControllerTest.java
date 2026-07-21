package ru.ildar.schoolpoint.common.dev;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.common.mail.EmailService;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles("dev")
@TestPropertySource(properties = {
        "spring.mail.host=smtp.yandex.ru",
        "spring.mail.port=465",
        "spring.mail.username=urazbakhtiniv@yandex.ru",
        "spring.mail.password=test-password-do-not-use",
        "app.mail.from-email=urazbakhtiniv@yandex.ru",
        "app.mail.from-name=SchoolPoint"
})
@Import(DevEmailControllerTest.TestConfig.class)
class DevEmailControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private EmailService emailService;

    @TestConfiguration
    static class TestConfig {
        @Bean
        public EmailService emailService() {
            return org.mockito.Mockito.mock(EmailService.class);
        }
    }

    @Test
    void testEmailSendsSuccessfully() throws Exception {
        doNothing().when(emailService).send(anyString(), anyString(), anyString());
        String body = objectMapper.writeValueAsString(java.util.Map.of("email", "user@example.com"));
        mockMvc.perform(post("/api/dev/test-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("sent"))
                .andExpect(jsonPath("$.email").value("user@example.com"));
        verify(emailService).send(eq("user@example.com"), anyString(), anyString());
    }

    @Test
    void testEmailReturnsBadGatewayOnFailure() throws Exception {
        doThrow(new RuntimeException("smtp down"))
                .when(emailService).send(anyString(), anyString(), anyString());
        String body = objectMapper.writeValueAsString(java.util.Map.of("email", "user@example.com"));
        mockMvc.perform(post("/api/dev/test-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(502))
                .andExpect(jsonPath("$.status").value("failed"));
    }

    @Test
    void testEmailRejectsInvalidEmail() throws Exception {
        String body = objectMapper.writeValueAsString(java.util.Map.of("email", "not-an-email"));
        mockMvc.perform(post("/api/dev/test-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(emailService);
    }

    @Test
    void testEmailRejectsBlankEmail() throws Exception {
        String body = objectMapper.writeValueAsString(java.util.Map.of("email", ""));
        mockMvc.perform(post("/api/dev/test-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(emailService);
    }
}
