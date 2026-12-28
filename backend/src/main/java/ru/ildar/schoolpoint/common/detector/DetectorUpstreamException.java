package ru.ildar.schoolpoint.common.detector;

/** Transport-level failure while talking to the detector (mapped to safe proxy errors). */
public class DetectorUpstreamException extends RuntimeException {

    public enum Kind {
        TIMEOUT,
        UNAVAILABLE
    }

    private final Kind kind;

    public DetectorUpstreamException(Kind kind, String message, Throwable cause) {
        super(message, cause);
        this.kind = kind;
    }

    public DetectorUpstreamException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind getKind() {
        return kind;
    }
}
