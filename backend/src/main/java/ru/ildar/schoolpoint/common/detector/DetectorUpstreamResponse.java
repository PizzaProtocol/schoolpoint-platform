package ru.ildar.schoolpoint.common.detector;

/** Raw successful/error response received from the detector service. */
public record DetectorUpstreamResponse(
        int status,
        String contentType,
        byte[] body,
        String retryAfterHeader
) {
}
