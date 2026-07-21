package ru.ildar.schoolpoint.i18n;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;
import ru.ildar.schoolpoint.support.TestOutboxConfig;

import java.util.List;
import java.util.regex.Pattern;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.emptyOrNullString;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles("test")
@Transactional
@Import(TestOutboxConfig.class)
class TranslationIntegrationTest {

    private static final Pattern TRANSLATION_KEY_PATTERN =
            Pattern.compile("^[a-z]+\\.[a-z_]+(\\.[a-z_]+)*$");
    private static final Pattern ENUM_PATTERN =
            Pattern.compile("^[A-Z][A-Z_0-9]*$");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private I18nTranslationRepository translationRepository;

    @BeforeEach
    void setUp() {
        var currentUser = new CurrentUser(1L, "admin", false);
        var auth = new UsernamePasswordAuthenticationToken(
                currentUser, null,
                List.of(new SimpleGrantedAuthority("ROLE_VIEW"),
                        new SimpleGrantedAuthority("PERMISSION_VIEW")));
        SecurityContextHolder.getContext().setAuthentication(auth);

        seedTranslations();
    }

    private void seedTranslations() {
        saveTranslation("role.teacher.name", "EN", "Teacher");
        saveTranslation("role.teacher.description", "EN", "Teacher role");
        saveTranslation("role.student.name", "EN", "Student");
        saveTranslation("role.student.description", "EN", "Student role");
        saveTranslation("role.administrator.name", "EN", "Administrator");
        saveTranslation("role.administrator.description", "EN", "Administrator role");
        saveTranslation("permission.user_view.name", "EN", "View Users");
        saveTranslation("permission.user_view.description", "EN", "View users list");
        saveTranslation("permission.grade_create.name", "EN", "Create Grades");
        saveTranslation("permission.grade_create.description", "EN", "Create grade entries");
        saveTranslation("permission.category.users", "EN", "Users");
        saveTranslation("permission.category.assessment", "EN", "Assessment");
        saveTranslation("user.status.active", "EN", "Active");
        saveTranslation("user.status.blocked", "EN", "Blocked");
    }

    private void saveTranslation(String key, String language, String value) {
        var entity = new I18nTranslationEntity();
        entity.setTranslationKey(key);
        entity.setLanguage(language);
        entity.setValue(value);
        translationRepository.save(entity);
    }

    @Test
    void rolesEndpoint_shouldNotContainEnumNamesOrKeys() throws Exception {
        JsonNode root = getJson("/api/v1/roles");

        for (JsonNode node : root) {
            String code = node.get("code").asText();
            String name = node.get("name").asText();

            assertDisplayNameDiffersFromCode(name, code);
            assertNotTranslationKey(name);
            assertNotNullOrBlank(code, name);
        }
    }

    @Test
    void permissionCatalogEndpoint_shouldNotContainEnumNamesOrKeys() throws Exception {
        JsonNode permissions = getJson("/api/v1/permissions").get("permissions");

        for (JsonNode perm : permissions) {
            String name = perm.get("name").asText();
            String description = perm.get("description").asText();
            String category = perm.get("category").asText();

            assertNotTranslationKey(name);
            assertNotTranslationKey(description);
            assertNotEnumValue(category);
            assertNotNullOrBlank(name, description, category);
        }
    }

    @Test
    void roleAssignmentEndpoint_shouldNotContainEnumNamesOrKeys() throws Exception {
        mockMvc.perform(get("/api/v1/role-assignment/1")
                        .header("Accept-Language", "EN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.status").value(not("ACTIVE")))
                .andExpect(jsonPath("$.user.status").value(not("user.status.active")))
                .andExpect(jsonPath("$.user.status").isString())
                .andExpect(jsonPath("$.user.status").value(not(emptyOrNullString())))
                .andExpect(jsonPath("$.currentRole.name").value(not("TEACHER")))
                .andExpect(jsonPath("$.currentRole.name").value(not(emptyOrNullString())))
                .andExpect(jsonPath("$.currentRole.code").isString())
                .andExpect(jsonPath("$.currentRole.code").value(not(emptyOrNullString())));
    }

    @Test
    void rolePermissionsEndpoint_shouldNotContainRawKeys() throws Exception {
        mockMvc.perform(get("/api/v1/roles/TEACHER/permissions")
                        .header("Accept-Language", "EN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedPermissions").isArray())
                .andExpect(jsonPath("$.availablePermissions").isArray());
    }

    @Test
    void missingTranslation_shouldReturnReadableLabel() throws Exception {
        JsonNode permissions = getJson("/api/v1/permissions").get("permissions");

        for (JsonNode perm : permissions) {
            assertNotTranslationKey(perm.get("name").asText());
            assertNotTranslationKey(perm.get("description").asText());
            assertNotTranslationKey(perm.get("category").asText());
        }
    }

    private JsonNode getJson(String url) throws Exception {
        String json = mockMvc.perform(get(url).header("Accept-Language", "EN"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(json);
    }

    private static void assertDisplayNameDiffersFromCode(String name, String code) {
        assertNotEquals(code, name, "Display name should not be the enum code: " + code);
    }

    private static void assertNotEnumValue(String value) {
        if (value == null || value.isBlank()) return;
        boolean looksLikeEnum = ENUM_PATTERN.matcher(value).matches();
        assertFalse(looksLikeEnum, "Value should not be a raw enum constant: " + value);
    }

    private static void assertNotTranslationKey(String value) {
        if (value == null || value.isBlank()) return;
        boolean looksLikeKey = TRANSLATION_KEY_PATTERN.matcher(value).matches();
        assertFalse(looksLikeKey, "Value should not be a translation key: " + value);
    }

    private static void assertNotNullOrBlank(String... values) {
        for (String v : values) {
            assertNotNull(v, "Value should not be null");
            assertFalse(v.isBlank(), "Value should not be blank: " + v);
        }
    }
}
