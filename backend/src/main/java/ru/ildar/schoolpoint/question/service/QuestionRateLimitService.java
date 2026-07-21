package ru.ildar.schoolpoint.question.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class QuestionRateLimitService {

    private static final long RATE_LIMIT_SECONDS = 3;
    private final ConcurrentHashMap<Long, LocalDateTime> lastAnswerTimestamps = new ConcurrentHashMap<>();

    public void validateAnswerRateLimit(Long userId) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime lastAnswer = lastAnswerTimestamps.get(userId);

        if (lastAnswer != null) {
            long secondsSinceLastAnswer = ChronoUnit.SECONDS.between(lastAnswer, now);
            if (secondsSinceLastAnswer < RATE_LIMIT_SECONDS) {
                throw new BusinessException("Too many answer requests");
            }
        }

        lastAnswerTimestamps.put(userId, now);
    }
}
