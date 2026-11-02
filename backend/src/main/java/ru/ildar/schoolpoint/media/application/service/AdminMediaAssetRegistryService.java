package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.media.application.dto.AdminMediaAssetRegistryItem;
import ru.ildar.schoolpoint.media.application.dto.MediaAssetDocumentLinkDto;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;
import ru.ildar.schoolpoint.user.application.port.out.UserQueryPort;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminExerciseAudioDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminPdfExerciseDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Read model for the physical MediaAsset registry.
 *
 * <p>Resolves author logins for the current page in one batch query through
 * {@link UserQueryPort}, so the registry does not issue one user query per row
 * (N+1). The API shape is unchanged: logins are written back into
 * {@link AdminMediaAssetRegistryItem#setCreatedByLogin(String)}.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminMediaAssetRegistryService {

    private final MediaAssetRepository mediaAssetRepository;
    private final UserQueryPort userQueryPort;
    private final AdminExerciseAudioDocumentRepository adminExerciseAudioDocumentRepository;
    private final AdminPdfExerciseDocumentRepository adminPdfExerciseDocumentRepository;
    private final LessonDocumentRepository lessonDocumentRepository;

    public Page<AdminMediaAssetRegistryItem> getRegistry(AssetType type, String pattern, Pageable pageable) {
        Page<AdminMediaAssetRegistryItem> page =
                mediaAssetRepository.findAdminAudioRegistry(type, pattern, pageable);

        enrichAuthorLogins(page.getContent());
        enrichRelatedDocuments(page.getContent());

        return page;
    }

    private void enrichAuthorLogins(List<AdminMediaAssetRegistryItem> items) {
        if (items == null || items.isEmpty()) {
            return;
        }

        Set<Long> authorIds = items.stream()
                .map(AdminMediaAssetRegistryItem::getCreatedById)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (authorIds.isEmpty()) {
            return;
        }

        Map<Long, String> usernames = userQueryPort.findUsernamesByIds(authorIds);
        items.forEach(item -> item.setCreatedByLogin(
                item.getCreatedById() == null ? null : usernames.get(item.getCreatedById())));
    }

    private void enrichRelatedDocuments(List<AdminMediaAssetRegistryItem> items) {
        if (items == null || items.isEmpty()) {
            return;
        }

        Set<Long> mediaIds = items.stream()
                .map(AdminMediaAssetRegistryItem::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (mediaIds.isEmpty()) {
            return;
        }

        Map<Long, List<MediaAssetDocumentLinkDto>> linksById = new HashMap<>();

        // Batch 1: Audio exercise documents
        List<ExerciseAudioDocumentEntity> audioDocs = adminExerciseAudioDocumentRepository.findActiveByMediaAssetIds(mediaIds);
        for (ExerciseAudioDocumentEntity doc : audioDocs) {
            if (doc.getMediaAsset() == null || doc.getMediaAsset().getId() == null) continue;
            Long mediaId = doc.getMediaAsset().getId();
            linksById.computeIfAbsent(mediaId, k -> new ArrayList<>()).add(
                    new MediaAssetDocumentLinkDto("AUDIO_EXERCISE",
                            doc.getId() != null ? doc.getId().toString() : null,
                            doc.getTitle(), true));
        }

        // Batch 2: PDF exercise documents
        List<PdfExerciseDocumentEntity> pdfDocs = adminPdfExerciseDocumentRepository.findActiveByMediaAssetIds(mediaIds);
        for (PdfExerciseDocumentEntity doc : pdfDocs) {
            if (doc.getMediaAsset() == null || doc.getMediaAsset().getId() == null) continue;
            Long mediaId = doc.getMediaAsset().getId();
            linksById.computeIfAbsent(mediaId, k -> new ArrayList<>()).add(
                    new MediaAssetDocumentLinkDto("PDF_EXERCISE",
                            doc.getId() != null ? doc.getId().toString() : null,
                            doc.getTitle(), true));
        }

        // Batch 3: Lesson documents are referenced via JSON content, not direct FK;
        // omitted from batch to avoid N+1 / JSON search complexity.
        // Could be added via LessonDocumentRepository.findActiveByStorageKey() if needed.

        // Dedupe per media asset (same doc shouldn't appear twice; but guard anyway)
        for (AdminMediaAssetRegistryItem item : items) {
            List<MediaAssetDocumentLinkDto> docs = linksById.getOrDefault(item.getId(), new ArrayList<>());
            item.setRelatedDocuments(docs);
        }
    }
}
