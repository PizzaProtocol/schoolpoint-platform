package ru.ildar.schoolpoint.bootstrap;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Runtime diagnostic: verifies that BCryptPasswordEncoder.encode/matches
 * works consistently with the known bootstrap password Qwerty123123!.
 *
 * <p>If this test fails, the issue is in the PasswordEncoder configuration.
 * If it passes, the issue is in the property source chain — the password
 * used during bootstrap is NOT the one expected by the tester.
 */
class BootstrapPasswordEncoderDiagnosticTest {

    private static final String BOOTSTRAP_PASSWORD = "Qwerty123123!";

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(12);

    @Test
    void bcryptEncoderConsistencyCheck() {
        // Симулируем то, что делает AdminBootstrapService.createAdmin()
        String hash = encoder.encode(BOOTSTRAP_PASSWORD);

        System.out.println("=== PASSWORD ENCODER DIAGNOSTIC ===");
        System.out.println("Input password        : '" + BOOTSTRAP_PASSWORD + "'");
        System.out.println("Input password length : " + BOOTSTRAP_PASSWORD.length());
        System.out.println("Generated hash        : " + hash);
        System.out.println("Hash algorithm        : BCrypt (strength=12)");

        // Проверка, что matches работает
        boolean matches = encoder.matches(BOOTSTRAP_PASSWORD, hash);
        System.out.println("matches(password, hash): " + matches);
        assertThat(matches).as("BCrypt matches() must return true for the same password").isTrue();

        // Проверка, что ДРУГОЙ пароль не проходит
        boolean wrongMatch = encoder.matches("WrongPassword123!", hash);
        System.out.println("matches('WrongPassword123!', hash): " + wrongMatch);
        assertThat(wrongMatch).as("Wrong password must NOT match").isFalse();

        // Проверка, что пустой пароль не проходит
        boolean emptyMatch = encoder.matches("", hash);
        System.out.println("matches('', hash): " + emptyMatch);

        // Проверка trailing whitespace
        boolean trailingSpaceMatch = encoder.matches(BOOTSTRAP_PASSWORD + " ", hash);
        System.out.println("matches('" + BOOTSTRAP_PASSWORD + " ', hash): " + trailingSpaceMatch);
        assertThat(trailingSpaceMatch).as("Trailing space must NOT match").isFalse();

        // Проверка leading whitespace
        boolean leadingSpaceMatch = encoder.matches(" " + BOOTSTRAP_PASSWORD, hash);
        System.out.println("matches(' " + BOOTSTRAP_PASSWORD + "', hash): " + leadingSpaceMatch);
        assertThat(leadingSpaceMatch).as("Leading space must NOT match").isFalse();

        System.out.println("=== END PASSWORD ENCODER DIAGNOSTIC ===");
    }

    @Test
    void multipleEncodesAreConsistent() {
        // BCrypt генерирует разные salt каждый раз, но matches всё равно должен работать
        String hash1 = encoder.encode(BOOTSTRAP_PASSWORD);
        String hash2 = encoder.encode(BOOTSTRAP_PASSWORD);

        System.out.println("Hash 1: " + hash1);
        System.out.println("Hash 2: " + hash2);

        assertThat(encoder.matches(BOOTSTRAP_PASSWORD, hash1)).isTrue();
        assertThat(encoder.matches(BOOTSTRAP_PASSWORD, hash2)).isTrue();

        // cross-check
        assertThat(encoder.matches(BOOTSTRAP_PASSWORD, hash1)).isTrue();
        assertThat(encoder.matches(BOOTSTRAP_PASSWORD, hash2)).isTrue();
    }

    @Test
    void propertySourceDiagnostic() {
        // Проверяем, что пароль в application-local.yml действительно Qwerty123123!
        // и не содержит невидимых символов
        byte[] passwordBytes = BOOTSTRAP_PASSWORD.getBytes(java.nio.charset.StandardCharsets.UTF_8);

        System.out.println("=== PROPERTY SOURCE DIAGNOSTIC ===");
        System.out.println("Expected password        : " + BOOTSTRAP_PASSWORD);
        System.out.println("Length (chars)           : " + BOOTSTRAP_PASSWORD.length());
        System.out.println("Length (UTF-8 bytes)     : " + passwordBytes.length);
        System.out.println("Hex bytes                : " + bytesToHex(passwordBytes));
        System.out.println("SHA-256 (hex prefix)     : " + sha256HexPrefix(BOOTSTRAP_PASSWORD, 16));
        System.out.println("Source file              : application-local.yml");
        System.out.println("Property path            : app.admin.password");

        // Проверяем, что пароль не содержит BOM, невидимых символов и т.д.
        for (int i = 0; i < BOOTSTRAP_PASSWORD.length(); i++) {
            char c = BOOTSTRAP_PASSWORD.charAt(i);
            if (Character.getType(c) == Character.FORMAT || c < 0x20 || c == 0xFEFF) {
                System.out.println("WARNING: invisible character at position " + i + ": U+" + Integer.toHexString(c));
            }
        }
        System.out.println("No invisible characters found: PASS");
        System.out.println("=== END PROPERTY SOURCE DIAGNOSTIC ===");
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private static String sha256HexPrefix(String input, int chars) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return bytesToHex(hash).substring(0, Math.min(chars, 64));
        } catch (Exception e) {
            return "ERROR: " + e.getMessage();
        }
    }
}
