package ru.ildar.schoolpoint.assessment.application.validation;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class InputContentValidatorTest {

    private InputContentValidator validator;

    @BeforeEach
    void setUp() {
        validator = new InputContentValidator();
    }

    private InputQuestionContent content(List<InputContentElement> elements, List<InputDefinition> inputs) {
        return new InputQuestionContent(elements, inputs);
    }

    private InputContentElement text(String value) {
        return new InputContentElement("TEXT", value, null, null);
    }

    private InputContentElement input(String id) {
        return new InputContentElement("INPUT", null, id, null);
    }

    private InputContentElement math(String value) {
        return new InputContentElement("MATH", value, null, null);
    }

    private InputDefinition def(String id, InputType type, String... correctAnswers) {
        return new InputDefinition(id, type, List.of(correctAnswers), false, null, null, null, null);
    }

    private InputDefinition defWithMode(String id, InputType type, EvaluationMode mode, String... correctAnswers) {
        return new InputDefinition(id, type, List.of(correctAnswers), false, null, null, null, mode);
    }

    private InputDefinition defNoEval(String id, InputType type) {
        return new InputDefinition(id, type, List.of(), false, null, null, null, EvaluationMode.NO_EVALUATION);
    }

    // ══════════════════════════════════════════════════════════════════════
    //  NULL / EMPTY CONTENT
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void nullContent_throws() {
        assertThrows(BusinessException.class, () -> validator.validate(null));
    }

    @Test
    void emptyContent_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(), List.of())));
    }

    @Test
    void nullContentList_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(content(null, List.of())));
    }

    @Test
    void contentWithNoInputs_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(text("Hello")), List.of())));
    }

    @Test
    void contentWithNullInputs_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(text("Hello")), null)));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  DRAFT MODE
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void emptyDraftAllowed() {
        assertDoesNotThrow(() ->
                validator.validate(content(List.of(), List.of()), true));
    }

    @Test
    void draftWithTextOnly_noInputsAllowed() {
        assertDoesNotThrow(() ->
                validator.validate(content(List.of(text("Hello")), List.of()), true));
    }

    @Test
    void draftWithInputElements_noDefinitionsAllowed() {
        assertDoesNotThrow(() ->
                validator.validate(content(List.of(text("Hi"), input("gap-1")), List.of()), true));
    }

    @Test
    void nonDraftWithTextOnly_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(text("Hello")), List.of()), false));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  ELEMENT VALIDATION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void textElementWithoutValue_throws() {
        InputContentElement textNoValue = new InputContentElement("TEXT", null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(textNoValue), List.of(def("gap-1", InputType.TEXT, "x")))));
    }

    @Test
    void mathElementWithoutValue_throws() {
        InputContentElement mathNoValue = new InputContentElement("MATH", null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(mathNoValue), List.of(def("gap-1", InputType.TEXT, "x")))));
    }

    @Test
    void inputElementWithoutId_throws() {
        InputContentElement inputNoId = new InputContentElement("INPUT", null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(text("x"), inputNoId), List.of(def("gap-1", InputType.TEXT, "x")))));
    }

    @Test
    void inputElementBlankId_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(text("x"), input("  ")), List.of(def("gap-1", InputType.TEXT, "x")))));
    }

    @Test
    void duplicateInputIdsInContent_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1"), text("y"), input("gap-1")),
                                List.of(def("gap-1", InputType.TEXT, "a")))));
    }

    @Test
    void unknownElementType_throws() {
        InputContentElement unknown = new InputContentElement("VIDEO", "test", null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(content(List.of(unknown), List.of(def("gap-1", InputType.TEXT, "x")))));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  FORMAT MIXING
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void cannotMixOldAndNewFormat_throws() {
        InputContentElement inlineAnswer = text("Hello <span class=\"inline-answer\" data-answer-id=\"gap-1\">answer</span>");
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(inlineAnswer, input("gap-2")),
                                List.of(def("gap-1", InputType.TEXT, "a"), def("gap-2", InputType.TEXT, "b")))));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  ID MATCHING
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void contentIdsMustMatchDefinitions_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")),
                                List.of(def("gap-2", InputType.TEXT, "a")))));
    }

    @Test
    void orphanDefinition_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")),
                                List.of(def("gap-1", InputType.TEXT, "a"), def("gap-2", InputType.TEXT, "b")))));
    }

    @Test
    void missingDefinition_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1"), text("y"), input("gap-2")),
                                List.of(def("gap-1", InputType.TEXT, "a")))));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  DEFINITION VALIDATION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void duplicateDefinitionIds_throws() {
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")),
                                List.of(def("gap-1", InputType.TEXT, "a"), def("gap-1", InputType.TEXT, "b")))));
    }

    @Test
    void definitionWithoutInputType_throws() {
        InputDefinition noType = new InputDefinition("gap-1", null, List.of("a"), false, null, null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(noType))));
    }

    @Test
    void caseSensitiveOnNonText_throws() {
        InputDefinition caseSensitiveNumber = new InputDefinition("gap-1", InputType.NUMBER, List.of("42"), true, null, null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(caseSensitiveNumber))));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  CORRECT ANSWERS VALIDATION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void immediateMode_noCorrectAnswers_throws() {
        InputDefinition emptyAnswers = new InputDefinition("gap-1", InputType.TEXT, List.of(), false, null, null, null, EvaluationMode.IMMEDIATE);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(emptyAnswers))));
    }

    @Test
    void deferredMode_noCorrectAnswers_throws() {
        InputDefinition emptyAnswers = new InputDefinition("gap-1", InputType.TEXT, List.of(), false, null, null, null, EvaluationMode.DEFERRED);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(emptyAnswers))));
    }

    @Test
    void noEvaluationMode_noCorrectAnswers_ok() {
        assertDoesNotThrow(() ->
                validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(defNoEval("gap-1", InputType.TEXT)))));
    }

    @Test
    void noEvaluationMode_withAnswers_validatesFormat() {
        InputDefinition withBadNumber = new InputDefinition("gap-1", InputType.NUMBER, List.of("not-a-number"), false, null, null, null, EvaluationMode.NO_EVALUATION);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(withBadNumber))));
    }

    @Test
    void blankCorrectAnswer_throws() {
        InputDefinition blankAnswer = new InputDefinition("gap-1", InputType.TEXT, List.of("  "), false, null, null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(blankAnswer))));
    }

    @Test
    void nullCorrectAnswers_throws() {
        InputDefinition nullAnswers = new InputDefinition("gap-1", InputType.TEXT, null, false, null, null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(nullAnswers))));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  NUMBER / DECIMAL FORMAT
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void invalidNumberFormat_throws() {
        InputDefinition badNumber = new InputDefinition("gap-1", InputType.NUMBER, List.of("abc"), false, null, null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(badNumber))));
    }

    @Test
    void invalidDecimalFormat_throws() {
        InputDefinition badDecimal = new InputDefinition("gap-1", InputType.DECIMAL, List.of("1,234,567"), false, null, null, null, null);
        assertThrows(BusinessException.class,
                () -> validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(badDecimal))));
    }

    @Test
    void validDecimalWithComma_ok() {
        InputDefinition goodDecimal = new InputDefinition("gap-1", InputType.DECIMAL, List.of("2,5"), false, null, null, null, null);
        assertDoesNotThrow(() ->
                validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(goodDecimal))));
    }

    @Test
    void validDecimalWithDot_ok() {
        InputDefinition goodDecimal = new InputDefinition("gap-1", InputType.DECIMAL, List.of("2.5"), false, null, null, null, null);
        assertDoesNotThrow(() ->
                validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(goodDecimal))));
    }

    @Test
    void validNumber_ok() {
        assertDoesNotThrow(() ->
                validator.validate(
                        content(List.of(text("x"), input("gap-1")), List.of(def("gap-1", InputType.NUMBER, "42")))));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  VALID CONTENT (HAPPY PATH)
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void validTextAndInputs_ok() {
        assertDoesNotThrow(() ->
                validator.validate(content(
                        List.of(text("10 + "), input("gap-1"), text(" = 12")),
                        List.of(def("gap-1", InputType.NUMBER, "2")))));
    }

    @Test
    void validMultipleInputs_ok() {
        assertDoesNotThrow(() ->
                validator.validate(content(
                        List.of(text("A "), input("gap-1"), text(" B "), input("gap-2")),
                        List.of(def("gap-1", InputType.TEXT, "hello"), def("gap-2", InputType.NUMBER, "5")))));
    }

    @Test
    void validMathElement_ok() {
        assertDoesNotThrow(() ->
                validator.validate(content(
                        List.of(math("\\frac{1}{2}"), text(" = "), input("gap-1")),
                        List.of(def("gap-1", InputType.DECIMAL, "0.5")))));
    }

    @Test
    void validWithAllNormalizationSettings_ok() {
        InputDefinition withSettings = new InputDefinition(
                "gap-1", InputType.TEXT, List.of("hello"), false, true, true, true, null);
        assertDoesNotThrow(() ->
                validator.validate(content(
                        List.of(text("Say "), input("gap-1")),
                        List.of(withSettings))));
    }

    @Test
    void validMixedTypes_ok() {
        InputDefinition textDef = def("g1", InputType.TEXT, "yes");
        InputDefinition numDef = def("g2", InputType.NUMBER, "100");
        InputDefinition decDef = def("g3", InputType.DECIMAL, "3.14");
        assertDoesNotThrow(() ->
                validator.validate(content(
                        List.of(text("Text "), input("g1"), text(", num "), input("g2"), text(", dec "), input("g3")),
                        List.of(textDef, numDef, decDef))));
    }

    @Test
    void validMultipleCorrectAnswers_ok() {
        InputDefinition multi = new InputDefinition("gap-1", InputType.TEXT, List.of("Moscow", "moscow", "MOSCOW"), false, null, null, null, null);
        assertDoesNotThrow(() ->
                validator.validate(content(
                        List.of(text("City: "), input("gap-1")),
                        List.of(multi))));
    }
}
