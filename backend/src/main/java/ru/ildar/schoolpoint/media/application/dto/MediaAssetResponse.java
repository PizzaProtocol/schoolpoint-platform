package ru.ildar.schoolpoint.media.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

import java.time.Instant;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class MediaAssetResponse {

    private Long id;
    private Long lessonId;
    private AssetType assetType;
    private String originalName;
    private String mimeType;
    private Long sizeBytes;
    private String sha256;
    private Instant createdAt;
    private String assetUuid;
}