package ru.ildar.schoolpoint.assessment.application.validation;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.common.exception.BusinessException;

class FillGapsDocumentValidatorTest {

    private FillGapsDocumentValidator validator;
    private InputContentValidator inputContentValidator;

    @BeforeEach
    void setUp() {
        inputContentValidator = new InputContentValidator();
        validator = new FillGapsDocumentValidator(inputContentValidator);
    }

    // ── Null checks ──────────────────────────────────────────────────────

    @Test
    void nullDocument_throwsBusinessException() {
        assertThrows(BusinessException.class, () -> validator.validate(null, false));
    }

    @Test
    void nullContent_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(null, List.of());
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    @Test
    void nullInputs_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(List.of(), null);
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    // ── Valid documents ──────────────────────────────────────────────────

    @Test
    void validDocumentWithTextAndInputs_passes() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(
                        text("Столица Франции — "),
                        input("gap_1"),
                        text(". Население: "),
                        input("gap_2"),
                        text(" человек.")
                ),
                List.of(
                        def("gap_1", InputType.TEXT, "Париж"),
                        def("gap_2", InputType.NUMBER, "2161000")
                )
        );
        assertDoesNotThrow(() -> validator.validate(doc, false));
    }

    @Test
    void validDocumentWithSingleInput_passes() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("10 + "), input("i1"), text(" = 12")),
                List.of(def("i1", InputType.NUMBER, "2"))
        );
        assertDoesNotThrow(() -> validator.validate(doc, false));
    }

    // ── Draft mode ───────────────────────────────────────────────────────

    @Test
    void draftMode_emptyContentAllowed() {
        InputQuestionContent doc = new InputQuestionContent(List.of(), List.of());
        assertDoesNotThrow(() -> validator.validate(doc, true));
    }

    @Test
    void draftMode_textOnlyContentAllowed() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("Some text without inputs")),
                List.of()
        );
        assertDoesNotThrow(() -> validator.validate(doc, true));
    }

    // ── Non-draft: must have INPUT element ───────────────────────────────

    @Test
    void nonDraft_textOnlyContent_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("Just text, no inputs")),
                List.of()
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    @Test
    void nonDraft_mustHaveTextOrMathElement() {
        // Content has only INPUT elements, no TEXT
        InputQuestionContent doc = new InputQuestionContent(
                List.of(input("gap_1")),
                List.of(def("gap_1", InputType.TEXT, "answer"))
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    // ── ID matching ──────────────────────────────────────────────────────

    @Test
    void orphanDefinition_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("Text "), input("gap_1")),
                List.of(
                        def("gap_1", InputType.TEXT, "a"),
                        def("gap_2", InputType.TEXT, "b") // orphan
                )
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    @Test
    void missingDefinition_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("Text "), input("gap_1"), text(" "), input("gap_2")),
                List.of(
                        def("gap_1", InputType.TEXT, "a")
                        // gap_2 definition missing
                )
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    @Test
    void mismatchedIds_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("Text "), input("a")),
                List.of(def("b", InputType.TEXT, "answer"))
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    // ── Generic input content validation (delegated) ─────────────────────

    @Test
    void duplicateInputIds_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(input("gap_1"), input("gap_1")),
                List.of(def("gap_1", InputType.TEXT, "a"))
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    @Test
    void duplicateDefinitionIds_throwsBusinessException() {
        InputQuestionContent doc = new InputQuestionContent(
                List.of(text("Text "), input("gap_1")),
                List.of(
                        def("gap_1", InputType.TEXT, "a"),
                        def("gap_1", InputType.TEXT, "b")
                )
        );
        assertThrows(BusinessException.class, () -> validator.validate(doc, false));
    }

    // ── Helpers ──────────────────────────────────────────────────────────

    private InputContentElement text(String value) {
        return new InputContentElement("TEXT", value, null, null);
    }

    private InputContentElement input(String id) {
        return new InputContentElement("INPUT", null, id, null);
    }

    private InputDefinition def(String id, InputType type, String correctAnswer) {
        return new InputDefinition(id, type, List.of(correctAnswer), false);
    }
}
