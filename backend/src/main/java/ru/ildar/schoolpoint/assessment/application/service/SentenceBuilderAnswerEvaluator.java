package ru.ildar.schoolpoint.assessment.application.service;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.common.exception.BusinessException;

@Component
public class SentenceBuilderAnswerEvaluator {

    /**
     * Evaluates sentence builder answer.
     * Algorithm: validates tokenIds integrity then compares canonical id sequence.
     * Correctness is strictly determined by equality of tokenId sequence, not text values.
     * This is required to correctly handle duplicate texts (e.g. two "the" tokens with different IDs).
     *
     * @param canonical canonical content with unique token IDs
     * @param tokenIds student answer token IDs in assembled order
     * @return true if student's tokenId sequence equals canonical tokenId sequence
     */
    public boolean isCorrect(SentenceBuilderContent canonical, List<String> tokenIds) {
        if (canonical == null || canonical.tokens() == null) {
            throw new BusinessException("Question content not found");
        }
        List<SentenceToken> tokens = canonical.tokens();
        if (tokenIds == null) {
            throw new BusinessException("Answer tokenIds must not be null");
        }
        if (tokenIds.size() != tokens.size()) {
            throw new BusinessException("Answer must contain exactly " + tokens.size() + " tokens, but got " + tokenIds.size());
        }
        Map<String, SentenceToken> tokenMap = tokens.stream()
                .collect(Collectors.toMap(SentenceToken::id, Function.identity()));
        Set<String> seen = new HashSet<>();
        for (String id : tokenIds) {
            if (id == null || id.isBlank()) {
                throw new BusinessException("Token id must not be blank");
            }
            if (!tokenMap.containsKey(id)) {
                throw new BusinessException("Unknown token id: " + id);
            }
            if (!seen.add(id)) {
                throw new BusinessException("Duplicate token id in answer: " + id);
            }
        }
        List<String> canonicalIds = tokens.stream().map(SentenceToken::id).toList();
        return tokenIds.equals(canonicalIds);
    }
}
