package ru.ildar.schoolpoint.auth.ratelimit;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class EmailChangeRateLimiter {

    private static final int REQUESTS_PER_HOUR = 5;
    private static final int MINUTE_WINDOW_SECONDS = 60;
    private static final int HOUR_WINDOW_SECONDS = 3600;

    private final Clock clock;
    // TODO: Технический долг — перенести хранение лимитов из ConcurrentHashMap в Redis/Bucket4j для поддержки распределенной архитектуры и сохранения состояния при рестарте приложения
    private final ConcurrentHashMap<Long, UserRateLimit> userLimits = new ConcurrentHashMap<>();

    public EmailChangeRateLimiter(Clock clock) {
        this.clock = clock;
    }

    public boolean tryAcquire(Long userId) {
        Instant now = clock.instant();
        UserRateLimit limit = userLimits.compute(userId, (k, v) -> {
            if (v == null) {
                return new UserRateLimit(now);
            }
            return v;
        });

        return limit.tryAcquire(now);
    }

    public void reset(Long userId) {
        userLimits.remove(userId);
    }

    private static class UserRateLimit {
        private volatile Instant lastRequestAt;
        private Instant hourWindowStart;
        private int hourCount;

        UserRateLimit(Instant now) {
            this.lastRequestAt = Instant.EPOCH; // Разрешает первый запрос мгновенно
            this.hourWindowStart = now;
            this.hourCount = 0;
        }

        boolean tryAcquire(Instant now) {
            synchronized (this) {
                // Minute limit: 1 request per minute
                if (now.isBefore(lastRequestAt.plusSeconds(MINUTE_WINDOW_SECONDS))) {
                    return false;
                }

                // Hour limit: 5 requests per hour
                long secondsSinceHourStart = now.getEpochSecond() - hourWindowStart.getEpochSecond();

                // If hour window expired, reset it
                if (secondsSinceHourStart >= HOUR_WINDOW_SECONDS) {
                    hourWindowStart = now;
                    hourCount = 1;
                } else {
                    // Check hourly limit
                    if (hourCount >= REQUESTS_PER_HOUR) {
                        return false;
                    }
                    hourCount++;
                }

                // Update last request time after passing all checks
                lastRequestAt = now;
                return true;
            }
        }
    }
}
