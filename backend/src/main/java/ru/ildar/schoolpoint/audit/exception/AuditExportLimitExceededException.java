package ru.ildar.schoolpoint.audit.exception;

import ru.ildar.schoolpoint.audit.config.AuditProperties;

public class AuditExportLimitExceededException extends AuditExportException {

    private final long totalFound;
    private final int maxLimit;

    public AuditExportLimitExceededException(long totalFound, int maxLimit) {
        super("Export limit exceeded: found " + totalFound
            + " events, maximum is " + maxLimit
            + ". Configure via audit.export-max in application.yml");
        this.totalFound = totalFound;
        this.maxLimit = maxLimit;
    }

    public long getTotalFound() { return totalFound; }
    public int getMaxLimit() { return maxLimit; }
}
