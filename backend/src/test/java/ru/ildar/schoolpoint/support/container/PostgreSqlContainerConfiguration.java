package ru.ildar.schoolpoint.support.container;

import org.springframework.boot.test.util.TestPropertyValues;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.lang.NonNull;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * PostgreSQL test database configuration with automatic fallback.
 *
 * <p>Primary path: a singleton Testcontainers PostgreSQL container
 * (postgres:16-alpine) that starts once per test suite and is reused across
 * all integration test classes. This avoids the overhead of starting a new
 * container for each test class.
 *
 * <p>Fallback path: when no Docker daemon is available (developers who run a
 * native PostgreSQL on localhost:5432), the tests connect to the local
 * database {@code schoolpoint_test} instead. The fallback location can be
 * overridden with the system properties {@code test.datasource.url},
 * {@code test.datasource.username} and {@code test.datasource.password}.
 *
 * <p>Before the Spring context starts, the target database is initialized from
 * {@code backend/db/bootstrap/schema_baseline.sql} plus the post-baseline
 * migrations (see {@link PostgresSchemaBaseline}). Spring Boot's own Flyway
 * auto-configuration is disabled in the {@code testcontainers} test profile so
 * that the non-reproducible historical V1..V229 chain is not replayed.
 *
 * <p>Usage in integration test:
 * <pre>{@code
 * @SpringBootTest
 * @ActiveProfiles("testcontainers")
 * @ContextConfiguration(initializers = PostgreSqlContainerConfiguration.Initializer.class)
 * class MyIntegrationTest {
 * }
 * }</pre>
 */
public class PostgreSqlContainerConfiguration {

    private static final PostgreSQLContainer<?> POSTGRES = dockerAvailable()
        ? createContainer()
        : null;

    private static boolean dockerAvailable() {
        try {
            return DockerClientFactory.instance().isDockerAvailable();
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static PostgreSQLContainer<?> createContainer() {
        PostgreSQLContainer<?> container = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("schoolpoint_test")
            .withUsername("test")
            .withPassword("test");
        container.start();
        return container;
    }

    public static class Initializer implements ApplicationContextInitializer<ConfigurableApplicationContext> {

        @Override
        public void initialize(@NonNull ConfigurableApplicationContext context) {
            String jdbcUrl;
            String username;
            String password;
            if (POSTGRES != null) {
                jdbcUrl = POSTGRES.getJdbcUrl();
                username = POSTGRES.getUsername();
                password = POSTGRES.getPassword();
            } else {
                jdbcUrl = localProperty("test.datasource.url",
                        "jdbc:postgresql://localhost:5432/schoolpoint_test");
                username = localProperty("test.datasource.username", "postgres");
                password = localProperty("test.datasource.password", "");
            }

            PostgresSchemaBaseline.initializeIfNeeded(jdbcUrl, username, password);

            TestPropertyValues.of(
                    "spring.datasource.url=" + jdbcUrl,
                    "spring.datasource.username=" + username,
                    "spring.datasource.password=" + password,
                    "spring.flyway.enabled=false"
            ).applyTo(context.getEnvironment());
        }

        private static String localProperty(String key, String defaultValue) {
            String value = System.getProperty(key);
            return value != null ? value : defaultValue;
        }
    }
}
