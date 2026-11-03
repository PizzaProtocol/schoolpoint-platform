package ru.ildar.schoolpoint.media.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import ru.ildar.schoolpoint.media.domain.model.AssetType;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AdminMediaAssetRegistryItem {
    private Long id;
    private String originalName;
    private String storageKey; // UUID файла в хранилище
    private Long createdById;
    private String createdByLogin;
    private Boolean isDeleted;
    private Instant createdAt;
    // Primary (first) linked lesson resolved from direct FK or JSONB LessonDocument refs.
    // If a file touches multiple lessons, this is the first by lesson.id ASC; see
    // associatedEntities for the full list. Graceful: null when no link exists.
    private Long lessonId;
    private Long sizeBytes;
    private String mimeType;
    private String status;

    // NEW fields per Stage 3 contract
    private AssetType assetType;
    private Instant orphanedAt;
    // Title of the primary linked lesson (see lessonId JavaDoc). Graceful: null.
    private String lessonTitle;
    private List<MediaAssetDocumentLinkDto> relatedDocuments = new ArrayList<>();

    // NEW — Step 2: real usage count (direct FK + JSONB lesson refs)
    private Integer usageCount;

    // NEW — Step 2: derived associated lesson/exercise entities
    private List<String> associatedEntities = new ArrayList<>();

    // Step 3 — full registry contract
    private String format;
    private String fileStatus;
    private Instant updatedAt;

    public AdminMediaAssetRegistryItem(Long id, String originalName, String storageKey,
                                       Long createdById, String createdByLogin, Boolean isDeleted,
                                       Instant createdAt, Long lessonId, Long sizeBytes,
                                       String mimeType, String status, AssetType assetType,
                                       Instant orphanedAt, String lessonTitle) {
        this.id = id;
        this.originalName = originalName;
        this.storageKey = storageKey;
        this.createdById = createdById;
        this.createdByLogin = createdByLogin;
        this.isDeleted = isDeleted;
        this.createdAt = createdAt;
        this.lessonId = lessonId;
        this.sizeBytes = sizeBytes;
        this.mimeType = mimeType;
        this.status = status;
        this.assetType = assetType;
        this.orphanedAt = orphanedAt;
        this.lessonTitle = lessonTitle;
        this.relatedDocuments = new ArrayList<>();
    }
}
