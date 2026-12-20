package ru.ildar.schoolpoint.user.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.dto.UpdatePreferencesRequest;
import ru.ildar.schoolpoint.user.dto.UpdateUserSettingsRequest;
import ru.ildar.schoolpoint.user.entity.CreateUserCommand;
import ru.ildar.schoolpoint.user.service.UserSettingsService;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserFactory;
import ru.ildar.schoolpoint.user.entity.UserSettingsEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.repository.UserSettingsRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.util.ReflectionTestUtils.setField;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(UserSettingsControllerIntegrationTest.RolesTestConfig.class)
class UserSettingsControllerIntegrationTest extends BaseIntegrationTest {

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
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private UserSettingsRepository userSettingsRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserFactory userFactory;

    @Autowired
    private ObjectMapper objectMapper;

    private UserEntity testUser;
    private String jwtToken;

    @BeforeEach
    void setUp() {
        CreateUserCommand command = new CreateUserCommand(
                "settingsuser",
                "settingsuser@schoolpoint.local",
                passwordEncoder.encode("SettingsPassword123!"),
                "Settings Display Name",
                null,
                "https://cdn.example.com/avatars/settingsuser.png"
        );
        UserCreationPolicy policy = UserCreationPolicy.activeUser();
        UserCreationSpec spec = new UserCreationSpec(
                command.username(),
                command.email(),
                command.passwordHash(),
                command.displayName(),
                command.gender(),
                command.avatarUrl()
        );
        testUser = userFactory.create(spec, policy);
        testUser = userRepository.save(testUser);

        jwtToken = jwtService.generateAccessToken(testUser);
    }

    @AfterEach
    void cleanup() {
        userSettingsRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void getCurrentUserSettings_returnsDatabaseDefaults_whenNoRecordExists() throws Exception {
        mockMvc.perform(get("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value(UserSettingsEntity.DEFAULT_LANGUAGE))
                .andExpect(jsonPath("$.theme").value(UserSettingsEntity.DEFAULT_THEME))
                .andExpect(jsonPath("$.timezone").value(UserSettingsEntity.DEFAULT_TIMEZONE))
                .andExpect(jsonPath("$.emailNotificationsEnabled").value(UserSettingsEntity.DEFAULT_EMAIL_NOTIFICATIONS_ENABLED))
                .andExpect(jsonPath("$.pushNotificationsEnabled").value(UserSettingsEntity.DEFAULT_PUSH_NOTIFICATIONS_ENABLED));
    }

    @Test
    void getCurrentUserSettings_createsSettingsRowOnFirstRead() throws Exception {
        assertThat(userSettingsRepository.findByUserId(testUser.getId())).isEmpty();

        mockMvc.perform(get("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk());

        assertThat(userSettingsRepository.findByUserId(testUser.getId()))
                .isPresent()
                .get()
                .satisfies(settings -> {
                    assertThat(settings.getLanguage()).isEqualTo(UserSettingsEntity.DEFAULT_LANGUAGE);
                    assertThat(settings.getTheme()).isEqualTo(UserSettingsEntity.DEFAULT_THEME);
                    assertThat(settings.getTimezone()).isEqualTo(UserSettingsEntity.DEFAULT_TIMEZONE);
                });
    }

    @Test
    void getCurrentUserSettings_doesNotOverwriteExistingRow() throws Exception {
        UserSettingsEntity preExisting = UserSettingsEntity.createDefaultFor(testUser);
        preExisting.changeLanguage("en");
        preExisting.changeTheme("light");
        preExisting.changeTimezone("Europe/Moscow");
        preExisting.setEmailNotificationsEnabled(false);
        preExisting.setPushNotificationsEnabled(true);
        userSettingsRepository.saveAndFlush(preExisting);

        mockMvc.perform(get("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("en"))
                .andExpect(jsonPath("$.theme").value("light"))
                .andExpect(jsonPath("$.timezone").value("Europe/Moscow"))
                .andExpect(jsonPath("$.emailNotificationsEnabled").value(false))
                .andExpect(jsonPath("$.pushNotificationsEnabled").value(true));

        assertThat(userSettingsRepository.findAll())
                .hasSize(1)
                .first()
                .satisfies(s -> {
                    assertThat(s.getLanguage()).isEqualTo("en");
                    assertThat(s.getTheme()).isEqualTo("light");
                });
    }

    @Test
    void updateCurrentUserSettings_doesNotOverwriteWithDefaults_whenRowAlreadyExists() throws Exception {
        UserSettingsEntity preExisting = UserSettingsEntity.createDefaultFor(testUser);
        preExisting.changeLanguage("en");
        UserSettingsEntity persistedPreExisting = userSettingsRepository.saveAndFlush(preExisting);

        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "ru", "dark", "UTC", true, false
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("ru"))
                .andExpect(jsonPath("$.theme").value("dark"));

        assertThat(userSettingsRepository.findAll())
                .hasSize(1)
                .first()
                .satisfies(s -> {
                    assertThat(s.getId()).isEqualTo(persistedPreExisting.getId());
                    assertThat(s.getLanguage()).isEqualTo("ru");
                });
    }

    @Test
    void getCurrentUserSettings_withoutAuth_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/users/me/settings"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void updateCurrentUserSettings_persistsValues() throws Exception {
        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "en", "light", "Europe/Moscow", false, true
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("en"))
                .andExpect(jsonPath("$.theme").value("light"))
                .andExpect(jsonPath("$.timezone").value("Europe/Moscow"))
                .andExpect(jsonPath("$.emailNotificationsEnabled").value(false))
                .andExpect(jsonPath("$.pushNotificationsEnabled").value(true));

        UserSettingsEntity persisted = userSettingsRepository.findByUserId(testUser.getId())
                .orElseThrow(() -> new AssertionError("Settings row not created"));
        assertThat(persisted.getLanguage()).isEqualTo("en");
        assertThat(persisted.getTheme()).isEqualTo("light");
        assertThat(persisted.getTimezone()).isEqualTo("Europe/Moscow");
        assertThat(persisted.isEmailNotificationsEnabled()).isFalse();
        assertThat(persisted.isPushNotificationsEnabled()).isTrue();
    }

    @Test
    void updateCurrentUserSettings_isIdempotentAndPersistsAcrossReads() throws Exception {
        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "en", "system", "Asia/Tokyo", true, false
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("en"))
                .andExpect(jsonPath("$.theme").value("system"))
                .andExpect(jsonPath("$.timezone").value("Asia/Tokyo"))
                .andExpect(jsonPath("$.emailNotificationsEnabled").value(true))
                .andExpect(jsonPath("$.pushNotificationsEnabled").value(false));
    }

    @Test
    void updateCurrentUserSettings_invalidLanguage_returns400() throws Exception {
        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "fr", "dark", "UTC", true, false
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateCurrentUserSettings_invalidTheme_returns400() throws Exception {
        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "ru", "neon", "UTC", true, false
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateCurrentUserSettings_blankTimezone_returns400() throws Exception {
        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "ru", "dark", "   ", true, false
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateCurrentUserSettings_malformedJson_returns400WithoutPreferencesMessage() throws Exception {
        mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\": }"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors").isEmpty())
                .andExpect(jsonPath("$.message").value(not(containsString("defaultLessonsPerTopic"))))
                .andExpect(content().string(not(containsString("defaultLessonsPerTopic"))));
    }

    @Test
    void errorResponse_serializesAllSevenFieldsIncludingNulls() throws Exception {
        MvcResult result = mockMvc.perform(put("/api/v1/users/me/settings")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\": }"))
                .andExpect(status().isBadRequest())
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        List<String> fieldNames = new ArrayList<>();
        json.fieldNames().forEachRemaining(fieldNames::add);

        assertThat(fieldNames).containsExactly(
                "message", "code", "resource", "childResource",
                "errors", "existingDraftId", "details");
        assertThat(json.get("message").asText()).isEqualTo("Validation failed");
        assertThat(json.get("code").asText()).isEqualTo("VALIDATION_ERROR");
        assertThat(json.get("resource").isNull()).isTrue();
        assertThat(json.get("childResource").isNull()).isTrue();
        assertThat(json.get("errors").isArray()).isTrue();
        assertThat(json.get("existingDraftId").isNull()).isTrue();
        assertThat(json.get("details").isNull()).isTrue();
    }

    @Test
    void updateCurrentUserSettings_withoutAuth_returns401() throws Exception {
        UpdateUserSettingsRequest request = new UpdateUserSettingsRequest(
                "ru", "dark", "UTC", true, false
        );

        mockMvc.perform(put("/api/v1/users/me/settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getCurrentUserPreferences_returnsDefault_whenValueNotSet() throws Exception {
        mockMvc.perform(get("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(UserSettingsService.DEFAULT_LESSONS_PER_TOPIC));
    }

    @Test
    void getCurrentUserPreferences_returnsStoredValue_whenUpdated() throws Exception {
        userRepository.updateDefaultLessonsPerTopic(testUser.getId(), 7);

        mockMvc.perform(get("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(7));
    }

    @Test
    void getCurrentUserPreferences_withoutAuth_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/users/me/preferences"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getCurrentUserPreferences_deletedUser_returnsNotFound() throws Exception {
        setField(testUser, "deletedAt", Instant.now());
        userRepository.saveAndFlush(testUser);

        mockMvc.perform(get("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isNotFound());
    }


    @Test
    void patchPreferences_validValue_persistsAndReturns200() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(12))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(12));

        assertThat(userRepository.findById(testUser.getId()))
                .isPresent()
                .get()
                .satisfies(u -> assertThat(u.getDefaultLessonsPerTopic()).isEqualTo(12));
    }

    @Test
    void patchPreferences_thenGet_returnsSavedValue() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(12))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(12));
    }

    @Test
    void patchPreferences_boundaryValues_accepted() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(1));

        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(50))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(50));
    }

    @Test
    void patchPreferences_zero_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(0))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    @Test
    void patchPreferences_fiftyOne_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(51))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    @Test
    void patchPreferences_missingField_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    @Test
    void patchPreferences_nullValue_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"defaultLessonsPerTopic\": null}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    @Test
    void patchPreferences_fractionalValue_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"defaultLessonsPerTopic\": 7.5}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    @Test
    void patchPreferences_numericStringValue_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"defaultLessonsPerTopic\": \"7\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    /**
     * Чужой профиль → 403: не применимо.
     * Эндпоинт {@code PATCH /api/v1/users/me/preferences} берёт пользователя из
     * {@link CurrentUser} (токена авторизации), а не из пути или тела запроса.
     * Чужой userId передать невозможно, поэтому сценарий „чужой профиль“ недостижим
     * для этого эндпоинта. См. {@link UserPreferencesController#updateCurrentUserPreferences}.
     * Искусственный 403 не добавляется.
     */
    @Test
    void patchPreferences_stringValue_returns400WithMessage() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"defaultLessonsPerTopic\": \"abc\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("defaultLessonsPerTopic must be an integer between 1 and 50"));
    }

    @Test
    void patchPreferences_withoutAuth_returns401() throws Exception {
        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(12))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void patchPreferences_deletedUser_returnsNotFound() throws Exception {
        setField(testUser, "deletedAt", Instant.now());
        userRepository.saveAndFlush(testUser);

        mockMvc.perform(patch("/api/v1/users/me/preferences")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(12))))
                .andExpect(status().isNotFound());
    }
}
