package ru.ildar.schoolpoint.common.detector;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.reactive.function.client.ClientRequest;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.ExchangeFunction;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.net.ConnectException;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("WebClientDetectorUpstreamClient — API key header and transport error classification")
class WebClientDetectorUpstreamClientTest {

    @Test
    @DisplayName("forwards X-API-Key header upstream and returns status/body/content-type")
    void forwardsApiKeyHeader() {
        AtomicReference<ClientRequest> captured = new AtomicReference<>();
        ExchangeFunction exchange = request -> {
            captured.set(request);
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                    .body("{\"fields\":[],\"diagnostics\":{}}")
                    .build());
        };
        WebClient webClient = WebClient.builder()
                .baseUrl("http://detector.internal:8000")
                .exchangeFunction(exchange)
                .build();
        DetectorProxyProperties props = new DetectorProxyProperties();
        props.setApiKey("super-secret-key");
        WebClientDetectorUpstreamClient client = new WebClientDetectorUpstreamClient(webClient, props);

        DetectorUpstreamResponse response = client.forward(
                "/api/detect-fields", "document.pdf", "application/pdf", new byte[]{0x25, 0x50, 0x44, 0x46});

        assertThat(response.status()).isEqualTo(200);
        assertThat(new String(response.body())).isEqualTo("{\"fields\":[],\"diagnostics\":{}}");
        assertThat(response.contentType()).contains("application/json");
        ClientRequest request = captured.get();
        assertThat(request).isNotNull();
        assertThat(request.method()).isEqualTo(HttpMethod.POST);
        assertThat(request.url().getPath()).isEqualTo("/api/detect-fields");
        assertThat(request.headers().getFirst("X-API-Key")).isEqualTo("super-secret-key");
        assertThat(request.headers().getContentType()).isEqualTo(MediaType.MULTIPART_FORM_DATA);
    }

    @Test
    @DisplayName("does not send X-API-Key header when api key is empty")
    void omitsApiKeyWhenUnset() {
        AtomicReference<ClientRequest> captured = new AtomicReference<>();
        ExchangeFunction exchange = request -> {
            captured.set(request);
            return Mono.just(ClientResponse.create(HttpStatus.OK).body("{}").build());
        };
        WebClient webClient = WebClient.builder()
                .baseUrl("http://detector.internal:8000")
                .exchangeFunction(exchange)
                .build();
        DetectorProxyProperties props = new DetectorProxyProperties();
        props.setApiKey("");
        WebClientDetectorUpstreamClient client = new WebClientDetectorUpstreamClient(webClient, props);

        client.forward("/api/detect-text", "doc.pdf", "application/pdf", new byte[]{0x25, 0x50, 0x44, 0x46});

        assertThat(captured.get().headers().containsKey("X-API-Key")).isFalse();
    }

    @Test
    @DisplayName("Mono timeout is mapped to DetectorUpstreamException.TIMEOUT")
    void mapsReactorTimeout() {
        WebClient webClient = WebClient.builder()
                .baseUrl("http://detector.internal:8000")
                .exchangeFunction(request -> Mono.never())
                .build();
        DetectorProxyProperties props = new DetectorProxyProperties();
        props.setReadTimeoutMs(10);
        WebClientDetectorUpstreamClient client = new WebClientDetectorUpstreamClient(webClient, props);

        assertThatThrownBy(() -> client.forward(
                "/api/detect-fields", "doc.pdf", "application/pdf", new byte[]{0x25, 0x50, 0x44, 0x46}))
                .isInstanceOfSatisfying(DetectorUpstreamException.class,
                        e -> assertThat(e.getKind()).isEqualTo(DetectorUpstreamException.Kind.TIMEOUT));
    }

    @Test
    @DisplayName("transport classification: TimeoutException → TIMEOUT, ConnectException → UNAVAILABLE")
    void classifiesTransportFailures() {
        assertThat(WebClientDetectorUpstreamClient.mapTransportFailure(
                new RuntimeException(new TimeoutException("slow"))).getKind())
                .isEqualTo(DetectorUpstreamException.Kind.TIMEOUT);
        assertThat(WebClientDetectorUpstreamClient.mapTransportFailure(
                new RuntimeException(new ConnectException("Connection refused"))).getKind())
                .isEqualTo(DetectorUpstreamException.Kind.UNAVAILABLE);
    }
}
