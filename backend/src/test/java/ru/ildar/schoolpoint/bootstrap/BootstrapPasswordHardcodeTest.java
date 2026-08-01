package ru.ildar.schoolpoint.bootstrap;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * This test protects the bootstrap password contract.
 * If it fails, somebody changed the bootstrap security model.
 * Bootstrap must never modify credentials of an existing administrator.
 *
 * <p>Additional guard: the known local bootstrap password is allowed ONLY in
 * {@code application-local.yml} as the fallback value of
 * {@code BOOTSTRAP_ADMIN_INITIAL_PASSWORD}. If the string appears anywhere
 * else in {@code src/main} (any yml, properties, Java class, SQL, docs),
 * the password has been hardcoded again and the build fails.
 *
 * <p>This is specifically aimed at accidental re-introductions by AI tools
 * or copy-paste during refactorings.
 */
class BootstrapPasswordHardcodeTest {

    private static final String FORBIDDEN_PASSWORD = "Qwerty123123!";
    private static final String ALLOWED_FILE = "src/main/resources/application-local.yml";
    private static final String REQUIRED_PLACEHOLDER = "password: ${BOOTSTRAP_ADMIN_INITIAL_PASSWORD:Qwerty123123!}";

    @Test
    void bootstrapPasswordIsNotHardcodedInProductionSources() throws IOException {
        List<Path> violations = new ArrayList<>();
        for (Path file : walkProductionSources()) {
            if (containsForbidden(file) && !isAllowed(file)) {
                violations.add(file);
            }
        }

        assertThat(violations)
                .as("Hardcoded bootstrap password '%s' found in production sources. "
                        + "It is allowed ONLY in application-local.yml as the fallback of "
                        + "BOOTSTRAP_ADMIN_INITIAL_PASSWORD.", FORBIDDEN_PASSWORD)
                .isEmpty();
    }

    @Test
    void localFallbackIsDefinedViaEnvironmentVariablePlaceholder() throws IOException {
        String content = Files.readString(Path.of(ALLOWED_FILE), StandardCharsets.UTF_8);

        assertThat(content)
                .as("application-local.yml must define the bootstrap password via the "
                        + "${BOOTSTRAP_ADMIN_INITIAL_PASSWORD:...} placeholder — a plain "
                        + "hardcoded value is a contract violation")
                .contains(REQUIRED_PLACEHOLDER);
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

    private static boolean containsForbidden(Path file) throws IOException {
        return readUtf8(file).contains(FORBIDDEN_PASSWORD);
    }

    /**
     * Best-effort UTF-8 decoding with replacement (never throws on binary
     * files): every file is still scanned, binary content just yields
     * replacement characters.
     */
    private static String readUtf8(Path file) throws IOException {
        return new String(Files.readAllBytes(file), StandardCharsets.UTF_8);
    }

    private static boolean isAllowed(Path file) {
        return ALLOWED_FILE.equals(normalize(file));
    }

    private static String normalize(Path file) {
        return file.toString().replace('\\', '/');
    }
}
