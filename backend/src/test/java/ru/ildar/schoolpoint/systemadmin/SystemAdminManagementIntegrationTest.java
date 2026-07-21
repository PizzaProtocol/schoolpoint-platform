package ru.ildar.schoolpoint.systemadmin;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SystemAdminManagementIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String URL = "/api/v1/admin/system-admins";
    private static final String PASSWORD = "Test123!";

    private String systemAdminToken;
    private String administratorToken;
    private String studentToken;

    @BeforeEach
    void setUp() throws Exception {
        UserEntity systemAdmin = testUserFactory.createUserWithEmailAndUsername(
                "admin@test.com", "admin", PASSWORD, "Admin", RoleCode.ADMINISTRATOR);
        UserEntity administrator = testUserFactory.createUserWithEmailAndUsername(
                "admin2@test.com", "admin2", PASSWORD, "Admin 2", RoleCode.ADMINISTRATOR);
        UserEntity student = testUserFactory.createUserWithEmailAndUsername(
                "student@test.com", "student", PASSWORD, "Student", RoleCode.STUDENT);

        systemAdminToken = identityTestHelper.loginAndGetToken("sysadmin", PASSWORD);
        administratorToken = identityTestHelper.loginAndGetToken("admin", PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken("student", PASSWORD);
    }

    private ResultActions performPost(String token, String body) throws Exception {
        var request = post(URL)
            .contentType("application/json")
            .content(body);
        if (token != null) {
            request = request.header("Authorization", "Bearer " + token);
        }
        return mockMvc.perform(request);
    }

    @Test
    void systemAdmin_canCreateNewSystemAdmin() throws Exception {
        String requestBody = """
            {
                "username": "newadmin",
                "email": "newadmin@test.com",
                "displayName": "New System Admin",
                "showTemporaryPassword": false
            }
            """;

        performPost(systemAdminToken, requestBody)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.admin.id").isNumber())
            .andExpect(jsonPath("$.admin.username").value("newadmin"))
            .andExpect(jsonPath("$.admin.email").value("newadmin@test.com"))
            .andExpect(jsonPath("$.admin.displayName").value("New System Admin"))
            .andExpect(jsonPath("$.admin.active").value(true))
            .andExpect(jsonPath("$.admin.createdAt").isNotEmpty())
            .andExpect(jsonPath("$.temporaryPassword").isEmpty());
    }

    @Test
    void systemAdmin_canCreateWithTemporaryPassword() throws Exception {
        String requestBody = """
            {
                "username": "newadmin2",
                "email": "newadmin2@test.com",
                "displayName": "New System Admin 2",
                "showTemporaryPassword": true
            }
            """;

        performPost(systemAdminToken, requestBody)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.admin.id").isNumber())
            .andExpect(jsonPath("$.admin.username").value("newadmin2"))
            .andExpect(jsonPath("$.temporaryPassword").isNotEmpty());
    }

    @Test
    void administrator_cannotCreateSystemAdmin() throws Exception {
        String requestBody = """
            {
                "username": "newadmin2",
                "email": "newadmin2@test.com",
                "displayName": "New System Admin",
                "showTemporaryPassword": false
            }
            """;

        performPost(administratorToken, requestBody)
            .andExpect(status().isForbidden());
    }

    @Test
    void student_cannotCreateSystemAdmin() throws Exception {
        String requestBody = """
            {
                "username": "newadmin3",
                "email": "newadmin3@test.com",
                "displayName": "New System Admin",
                "showTemporaryPassword": false
            }
            """;

        performPost(studentToken, requestBody)
            .andExpect(status().isForbidden());
    }

    @Test
    void anonymousUser_cannotCreateSystemAdmin() throws Exception {
        String requestBody = """
            {
                "username": "newadmin4",
                "email": "newadmin4@test.com",
                "displayName": "New System Admin",
                "showTemporaryPassword": false
            }
            """;

        performPost(null, requestBody)
            .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsConflict_whenUsernameExists() throws Exception {
        String requestBody = """
            {
                "username": "sysadmin",
                "email": "unique@test.com",
                "displayName": "Duplicate Username",
                "showTemporaryPassword": false
            }
            """;

        performPost(systemAdminToken, requestBody)
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DUPLICATE_ERROR"));
    }

    @Test
    void returnsConflict_whenEmailExists() throws Exception {
        String requestBody = """
            {
                "username": "uniqueuser",
                "email": "sysadmin@test.com",
                "displayName": "Duplicate Email",
                "showTemporaryPassword": false
            }
            """;

        performPost(systemAdminToken, requestBody)
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DUPLICATE_ERROR"));
    }
}
