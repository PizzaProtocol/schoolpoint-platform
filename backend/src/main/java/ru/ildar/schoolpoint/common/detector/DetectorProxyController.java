package ru.ildar.schoolpoint.common.detector;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Authenticated same-origin proxy for the internal PDF detector service.
 * The detector API key and base URL remain server-side.
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "PDF Detector Proxy", description = "Authenticated proxy to the internal document field detector")
public class DetectorProxyController {

    private final DetectorProxyService detectorProxyService;

    @PostMapping("/api/detect-fields")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    @Operation(summary = "Detect fillable fields in PDF or image via detector proxy")
    public ResponseEntity<byte[]> detectFields(@RequestParam("file") MultipartFile file) {
        return toResponse(detectorProxyService.detectFields(file));
    }

    @PostMapping("/api/detect-text")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    @Operation(summary = "Extract text layer from PDF or image via detector proxy")
    public ResponseEntity<byte[]> detectText(@RequestParam("file") MultipartFile file) {
        return toResponse(detectorProxyService.detectText(file));
    }

    private static ResponseEntity<byte[]> toResponse(DetectorUpstreamResponse response) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .cacheControl(CacheControl.noStore())
                .body(response.body());
    }
}
