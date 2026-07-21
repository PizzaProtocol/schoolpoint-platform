package ru.ildar.schoolpoint.preference;

import jakarta.annotation.PostConstruct;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.identity.application.dto.command.CreateUserCommand;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.user.identity.UserCreationContext;
import ru.ildar.schoolpoint.preference.entity.UserPreferenceEntity;
import ru.ildar.schoolpoint.preference.enumeration.AccentColor;
import ru.ildar.schoolpoint.preference.enumeration.Theme;
import ru.ildar.schoolpoint.preference.repository.UserPreferenceRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

@Import(UserPreferenceOnRegistrationIntegrationTest.TestConfig.class)
class UserPreferenceOnRegistrationIntegrationTest extends BaseIntegrationTest {

    @TestConfiguration
    static class TestConfig {
        @Autowired
        private RoleRepository roleRepository;

        @PostConstruct
        void seedData() {
            seedRole(RoleCode.SYSTEM_ADMIN);
            seedRole(RoleCode.ADMINISTRATOR);
            seedRole(RoleCode.STUDENT);
            seedRole(RoleCode.TEACHER);
            seedRole(RoleCode.PARENT);
        }

        private void seedRole(RoleCode code) {
            if (roleRepository.findByCode(code).isEmpty()) {
                roleRepository.save(RoleEntity.builder()
                        .code(code)
                        .build());
            }
        }
    }

    @Autowired
    private IdentityService identityService;

    @Autowired
    private UserPreferenceRepository userPreferenceRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void createUser_createsDefaultPreferences() {
        String email = "newuser" + System.currentTimeMillis() + "@test.com";
        String username = "newuser" + System.currentTimeMillis();
        String password = "TestPassword123!";
        String displayName = "New User";

        CreateUserCommand command = new CreateUserCommand(
                email, username, password, displayName, null, null, null
        );

        UserEntity user = identityService.createUser(command, UserCreationContext.STUDENT_REGISTRATION);

        // Verify user was created with a role
        assertThat(user.getId()).isNotNull();
        assertThat(user.getEmail()).isEqualTo(email);
        assertThat(user.getUsername()).isEqualTo(username);
        assertThat(user.getRole()).isNotNull();
        assertThat(user.getRole().getCode()).isEqualTo(RoleCode.STUDENT);

        // Verify preferences were created with default values
        UserPreferenceEntity preferences = userPreferenceRepository.findByUserId(user.getId())
                .orElseThrow(() -> new AssertionError("User preferences should be created after user creation"));
        assertThat(preferences.getTheme()).isEqualTo(Theme.SYSTEM);
        assertThat(preferences.getAccentColor()).isEqualTo(AccentColor.GREEN);
        assertThat(preferences.getLanguage()).isEqualTo(ru.ildar.schoolpoint.preference.enumeration.Language.EN);
        assertThat(preferences.getTimezone()).isEqualTo("UTC");
        assertThat(preferences.getDateFormat()).isEqualTo(ru.ildar.schoolpoint.preference.enumeration.DateFormatType.DD_MM_YYYY);
        assertThat(preferences.getTimeFormat()).isEqualTo(ru.ildar.schoolpoint.preference.enumeration.TimeFormatType.FORMAT_24H);
        assertThat(preferences.getUiDensity()).isEqualTo(ru.ildar.schoolpoint.preference.enumeration.UiDensity.COMFORTABLE);
        assertThat(preferences.getLandingPage()).isEqualTo(ru.ildar.schoolpoint.preference.enumeration.LandingPage.DASHBOARD);
    }
}
