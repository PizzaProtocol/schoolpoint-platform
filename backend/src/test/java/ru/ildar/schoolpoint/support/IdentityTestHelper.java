package ru.ildar.schoolpoint.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.identity.application.dto.command.LoginCommand;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Test helper for authentication via the new IdentityController.
 */
public class IdentityTestHelper {

    private final MockMvc mockMvc;
    private final ObjectMapper objectMapper;

    public IdentityTestHelper(MockMvc mockMvc, ObjectMapper objectMapper) {
        this.mockMvc = mockMvc;
        this.objectMapper = objectMapper;
    }

    /**
     * Authenticate user and return JWT token.
     */
    public String authenticate(String identifier, String password) throws Exception {
        LoginCommand command = new LoginCommand(identifier, password);
        ResultActions result = mockMvc.perform(post("/api/v1/identity/login")
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(command)));

        String response = result.andReturn().getResponse().getContentAsString();
        // Parse token from response
        // Simple extraction - in production use proper JSON parsing
        return extractToken(response);
    }

    private String extractToken(String response) {
        try {
            JsonNode jsonNode = objectMapper.readTree(response);
            JsonNode accessTokenNode = jsonNode.get("accessToken");
            if (accessTokenNode == null || !accessTokenNode.isTextual()) {
                throw new RuntimeException("Token not found in response: " + response);
            }
            return accessTokenNode.asText();
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse token from response: " + response, e);
        }
    }

    public String bearer(String token) {
        return "Bearer " + token;
    }

    public String loginAndGetToken(String identifier, String password) throws Exception {
        return authenticate(identifier, password);
    }
}
