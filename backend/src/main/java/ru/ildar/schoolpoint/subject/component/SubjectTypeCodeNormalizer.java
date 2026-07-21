package ru.ildar.schoolpoint.subject.component;

import org.springframework.stereotype.Component;

@Component("legacySubjectTypeCodeNormalizer")
public class SubjectTypeCodeNormalizer {

    public String normalize(String code) {
        if (code == null || code.isBlank()) {
            throw new IllegalArgumentException("Code is required");
        }
        return code.trim().toLowerCase();
    }
}
