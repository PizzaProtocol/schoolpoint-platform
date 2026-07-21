package ru.ildar.schoolpoint.support.container;

import org.springframework.boot.test.util.TestPropertyValues;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.lang.NonNull;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.lifecycle.Startables;

/**
 * Singleton PostgreSQL Testcontainers configuration.
 *
 * <p>Uses a static container that starts once per test suite and is reused
 * across all integration test classes. This avoids the overhead of starting
 * a new container for each test class.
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

    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
        .withDatabaseName("schoolpoint_test")
        .withUsername("test")
        .withPassword("test");

    static {
        POSTGRES.start();
    }

    public static class Initializer implements ApplicationContextInitializer<ConfigurableApplicationContext> {

        @Override
        public void initialize(@NonNull ConfigurableApplicationContext context) {
            TestPropertyValues.of(
                "spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                "spring.datasource.username=" + POSTGRES.getUsername(),
                "spring.datasource.password=" + POSTGRES.getPassword()
            ).applyTo(context.getEnvironment());
        }
    }
}
