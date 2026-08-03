package ru.ildar.schoolpoint.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.support.container.PostgreSqlContainerConfiguration;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Reusable base class for integration tests that require a real PostgreSQL database
 * via Testcontainers.
 *
 * <p>Provides:
 * <ul>
 *   <li>PostgreSQL (Testcontainers 16-alpine, singleton per test suite, or
 *       fallback to localhost:5432/schoolpoint_test when Docker is unavailable)</li>
 *   <li>Flyway migrations executed automatically</li>
 *   <li>{@code @SpringBootTest} + MockMvc + JSON {@code ObjectMapper}</li>
 *   <li>{@code @Transactional} rollback between tests</li>
 *   <li>Shared helpers ({@link TestUserFactory}, {@link IdentityTestHelper})</li>
 * </ul>
 *
 * <p>Extend this class for any integration test that needs real PostgreSQL,
 * real JWT authentication, and real RBAC enforcement.
 *
 * <p>Usage:
 * <pre>{@code
 * class MyIntegrationTest extends AbstractPostgresIntegrationTest {
 *     @Test
 *     void testSomething() { ... }
 * }
 * }</pre>
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("testcontainers")
@Transactional
@ContextConfiguration(initializers = PostgreSqlContainerConfiguration.Initializer.class)
@Import({TestSupportConfig.class, TestOutboxConfig.class})
public abstract class AbstractPostgresIntegrationTest {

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
