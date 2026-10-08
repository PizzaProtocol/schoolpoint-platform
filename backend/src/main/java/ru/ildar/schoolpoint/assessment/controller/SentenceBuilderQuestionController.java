package ru.ildar.schoolpoint.assessment.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderAnswer;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.StudentSentenceBuilderQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.service.SentenceBuilderQuestionService;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/questions")
@RequiredArgsConstructor
@Tag(name = "Student questions (SENTENCE_BUILDER)", description = "Выдача SENTENCE_BUILDER-вопросов и проверка ответов")
public class SentenceBuilderQuestionController {

    private final SentenceBuilderQuestionService sentenceBuilderQuestionService;

    @GetMapping("/{questionId}/sentence-builder/student")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Operation(summary = "Get published SENTENCE_BUILDER question for student (shuffled tokens)")
    public ResponseEntity<StudentSentenceBuilderQuestionResponse> getStudentQuestion(@PathVariable UUID questionId) {
        return ResponseEntity.ok(sentenceBuilderQuestionService.getStudentQuestion(questionId));
    }

    @PostMapping("/{questionVersionId}/sentence-builder/answer")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Operation(summary = "Submit answer for SENTENCE_BUILDER question")
    public ResponseEntity<SentenceBuilderAnswerResult> submitAnswer(
            @PathVariable UUID questionVersionId,
            @RequestBody @Valid SentenceBuilderAnswer request) {
        return ResponseEntity.ok(sentenceBuilderQuestionService.submitAnswer(questionVersionId, request));
    }
}
