package ru.ildar.schoolpoint.bootstrap;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * This test protects the bootstrap password contract.
 * If it fails, somebody changed the bootstrap security model.
 * Bootstrap must never modify credentials of an existing administrator.
 *
 * <p>Additional guard: the {@code BOOTSTRAP_ADMIN_INITIAL_PASSWORD} environment
 * variable may be referenced ONLY by the bootstrap configuration layer:
 * <ul>
 *   <li>application-local / dev / stage / prod yml files</li>
 *   <li>config/bootstrap.yml, config/README.md</li>
 *   <li>AdminProperties (the configuration binding point)</li>
 * </ul>
 *
 * <p>Business code (AdminBootstrapService and everything else) must receive
 * the already-resolved value via {@code AdminProperties.password()} and must
 * never know the variable name. If some class starts reading the variable
 * directly, the build fails.
 */
class BootstrapPasswordSourceIsolationTest {

    private static final String ENV_VAR = "BOOTSTRAP_ADMIN_INITIAL_PASSWORD";

    private static final Set<String> ALLOWED_FILES = Set.of(
            "src/main/resources/application-local.yml",
            "src/main/resources/application-dev.yml",
            "src/main/resources/application-stage.yml",
            "src/main/resources/application-prod.yml",
            "src/main/resources/config/bootstrap.yml",
            "src/main/resources/config/README.md",
            "src/main/java/ru/ildar/schoolpoint/bootstrap/AdminProperties.java"
    );

    @Test
    void envVarIsReferencedOnlyByBootstrapConfigurationLayer() throws IOException {
        List<Path> violations = new ArrayList<>();
        for (Path file : walkProductionSources()) {
            // Best-effort UTF-8 decoding with replacement — binary files
            // are still scanned, never crash the scan.
            String content = new String(Files.readAllBytes(file), StandardCharsets.UTF_8);
            if (content.contains(ENV_VAR) && !ALLOWED_FILES.contains(normalize(file))) {
                violations.add(file);
            }
        }

        assertThat(violations)
                .as("Environment variable '%s' is referenced outside the bootstrap "
                        + "configuration layer (allowed: application-{profile}.yml, "
                        + "config/bootstrap.yml, config/README.md, AdminProperties). "
                        + "Business code must receive the resolved value via AdminProperties.",
                        ENV_VAR)
                .isEmpty();
    }

    private static List<Path> walkProductionSources() throws IOException {
        Path base = Path.of("src/main");
        if (!Files.isDirectory(base)) {
            throw new IllegalStateException(
                    "Test must run from the backend module root, but '" + base.toAbsolutePath()
                            + "' does not exist. Adjust the working directory of the test run.");
        }
        try (Stream<Path> paths = Files.walk(base)) {
            return paths.filter(Files::isRegularFile).toList();
        }
    }

    private static String normalize(Path file) {
        return file.toString().replace('\\', '/');
    }
}
