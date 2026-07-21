package ru.ildar.schoolpoint.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.entity.UserLifecycleService;
import ru.ildar.schoolpoint.user.entity.UserFactory;

/**
 * Test-only configuration that exposes shared integration-test helpers
 * ({@link TestUserFactory}, {@link IdentityTestHelper}) as beans.
 *
 * <p>Imported by {@link BaseIntegrationTest}; not picked up by component
 * scanning, so it does not leak into tests that don't use it (e.g.
 * non-MockMvc {@code @SpringBootTest} tests where {@code MockMvc} is absent).
 */
@TestConfiguration
public class TestSupportConfig {

    @Bean
    public TestUserFactory testUserFactory(UserRepository userRepository, PasswordEncoder passwordEncoder, UserLifecycleService userLifecycleService, UserFactory userFactory, RoleRepository roleRepository) {
        return new TestUserFactory(userRepository, passwordEncoder, userLifecycleService, userFactory, roleRepository);
    }

    @Bean
    public IdentityTestHelper identityTestHelper(MockMvc mockMvc, ObjectMapper objectMapper) {
        return new IdentityTestHelper(mockMvc, objectMapper);
    }
}
