package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.education.application.service.snapshot.SnapshotAttemptRequest;
import ru.ildar.schoolpoint.education.application.service.snapshot.SnapshotAttemptResult;
import ru.ildar.schoolpoint.education.application.service.snapshot.SnapshotQuestionAttemptService;

import java.util.UUID;

/**
 * Snapshot Submit Flow — отправка ответа на вопрос из ExerciseReference снэпшота.
 *
 * <p>Отдельный endpoint, не пересекающийся с Legacy {@code POST /api/v1/questions/{questionVersionId}/answer}.
 * Все операции выполняются в рамках одной транзакции с блокировкой StudentProfile.
 */
@RestController
@RequestMapping("/api/v1/student/exercise-references")
@RequiredArgsConstructor
@Tag(name = "Student snapshot attempts", description = "Отправка ответов на вопросы из ExerciseReference снэпшота")
public class SnapshotQuestionAttemptController {

    private final SnapshotQuestionAttemptService snapshotQuestionAttemptService;

    /**
     * Отправка ответа студента на вопрос из ExerciseReference снэпшота.
     *
     * <p>Проверка выполняется на основе данных снэпшота (immutable ExerciseReference),
     * без обращения к изменяемым таблицам Exercise/Question.
     *
     * @param exerciseReferenceId идентификатор ExerciseReference (путь URL, BIGINT)
     * @param questionSnapshotId  идентификатор вопроса в снэпшоте (путь URL, UUID)
     * @param request             отправленные ответы с ключом идемпотентности
     * @return результат проверки и сохранения попытки
     */
    @PostMapping("/{exerciseReferenceId}/questions/{questionSnapshotId}/attempts")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Operation(summary = "Submit answer for Snapshot question",
            description = "Проверяет ответ студента на вопрос из ExerciseReference снэпшота. "
                    + "Поддерживаемые типы: SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, "
                    + "INPUT, FILL_GAPS, FILL_IN_BLANKS, SENTENCE_BUILDER. "
                    + "Неподдерживаемые типы (INTERACTIVE_PDF, INTERACTIVE_IMAGE, MATCHING, ORDERING) "
                    + "считаются неверными.")
    @ApiResponse(responseCode = "200", description = "Ответ проверен и попытка сохранена")
    @ApiResponse(responseCode = "400", description = "Неверный формат запроса или неподдерживаемый тип вопроса")
    @ApiResponse(responseCode = "403", description = "Нет прав на отправку ответа")
    @ApiResponse(responseCode = "404", description = "ExerciseReference или вопрос в снэпшоте не найдены")
    public ResponseEntity<SnapshotAttemptResult> submitSnapshotAttempt(
            @Parameter(description = "Идентификатор ExerciseReference", required = true)
            @PathVariable Long exerciseReferenceId,
            @Parameter(description = "Идентификатор вопроса в снэпшоте", required = true)
            @PathVariable UUID questionSnapshotId,
            @Valid @RequestBody SnapshotAttemptRequest request) {

        SnapshotAttemptResult result = snapshotQuestionAttemptService.submitSnapshotAttempt(
                exerciseReferenceId, questionSnapshotId, request);

        return ResponseEntity.ok(result);
    }
}
