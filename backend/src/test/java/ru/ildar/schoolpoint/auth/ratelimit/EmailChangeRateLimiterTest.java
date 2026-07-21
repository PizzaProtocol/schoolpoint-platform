package ru.ildar.schoolpoint.auth.ratelimit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class EmailChangeRateLimiterTest {

    private MutableClock clock;
    private EmailChangeRateLimiter rateLimiter;

    @BeforeEach
    void setUp() {
        clock = new MutableClock();
        rateLimiter = new EmailChangeRateLimiter(clock);
    }

    @Test
    void firstRequestAllowed() {
        Long userId = 1L;
        assertTrue(rateLimiter.tryAcquire(userId), "First request should be allowed");
    }

    @Test
    void secondRequestWithinMinuteRejected() {
        Long userId = 1L;
        assertTrue(rateLimiter.tryAcquire(userId), "First request should be allowed");
        assertFalse(rateLimiter.tryAcquire(userId), "Second request within minute should be rejected");
    }

    @Test
    void requestAfterMinuteAllowed() {
        Long userId = 1L;
        assertTrue(rateLimiter.tryAcquire(userId), "First request should be allowed");
        
        // Advance clock by 61 seconds
        clock.forwardSeconds(61);
        
        assertTrue(rateLimiter.tryAcquire(userId), "Request after 61 seconds should be allowed");
    }

    @Test
    void sixthRequestWithinHourRejected() {
        Long userId = 1L;
        
        // First 5 requests should be allowed (with minute spacing)
        for (int i = 0; i < 5; i++) {
            assertTrue(rateLimiter.tryAcquire(userId), "Request " + (i + 1) + " should be allowed");
            // Advance clock by 61 seconds for each request to avoid minute limit
            clock.forwardSeconds(61);
        }
        
        // 6th request should be rejected (hourly limit exceeded)
        assertFalse(rateLimiter.tryAcquire(userId), "6th request within hour should be rejected");
    }

    @Test
    void hourWindowReset() {
        Long userId = 1L;
        
        // Make 5 requests to reach hourly limit
        for (int i = 0; i < 5; i++) {
            assertTrue(rateLimiter.tryAcquire(userId), "Request " + (i + 1) + " should be allowed");
            clock.forwardSeconds(61);
        }
        
        // 6th request should be rejected
        assertFalse(rateLimiter.tryAcquire(userId), "6th request within hour should be rejected");
        
        // Advance clock by 61 minutes (hour window reset)
        clock.forwardMinutes(61);
        
        // Request should be allowed after hour window reset
        assertTrue(rateLimiter.tryAcquire(userId), "Request after hour window reset should be allowed");
    }

    @Test
    void concurrentAccessTest() throws InterruptedException {
        Long userId = 1L;
        int threadCount = 10;
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch endLatch = new CountDownLatch(threadCount);
        AtomicInteger successCount = new AtomicInteger(0);
        
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        
        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await(); // Wait for all threads to be ready
                    if (rateLimiter.tryAcquire(userId)) {
                        successCount.incrementAndGet();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    endLatch.countDown();
                }
            });
        }
        
        // Release all threads simultaneously
        startLatch.countDown();
        
        // Wait for all threads to complete
        assertTrue(endLatch.await(5, TimeUnit.SECONDS), "All threads should complete within timeout");
        
        executor.shutdown();
        
        // Only 1 thread should succeed due to minute limit
        assertEquals(1, successCount.get(), "Only 1 thread should acquire the rate limit");
    }

    @Test
    void resetClearsUserLimit() {
        Long userId = 1L;
        assertTrue(rateLimiter.tryAcquire(userId), "First request should be allowed");
        assertFalse(rateLimiter.tryAcquire(userId), "Second request should be rejected");
        
        rateLimiter.reset(userId);
        
        assertTrue(rateLimiter.tryAcquire(userId), "Request after reset should be allowed");
    }

    @Test
    void differentUsersHaveIndependentLimits() {
        Long userId1 = 1L;
        Long userId2 = 2L;
        
        assertTrue(rateLimiter.tryAcquire(userId1), "First request for user 1 should be allowed");
        assertTrue(rateLimiter.tryAcquire(userId2), "First request for user 2 should be allowed");
        
        assertFalse(rateLimiter.tryAcquire(userId1), "Second request for user 1 should be rejected");
        assertFalse(rateLimiter.tryAcquire(userId2), "Second request for user 2 should be rejected");
    }

    @Test
    void requestExactlyAtMinuteBoundaryAllowed() {
        Long userId = 1L;
        
        // First request allowed
        assertTrue(rateLimiter.tryAcquire(userId), "First request should be allowed");
        
        // Advance time by 59 seconds - should still be rejected
        clock.forwardSeconds(59);
        assertFalse(rateLimiter.tryAcquire(userId), "Request at 59 seconds should be rejected");
        
        // Advance time by 1 more second (total 60) - should be allowed
        clock.forwardSeconds(1);
        assertTrue(rateLimiter.tryAcquire(userId), "Request at exactly 60 seconds should be allowed");
    }

    @Test
    void requestExactlyAtHourBoundaryReset() {
        Long userId = 1L;
        
        // Make 5 requests with 61 second intervals to reach hourly limit
        for (int i = 0; i < 5; i++) {
            assertTrue(rateLimiter.tryAcquire(userId), "Request " + (i + 1) + " should be allowed");
            clock.forwardSeconds(61);
        }
        
        // 6th request should be rejected
        assertFalse(rateLimiter.tryAcquire(userId), "6th request within hour should be rejected");
        
        // Advance time to exactly 3599 seconds from start - should still be rejected
        clock.forwardSeconds(3599 - (5 * 61));
        assertFalse(rateLimiter.tryAcquire(userId), "Request at 3599 seconds should be rejected");
        
        // Advance time by 1 more second (total 3600) - hour window should reset
        clock.forwardSeconds(1);
        assertTrue(rateLimiter.tryAcquire(userId), "Request at exactly 3600 seconds should be allowed after hour reset");
    }
}
