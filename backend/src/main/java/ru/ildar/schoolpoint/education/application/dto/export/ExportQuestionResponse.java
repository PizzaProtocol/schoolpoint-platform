package ru.ildar.schoolpoint.education.application.dto.export;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type", visible = true)
@JsonSubTypes({
        @JsonSubTypes.Type(value = ExportQuestionResponse.ChoiceQuestion.class, name = "choice"),
        @JsonSubTypes.Type(value = ExportQuestionResponse.OpenQuestion.class, name = "open"),
        @JsonSubTypes.Type(value = ExportQuestionResponse.InputQuestion.class, name = "input"),
        @JsonSubTypes.Type(value = ExportQuestionResponse.MatchingQuestion.class, name = "matching"),
        @JsonSubTypes.Type(value = ExportQuestionResponse.OrderingQuestion.class, name = "ordering")
})
public sealed interface ExportQuestionResponse {

    record ChoiceQuestion(
            String type,
            String id,
            int index,
            List<ExportBlockChildResponse> content,
            List<ChoiceOption> options,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<Integer> correctIndices
    ) implements ExportQuestionResponse {
        public ChoiceQuestion(String id, int index, List<ExportBlockChildResponse> content,
                              List<ChoiceOption> options, List<Integer> correctIndices) {
            this("choice", id, index, content, options, correctIndices);
        }
    }

    record ChoiceOption(String label, String text) {}

    record OpenQuestion(
            String type,
            String id,
            int index,
            List<ExportBlockChildResponse> content,
            @JsonInclude(JsonInclude.Include.NON_NULL) String correctAnswer
    ) implements ExportQuestionResponse {
        public OpenQuestion(String id, int index, List<ExportBlockChildResponse> content, String correctAnswer) {
            this("open", id, index, content, correctAnswer);
        }
    }

    record InputQuestion(
            String type,
            String id,
            int index,
            List<ExportBlockChildResponse> content,
            List<InputField> inputFields,
            @JsonInclude(JsonInclude.Include.NON_NULL) Map<String, String> correctAnswersByPlaceholder
    ) implements ExportQuestionResponse {
        public InputQuestion(String id, int index, List<ExportBlockChildResponse> content,
                             List<InputField> inputFields, Map<String, String> correctAnswersByPlaceholder) {
            this("input", id, index, content, inputFields, correctAnswersByPlaceholder);
        }
    }

    record InputField(String placeholderId, String expectedType) {}

    record MatchingQuestion(
            String type,
            String id,
            int index,
            List<ExportBlockChildResponse> content,
            List<MatchingPair> pairs,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<CorrectPair> correctPairs
    ) implements ExportQuestionResponse {
        public MatchingQuestion(String id, int index, List<ExportBlockChildResponse> content,
                                List<MatchingPair> pairs, List<CorrectPair> correctPairs) {
            this("matching", id, index, content, pairs, correctPairs);
        }
    }

    record MatchingPair(String leftId, String leftText, String rightId, String rightText) {}
    record CorrectPair(String leftId, String rightId) {}

    record OrderingQuestion(
            String type,
            String id,
            int index,
            List<ExportBlockChildResponse> content,
            List<OrderingItem> items,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<String> correctOrder
    ) implements ExportQuestionResponse {
        public OrderingQuestion(String id, int index, List<ExportBlockChildResponse> content,
                                List<OrderingItem> items, List<String> correctOrder) {
            this("ordering", id, index, content, items, correctOrder);
        }
    }

    record OrderingItem(String id, String text) {}
}
