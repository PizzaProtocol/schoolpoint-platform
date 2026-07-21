package ru.ildar.schoolpoint.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Base class for integration tests in this project.
 *
 * <p>Provides:
 * <ul>
 *   <li>{@code @SpringBootTest} + MockMvc + JSON {@code ObjectMapper}</li>
 *   <li>{@code @ActiveProfiles("test")}</li>
 *   <li>{@code @Transactional} rollback between tests</li>
 *   <li>Shared helpers ({@link TestUserFactory}, {@link IdentityTestHelper})</li>
 * </ul>
 *
 * <p>New integration tests should extend this class instead of duplicating
 * boilerplate. Existing tests can be migrated incrementally — there is no
 * need to rewrite them all at once.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@TestPropertySource(properties = "spring.main.allow-bean-definition-overriding=true")
@Import({TestSupportConfig.class, TestOutboxConfig.class})
public abstract class BaseIntegrationTest {

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected UserRepository userRepository;

    @Autowired
    protected TestUserFactory testUserFactory;

    @Autowired
    protected IdentityTestHelper identityTestHelper;
}
