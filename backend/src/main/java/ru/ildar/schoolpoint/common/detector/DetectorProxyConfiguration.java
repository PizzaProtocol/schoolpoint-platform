package ru.ildar.schoolpoint.common.detector;

import io.netty.channel.ChannelOption;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;

@Configuration
@EnableConfigurationProperties(DetectorProxyProperties.class)
public class DetectorProxyConfiguration {

    private static final Logger log = LoggerFactory.getLogger(DetectorProxyConfiguration.class);

    @Bean
    public DetectorUpstreamClient detectorUpstreamClient(DetectorProxyProperties properties) {
        if (!StringUtils.hasText(properties.getBaseUrl())) {
            throw new IllegalStateException("app.detector.base-url (DETECTOR_BASE_URL) must not be blank");
        }
        if (!StringUtils.hasText(properties.getApiKey())) {
            log.warn("Detector proxy is configured without an upstream API key (DETECTOR_API_KEY); "
                    + "requests will be sent without X-API-Key");
        }
        String baseUrl = properties.getBaseUrl().trim().replaceAll("/+$", "");
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, Math.max(1, properties.getConnectTimeoutMs()))
                .responseTimeout(Duration.ofMillis(Math.max(1, properties.getReadTimeoutMs())));
        WebClient webClient = WebClient.builder()
                .baseUrl(baseUrl)
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .build();
        return new WebClientDetectorUpstreamClient(webClient, properties);
    }
}
