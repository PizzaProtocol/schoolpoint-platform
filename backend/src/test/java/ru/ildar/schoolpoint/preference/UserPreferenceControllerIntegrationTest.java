package ru.ildar.schoolpoint.preference;

import jakarta.annotation.PostConstruct;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.preference.entity.UserPreferenceEntity;
import ru.ildar.schoolpoint.preference.enumeration.AccentColor;
import ru.ildar.schoolpoint.preference.repository.UserPreferenceRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserFactory;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(UserPreferenceControllerIntegrationTest.RolesTestConfig.class)
class UserPreferenceControllerIntegrationTest extends BaseIntegrationTest {

    @TestConfiguration
    static class RolesTestConfig {
        @Autowired
        private RoleRepository roleRepository;

        @PostConstruct
        void seedRoles() {
            if (roleRepository.findByCode(RoleCode.ADMINISTRATOR).isEmpty()) {
                roleRepository.save(RoleEntity.builder()
                        .code(RoleCode.ADMINISTRATOR)
                        .build());
            }
        }
    }

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private UserPreferenceRepository userPreferenceRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserFactory userFactory;

    private UserEntity testUser;
    private String jwtToken;

    private long currentVersion;

    @BeforeEach
    void setUp() {
        UserCreationSpec spec = new UserCreationSpec(
                "prefuser",
                "prefuser@schoolpoint.local",
                passwordEncoder.encode("PrefPassword123!"),
                "Preferences User",
                null,
                null
        );
        UserCreationPolicy policy = UserCreationPolicy.activeUser();
        testUser = userFactory.create(spec, policy);
        testUser = userRepository.save(testUser);

        UserPreferenceEntity preferences = UserPreferenceEntity.createDefaultFor(testUser);
        userPreferenceRepository.save(preferences);

        currentVersion = preferences.getVersion();

        jwtToken = jwtService.generateAccessToken(testUser);
    }

    @Test
    void getPreferences_returnsDefaultAccentColorGreen() throws Exception {
        mockMvc.perform(get("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accentColor").value("GREEN"))
                .andExpect(jsonPath("$.language").value("EN"))
                .andExpect(jsonPath("$.theme").value("SYSTEM"))
                .andExpect(jsonPath("$.version").isNumber());
    }

    @Test
    void updatePreferences_changesAccentColorToPurple() throws Exception {
        Map<String, Object> request = buildFullRequest("PURPLE", currentVersion);

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accentColor").value("PURPLE"));

        mockMvc.perform(get("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accentColor").value("PURPLE"));
    }

    @Test
    void updatePreferences_invalidAccentColor_returns400() throws Exception {
        Map<String, Object> request = buildFullRequest("BLACK", currentVersion);

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void getPreferences_withoutAuth_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/profile/preferences"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void updatePreferences_withoutAuth_returns401() throws Exception {
        Map<String, Object> request = buildFullRequest("PURPLE", 1L);

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void updatePreferences_outdatedVersion_returns409() throws Exception {
        UserPreferenceEntity preferences = userPreferenceRepository.findByUserId(testUser.getId()).orElseThrow();
        long currentVersion = preferences.getVersion();

        Map<String, Object> requestWithOldVersion = buildFullRequest("PURPLE", currentVersion);

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(requestWithOldVersion)))
                .andExpect(status().isOk());

        Map<String, Object> requestWithStaleVersion = buildFullRequest("ORANGE", currentVersion);

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(requestWithStaleVersion)))
                .andExpect(status().isConflict());
    }

    @Test
    void updatePreferences_concurrentUpdate_returns409() throws Exception {
        UserPreferenceEntity preferences = userPreferenceRepository.findByUserId(testUser.getId()).orElseThrow();
        long version = preferences.getVersion();

        Map<String, Object> request1 = buildFullRequest("PURPLE", version);
        Map<String, Object> request2 = buildFullRequest("ORANGE", version);

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request1)))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request2)))
                .andExpect(status().isConflict());
    }

    @Test
    void updatePreferences_allAccentColors_areValid() throws Exception {
        for (AccentColor color : AccentColor.values()) {
            long version = userPreferenceRepository.findByUserId(testUser.getId()).orElseThrow().getVersion();
            Map<String, Object> request = buildFullRequest(color.name(), version);

            mockMvc.perform(put("/api/v1/profile/preferences")
                            .header("Authorization", "Bearer " + jwtToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(request)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.accentColor").value(color.name()));
        }
    }

    @Test
    void updatePreferences_invalidTimezone_returns400() throws Exception {
        Map<String, Object> request = buildFullRequest("GREEN", currentVersion);
        request.put("timezone", "UTC");

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updatePreferences_invalidTheme_returns400() throws Exception {
        Map<String, Object> request = buildFullRequest("GREEN", currentVersion);
        request.put("theme", "INVALID_THEME");

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updatePreferences_validRequest_returns200() throws Exception {
        Map<String, Object> request = Map.of(
                "language", "EN",
                "theme", "LIGHT",
                "sidebarCollapsed", false,
                "timezone", "Europe/Moscow",
                "dateFormat", "DD_MM_YYYY",
                "timeFormat", "FORMAT_24H",
                "uiDensity", "COMFORTABLE",
                "landingPage", "DASHBOARD",
                "accentColor", "GREEN",
                "version", currentVersion
        );

        mockMvc.perform(put("/api/v1/profile/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());
    }

    private Map<String, Object> buildFullRequest(String accentColor, long version) {
        return Map.of(
                "language", "EN",
                "theme", "SYSTEM",
                "sidebarCollapsed", false,
                "timezone", "Europe/London",
                "dateFormat", "DD_MM_YYYY",
                "timeFormat", "FORMAT_24H",
                "uiDensity", "COMFORTABLE",
                "landingPage", "DASHBOARD",
                "accentColor", accentColor,
                "version", version
        );
    }
}
