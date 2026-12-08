package ru.ildar.schoolpoint.education.application.service.snapshot;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Запрос на отправку ответа на вопрос из ExerciseReference Snapshot.
 *
 * <p>Контракт содержит две формы ответа внутри одного и того же Snapshot flow:
 * <ul>
 *   <li>{@code answers} — действующая одношаговая форма: карта ответов по ключам полей/таск;</li>
 *   <li>{@code steps} — пошаговая форма: упорядоченная последовательность шагов решения.</li>
 * </ul>
 *
 * <p>Поле {@code steps} описано в контракте, но обработка пошаговой формы в
 * {@code SnapshotQuestionAttemptService} ещё не реализована. Поэтому запрос, содержащий
 * {@code steps}, отклоняется валидацией запроса ({@link #isStepSequenceAbsent()}) и не попадает
 * в legacy-обработку {@code answers}: он не может быть молча записан как неверная попытка.
 * Запрос без {@code steps} обрабатывается по существующей одношаговой форме {@code answers}
 * без изменения поведения.
 *
 * @param exerciseReferenceId идентификатор ExerciseReference (BIGINT, путь URL)
 * @param questionSnapshotId  идентификатор вопроса в снэпшоте (UUID из V1/V2 модели)
 * @param answers             отправленные ответы студента (ключ — id поля/инпута или ID Task, значение — ответ)
 * @param steps               упорядоченная последовательность шагов решения студента: каждый элемент —
 *                            выражение шага в виде текста (без AST и без вычисленных значений).
 *                            Позиция шага в последовательности задаётся порядком элементов списка:
 *                            элемент с индексом {@code 0} — шаг 1, элемент с индексом {@code i} — шаг {@code i + 1}.
 *                            Порядок элементов является единственным носителем позиции шага и не переупорядочивается.
 *                            {@code null} или отсутствие поля означают, что пошаговая форма не передавалась
 * @param idempotencyKey      ключ идемпотентности (UUID), генерируется клиентом при намеренном ответе,
 *                            повторно используется при сетевых повторах одной операции
 */
public record SnapshotAttemptRequest(
        @NotNull Long exerciseReferenceId,
        @NotNull UUID questionSnapshotId,
        Map<String, String> answers,
        List<String> steps,
        @NotNull UUID idempotencyKey
) {
    /**
     * Защитное правило входного контракта: пошаговая форма не передаётся.
     *
     * <p>Пока {@code SnapshotQuestionAttemptService} не умеет обрабатывать последовательность
     * шагов, запрос с {@code steps} отклоняется существующим механизмом валидации запроса
     * (нарушение ограничения → 400 {@code VALIDATION_ERROR} через
     * {@code GlobalExceptionHandler.handleValidationException}). Тем самым исключается
     * попадание шагов в legacy-обработку {@code answers}, где отсутствие {@code answers}
     * трактуется как неверный ответ.
     *
     * <p>Правило затрагивает только запросы с {@code steps}: {@code null} — пошаговая форма
     * не передавалась. Пустой список шагов также отклоняется.
     *
     * @return {@code true}, если пошаговая форма не передавалась
     */
    @AssertTrue(message = "Step sequence submission ('steps') is not supported by this endpoint yet; submit the answer in 'answers'")
    public boolean isStepSequenceAbsent() {
        return steps == null;
    }
}
