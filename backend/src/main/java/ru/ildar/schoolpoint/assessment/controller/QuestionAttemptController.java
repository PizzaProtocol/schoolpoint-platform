package ru.ildar.schoolpoint.assessment.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionAttemptResponse;
import ru.ildar.schoolpoint.assessment.application.service.InputQuestionAnswerService;

/**
 * Teacher/creator-эндпоинты для просмотра попыток учеников.
 *
 * <p>Авторизация: только создатель вопроса может видеть попытки учеников.
 */
@RestController
@RequestMapping("/api/v1/questions")
@RequiredArgsConstructor
@Tag(name = "Question attempts (teacher)", description = "Просмотр попыток учеников по вопросу")
public class QuestionAttemptController {

    private final InputQuestionAnswerService inputQuestionAnswerService;

    @GetMapping("/{questionId}/attempts")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ATTEMPT_VIEW)")
    @Operation(summary = "Get student attempts for a question",
            description = "Возвращает список попыток учеников по вопросу. "
                    + "Доступно только создателю вопроса.")
    @ApiResponse(responseCode = "200", description = "Список попыток получен")
    @ApiResponse(responseCode = "403", description = "Нет прав на просмотр попыток")
    @ApiResponse(responseCode = "404", description = "Вопрос не найден")
    public ResponseEntity<List<QuestionAttemptResponse>> getQuestionAttempts(
            @PathVariable UUID questionId) {
        return ResponseEntity.ok(inputQuestionAnswerService.getQuestionAttempts(questionId));
    }
}
