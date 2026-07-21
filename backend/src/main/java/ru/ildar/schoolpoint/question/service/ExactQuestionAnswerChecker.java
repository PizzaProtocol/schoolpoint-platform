package ru.ildar.schoolpoint.question.service;

import org.springframework.stereotype.Service;

/**
 * Exact answer matching checker with basic normalization.
 * <p>
 * This implementation performs EXACT string matching after:
 * - Trimming whitespace
 * - Converting to lowercase
 * <p>
 * For future extensibility (fuzzy matching, NLP, typo tolerance),
 * consider creating an AnswerMatchingStrategy interface.
 */
@Service
public class ExactQuestionAnswerChecker {

    /**
     * Checks if actual answer matches expected answer exactly.
     * <p>
     * Normalization applied:
     * - trim()
     * - toLowerCase()
     *
     * @param expected Expected answer
     * @param actual Student's answer
     * @return true if answers match after normalization
     */
    public boolean matches(String expected, String actual) {
        if (expected == null || actual == null) {
            return false;
        }
        
        String normalizedExpected = normalize(expected);
        String normalizedActual = normalize(actual);
        
        return normalizedExpected.equals(normalizedActual);
    }

    private String normalize(String answer) {
        return answer.trim().toLowerCase();
    }
}
