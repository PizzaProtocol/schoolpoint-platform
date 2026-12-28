package ru.ildar.schoolpoint.common.detector;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("DetectorProxyService — validation and safe upstream error mapping")
class DetectorProxyServiceTest {

    @Mock
    private DetectorUpstreamClient upstreamClient;

    private DetectorProxyProperties properties;
    private DetectorProxyService service;

    @BeforeEach
    void setUp() {
        properties = new DetectorProxyProperties();
        service = new DetectorProxyService(upstreamClient, properties);
    }

    private static byte[] pdfBytes() {
        return "%PDF-1.7\nbody".getBytes(StandardCharsets.US_ASCII);
    }

    @Test
    @DisplayName("valid PDF is forwarded with detected MIME and original safe filename")
    void forwardsValidPdf() {
        byte[] bytes = pdfBytes();
        DetectorUpstreamResponse expected = new DetectorUpstreamResponse(
                200, "application/json", "{\"fields\":[]}".getBytes(StandardCharsets.UTF_8), null);
        when(upstreamClient.forward(eq("/api/detect-fields"), eq("test.pdf"), eq("application/pdf"), any()))
                .thenReturn(expected);
        MockMultipartFile file = new MockMultipartFile("file", "test.pdf", "application/pdf", bytes);

        DetectorUpstreamResponse result = service.detectFields(file);

        assertThat(result).isSameAs(expected);
        verify(upstreamClient).forward("/api/detect-fields", "test.pdf", "application/pdf", bytes);
    }

    @Test
    @DisplayName("valid image magic is forwarded as image MIME even if declared content type differs")
    void forwardsValidPng() {
        byte[] png = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2};
        when(upstreamClient.forward(eq("/api/detect-text"), eq("photo.png"), eq("image/png"), any()))
                .thenReturn(new DetectorUpstreamResponse(200, "application/json", "{}".getBytes(), null));
        MockMultipartFile file = new MockMultipartFile("file", "photo.png", "application/octet-stream", png);

        service.detectText(file);

        verify(upstreamClient).forward("/api/detect-text", "photo.png", "image/png", png);
    }

    @Test
    @DisplayName("empty upload → 422 INVALID_DOCUMENT")
    void rejectsEmptyFile() {
        MockMultipartFile file = new MockMultipartFile("file", "empty.pdf", "application/pdf", new byte[0]);

        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOf(DetectorProxyException.class)
                .satisfies(e -> {
                    DetectorProxyException ex = (DetectorProxyException) e;
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(ex.getCode()).isEqualTo("INVALID_DOCUMENT");
                });
        verifyNoInteractions(upstreamClient);
    }

    @Test
    @DisplayName("invalid magic bytes → 422 INVALID_DOCUMENT")
    void rejectsInvalidMagic() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "fake.pdf", "application/pdf", "not a document".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOf(DetectorProxyException.class)
                .satisfies(e -> {
                    DetectorProxyException ex = (DetectorProxyException) e;
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(ex.getCode()).isEqualTo("INVALID_DOCUMENT");
                });
        verifyNoInteractions(upstreamClient);
    }

    @Test
    @DisplayName("file larger than 50 MB → 413 FILE_TOO_LARGE without reading bytes")
    void rejectsOversizedFile() {
        MultipartFile big = mock(MultipartFile.class);
        when(big.isEmpty()).thenReturn(false);
        when(big.getSize()).thenReturn(50L * 1024 * 1024 + 1);

        assertThatThrownBy(() -> service.detectFields(big))
                .isInstanceOf(DetectorProxyException.class)
                .satisfies(e -> {
                    DetectorProxyException ex = (DetectorProxyException) e;
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
                    assertThat(ex.getCode()).isEqualTo("FILE_TOO_LARGE");
                });
        verifyNoInteractions(upstreamClient);
    }

    @Test
    @DisplayName("upstream 422/415 → 422 INVALID_DOCUMENT; upstream 413 → 413 FILE_TOO_LARGE")
    void mapsInvalidAndTooLarge() {
        MockMultipartFile file = new MockMultipartFile("file", "test.pdf", "application/pdf", pdfBytes());

        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(422, "application/json", new byte[0], null));
        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(e.getCode()).isEqualTo("INVALID_DOCUMENT");
                });

        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(413, "application/json", new byte[0], null));
        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
                    assertThat(e.getCode()).isEqualTo("FILE_TOO_LARGE");
                });
    }

    @Test
    @DisplayName("upstream 429 → 429 RATE_LIMITED with Retry-After")
    void mapsUpstreamRateLimit() {
        MockMultipartFile file = new MockMultipartFile("file", "test.pdf", "application/pdf", pdfBytes());
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(429, "application/json", new byte[0], "17"));

        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                    assertThat(e.getCode()).isEqualTo("RATE_LIMITED");
                    assertThat(e.getRetryAfterSeconds()).isEqualTo(17L);
                });
    }

    @Test
    @DisplayName("upstream 503 → 503; other 5xx → 502; no internal URL/key leaks")
    void mapsUpstreamUnavailableAndBadGateway() {
        MockMultipartFile file = new MockMultipartFile("file", "test.pdf", "application/pdf", pdfBytes());

        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(503, "application/json", new byte[0], null));
        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(e.getCode()).isEqualTo("DETECTOR_UNAVAILABLE");
                    assertThat(e.getMessage()).doesNotContain("http://", "secret", "api-key");
                });

        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(500, "text/html", "stacktrace".getBytes(), null));
        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(e.getCode()).isEqualTo("DETECTOR_UPSTREAM_ERROR");
                    assertThat(e.getMessage()).doesNotContain("stacktrace", "http://", "secret");
                });
    }

    @Test
    @DisplayName("transport timeout → 504 DETECTOR_TIMEOUT; transport unavailable → 503")
    void mapsTransportFailures() {
        MockMultipartFile file = new MockMultipartFile("file", "test.pdf", "application/pdf", pdfBytes());

        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenThrow(new DetectorUpstreamException(DetectorUpstreamException.Kind.TIMEOUT, "timed out"));
        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.GATEWAY_TIMEOUT);
                    assertThat(e.getCode()).isEqualTo("DETECTOR_TIMEOUT");
                });

        reset(upstreamClient);
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenThrow(new DetectorUpstreamException(DetectorUpstreamException.Kind.UNAVAILABLE, "refused"));
        assertThatThrownBy(() -> service.detectFields(file))
                .isInstanceOfSatisfying(DetectorProxyException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(e.getCode()).isEqualTo("DETECTOR_UNAVAILABLE");
                });
    }
}
