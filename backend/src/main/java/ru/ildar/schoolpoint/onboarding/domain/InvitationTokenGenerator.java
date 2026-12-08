package ru.ildar.schoolpoint.onboarding.domain;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.HexFormat;

/**
 * Генерация криптографически стойких токенов приглашений.
 * Токен — 32 случайных байта в hex-кодировке (64 символа, URL-безопасный).
 * Генерация выполняется на сервере через CSPRNG (SecureRandom).
 */
@Component
public class InvitationTokenGenerator {

    private static final int TOKEN_BYTES = 32;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final HexFormat HEX = HexFormat.of();

    /**
     * Генерирует новый токен приглашения.
     * Токен具有 достаточную энтропию (256 бит), непредсказуем и пригоден для передачи в URL.
     */
    public String generate() {
        byte[] tokenBytes = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(tokenBytes);
        return HEX.formatHex(tokenBytes);
    }
}
