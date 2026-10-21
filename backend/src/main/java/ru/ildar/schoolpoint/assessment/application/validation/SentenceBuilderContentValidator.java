package ru.ildar.schoolpoint.assessment.application.validation;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.assessment.application.service.SentencePresentationOrder;
import ru.ildar.schoolpoint.common.exception.BusinessException;

@Component
public class SentenceBuilderContentValidator {

    public void validate(SentenceBuilderContent content, boolean isDraft) {
        if (content == null) {
            throw new BusinessException("SENTENCE_BUILDER question must have sentenceBuilderContent");
        }
        if (content.tokens() == null) {
            throw new BusinessException("SENTENCE_BUILDER tokens must not be null");
        }
        // Allow empty draft during creation
        if (isDraft && content.tokens().isEmpty()) {
            return;
        }
        if (content.tokens().size() < 2) {
            throw new BusinessException("SENTENCE_BUILDER must have at least 2 tokens, but got " + content.tokens().size());
        }
        Set<String> ids = new HashSet<>();
        for (SentenceToken token : content.tokens()) {
            if (token.id() == null || token.id().isBlank()) {
                throw new BusinessException("Sentence token id must not be blank");
            }
            if (token.text() == null || token.text().isBlank()) {
                throw new BusinessException("Sentence token text must not be blank: id=" + token.id());
            }
            if (!ids.add(token.id())) {
                throw new BusinessException("Duplicate token id: " + token.id());
            }
        }
        List<String> presentationOrder = content.presentationOrder();
        if (presentationOrder != null && !presentationOrder.isEmpty()
                && !SentencePresentationOrder.isValid(content.tokens(), presentationOrder)) {
            throw new BusinessException(
                    "SENTENCE_BUILDER presentationOrder must contain every token id exactly once");
        }
    }

    public void validate(SentenceBuilderContent content) {
        validate(content, false);
    }
}
