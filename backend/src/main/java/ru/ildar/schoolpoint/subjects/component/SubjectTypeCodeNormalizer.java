package ru.ildar.schoolpoint.subjects.component;

import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
public class SubjectTypeCodeNormalizer {

    public String normalize(String code) {
        if (code == null || code.isBlank()) {
            throw new IllegalArgumentException("Code is required");
        }
        return code.trim().toLowerCase();
    }

    public String generateFromName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Name is required to generate code");
        }
        return name.trim()
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-zа-яё0-9]+", "-")
                .replaceAll("^-|-$", "");
    }
}
