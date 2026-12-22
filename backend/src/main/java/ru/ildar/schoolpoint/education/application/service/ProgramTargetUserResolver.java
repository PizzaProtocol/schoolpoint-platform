package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

/**
 * Единый резолвер пользователя для расчёта целевого количества уроков.
 * <p>
 * Если пользователь не найден, возвращается fallback-сущность с
 * {@code defaultLessonsPerTopic = TopicTargetResolver.DEFAULT_TARGET_LESSONS (5)}
 * и пишется предупреждение в лог. Исключение не бросается, чтобы не ломать чтение.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ProgramTargetUserResolver {

    private final UserRepository userRepository;

    /**
     * Резолвит пользователя по идентификатору.
     *
     * @param userId идентификатор текущего пользователя (не {@code null})
     * @return найденный пользователь либо fallback с {@code defaultLessonsPerTopic = 5}
     * @throws IllegalArgumentException если {@code userId} равен {@code null}
     */
    public UserEntity resolve(Long userId) {
        if (userId == null) {
            throw new IllegalArgumentException("userId must not be null");
        }
        return userRepository.findById(userId)
                .orElseGet(() -> {
                    log.warn("User {} not found, falling back to defaultLessonsPerTopic={}",
                            userId, TopicTargetResolver.DEFAULT_TARGET_LESSONS);
                    UserEntity fallback = new UserEntity();
                    fallback.setDefaultLessonsPerTopic(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
                    return fallback;
                });
    }
}
