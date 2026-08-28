package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ContentDifficulty;

/**
 * Бизнес-правила агрегата {@link Activity}.
 *
 * <p>Код активности генерируется автоматически (sequence {@code activity_code_seq}),
 * поэтому проверка уникальности кода при создании не требуется —
 * sequence гарантирует глобальную уникальность.
 */
@Service
@RequiredArgsConstructor
public class ActivityValidationService {

    /**
     * Валидация создания активности.
     * <p>
     * Код генерируется backend'ом из sequence, проверка уникальности не требуется.
     */
    public void validateCreate(ActivityCreateRequest request) {
        validateDifficulty(request.getDifficulty());
        validateBasePoints(request.getBasePoints());
    }

    /**
     * Проверяет корректность обновления активности.
     * <p>
     * Code не обновляется (immutable), проверка уникальности не требуется.
     */
    public void validateUpdate(Activity activity, ActivityUpdateRequest request) {
        validateDifficulty(request.getDifficulty());
        validateBasePoints(request.getBasePoints());
    }

    /**
     * PATCH-семантика (presence определяется в {@link ActivityPatchRequest}):
     * <ul>
     *   <li>difficulty: absent → не трогаем; {@code null} → очистить;
     *       невалидное значение → ошибка.</li>
     *   <li>basePoints: absent → не трогаем; {@code null} → очистить;
     *       отрицательное/нулевое значение → ошибка.</li>
     * </ul>
     */
    public void validatePatch(ActivityPatchRequest request) {
        if (request.isDifficultyPresent() && request.getDifficulty() != null) {
            validateDifficulty(request.getDifficulty());
        }
        if (request.isBasePointsPresent() && request.getBasePoints() != null) {
            validateBasePoints(request.getBasePoints());
        }
    }

    private void validateDifficulty(String difficulty) {
        if (difficulty != null) {
            try {
                ContentDifficulty.valueOf(difficulty);
            } catch (IllegalArgumentException | NullPointerException e) {
                throw new BusinessException("Unknown difficulty: " + difficulty);
            }
        }
    }

    private void validateBasePoints(Integer basePoints) {
        if (basePoints != null && basePoints <= 0) {
            throw new BusinessException("Base points must be positive, but was: " + basePoints);
        }
    }
}
