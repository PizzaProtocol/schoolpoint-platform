package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Load control and backpressure mechanism for outbox processing.
 * 
 * Prevents:
 * - DB overload from excessive concurrent processing
 * - Lock amplification from too many workers
 * - Retry storms from cascading failures
 * - Queue saturation from backpressure buildup
 * 
 * Implements adaptive polling based on queue pressure and processing saturation.
 */
@Component
@ConfigurationProperties(prefix = "outbox.load-control")
public class OutboxLoadControl {

    private static final Logger log = LoggerFactory.getLogger(OutboxLoadControl.class);

    // Concurrency limits
    private int maxConcurrentProcessing = 10;
    private int maxBatchSize = 50;
    private int minBatchSize = 10;

    // Adaptive polling
    private long basePollIntervalMs = 10000;
    private long maxPollIntervalMs = 60000;
    private long minPollIntervalMs = 1000;

    // Queue pressure thresholds
    private int highQueueThreshold = 1000;
    private int criticalQueueThreshold = 5000;

    // Processing saturation thresholds
    private double highProcessingUtilizationThreshold = 0.7;
    private double criticalProcessingUtilizationThreshold = 0.9;

    // Current state
    private volatile int currentBatchSize = 50;
    private volatile long currentPollIntervalMs = 10000;
    private volatile int activeProcessingCount = 0;

    /**
     * Determines if the system should acquire more leases based on current load.
     * 
     * @return true if load allows acquisition, false if backpressure should be applied
     */
    public boolean shouldAcquireLeases() {
        // Check concurrency limit
        if (activeProcessingCount >= maxConcurrentProcessing) {
            return false;
        }

        return true;
    }

    /**
     * Gets the current batch size based on adaptive load control.
     * 
     * @return batch size to use for acquisition
     */
    public int getBatchSize() {
        return currentBatchSize;
    }

    /**
     * Gets the current poll interval based on adaptive load control.
     * 
     * @return poll interval in milliseconds
     */
    public long getPollIntervalMs() {
        return currentPollIntervalMs;
    }

    /**
     * Records the start of processing for load tracking.
     */
    public void recordProcessingStart() {
        activeProcessingCount++;
    }

    /**
     * Records the completion of processing for load tracking.
     */
    public void recordProcessingComplete() {
        activeProcessingCount = Math.max(0, activeProcessingCount - 1);
    }

    /**
     * Adjusts load control parameters based on queue pressure.
     * 
     * @param pendingCount current number of pending events
     */
    public void adjustForQueuePressure(int pendingCount) {
        if (pendingCount > criticalQueueThreshold) {
            // Critical queue pressure - reduce batch size, increase poll interval
            currentBatchSize = minBatchSize;
            currentPollIntervalMs = maxPollIntervalMs;
        } else if (pendingCount > highQueueThreshold) {
            // High queue pressure - reduce batch size moderately
            currentBatchSize = Math.max(minBatchSize, currentBatchSize / 2);
            currentPollIntervalMs = Math.min(maxPollIntervalMs, currentPollIntervalMs * 2);
        } else {
            // Normal queue pressure - restore defaults
            currentBatchSize = Math.min(maxBatchSize, currentBatchSize + 5);
            currentPollIntervalMs = Math.max(basePollIntervalMs, currentPollIntervalMs - 100);
        }
    }

    /**
     * Adjusts load control parameters based on processing utilization.
     * 
     * @param utilization current processing utilization (0.0 to 1.0)
     */
    public void adjustForProcessingUtilization(double utilization) {
        if (utilization > criticalProcessingUtilizationThreshold) {
            // Critical utilization - reduce batch size significantly
            currentBatchSize = minBatchSize;
            currentPollIntervalMs = maxPollIntervalMs;
        } else if (utilization > highProcessingUtilizationThreshold) {
            // High utilization - reduce batch size moderately
            currentBatchSize = Math.max(minBatchSize, currentBatchSize / 2);
            currentPollIntervalMs = Math.min(maxPollIntervalMs, currentPollIntervalMs * 2);
        } else {
            // Normal utilization - restore defaults
            currentBatchSize = Math.min(maxBatchSize, currentBatchSize + 5);
            currentPollIntervalMs = Math.max(basePollIntervalMs, currentPollIntervalMs - 100);
        }
    }

    // Getters and Setters for configuration
    public int getMaxConcurrentProcessing() {
        return maxConcurrentProcessing;
    }

    public void setMaxConcurrentProcessing(int maxConcurrentProcessing) {
        this.maxConcurrentProcessing = maxConcurrentProcessing;
    }

    public int getMaxBatchSize() {
        return maxBatchSize;
    }

    public void setMaxBatchSize(int maxBatchSize) {
        this.maxBatchSize = maxBatchSize;
    }

    public int getMinBatchSize() {
        return minBatchSize;
    }

    public void setMinBatchSize(int minBatchSize) {
        this.minBatchSize = minBatchSize;
    }

    public long getBasePollIntervalMs() {
        return basePollIntervalMs;
    }

    public void setBasePollIntervalMs(long basePollIntervalMs) {
        this.basePollIntervalMs = basePollIntervalMs;
    }

    public long getMaxPollIntervalMs() {
        return maxPollIntervalMs;
    }

    public void setMaxPollIntervalMs(long maxPollIntervalMs) {
        this.maxPollIntervalMs = maxPollIntervalMs;
    }

    public long getMinPollIntervalMs() {
        return minPollIntervalMs;
    }

    public void setMinPollIntervalMs(long minPollIntervalMs) {
        this.minPollIntervalMs = minPollIntervalMs;
    }

    public int getHighQueueThreshold() {
        return highQueueThreshold;
    }

    public void setHighQueueThreshold(int highQueueThreshold) {
        this.highQueueThreshold = highQueueThreshold;
    }

    public int getCriticalQueueThreshold() {
        return criticalQueueThreshold;
    }

    public void setCriticalQueueThreshold(int criticalQueueThreshold) {
        this.criticalQueueThreshold = criticalQueueThreshold;
    }

    public double getHighProcessingUtilizationThreshold() {
        return highProcessingUtilizationThreshold;
    }

    public void setHighProcessingUtilizationThreshold(double highProcessingUtilizationThreshold) {
        this.highProcessingUtilizationThreshold = highProcessingUtilizationThreshold;
    }

    public double getCriticalProcessingUtilizationThreshold() {
        return criticalProcessingUtilizationThreshold;
    }

    public void setCriticalProcessingUtilizationThreshold(double criticalProcessingUtilizationThreshold) {
        this.criticalProcessingUtilizationThreshold = criticalProcessingUtilizationThreshold;
    }

    public int getActiveProcessingCount() {
        return activeProcessingCount;
    }
}
