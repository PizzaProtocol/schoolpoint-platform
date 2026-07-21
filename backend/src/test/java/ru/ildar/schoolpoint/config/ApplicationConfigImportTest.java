package ru.ildar.schoolpoint.config;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Integration test that verifies ALL {@code spring.config.import} entries
 * in {@code application.yml} point to existing files.
 * <p>
 * Prevents silent startup failures when config files are renamed, moved, or deleted.
 */
class ApplicationConfigImportTest {

    private static final Pattern IMPORT_PATTERN = Pattern.compile(
            "-\\s+classpath:(config/.+\\.yml)"
    );

    @Test
    void allConfigImportsExist() throws IOException {
        Resource entryPoint = new ClassPathResource("application.yml");
        assertTrue(entryPoint.exists(), "application.yml must exist");

        String content = Files.readString(
                Path.of(entryPoint.getURI()), StandardCharsets.UTF_8);

        Matcher matcher = IMPORT_PATTERN.matcher(content);
        List<String> missing = matcher.results()
                .map(r -> r.group(1))
                .filter(path -> !new ClassPathResource(path).exists())
                .toList();

        assertTrue(missing.isEmpty(),
                "Missing config file(s): " + missing + ". " +
                        "Ensure all spring.config.import entries point to existing files.");
    }
}
