package ru.ildar.schoolpoint.onboarding.domain;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;

@Component
public class InvitationTokenGenerator {

    private static final String ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    public String generate() {
        StringBuilder token = new StringBuilder(InvitationTokenPolicy.LENGTH);
        for (int i = 0; i < InvitationTokenPolicy.LENGTH; i++) {
            token.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return token.toString();
    }
}