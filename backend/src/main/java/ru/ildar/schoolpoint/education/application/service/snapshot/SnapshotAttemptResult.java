package ru.ildar.schoolpoint.education.application.service.snapshot;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.progression.domain.XpGainResult;
import ru.ildar.schoolpoint.assessment.application.dto.RecommendationDto;

/**
 * Результат проверки и сохранения Snapshot-попытки.
 *
 * @param exerciseReferenceId идентификатор ExerciseReference
 * @param questionSnapshotId  идентификатор вопроса в снэпшоте
 * @param correct             признак правильности ответа
 * @param earnedPoints        начисленные баллы (0 для неверных/неподдерживаемых типов)
 * @param maxPoints           максимальный балл вопроса
 * @param xpAwarded           было ли начислено XP (только за первое правильное решение)
 * @param xpGainResult        результат начисления XP (уровень, опыт, итоговый XP)
 * @param answeredAt          время отправки попытки
 * @param recommendations     педагогические рекомендации (side-channel, не влияют на оценку)
 */
public record SnapshotAttemptResult(
        Long exerciseReferenceId,
        UUID questionSnapshotId,
        boolean correct,
        int earnedPoints,
        int maxPoints,
        boolean xpAwarded,
        XpGainResult xpGainResult,
        Instant answeredAt,
        List<RecommendationDto> recommendations
) {
    /** Backward-compatible constructor without recommendations. */
    public SnapshotAttemptResult(
            Long exerciseReferenceId,
            UUID questionSnapshotId,
            boolean correct,
            int earnedPoints,
            int maxPoints,
            boolean xpAwarded,
            XpGainResult xpGainResult,
            Instant answeredAt) {
        this(exerciseReferenceId, questionSnapshotId, correct, earnedPoints, maxPoints,
                xpAwarded, xpGainResult, answeredAt, List.of());
    }
}
