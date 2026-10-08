package ru.ildar.schoolpoint.assessment.application.service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;

@Component
public class SentenceTokenShuffler {

    private static final int MAX_SHUFFLE_ATTEMPTS = 5;

    /**
     * Возвращает случайную перестановку токенов, гарантированно отличную от канонического порядка.
     *
     * @param canonical список канонических токенов с уникальными ID (размер >= 2)
     * @return перемешанный список токенов, порядок которых не равен canonical
     * @throws IllegalArgumentException если canonical == null или canonical.size() < 2
     */
    public List<SentenceToken> shuffleDifferentFromCanonical(List<SentenceToken> canonical) {
        if (canonical == null) {
            throw new IllegalArgumentException("canonical tokens must not be null");
        }
        if (canonical.size() < 2) {
            throw new IllegalArgumentException("Sentence builder requires at least 2 tokens to shuffle");
        }

        List<SentenceToken> shuffled = new ArrayList<>(canonical);

        for (int attempt = 0; attempt < MAX_SHUFFLE_ATTEMPTS; attempt++) {
            Collections.shuffle(shuffled);
            if (!isSameOrder(shuffled, canonical)) {
                return shuffled;
            }
        }

        // Математический fallback:
        // Так как все ID уникальны и размер >= 2, первый токен (id_0) != последнему (id_{n-1}).
        // Collections.reverse гарантированно помещает id_{n-1} на нулевую позицию,
        // что со 100% вероятностью дает порядок, отличный от canonical.
        Collections.reverse(shuffled);
        return shuffled;
    }

    private boolean isSameOrder(List<SentenceToken> a, List<SentenceToken> b) {
        for (int i = 0; i < a.size(); i++) {
            if (!a.get(i).id().equals(b.get(i).id())) {
                return false;
            }
        }
        return true;
    }
}
