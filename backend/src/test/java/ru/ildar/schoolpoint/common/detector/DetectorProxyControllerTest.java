package ru.ildar.schoolpoint.common.detector;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.common.ratelimit.RateLimitingFilter;

import java.nio.charset.StandardCharsets;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("DetectorProxyController: forwarding and safe error responses")
class DetectorProxyControllerTest {

    @Mock
    private DetectorUpstreamClient upstreamClient;

    private DetectorProxyProperties properties;
    private DetectorProxyService service;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        properties = new DetectorProxyProperties();
        service = new DetectorProxyService(upstreamClient, properties);
        DetectorProxyController controller = new DetectorProxyController(service);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        mock(AuthorizationDiagnosticService.class),
                        mock(AuditFailureHandler.class)))
                .build();
    }

    private static MockMultipartFile pdf() {
        return new MockMultipartFile("file", "test.pdf", "application/pdf",
                "%PDF-1.7\nbody".getBytes(StandardCharsets.US_ASCII));
    }

    @Test
    @DisplayName("POST /api/detect-fields returns upstream JSON unchanged")
    void detectFieldsReturnsJson() throws Exception {
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(200, "application/json",
                        "{\"fields\":[],\"diagnostics\":{\"sourceType\":\"PDF\"}}".getBytes(StandardCharsets.UTF_8), null));

        mockMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("application/json"))
                .andExpect(jsonPath("$.diagnostics.sourceType").value("PDF"));
    }

    @Test
    @DisplayName("POST /api/detect-text forwards to text endpoint")
    void detectTextForwards() throws Exception {
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(200, "application/json",
                        "{\"document\":{\"pageCount\":1},\"pages\":[]}".getBytes(StandardCharsets.UTF_8), null));

        mockMvc.perform(multipart("/api/detect-text").file(pdf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.document.pageCount").value(1));
        verify(upstreamClient).forward(org.mockito.ArgumentMatchers.eq("/api/detect-text"),
                org.mockito.ArgumentMatchers.eq("test.pdf"),
                org.mockito.ArgumentMatchers.eq("application/pdf"), any());
    }

    @Test
    @DisplayName("oversized file → 413 FILE_TOO_LARGE")
    void oversizedFileReturns413() throws Exception {
        properties.setMaxFileBytes(8);
        MockMultipartFile tooBig = new MockMultipartFile("file", "test.pdf", "application/pdf",
                "%PDF-1.7bigger".getBytes(StandardCharsets.US_ASCII));

        mockMvc.perform(multipart("/api/detect-fields").file(tooBig))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.code").value("FILE_TOO_LARGE"));
    }

    @Test
    @DisplayName("upstream 422 → 422 without upstream internals")
    void upstreamInvalidReturns422() throws Exception {
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(422, "application/json",
                        "internal upstream trace".getBytes(), null));

        mockMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_DOCUMENT"))
                .andExpect(jsonPath("$.message").value("Uploaded PDF or image is invalid or unsupported."));
    }

    @Test
    @DisplayName("upstream timeout → 504 DETECTOR_TIMEOUT")
    void upstreamTimeoutReturns504() throws Exception {
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenThrow(new DetectorUpstreamException(DetectorUpstreamException.Kind.TIMEOUT, "timed out"));

        mockMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.code").value("DETECTOR_TIMEOUT"));
    }

    @Test
    @DisplayName("upstream connection refused → 503 DETECTOR_UNAVAILABLE")
    void upstreamUnavailableReturns503() throws Exception {
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenThrow(new DetectorUpstreamException(DetectorUpstreamException.Kind.UNAVAILABLE, "connection refused"));

        mockMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("DETECTOR_UNAVAILABLE"));
    }

    @Test
    @DisplayName("upstream 500 → 502 DETECTOR_UPSTREAM_ERROR")
    void upstreamServerErrorReturns502() throws Exception {
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(500, "text/plain", "secret internal error".getBytes(), null));

        mockMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("DETECTOR_UPSTREAM_ERROR"))
                .andExpect(jsonPath("$.message").value("Document recognition service returned an error. You can continue creating fields manually."));
    }

    @Test
    @DisplayName("rate limit filter returns 429 with Retry-After after configured per-minute limit")
    void rateLimitReturns429() throws Exception {
        properties.setRateLimitPerMinute(2);
        MockMvc rateLimitedMvc = MockMvcBuilders.standaloneSetup(new DetectorProxyController(service))
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        mock(AuthorizationDiagnosticService.class),
                        mock(AuditFailureHandler.class)))
                .addFilters(new RateLimitingFilter(2))
                .build();
        when(upstreamClient.forward(any(), any(), any(), any()))
                .thenReturn(new DetectorUpstreamResponse(200, "application/json", "{\"fields\":[]}".getBytes(), null));

        rateLimitedMvc.perform(multipart("/api/detect-fields").file(pdf())).andExpect(status().isOk());
        rateLimitedMvc.perform(multipart("/api/detect-fields").file(pdf())).andExpect(status().isOk());
        rateLimitedMvc.perform(multipart("/api/detect-fields").file(pdf()))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
        verify(upstreamClient, times(2)).forward(any(), any(), any(), any());
    }
}
