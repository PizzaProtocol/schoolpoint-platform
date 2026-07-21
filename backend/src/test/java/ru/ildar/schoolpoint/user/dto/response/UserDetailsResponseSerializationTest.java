package ru.ildar.schoolpoint.user.dto.response;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class UserDetailsResponseSerializationTest {

    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        objectMapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    }

    @Test
    void serializesToExpectedJsonNames() throws Exception {
        var response = new UserDetailsResponse(
            1L, "user@test.com", "John Doe", "johndoe",
            RoleCode.ADMINISTRATOR, UserStatus.ACTIVE,
            true, Instant.parse("2025-06-01T12:00:00Z"),
            false, Instant.parse("2025-06-01T12:00:00Z"),
            Instant.parse("2025-06-01T12:00:00Z"),
            Instant.parse("2025-06-01T12:00:00Z"),
            "John", "Doe"
        );

        String json = objectMapper.writeValueAsString(response);

        assertThat(json).contains("\"id\":1");
        assertThat(json).contains("\"displayName\":\"John Doe\"");
        assertThat(json).contains("\"username\":\"johndoe\"");
        assertThat(json).contains("\"role\":\"ADMINISTRATOR\"");
        assertThat(json).contains("\"status\":\"ACTIVE\"");
        assertThat(json).contains("\"email\":\"user@test.com\"");
        assertThat(json).contains("\"firstName\":\"John\"");
        assertThat(json).contains("\"lastName\":\"Doe\"");
        assertThat(json).doesNotContain("enabled");
    }

    @Test
    void serializesRoleCodeAsEnumName() throws Exception {
        var response = new UserDetailsResponse(
            1L, null, "Test", "test",
            RoleCode.ADMINISTRATOR, UserStatus.BLOCKED,
            false, null, false, null, null, null,
            null, null
        );

        String json = objectMapper.writeValueAsString(response);

        assertThat(json).contains("\"role\":\"ADMINISTRATOR\"");
        assertThat(json).contains("\"status\":\"BLOCKED\"");
    }

    @Test
    void serializesNullEmailCorrectly() throws Exception {
        var response = new UserDetailsResponse(
            1L, null, "Test", "test",
            RoleCode.STUDENT, UserStatus.ACTIVE,
            false, null, false, null, null, null,
            null, null
        );

        String json = objectMapper.writeValueAsString(response);

        assertThat(json).contains("\"email\":null");
    }
}
