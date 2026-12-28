package ru.ildar.schoolpoint.common.detector;

/** Transport abstraction for forwarding uploaded detector requests upstream. */
public interface DetectorUpstreamClient {

    DetectorUpstreamResponse forward(String path, String filename, String contentType, byte[] content);
}
