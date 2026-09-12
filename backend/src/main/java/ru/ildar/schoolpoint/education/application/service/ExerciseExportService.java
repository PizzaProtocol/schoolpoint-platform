package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionOptionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportBlockChildResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportInlineNodeResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportQuestionResponse;
import ru.ildar.schoolpoint.education.domain.model.Exercise;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExerciseExportService {

    private static final String[] CHOICE_LABELS = {"A", "B", "C", "D", "E", "F", "G", "H"};

    public ExportDocumentResponse toExportDocument(Exercise exercise,
                                                   List<QuestionResponse> questions,
                                                   ExportAudience audience) {
        List<ExportQuestionResponse> mappedQuestions = new ArrayList<>();
        int index = 1;

        for (QuestionResponse qr : questions) {
            QuestionVersionResponse version;
            if (audience == ExportAudience.STUDENT) {
                version = qr.publishedVersion() != null ? qr.publishedVersion() : qr.currentVersion();
            } else {
                version = qr.currentVersion() != null ? qr.currentVersion() : qr.publishedVersion();
            }
            if (version == null) {
                continue;
            }

            ExportQuestionResponse mapped = mapQuestion(version, index, audience);
            if (mapped != null) {
                mappedQuestions.add(mapped);
                index++;
            }
        }

        return new ExportDocumentResponse.ExerciseDocument(
                exercise.getTitle(),
                exercise.getDescription(),
                exercise.getExerciseType().name(),
                mappedQuestions
        );
    }

    private ExportQuestionResponse mapQuestion(QuestionVersionResponse version, int index,
                                               ExportAudience audience) {
        String questionType = version.questionType();
        return switch (questionType) {
            case "SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE" ->
                    mapChoiceQuestion(version, index, audience);
            case "SHORT_TEXT", "NUMBER", "EXPRESSION" ->
                    mapOpenQuestion(version, index, audience);
            case "INPUT", "FILL_IN_BLANKS", "FILL_GAPS" ->
                    mapInputQuestion(version, index, audience);
            case "MATCHING" -> mapMatchingQuestion(version, index, audience);
            case "ORDERING" -> mapOrderingQuestion(version, index, audience);
            default -> throw new IllegalStateException(
                    "Unsupported question type for export: " + questionType);
        };
    }

    private ExportQuestionResponse.ChoiceQuestion mapChoiceQuestion(
            QuestionVersionResponse version, int index, ExportAudience audience) {

        List<ExportQuestionResponse.ChoiceOption> options = new ArrayList<>();
        List<Integer> correctIndices = null;
        if (version.options() != null) {
            if (audience == ExportAudience.TEACHER) {
                correctIndices = new ArrayList<>();
            }
            int filteredIndex = 0;
            for (var opt : version.options()) {
                if (opt.text() != null && !opt.text().trim().isEmpty()) {
                    String label = filteredIndex < CHOICE_LABELS.length
                            ? CHOICE_LABELS[filteredIndex] : "Z" + filteredIndex;
                    options.add(new ExportQuestionResponse.ChoiceOption(label, opt.text()));
                    if (correctIndices != null && opt.correct()) {
                        correctIndices.add(filteredIndex);
                    }
                    filteredIndex++;
                }
            }
            if (correctIndices != null && correctIndices.isEmpty()) {
                correctIndices = null;
            }
        }

        List<ExportBlockChildResponse> content = mapContentBlocks(version.questionText());
        return new ExportQuestionResponse.ChoiceQuestion(
                version.id().toString(), index, content, options, correctIndices);
    }

    private ExportQuestionResponse.OpenQuestion mapOpenQuestion(
            QuestionVersionResponse version, int index, ExportAudience audience) {

        List<ExportBlockChildResponse> content = mapContentBlocks(version.questionText());
        String correctAnswer = null;

        if (audience == ExportAudience.TEACHER && version.options() != null
                && !version.options().isEmpty()) {
            correctAnswer = version.options().get(0).text();
        }

        return new ExportQuestionResponse.OpenQuestion(
                version.id().toString(), index, content, correctAnswer);
    }

    private ExportQuestionResponse.InputQuestion mapInputQuestion(
            QuestionVersionResponse version, int index, ExportAudience audience) {

        List<ExportBlockChildResponse> content = mapContentBlocksFromInputContent(version.content(), audience);
        InputQuestionContent inputContent = version.content();

        List<ExportQuestionResponse.InputField> inputFields = new ArrayList<>();
        if (inputContent != null && inputContent.inputs() != null) {
            for (InputDefinition inp : inputContent.inputs()) {
                inputFields.add(new ExportQuestionResponse.InputField(
                        inp.id(), inp.inputType().name()));
            }
        }

        Map<String, String> correctAnswersByPlaceholder = null;
        if (audience == ExportAudience.TEACHER && inputContent != null
                && inputContent.inputs() != null) {
            correctAnswersByPlaceholder = new HashMap<>();
            for (InputDefinition inp : inputContent.inputs()) {
                if (inp.correctAnswers() != null && !inp.correctAnswers().isEmpty()) {
                    correctAnswersByPlaceholder.put(inp.id(),
                            String.join(", ", inp.correctAnswers()));
                }
            }
            if (correctAnswersByPlaceholder.isEmpty()) {
                correctAnswersByPlaceholder = null;
            }
        }

        return new ExportQuestionResponse.InputQuestion(
                version.id().toString(), index, content, inputFields, correctAnswersByPlaceholder);
    }

    private ExportQuestionResponse.MatchingQuestion mapMatchingQuestion(
            QuestionVersionResponse version, int index, ExportAudience audience) {

        List<ExportQuestionResponse.MatchingPair> pairs = new ArrayList<>();
        if (version.options() != null) {
            List<QuestionOptionResponse> options = version.options();
            for (int i = 0; i < options.size(); i += 2) {
                var left = options.get(i);
                var right = (i + 1 < options.size()) ? options.get(i + 1) : null;
                pairs.add(new ExportQuestionResponse.MatchingPair(
                        left.id().toString(), left.text(),
                        right != null ? right.id().toString() : "",
                        right != null ? right.text() : ""));
            }
        }

        List<ExportBlockChildResponse> content = mapContentBlocks(version.questionText());
        List<ExportQuestionResponse.CorrectPair> correctPairs = null;

        if (audience == ExportAudience.TEACHER) {
            correctPairs = pairs.stream()
                    .map(p -> new ExportQuestionResponse.CorrectPair(p.leftId(), p.rightId()))
                    .toList();
        }

        return new ExportQuestionResponse.MatchingQuestion(
                version.id().toString(), index, content, pairs, correctPairs);
    }

    private ExportQuestionResponse.OrderingQuestion mapOrderingQuestion(
            QuestionVersionResponse version, int index, ExportAudience audience) {

        List<ExportQuestionResponse.OrderingItem> items = new ArrayList<>();
        if (version.options() != null) {
            for (var opt : version.options()) {
                items.add(new ExportQuestionResponse.OrderingItem(
                        opt.id().toString(), opt.text()));
            }
        }

        List<ExportBlockChildResponse> content = mapContentBlocks(version.questionText());
        List<String> correctOrder = null;

        if (audience == ExportAudience.TEACHER) {
            correctOrder = items.stream().map(ExportQuestionResponse.OrderingItem::id).toList();
        }

        return new ExportQuestionResponse.OrderingQuestion(
                version.id().toString(), index, content, items, correctOrder);
    }

    private List<ExportBlockChildResponse> mapContentBlocks(String questionText) {
        if (questionText == null || questionText.isBlank()) {
            return List.of();
        }
        return List.of(ExportBlockChildResponse.paragraph(
                List.of(ExportInlineNodeResponse.text(questionText))));
    }

    private List<ExportBlockChildResponse> mapContentBlocksFromInputContent(
            InputQuestionContent inputContent, ExportAudience audience) {
        if (inputContent == null || inputContent.content() == null
                || inputContent.content().isEmpty()) {
            return List.of();
        }

        List<ExportInlineNodeResponse> nodes = new ArrayList<>();
        for (InputContentElement el : inputContent.content()) {
            if ("TEXT".equals(el.type()) && el.value() != null) {
                nodes.add(ExportInlineNodeResponse.text(el.value()));
            } else if ("MATH".equals(el.type()) && el.value() != null) {
                nodes.add(ExportInlineNodeResponse.math(el.value()));
            } else if ("INPUT".equals(el.type()) && el.id() != null) {
                String expectedType = "TEXT";
                String correctAnswer = null;
                if (inputContent.inputs() != null) {
                    for (InputDefinition inp : inputContent.inputs()) {
                        if (inp.id().equals(el.id())) {
                            expectedType = inp.inputType().name();
                            if (audience == ExportAudience.TEACHER
                                    && inp.correctAnswers() != null
                                    && !inp.correctAnswers().isEmpty()) {
                                correctAnswer = String.join(", ", inp.correctAnswers());
                            }
                            break;
                        }
                    }
                }
                nodes.add(ExportInlineNodeResponse.input(el.id(), expectedType, correctAnswer));
            }
        }

        if (nodes.isEmpty()) {
            return List.of();
        }
        return List.of(ExportBlockChildResponse.paragraph(nodes));
    }
}
