package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.admin.AdminDocumentDetailDto;
import ru.ildar.schoolpoint.education.application.dto.admin.AdminDocumentListItemDto;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentState;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentStateChangeRequest;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentType;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAttemptPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminPdfExerciseDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminExerciseAudioDocumentRepository;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.application.dto.BulkSoftDeleteRequest;

import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class AdminMediaDocumentManagementService {

    private final AdminPdfExerciseDocumentRepository pdfRepo;
    private final AdminExerciseAudioDocumentRepository audioRepo;
    private final PdfExerciseDocumentPersistencePort pdfPort;
    private final ExerciseAudioDocumentPersistencePort audioPort;
    private final PdfExerciseAttemptPersistencePort pdfAttemptPort;
    private final MediaStorage mediaStorage;
    private final Audit audit;

    // ── Search (read-only) ────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Page<AdminDocumentListItemDto> searchDocuments(DocumentType type, DocumentState state,
                                                      Long mediaAssetId, String fileName,
                                                      Long exerciseId, Boolean hasAttempts,
                                                      Pageable pageable) {
        if (type == DocumentType.AUDIO) {
            if (hasAttempts != null) {
                throw new IllegalArgumentException("Filter 'hasAttempts' is not supported for AUDIO documents");
            }
            Specification<ExerciseAudioDocumentEntity> spec = buildAudioSpecification(
                    state, mediaAssetId, exerciseId, fileName);
            return audioRepo.findAll(spec, pageable).map(AdminDocumentListItemDto::fromAudio);
        } else {
            // PDF или IMAGE используют одну сущность PdfExerciseDocumentEntity
            boolean targetImage = (type == DocumentType.IMAGE);
            Specification<PdfExerciseDocumentEntity> spec = buildPdfSpecification(
                    state, mediaAssetId, exerciseId, fileName, hasAttempts, targetImage);

            Page<PdfExerciseDocumentEntity> pageResult = pdfRepo.findAll(spec, pageable);
            List<UUID> docIds = pageResult.getContent().stream()
                    .map(PdfExerciseDocumentEntity::getId).toList();

            // Пакетный подсчет попыток без N+1 для PDF/IMAGE
            java.util.Map<java.util.UUID, Long> attemptCounts = docIds.isEmpty() ? java.util.Collections.emptyMap() :
                    pdfAttemptPort.countByPdfDocumentIds(docIds).stream()
                            .collect(java.util.stream.Collectors.toMap(
                                    proj -> proj.getDocumentId(),
                                    proj -> proj.getCount()));

            return pageResult.map(d -> AdminDocumentListItemDto.fromPdf(d,
                    attemptCounts.getOrDefault(d.getId(), 0L)));
        }
    }

    // ── Detail (read-only) ─────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public AdminDocumentDetailDto getDocumentDetail(DocumentType type, UUID id) {
        if (type == DocumentType.AUDIO) {
            ExerciseAudioDocumentEntity audio = audioRepo.findById(id)
                    .orElseThrow(() -> new NotFoundException("Audio document not found"));
            return AdminDocumentDetailDto.fromAudio(audio);
        } else {
            PdfExerciseDocumentEntity pdf = pdfRepo.findById(id)
                    .orElseThrow(() -> new NotFoundException("Document not found"));

            // Опциональная проверка соответствия sourceType
            boolean isImg = pdf.isImage();
            if ((type == DocumentType.IMAGE && !isImg) || (type == DocumentType.PDF && isImg)) {
                throw new NotFoundException("Document type mismatch");
            }

            long attemptCount = pdfAttemptPort.countByPdfDocumentId(id);
            return AdminDocumentDetailDto.fromPdf(pdf, attemptCount);
        }
    }

    // ── Soft delete (mutation) ─────────────────────────────────────────────

    @Transactional
    public void softDelete(DocumentType type, UUID id, DocumentStateChangeRequest request, Long adminUserId) {
        java.util.Objects.requireNonNull(adminUserId, "adminUserId must not be null");
        if (request == null || request.reason() == null) {
            throw new BusinessException("Reason is required");
        }
        if (request.reason() == DocumentStateChangeRequest.DocumentChangeReason.OTHER) {
            if (request.explanation() == null || request.explanation().isBlank()) {
                throw new BusinessException("Explanation is required when reason is OTHER");
            }
        }
        if (type == DocumentType.AUDIO) {
            softDeleteAudio(id, request, adminUserId);
        } else {
            // PDF или IMAGE используют одну сущность PdfExerciseDocumentEntity
            softDeletePdf(id, request, adminUserId);
        }
    }

    // ── Restore (mutation) ─────────────────────────────────────────────────

    @Transactional
    public void restore(DocumentType type, UUID id, Long adminUserId) {
        java.util.Objects.requireNonNull(adminUserId, "adminUserId must not be null");
        if (type == DocumentType.AUDIO) {
            restoreAudio(id, adminUserId);
        } else {
            // PDF или IMAGE используют одну сущность PdfExerciseDocumentEntity
            restorePdf(id, adminUserId);
        }
    }

    // ── Internal detail builders ───────────────────────────────────────────

    private AdminDocumentDetailDto getPdfDetail(UUID id) {
        PdfExerciseDocumentEntity pdf = pdfRepo.findById(id)
                .orElseThrow(() -> new NotFoundException("PDF document not found: " + id));
        long attemptCount = pdfAttemptPort.countByPdfDocumentId(id);
        return buildPdfDetail(pdf, attemptCount);
    }

    private AdminDocumentDetailDto getAudioDetail(UUID id) {
        ExerciseAudioDocumentEntity audio = audioRepo.findById(id)
                .orElseThrow(() -> new NotFoundException("Audio document not found: " + id));
        return buildAudioDetail(audio);
    }

    // ── Specifications ─────────────────────────────────────────────────────

    private Specification<PdfExerciseDocumentEntity> buildPdfSpecification(
            DocumentState state, Long mediaAssetId, Long exerciseId,
            String fileName, Boolean hasAttempts, boolean targetImage) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            // Разделение PDF и IMAGE по sourceType
            if (targetImage) {
                predicates.add(cb.equal(root.get("sourceType"), "IMAGE"));
            } else {
                predicates.add(cb.equal(root.get("sourceType"), "PDF"));
            }

            if (state == DocumentState.ACTIVE) {
                predicates.add(cb.isFalse(root.get("isDeleted")));
            } else if (state == DocumentState.DELETED) {
                predicates.add(cb.isTrue(root.get("isDeleted")));
            }

            if (mediaAssetId != null) {
                predicates.add(cb.equal(root.get("mediaAsset").get("id"), mediaAssetId));
            }

            if (exerciseId != null) {
                predicates.add(cb.equal(root.get("exercise").get("id"), exerciseId));
            }

            if (fileName != null && !fileName.isBlank()) {
                String pattern = "%" + fileName.toLowerCase(Locale.ROOT) + "%";
                Predicate titleMatch = cb.like(cb.lower(root.get("title")), pattern);
                Predicate assetMatch = cb.like(cb.lower(root.get("mediaAsset").get("originalName")), pattern);
                predicates.add(cb.or(titleMatch, assetMatch));
            }

            if (hasAttempts != null) {
                Subquery<UUID> subquery = query.subquery(UUID.class);
                Root<PdfExerciseAttemptEntity> attemptRoot = subquery.from(PdfExerciseAttemptEntity.class);
                subquery.select(attemptRoot.get("pdfDocumentId"))
                        .where(cb.equal(attemptRoot.get("pdfDocumentId"), root.get("id")));

                if (hasAttempts) {
                    predicates.add(cb.exists(subquery));
                } else {
                    predicates.add(cb.not(cb.exists(subquery)));
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private Specification<ExerciseAudioDocumentEntity> buildAudioSpecification(
            DocumentState state, Long mediaAssetId, Long exerciseId,
            String fileName) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (state == DocumentState.ACTIVE) {
                predicates.add(cb.isFalse(root.get("isDeleted")));
            } else if (state == DocumentState.DELETED) {
                predicates.add(cb.isTrue(root.get("isDeleted")));
            }
            if (mediaAssetId != null) predicates.add(cb.equal(root.get("mediaAsset").get("id"), mediaAssetId));
            if (exerciseId != null) predicates.add(cb.equal(root.get("exercise").get("id"), exerciseId));
            if (fileName != null && !fileName.isBlank()) {
                String normalized = "%" + fileName.toLowerCase(Locale.ROOT) + "%";
                Predicate titleLike = cb.like(cb.lower(root.get("title")), normalized);
                Predicate assetLike = cb.like(cb.lower(root.get("mediaAsset").get("originalName")), normalized);
                predicates.add(cb.or(titleLike, assetLike));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    // ── Soft delete implementations ───────────────────────────────────────

    private void softDeletePdf(UUID id, DocumentStateChangeRequest request, Long adminUserId) {
        PdfExerciseDocumentEntity doc = pdfPort.findByIdWithLock(id)
                .orElseThrow(() -> new NotFoundException("PDF document not found: " + id));
        if (Boolean.TRUE.equals(doc.getIsDeleted())) throw new BusinessException("Already deleted");
        doc.markDeleted(adminUserId);
        doc.setDeletionReason(request.reason() != null ? request.reason().name() : null);
        doc.setDeletionExplanation(request.explanation());
        doc.setDeletedBy(adminUserId);
        PdfExerciseDocumentEntity saved = pdfRepo.save(doc);

        audit.record()
                .custom(AuditEventType.PDF_EXERCISE_DOCUMENT_SOFT_DELETED,
                        "PDF_DOCUMENT", saved.getId().toString(), saved.getTitle(),
                        new StringAuditDetails("reason=" + request.reason()
                                + (request.explanation() != null ? ";explanation=" + request.explanation() : "")
                                + ";mediaAssetId=" + (saved.getMediaAsset() != null ? saved.getMediaAsset().getId() : "")))
                .by(adminUserId != null ? adminUserId : null,
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        null)
                .commit();
        if (saved.getMediaAsset() != null) {
            audit.record()
                    .custom(AuditEventType.MEDIA_ASSET_DETACHED,
                            "MEDIA_ASSET", String.valueOf(saved.getMediaAsset().getId()), saved.getMediaAsset().getOriginalName(),
                            new StringAuditDetails("{\"linkType\":\"PDF_DOCUMENT\",\"targetEntityId\":\"" + saved.getId() + "\"}"))
                    .by(adminUserId != null ? adminUserId : null,
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        null)
                    .commit();
        }
        log.info("Soft-deleted PDF id={}, reason={}, user={}", id, request.reason(), adminUserId);
    }

    private void softDeleteAudio(UUID id, DocumentStateChangeRequest request, Long adminUserId) {
        ExerciseAudioDocumentEntity doc = audioPort.findByIdWithLock(id)
                .orElseThrow(() -> new NotFoundException("Audio document not found: " + id));
        if (Boolean.TRUE.equals(doc.getIsDeleted())) throw new BusinessException("Already deleted");
        doc.markDeleted(adminUserId);
        doc.setDeletionReason(request.reason() != null ? request.reason().name() : null);
        doc.setDeletionExplanation(request.explanation());
        doc.setDeletedBy(adminUserId);
        ExerciseAudioDocumentEntity saved = audioRepo.save(doc);

        audit.record()
                .custom(AuditEventType.EXERCISE_AUDIO_DOCUMENT_SOFT_DELETED,
                        "AUDIO_DOCUMENT", saved.getId().toString(), saved.getTitle(),
                        new StringAuditDetails("reason=" + request.reason()
                                + (request.explanation() != null ? ";explanation=" + request.explanation() : "")
                                + ";mediaAssetId=" + (saved.getMediaAsset() != null ? saved.getMediaAsset().getId() : "")))
                .by(adminUserId != null ? adminUserId : null,
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        null)
                .commit();
        if (saved.getMediaAsset() != null) {
            audit.record()
                    .custom(AuditEventType.MEDIA_ASSET_DETACHED,
                            "MEDIA_ASSET", String.valueOf(saved.getMediaAsset().getId()), saved.getMediaAsset().getOriginalName(),
                            new StringAuditDetails("{\"linkType\":\"AUDIO_DOCUMENT\",\"targetEntityId\":\"" + saved.getId() + "\"}"))
                    .by(adminUserId != null ? adminUserId : null,
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        null)
                    .commit();
        }
        log.info("Soft-deleted Audio id={}, reason={}, user={}", id, request.reason(), adminUserId);
    }

    @Transactional
    public void bulkSoftDelete(List<BulkSoftDeleteRequest.DocumentTargetDto> targets, String reason, Long adminUserId) {
        java.util.Objects.requireNonNull(adminUserId, "adminUserId must not be null");
        if (targets == null || targets.isEmpty()) return;
        for (var target : targets) {
            DocumentStateChangeRequest req = new DocumentStateChangeRequest(
                    DocumentStateChangeRequest.DocumentChangeReason.OTHER, reason);
            if (target.type() == DocumentType.AUDIO) {
                softDeleteAudio(target.id(), req, adminUserId);
            } else {
                softDeletePdf(target.id(), req, adminUserId);
            }
        }
    }

    // ── Restore implementations ───────────────────────────────────────────

    private void restorePdf(UUID id, Long adminUserId) {
        PdfExerciseDocumentEntity doc = pdfPort.findByIdWithLock(id)
                .orElseThrow(() -> new NotFoundException("PDF document not found: " + id));
        if (!Boolean.TRUE.equals(doc.getIsDeleted())) throw new BusinessException("Not deleted");
        MediaAsset asset = doc.getMediaAsset();
        if (asset == null || Boolean.TRUE.equals(asset.getIsDeleted())) throw new BusinessException("Asset missing");
        if (!mediaStorage.exists(asset.getStorageKey())) throw new BusinessException("Physical file missing");
        doc.restore(adminUserId);
        PdfExerciseDocumentEntity saved = pdfRepo.save(doc);

        audit.record()
                .custom(AuditEventType.PDF_EXERCISE_DOCUMENT_RESTORED,
                        "PDF_DOCUMENT", saved.getId().toString(), saved.getTitle(),
                        new StringAuditDetails("restored_by=" + adminUserId
                                + ";mediaAssetId=" + (saved.getMediaAsset() != null ? saved.getMediaAsset().getId() : "")))
                .by(adminUserId != null ? adminUserId : null,
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        null)
                .commit();
        log.info("Restored PDF id={}, user={}", id, adminUserId);
    }

    private void restoreAudio(UUID id, Long adminUserId) {
        ExerciseAudioDocumentEntity doc = audioPort.findByIdWithLock(id)
                .orElseThrow(() -> new NotFoundException("Audio document not found: " + id));
        if (!Boolean.TRUE.equals(doc.getIsDeleted())) throw new BusinessException("Not deleted");
        MediaAsset asset = doc.getMediaAsset();
        if (asset == null || Boolean.TRUE.equals(asset.getIsDeleted())) throw new BusinessException("Asset missing");
        if (!mediaStorage.exists(asset.getStorageKey())) throw new BusinessException("Physical file missing");
        doc.restore(adminUserId);
        ExerciseAudioDocumentEntity saved = audioRepo.save(doc);

        audit.record()
                .custom(AuditEventType.EXERCISE_AUDIO_DOCUMENT_RESTORED,
                        "AUDIO_DOCUMENT", saved.getId().toString(), saved.getTitle(),
                        new StringAuditDetails("restored_by=" + adminUserId
                                + ";mediaAssetId=" + (saved.getMediaAsset() != null ? saved.getMediaAsset().getId() : "")))
                .by(adminUserId != null ? adminUserId : null,
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        adminUserId != null ? "Системный администратор" : "Системный администратор",
                        null)
                .commit();
        log.info("Restored Audio id={}, user={}", id, adminUserId);
    }

    // ── Mappers ───────────────────────────────────────────────────────────

    private AdminDocumentListItemDto toAudioListItem(ExerciseAudioDocumentEntity d) {
        return AdminDocumentListItemDto.fromAudio(d);
    }

    private AdminDocumentDetailDto buildPdfDetail(PdfExerciseDocumentEntity d, long attemptCount) {
        return AdminDocumentDetailDto.fromPdf(d, attemptCount);
    }

    private AdminDocumentDetailDto buildAudioDetail(ExerciseAudioDocumentEntity d) {
        return AdminDocumentDetailDto.fromAudio(d);
    }
}
