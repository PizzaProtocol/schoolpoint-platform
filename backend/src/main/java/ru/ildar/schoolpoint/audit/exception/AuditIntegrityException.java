package ru.ildar.schoolpoint.audit.exception;

/**
 * Исключение при нарушении целостности цепочки аудита.
 * Возникает, когда хэш записи не соответствует ожидаемому значению.
 */
public class AuditIntegrityException extends AuditException {

    private final Long eventId;
    private final String expectedHash;
    private final String actualHash;

    public AuditIntegrityException(Long eventId, String expectedHash, String actualHash) {
        super("Audit integrity violation: eventId=%d expectedHash=%s actualHash=%s"
            .formatted(eventId, expectedHash, actualHash));
        this.eventId = eventId;
        this.expectedHash = expectedHash;
        this.actualHash = actualHash;
    }

    public Long getEventId() { return eventId; }
    public String getExpectedHash() { return expectedHash; }
    public String getActualHash() { return actualHash; }
}
