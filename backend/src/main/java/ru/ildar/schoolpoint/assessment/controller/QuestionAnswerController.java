package ru.ildar.schoolpoint.assessment.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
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
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.service.InputQuestionAnswerService;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.UUID;

/**
 * Student-эндпоинты INPUT-вопросов.
 *
 * <p>Контракт: студент получает вопрос через
 * {@code GET /api/v1/questions/{questionId}/student} (в ответе — {@code questionVersionId}),
 * затем отправляет ответ именно на эту версию через
 * {@code POST /api/v1/questions/{questionVersionId}/answer}.
 */
@RestController
@RequestMapping("/api/v1/questions")
@RequiredArgsConstructor
@Tag(name = "Student questions (INPUT)", description = "Выдача INPUT-вопросов и проверка ответов ученика")
public class QuestionAnswerController {

    private final InputQuestionAnswerService inputQuestionAnswerService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping("/{questionId}/student")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Operation(summary = "Get published INPUT question for student",
            description = "Возвращает опубликованный INPUT-вопрос без правильных ответов. "
                    + "Ответ содержит questionVersionId, который нужно отправить в /answer.")
    @ApiResponse(responseCode = "200", description = "Вопрос получен (без correctAnswers)")
    @ApiResponse(responseCode = "404", description = "Вопрос не найден или нет опубликованной версии")
    @ApiResponse(responseCode = "400", description = "Вопрос не INPUT-типа")
    public ResponseEntity<StudentInputQuestionResponse> getStudentQuestion(
            @PathVariable UUID questionId) {
        return ResponseEntity.ok(inputQuestionAnswerService.getStudentQuestion(questionId));
    }

    @PostMapping("/{questionVersionId}/answer")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Operation(summary = "Submit answer for INPUT question",
            description = "Проверяет ответы по всем полям независимо. "
                    + "Ключи answers должны точно совпадать с id полей вопроса. "
                    + "Баллы: round(points * correctInputs / totalInputs). "
                    + "Пример: {\"answers\": {\"input_1\": \"3\", \"input_2\": \"8\"}}.")
    @ApiResponse(responseCode = "200", description = "Ответ проверен")
    @ApiResponse(responseCode = "400", description = "Несовпадение id полей или вопрос не INPUT-типа")
    @ApiResponse(responseCode = "404", description = "Версия вопроса не найдена")
    @ApiResponse(responseCode = "409", description = "Версия вопроса не PUBLISHED")
    public ResponseEntity<InputAnswerResult> submitAnswer(
            @PathVariable UUID questionVersionId,
            @RequestBody @Valid SubmitInputAnswerRequest request) {
        if (!request.questionVersionId().equals(questionVersionId)) {
            throw new BusinessException(
                    "questionVersionId in path must match questionVersionId in body");
        }
        return ResponseEntity.ok(inputQuestionAnswerService.submitAnswer(
                currentUserProvider.getCurrentUserId(), request));
    }
}