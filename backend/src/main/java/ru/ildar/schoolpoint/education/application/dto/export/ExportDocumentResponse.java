package ru.ildar.schoolpoint.education.application.dto.export;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind", visible = true)
@JsonSubTypes({
        @JsonSubTypes.Type(value = ExportDocumentResponse.ExerciseDocument.class, name = "exercise"),
        @JsonSubTypes.Type(value = ExportDocumentResponse.LessonDocument.class, name = "lesson")
})
public sealed interface ExportDocumentResponse {

    record ExerciseDocument(
            String kind,
            String title,
            @JsonInclude(JsonInclude.Include.NON_NULL) String description,
            String exerciseType,
            List<ExportQuestionResponse> questions
    ) implements ExportDocumentResponse {
        public ExerciseDocument(String title, String description, String exerciseType,
                                List<ExportQuestionResponse> questions) {
            this("exercise", title, description, exerciseType, questions);
        }
    }

    record LessonDocument(
            String kind,
            String title,
            List<ExportLessonBlockResponse> blocks
    ) implements ExportDocumentResponse {
        public LessonDocument(String title, List<ExportLessonBlockResponse> blocks) {
            this("lesson", title, blocks);
        }
    }
}
