package ru.ildar.schoolpoint.audit.model;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.DisabledIf;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Guarantees that {@code AuditEventType.java} mirrors the single source of
 * truth (docs/architecture/audit-event-types.yaml) exactly.
 *
 * <p>Add a new audit event to the YAML, then add it here (or run the frontend
 * generator which derives its enum from the same YAML). The frontend files are
 * auto-generated; this test covers the Java side so the whole system stays in
 * sync.
 */
class AuditEventSourceOfTruthTest {

    private static final Pattern CODE_PATTERN = Pattern.compile("^\\s+- code:\\s*(\\S+)");

    private static boolean yamlNotAvailable() {
        return !Files.exists(Path.of("docs/architecture/audit-event-types.yaml"));
    }

    @Test
    @DisabledIf("yamlNotAvailable")
    void javaEnumMirrorsYaml() throws IOException {
        Set<String> yamlCodes;
        try (var reader = Files.newBufferedReader(Path.of("docs/architecture/audit-event-types.yaml"))) {
            yamlCodes = reader.lines()
                    .map(CODE_PATTERN::matcher)
                    .filter(Matcher::matches)
                    .map(m -> m.group(1))
                    .collect(Collectors.toSet());
        }

        Set<String> enumCodes = Arrays.stream(AuditEventType.values())
                .map(Enum::name)
                .collect(Collectors.toSet());

        assertThat(yamlCodes)
                .as("every YAML event must exist in AuditEventType")
                .isSubsetOf(enumCodes);
        assertThat(enumCodes)
                .as("every AuditEventType value must exist in the YAML")
                .isSubsetOf(yamlCodes);
        assertThat(enumCodes).hasSameSizeAs(yamlCodes);
    }
}
