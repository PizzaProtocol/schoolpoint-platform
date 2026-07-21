package ru.ildar.schoolpoint.setup;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.setup.dto.InitialAdminRequest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class SetupIntegrationTest {

    private static final String ADMIN_EMAIL = "admin@test.com";
    private static final String ADMIN_PASSWORD = "password123";
    private static final String ADMIN_NAME = "Test Admin";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;


    @Test
    void getSetupStatus_whenNoAdminExists_returnsFalse() throws Exception {
        // When
        ResultActions result = mockMvc.perform(get("/api/v1/setup/status")
                .accept(MediaType.APPLICATION_JSON));

        // Then
        result.andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.initialized").value(false));
    }

    @Test
    void getSetupStatus_whenAdminExists_returnsTrue() throws Exception {
        // Given - Create admin via API
        mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new InitialAdminRequest(
                        "admin",
                        ADMIN_EMAIL,
                        ADMIN_PASSWORD,
                        ADMIN_NAME
                ))))
                .andExpect(status().isCreated());

        // When
        ResultActions result = mockMvc.perform(get("/api/v1/setup/status")
                .accept(MediaType.APPLICATION_JSON));

        // Then
        result.andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.initialized").value(true));
    }

    @Test
    void createInitialAdmin_withValidRequest_returnsCreated() throws Exception {
        // Given
        InitialAdminRequest request = new InitialAdminRequest(
                "admin",
                ADMIN_EMAIL,
                ADMIN_PASSWORD,
                ADMIN_NAME
        );

        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isCreated())
                .andExpect(content().string(""));
    }

    @Test
    void createInitialAdmin_whenAdminAlreadyExists_returnsConflict() throws Exception {
        // Given - Create first admin via API
        mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new InitialAdminRequest(
                        "existingadmin",
                        "existing@test.com",
                        ADMIN_PASSWORD,
                        "Existing Admin"
                ))))
                .andExpect(status().isCreated());

        InitialAdminRequest request = new InitialAdminRequest(
                "newadmin",
                "newadmin@test.com",
                "password123",
                "New Admin"
        );

        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("SETUP_ALREADY_COMPLETED"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenInvalidEmail_returnsBadRequest() throws Exception {
        // Given
        InitialAdminRequest request = new InitialAdminRequest(
                "admin",
                "invalid-email",
                "password123",
                "Test Admin"
        );

        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenPasswordTooShort_returnsBadRequest() throws Exception {
        // Given
        InitialAdminRequest request = new InitialAdminRequest(
                "admin",
                "admin@test.com",
                "short",
                "Test Admin"
        );

        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenBlankName_returnsBadRequest() throws Exception {
        // Given
        InitialAdminRequest request = new InitialAdminRequest(
                "admin",
                "admin@test.com",
                "password123",
                ""
        );

        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenRequestBodyMissing_returnsBadRequest() throws Exception {
        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenRequestBodyIsEmptyJson_returnsBadRequest() throws Exception {
        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenMalformedJson_returnsBadRequest() throws Exception {
        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{invalid json}"));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void getSetupStatus_withoutAuthentication_returnsOk() throws Exception {
        // When & Then - No Authorization header
        mockMvc.perform(get("/api/v1/setup/status")
                .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.initialized").exists());
    }

    @Test
    void createInitialAdmin_whenContentTypeIsTextPlain_returnsUnsupportedMediaType() throws Exception {
        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.TEXT_PLAIN)
                .content("test"));

        // Then
        result.andExpect(status().isUnsupportedMediaType());
    }

    @Test
    void createInitialAdmin_whenPasswordAtMinLength_returnsCreated() throws Exception {
        InitialAdminRequest request = new InitialAdminRequest("admin", ADMIN_EMAIL, "pass1234", ADMIN_NAME);


        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isCreated())
                .andExpect(content().string(""));
    }

    @Test
    void createInitialAdmin_whenPasswordBelowMinLength_returnsBadRequest() throws Exception {
        // Given - Password below minimum length (7 chars, min is 8)
        InitialAdminRequest request = new InitialAdminRequest("admin", ADMIN_EMAIL, "pass123", ADMIN_NAME);

        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void createInitialAdmin_whenNameAtMaxLength_returnsCreated() throws Exception {
        // Given - Name at maximum length (255 chars per @Size(max = 255))
        String longName = "A".repeat(255);
        InitialAdminRequest request = new InitialAdminRequest("admin", ADMIN_EMAIL, ADMIN_PASSWORD, longName);


        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isCreated())
                .andExpect(content().string(""));
    }

    @Test
    void createInitialAdmin_whenNameExceedsMaxLength_returnsBadRequest() throws Exception {
        // Given - Name exceeding maximum length (256 chars, max is 255)
        String longName = "A".repeat(256);
        InitialAdminRequest request = new InitialAdminRequest("admin", ADMIN_EMAIL, ADMIN_PASSWORD, longName);


        // When
        ResultActions result = mockMvc.perform(post("/api/v1/setup/initial-admin")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));

        // Then
        result.andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

}
