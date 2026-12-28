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
 *   <li>Database schema initialized from the canonical
 *       {@code backend/db/bootstrap/schema_baseline.sql} followed by the
 *       post-baseline Flyway migrations via
 *       {@link ru.ildar.schoolpoint.support.container.PostgresSchemaBaseline}</li>
 *   <li>{@code @SpringBootTest} + MockMvc + JSON {@code ObjectMapper}</li>
 *   <li>{@code @Transactional} rollback between tests</li>
 *   <li>Shared helpers ({@link TestUserFactory}, {@link IdentityTestHelper})</li>
 * </ul>
 *
 * <p>The historical Flyway chain V1..V229/V2024_12_* cannot be replayed on a clean
 * database (V125, V205, V224/V2024_12_03_01 drift); therefore PostgreSQL tests must
 * use the baseline artifact. When a new migration is added after the baseline,
 * register it in {@code PostgresSchemaBaseline.POST_BASELINE_MIGRATIONS} (or
 * regenerate the baseline artifact as documented in
 * {@code backend/db/bootstrap/README.md}). Never edit applied historical migrations.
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
