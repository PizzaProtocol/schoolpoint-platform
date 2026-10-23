package ru.ildar.schoolpoint.assessment.application.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;

/**
 * Presentation order of SENTENCE_BUILDER tokens.
 *
 * <p>The canonical answer is always {@code tokens} (its array order). The
 * optional {@code presentationOrder} contains the same token ids in the order
 * they are shown to the student. It never changes which token is "first" in
 * the answer.</p>
 */
public final class SentencePresentationOrder {

    private SentencePresentationOrder() {
    }

    /**
     * A stored order is valid only when it is an exact permutation of the token ids:
     * same size, every id known, no duplicates, no nulls.
     */
    public static boolean isValid(List<SentenceToken> tokens, List<String> order) {
        if (tokens == null || order == null) {
            return false;
        }
        if (order.isEmpty() || order.size() != tokens.size()) {
            return false;
        }
        Set<String> knownIds = new HashSet<>();
        for (SentenceToken token : tokens) {
            if (token == null || token.id() == null) {
                return false;
            }
            knownIds.add(token.id());
        }
        if (knownIds.size() != tokens.size()) {
            return false;
        }
        Set<String> seen = new HashSet<>();
        for (String id : order) {
            if (id == null || !knownIds.contains(id) || !seen.add(id)) {
                return false;
            }
        }
        return seen.size() == tokens.size();
    }

    /**
     * Returns canonical tokens reordered by {@code order}, or {@code null} when no
     * usable order is stored (absent, empty or invalid). Callers keep their legacy
     * fallback in that case.
     */
    public static List<SentenceToken> apply(List<SentenceToken> tokens, List<String> order) {
        if (!isValid(tokens, order)) {
            return null;
        }
        Map<String, SentenceToken> byId = new HashMap<>();
        for (SentenceToken token : tokens) {
            byId.put(token.id(), token);
        }
        List<SentenceToken> ordered = new ArrayList<>(tokens.size());
        for (String id : order) {
            ordered.add(byId.get(id));
        }
        return ordered;
    }
}
