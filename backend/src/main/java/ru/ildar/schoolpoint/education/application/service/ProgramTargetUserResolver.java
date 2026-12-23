package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Единый резолвер пользователя для расчёта целевого количества уроков.
 * <p>
 * Пользователь обязан существовать: для аутентифицированного запроса {@code userId}
 * берётся из {@code CurrentUser}, и рассинхрон (удалённый пользователь с активным
 * токеном) означает ошибку конфигурации, а не ситуацию для тихого fallback.
 * Возврат расчёта по дефолту {@code defaultLessonsPerTopic = 5} при отсутствии
 * пользователя привела бы к тихой порче данных — клиент не отличил бы
 * некорректный {@code lessonsPlannedTotal} от верного.
 */
@Component
@RequiredArgsConstructor
public class ProgramTargetUserResolver {

    private final UserRepository userRepository;

    /**
     * Резолвит пользователя по идентификатору.
     *
     * @param userId идентификатор текущего пользователя (не {@code null})
     * @return найденный пользователь
     * @throws IllegalArgumentException если {@code userId} равен {@code null}
     * @throws NotFoundException        если пользователь с таким {@code userId} не найден
     */
    public UserEntity resolve(Long userId) {
        if (userId == null) {
            throw new IllegalArgumentException("userId must not be null");
        }
        return userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException(
                        "User not found: " + userId + " (required for lesson aggregates calculation)"));
    }
}
