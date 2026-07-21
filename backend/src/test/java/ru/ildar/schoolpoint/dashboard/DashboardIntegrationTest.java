package ru.ildar.schoolpoint.dashboard;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DashboardIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String URL = "/api/v1/dashboard/statistics";
    private static final String PASSWORD = "Test123!";

    private String systemAdminToken;
    private String administratorToken;
    private String studentToken;

    @BeforeEach
    void setUp() throws Exception {
        UserEntity systemAdmin = testUserFactory.createUserWithEmailAndUsername(
            "sysadmin@test.com", "sysadmin", PASSWORD, "System Admin", RoleCode.SYSTEM_ADMIN);
        UserEntity administrator = testUserFactory.createUserWithEmailAndUsername(
            "admin@test.com", "administrator", PASSWORD, "Admin", RoleCode.ADMINISTRATOR);
        UserEntity student = testUserFactory.createUserWithEmailAndUsername(
            "student@test.com", "student", PASSWORD, "Student", RoleCode.STUDENT);

        systemAdminToken = identityTestHelper.loginAndGetToken("sysadmin", PASSWORD);
        administratorToken = identityTestHelper.loginAndGetToken("administrator", PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken("student", PASSWORD);
    }

    private ResultActions performGet(String token) throws Exception {
        var request = get(URL);
        if (token != null) {
            request = request.header("Authorization", "Bearer " + token);
        }
        return mockMvc.perform(request);
    }

    @Test
    void systemAdmin_canAccessStatistics() throws Exception {
        performGet(systemAdminToken)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalUsers").value(greaterThanOrEqualTo(3)))
            .andExpect(jsonPath("$.activeUsers").value(greaterThanOrEqualTo(3)))
            .andExpect(jsonPath("$.totalSchools").isNumber())
            .andExpect(jsonPath("$.totalTeachers").isNumber())
            .andExpect(jsonPath("$.totalStudents").value(greaterThanOrEqualTo(1)))
            .andExpect(jsonPath("$.totalParents").isNumber());
    }

    @Test
    void administrator_cannotAccessStatistics() throws Exception {
        performGet(administratorToken)
            .andExpect(status().isForbidden());
    }

    @Test
    void student_cannotAccessStatistics() throws Exception {
        performGet(studentToken)
            .andExpect(status().isForbidden());
    }

    @Test
    void anonymousUser_cannotAccessStatistics() throws Exception {
        performGet(null)
            .andExpect(status().isUnauthorized());
    }

    @Test
    void statistics_matchDatabaseState() throws Exception {
        var responseJson = performGet(systemAdminToken)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        var stats = objectMapper.readTree(responseJson);

        assertEquals(3, stats.get("totalUsers").asLong(),
            "Should have 3 users (sysadmin, administrator, student)");
        assertEquals(3, stats.get("activeUsers").asLong(),
            "All 3 users should be active");
        assertEquals(1, stats.get("totalStudents").asLong(),
            "Should have 1 student");
    }
}
