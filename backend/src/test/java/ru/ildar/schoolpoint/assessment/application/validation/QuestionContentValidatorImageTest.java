package ru.ildar.schoolpoint.assessment.application.validation;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@ExtendWith(MockitoExtension.class)
@DisplayName("QuestionContentValidator — INTERACTIVE_IMAGE (Phase 9 M1)")
class QuestionContentValidatorImageTest {

    @Mock
    private InputContentValidator inputContentValidator;
    @Mock
    private SentenceBuilderContentValidator sentenceBuilderContentValidator;

    private QuestionContentValidator validator() {
        return new QuestionContentValidator(inputContentValidator, sentenceBuilderContentValidator);
    }

    @Test
    @DisplayName("INTERACTIVE_IMAGE without options/answers/content passes like INTERACTIVE_PDF")
    void acceptsCleanImageQuestion() {
        assertThatCode(() -> validator().validate(
                QuestionType.INTERACTIVE_IMAGE, List.of(), null, null, null, false))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("INTERACTIVE_IMAGE rejects options")
    void rejectsOptions() {
        assertThatThrownBy(() -> validator().validate(
                QuestionType.INTERACTIVE_IMAGE, List.of("opt"), null, null, null, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("must not have options");
    }

    @Test
    @DisplayName("INTERACTIVE_IMAGE rejects correctAnswer")
    void rejectsCorrectAnswer() {
        assertThatThrownBy(() -> validator().validate(
                QuestionType.INTERACTIVE_IMAGE, List.of(), "answer", null, null, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("must not have correctAnswer");
    }
}
