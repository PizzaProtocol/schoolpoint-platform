package ru.ildar.schoolpoint.onboarding.domain.security;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.onboarding.config.InvitationTokenProperties;

import java.util.HexFormat;

/**
 * Криптографический хеш токена приглашения.
 * Использует HMAC-SHA-256 с секретным ключом из конфигурации.
 * Секретный ключ должен быть валидной Base64-строкой (минимум 32 байта после декодирования).
 * Открытый токен никогда не сохраняется в базе — только его HMAC-хеш.
 */
@Component
public class InvitationTokenHasher {

    private static final String MAC_ALGORITHM = "HmacSHA256";
    private static final HexFormat HEX = HexFormat.of();

    private final SecretKeySpec secretKey;

    public InvitationTokenHasher(InvitationTokenProperties properties) {
        byte[] keyBytes;
        try {
            keyBytes = java.util.Base64.getDecoder().decode(properties.secret());
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(
                    "Invitation token secret must be a valid Base64-encoded string. " +
                            "Generate one with: openssl rand -base64 32", e);
        }
        if (keyBytes.length < 32) {
            throw new IllegalStateException(
                    "Invitation token secret must decode to at least 32 bytes for HMAC-SHA-256. " +
                            "Generate one with: openssl rand -base64 32");
        }
        this.secretKey = new SecretKeySpec(keyBytes, MAC_ALGORITHM);
    }

    /**
     * Вычисляет HMAC-SHA-256 хеш открытого токена.
     * Возвращает hex-представление хеша для хранения в базе данных.
     */
    public String hash(String token) {
        try {
            Mac mac = Mac.getInstance(MAC_ALGORITHM);
            mac.init(secretKey);
            byte[] hashBytes = mac.doFinal(token.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return HEX.formatHex(hashBytes);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to compute invitation token hash", e);
        }
    }
}
