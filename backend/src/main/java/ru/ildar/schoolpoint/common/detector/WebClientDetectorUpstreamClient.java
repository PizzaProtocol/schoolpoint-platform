package ru.ildar.schoolpoint.common.detector;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.concurrent.TimeoutException;

/**
 * WebClient-based detector transport. Timeouts are enforced both by the
 * Reactor Netty connector and a Mono-level read timeout. API key stays in the
 * server-side configuration and is sent only as {@code X-API-Key}.
 */
public class WebClientDetectorUpstreamClient implements DetectorUpstreamClient {

    private static final Logger log = LoggerFactory.getLogger(WebClientDetectorUpstreamClient.class);
    private static final byte[] EMPTY = new byte[0];

    private final WebClient webClient;
    private final DetectorProxyProperties properties;

    public WebClientDetectorUpstreamClient(WebClient webClient, DetectorProxyProperties properties) {
        this.webClient = webClient;
        this.properties = properties;
    }

    @Override
    public DetectorUpstreamResponse forward(String path, String filename, String contentType, byte[] content) {
        MultipartBodyBuilder builder = new MultipartBodyBuilder();
        ByteArrayResource resource = new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return filename;
            }
        };
        MediaType partType;
        try {
            partType = MediaType.parseMediaType(contentType);
        } catch (Exception e) {
            partType = MediaType.APPLICATION_OCTET_STREAM;
        }
        builder.part("file", resource).contentType(partType);

        try {
            DetectorUpstreamResponse response = webClient.post()
                    .uri(path)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .headers(headers -> {
                        if (StringUtils.hasText(properties.getApiKey())) {
                            headers.set("X-API-Key", properties.getApiKey());
                        }
                    })
                    .body(BodyInserters.fromMultipartData(builder.build()))
                    .exchangeToMono(clientResponse -> toUpstreamResponse(clientResponse))
                    .timeout(Duration.ofMillis(Math.max(1, properties.getReadTimeoutMs())))
                    .block();
            if (response == null) {
                throw new DetectorUpstreamException(
                        DetectorUpstreamException.Kind.UNAVAILABLE,
                        "Detector returned no response");
            }
            return response;
        } catch (DetectorUpstreamException e) {
            throw e;
        } catch (RuntimeException e) {
            DetectorUpstreamException mapped = mapTransportFailure(e);
            // Never log the upstream URL, request content or API key.
            log.warn("Detector upstream transport failure: path={}, kind={}, cause={}",
                    path, mapped.getKind(), rootCause(mapped).getClass().getSimpleName());
            throw mapped;
        }
    }

    private static reactor.core.publisher.Mono<DetectorUpstreamResponse> toUpstreamResponse(ClientResponse response) {
        String contentType = response.headers().contentType()
                .map(MediaType::toString)
                .orElse(MediaType.APPLICATION_JSON_VALUE);
        String retryAfter = response.headers().asHttpHeaders().getFirst(HttpHeaders.RETRY_AFTER);
        return response.bodyToMono(byte[].class)
                .defaultIfEmpty(EMPTY)
                .map(bytes -> new DetectorUpstreamResponse(
                        response.statusCode().value(), contentType, bytes, retryAfter));
    }

    static DetectorUpstreamException mapTransportFailure(Throwable error) {
        Throwable root = rootCause(error);
        boolean connectFailure = isConnectFailure(root) || isConnectFailure(error);
        if (!connectFailure && (isTimeout(root) || isTimeout(error))) {
            return new DetectorUpstreamException(
                    DetectorUpstreamException.Kind.TIMEOUT,
                    "Detector request timed out", error);
        }
        return new DetectorUpstreamException(
                DetectorUpstreamException.Kind.UNAVAILABLE,
                "Detector service is unavailable", error);
    }

    private static Throwable rootCause(Throwable error) {
        Throwable current = error;
        while (current.getCause() != null && current.getCause() != current) {
            current = current.getCause();
        }
        return current;
    }

    private static boolean isConnectFailure(Throwable error) {
        String name = error.getClass().getSimpleName();
        String message = error.getMessage() == null ? "" : error.getMessage().toLowerCase();
        return error instanceof ConnectException
                || name.contains("ConnectTimeout")
                || name.contains("UnknownHost")
                || name.contains("ConnectionRefused")
                || message.contains("connection refused")
                || message.contains("failed to connect");
    }

    private static boolean isTimeout(Throwable error) {
        String name = error.getClass().getSimpleName();
        String message = error.getMessage() == null ? "" : error.getMessage().toLowerCase();
        return error instanceof TimeoutException
                || error instanceof SocketTimeoutException
                || name.contains("ReadTimeout")
                || name.contains("Timeout")
                || message.contains("timed out")
                || message.contains("timeout");
    }
}
