package ru.ildar.schoolpoint.common.detector;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Validates uploaded documents and proxies them to the internal detector
 * service with safe, stable error mapping.
 */
@Service
public class DetectorProxyService {

    public static final String DETECT_FIELDS_PATH = "/api/detect-fields";
    public static final String DETECT_TEXT_PATH = "/api/detect-text";

    private final DetectorUpstreamClient upstreamClient;
    private final DetectorProxyProperties properties;

    public DetectorProxyService(DetectorUpstreamClient upstreamClient, DetectorProxyProperties properties) {
        this.upstreamClient = upstreamClient;
        this.properties = properties;
    }

    public DetectorUpstreamResponse detectFields(MultipartFile file) {
        return forward(DETECT_FIELDS_PATH, file);
    }

    public DetectorUpstreamResponse detectText(MultipartFile file) {
        return forward(DETECT_TEXT_PATH, file);
    }

    private DetectorUpstreamResponse forward(String path, MultipartFile file) {
        ValidatedUpload upload = validate(file);
        DetectorUpstreamResponse response;
        try {
            response = upstreamClient.forward(path, upload.filename(), upload.mimeType(), upload.bytes());
        } catch (DetectorUpstreamException e) {
            if (e.getKind() == DetectorUpstreamException.Kind.TIMEOUT) {
                throw new DetectorProxyException(
                        HttpStatus.GATEWAY_TIMEOUT,
                        "DETECTOR_TIMEOUT",
                        "Document recognition timed out. You can continue creating fields manually.");
            }
            throw new DetectorProxyException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "DETECTOR_UNAVAILABLE",
                    "Document recognition service is temporarily unavailable. You can continue creating fields manually.");
        }

        int status = response.status();
        if (status >= 200 && status < 300) {
            return response;
        }
        throw mapUpstreamStatus(status, response.retryAfterHeader());
    }

    private DetectorProxyException mapUpstreamStatus(int status, String retryAfterHeader) {
        if (status == 413) {
            return new DetectorProxyException(
                    HttpStatus.PAYLOAD_TOO_LARGE,
                    "FILE_TOO_LARGE",
                    "Uploaded file exceeds the allowed size limit.");
        }
        if (status == 422 || status == 415 || status == 400) {
            return new DetectorProxyException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "INVALID_DOCUMENT",
                    "Uploaded PDF or image is invalid or unsupported.");
        }
        if (status == 429) {
            return new DetectorProxyException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "RATE_LIMITED",
                    "Document recognition rate limit exceeded. Please try again later.",
                    parseRetryAfter(retryAfterHeader));
        }
        if (status == 503) {
            return new DetectorProxyException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "DETECTOR_UNAVAILABLE",
                    "Document recognition service is temporarily unavailable. You can continue creating fields manually.");
        }
        return new DetectorProxyException(
                HttpStatus.BAD_GATEWAY,
                "DETECTOR_UPSTREAM_ERROR",
                "Document recognition service returned an error. You can continue creating fields manually.");
    }

    private ValidatedUpload validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw invalidDocument("Uploaded file is empty");
        }
        long maxBytes = Math.max(1L, properties.getMaxFileBytes());
        if (file.getSize() > maxBytes) {
            throw tooLarge();
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw invalidDocument("Unable to read uploaded file");
        }
        if (bytes.length == 0) {
            throw invalidDocument("Uploaded file is empty");
        }
        if (bytes.length > maxBytes) {
            throw tooLarge();
        }
        String mimeType = detectMimeType(bytes);
        if (mimeType == null) {
            throw invalidDocument("Unsupported or invalid PDF/image file");
        }
        return new ValidatedUpload(bytes, mimeType, sanitizeFilename(file.getOriginalFilename(), mimeType));
    }

    private DetectorProxyException tooLarge() {
        long max = Math.max(1L, properties.getMaxFileBytes());
        String human = max % (1024L * 1024L) == 0
                ? (max / (1024L * 1024L)) + " MB"
                : max + " bytes";
        return new DetectorProxyException(
                HttpStatus.PAYLOAD_TOO_LARGE,
                "FILE_TOO_LARGE",
                "File exceeds " + human + " limit");
    }

    private static DetectorProxyException invalidDocument(String message) {
        return new DetectorProxyException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                "INVALID_DOCUMENT",
                message);
    }

    static String detectMimeType(byte[] data) {
        if (data == null || data.length == 0) {
            return null;
        }
        if (startsWith(data, new byte[]{0x25, 0x50, 0x44, 0x46, 0x2D})) { // %PDF-
            return "application/pdf";
        }
        if (startsWith(data, new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A})) {
            return "image/png";
        }
        if (startsWith(data, new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF})) {
            return "image/jpeg";
        }
        if (data.length > 12 && startsWith(data, "RIFF".getBytes(StandardCharsets.US_ASCII))
                && new String(data, 8, 4, StandardCharsets.US_ASCII).equals("WEBP")) {
            return "image/webp";
        }
        if (startsWith(data, new byte[]{0x49, 0x49, 0x2A, 0x00})
                || startsWith(data, new byte[]{0x4D, 0x4D, 0x00, 0x2A})) {
            return "image/tiff";
        }
        return null;
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        if (data.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }

    private static String sanitizeFilename(String original, String mimeType) {
        String fallback = "application/pdf".equals(mimeType) ? "document.pdf" : "image";
        if (original == null) {
            return fallback;
        }
        String cleaned = original.replace('\\', '/');
        int slash = cleaned.lastIndexOf('/');
        if (slash >= 0) {
            cleaned = cleaned.substring(slash + 1);
        }
        cleaned = cleaned.replaceAll("[\\r\\n\\t\\u0000-\\u001F]", "").trim();
        if (cleaned.isEmpty()) {
            return fallback;
        }
        return cleaned.length() > 255 ? cleaned.substring(0, 255) : cleaned;
    }

    private static Long parseRetryAfter(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            long seconds = Long.parseLong(raw.trim());
            return seconds >= 0 ? seconds : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private record ValidatedUpload(byte[] bytes, String mimeType, String filename) {
    }
}
